/**
 * Flat 2D characters (Phase 38): drawing a posed character on a 2D canvas at any size (games). The shapes' `Path2D`
 * objects and the pattern tiles are built once and cached; per frame only the bone matrices change (one
 * `setTransform` per part, one `fill` per shape; same-colour neighbours are merged into one shape at build time).
 *
 * Optional figure cache (`bitmap: true`): the posed figure is rasterised upright into one offscreen canvas and drawn
 * with ONE `drawImage` (position, rotation and mirror applied there); it is redrawn only when the pose really changes
 * (bone angles quantised to 0.01 rad, the expression, the blink frame, the scale). A racer standing still between
 * steps, swaying or sliding along costs one image draw instead of dozens of path fills: where the canvas is
 * rasterised in software (measured, Phase 38) path fills dominate the frame time.
 */
import { BONES, mul, rotate, scale as scaleM, solvePose, translate, type BoneMats, type Mat } from './skeleton';
import { drawList } from './scene';
import { figureBox } from './boxes';
import type { FlatCharacter, FlatPose, PatternDef, Shape } from './types';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface FlatCanvasCache {
  paths: WeakMap<Shape, Path2D>;
  patterns: WeakMap<object, Map<string, CanvasPattern | null>>;
  /** Figure cache mode (see above). */
  bitmap: boolean;
  /**
   * Phase 43: bake the figure bitmap on the FIRST draw of a pose (for sprite banks whose cache serves exactly one pose:
   * the pose never moves, so the vector pass of the "moving" path would be wasted work).
   */
  bakeFirst: boolean;
  figure: { key: string; canvas: HTMLCanvasElement | OffscreenCanvas; x0: number; y0: number; px: number; ch: FlatCharacter } | null;
  /** The pose key of the last frame (the full figure is cached only once a pose holds for two frames). */
  lastKey: string;
  /** Moving frames: the static runs (head, hair, face, headwear, torso) as bitmaps, keyed by what moves them. */
  runs: { key: string; ch: FlatCharacter; images: (RunImage | null)[] } | null;
  /** How many times the figure bitmap was (re)drawn (tests, debug). */
  rebuilds: number;
  /** Reused bone matrices (no allocation per frame for the solver's output object). */
  mats: BoneMats;
  /** Test hook: how to turn path data into a Path2D (default `new Path2D(d)`). */
  makePath?: (d: string) => Path2D;
}

interface RunImage {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  /** Top-left and size in model units. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export function createFlatCanvasCache(opts: { bitmap?: boolean; bakeFirst?: boolean } = {}): FlatCanvasCache {
  return { paths: new WeakMap(), patterns: new WeakMap(), bitmap: !!opts.bitmap, bakeFirst: !!opts.bakeFirst, figure: null, lastKey: '', runs: null, rebuilds: 0, mats: {} as BoneMats };
}

export interface DrawOptions {
  /** Screen position of the ground point between the feet (in the context's current units). */
  x: number;
  y: number;
  /** Pixels (context units) per model unit; the figure is about 100 units tall without headwear. */
  scale: number;
  /** Mirror: face the other way (the references look to the character's right = the viewer's left). */
  flip?: boolean;
  /** Extra rotation (rad) about the ground point. */
  rot?: number;
}

/** Pattern tiles are rasterised at this many pixels per model unit, then scaled by the drawing transform. */
const PATTERN_RES = 8;

function pathOf(cache: FlatCanvasCache, s: Shape): Path2D {
  let p = cache.paths.get(s);
  if (!p) {
    p = cache.makePath ? cache.makePath(s.d) : new Path2D(s.d);
    cache.paths.set(s, p);
  }
  return p;
}

function newCanvas(w: number, h: number): HTMLCanvasElement | OffscreenCanvas | null {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  return null;
}

function patternOf(ctx: Ctx, cache: FlatCanvasCache, def: PatternDef): CanvasPattern | null {
  let map = cache.patterns.get(ctx);
  if (!map) {
    map = new Map();
    cache.patterns.set(ctx, map);
  }
  const key = `${def.id}|${def.bg}`;
  if (map.has(key)) return map.get(key)!;
  let pattern: CanvasPattern | null = null;
  const w = Math.max(1, Math.round(def.w * PATTERN_RES));
  const h = Math.max(1, Math.round(def.h * PATTERN_RES));
  const tile = newCanvas(w, h);
  const g = tile?.getContext('2d') as Ctx | null | undefined;
  if (tile && g && typeof Path2D !== 'undefined') {
    g.scale(w / def.w, h / def.h);
    g.fillStyle = def.bg;
    g.fillRect(0, 0, def.w, def.h);
    for (const s of def.shapes) {
      g.fillStyle = s.fill;
      g.fill(cache.makePath ? cache.makePath(s.d) : new Path2D(s.d));
    }
    pattern = ctx.createPattern(tile as CanvasImageSource, 'repeat');
    const k = def.scale ?? 1;
    pattern?.setTransform?.({ a: (def.w / w) * k, b: 0, c: 0, d: (def.h / h) * k, e: 0, f: 0 });
  }
  map.set(key, pattern);
  return pattern;
}

function fillShapes(ctx: Ctx, cache: FlatCanvasCache, ch: FlatCharacter, shapes: readonly Shape[]) {
  for (const s of shapes) {
    if (typeof s.fill === 'string') ctx.fillStyle = s.fill;
    else {
      const id = s.fill.pattern;
      const def = ch.patterns.find((p) => p.id === id);
      const pat = def ? patternOf(ctx, cache, def) : null;
      ctx.fillStyle = pat ?? def?.bg ?? '#888888';
    }
    ctx.fill(pathOf(cache, s));
  }
}

/** The base matrix: the context's transform · the placement (position, rotation, scale, mirror). */
function baseMatrix(ctx: Ctx, o: DrawOptions): Mat {
  const t = ctx.getTransform();
  const cur: Mat = [t.a, t.b, t.c, t.d, t.e, t.f];
  return mul(mul(mul(cur, translate(o.x, o.y)), rotate(o.rot ?? 0)), scaleM(o.flip ? -o.scale : o.scale, o.scale));
}

function setM(ctx: Ctx, m: Mat) {
  ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
}

/** The pose's cache key: quantised so tiny float noise does not redraw the figure. */
function poseKey(pose: FlatPose, px: number): string {
  let k = staticKey(pose, px);
  for (const b of BONES) k += `,${q(pose.angles?.[b.id])}`;
  return k;
}

const q = (v: number | undefined) => Math.round((v ?? 0) * 100);

/** What moves the static runs: the whole-figure offset, the pelvis, torso and head, the face, the arm order, the size. */
function staticKey(pose: FlatPose, px: number): string {
  const a = pose.angles;
  return `${q(pose.x)},${q(pose.y)},${q(pose.rot)},${q(a?.pelvis)},${q(a?.torso)},${q(a?.head)}|${pose.expression ?? 'n'}${pose.blink ?? 0}|${pose.behind?.L ? 1 : 0}${pose.behind?.R ? 1 : 0}|${Math.round(px * 50)}`;
}

/** Bones whose parts never move while a figure walks (only the limbs and the hems do). */
const STATIC_BONES = new Set(['pelvis', 'torso', 'head']);

function drawVector(ctx: Ctx, ch: FlatCharacter, pose: FlatPose, base: Mat, cache: FlatCanvasCache): BoneMats {
  const mats = solvePose(pose, cache.mats);
  for (const it of drawList(ch, pose, mats)) {
    setM(ctx, mul(base, it.mat));
    fillShapes(ctx, cache, ch, it.shapes);
  }
  return mats;
}

/** Moving frames: cached bitmaps for runs of static parts, vector fills for the limbs and the hems in between. */
function drawLayered(ctx: Ctx, ch: FlatCharacter, pose: FlatPose, base: Mat, px: number, cache: FlatCanvasCache): BoneMats {
  const mats = solvePose(pose, cache.mats);
  const items = drawList(ch, pose, mats);
  const skey = staticKey(pose, px);
  if (!cache.runs || cache.runs.key !== skey || cache.runs.ch !== ch) cache.runs = { key: skey, ch, images: [] };
  const runs = cache.runs;
  let i = 0;
  let run = 0;
  while (i < items.length) {
    const it = items[i];
    if (it.dynamic || !STATIC_BONES.has(it.bone)) {
      setM(ctx, mul(base, it.mat));
      fillShapes(ctx, cache, ch, it.shapes);
      i += 1;
      continue;
    }
    let j = i;
    while (j < items.length && !items[j].dynamic && STATIC_BONES.has(items[j].bone)) j += 1;
    if (runs.images[run] === undefined) {
      // The run's box in model units (its parts' boxes through their matrices).
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (let k = i; k < j; k += 1) {
        const m = items[k].mat;
        for (const s of items[k].shapes) {
          for (const [bx, by] of [[s.box.x0, s.box.y0], [s.box.x1, s.box.y0], [s.box.x0, s.box.y1], [s.box.x1, s.box.y1]]) {
            const x = m[0] * bx + m[2] * by + m[4];
            const y = m[1] * bx + m[3] * by + m[5];
            if (x < x0) x0 = x;
            if (y < y0) y0 = y;
            if (x > x1) x1 = x;
            if (y > y1) y1 = y;
          }
        }
      }
      const pad = 2 / px;
      x0 -= pad;
      y0 -= pad;
      const w = Math.ceil((x1 - x0 + pad) * px);
      const h = Math.ceil((y1 - y0 + pad) * px);
      const c = w > 0 && h > 0 && w < 4096 && h < 4096 ? newCanvas(w, h) : null;
      const g = c?.getContext('2d') as Ctx | null | undefined;
      if (c && g) {
        for (let k = i; k < j; k += 1) {
          setM(g, mul([px, 0, 0, px, -x0 * px, -y0 * px], items[k].mat));
          fillShapes(g, cache, ch, items[k].shapes);
        }
        runs.images[run] = { canvas: c, x: x0, y: y0, w: w / px, h: h / px };
      } else runs.images[run] = null;
    }
    const img = runs.images[run];
    if (img) {
      setM(ctx, base);
      ctx.drawImage(img.canvas as CanvasImageSource, img.x, img.y, img.w, img.h);
    } else {
      for (let k = i; k < j; k += 1) {
        setM(ctx, mul(base, items[k].mat));
        fillShapes(ctx, cache, ch, items[k].shapes);
      }
    }
    run += 1;
    i = j;
  }
  return mats;
}

/**
 * Draws the character posed at `o`. Returns the bone matrices (model space) for games that attach props (a string
 * to the hand): `placePoint(mats, bone, x, y, o)` gives a rest point's position on the canvas.
 */
export function drawFlatCharacter(ctx: Ctx, ch: FlatCharacter, pose: FlatPose, o: DrawOptions, cache: FlatCanvasCache): BoneMats {
  const saved = ctx.getTransform();
  const base = baseMatrix(ctx, o);
  if (!cache.bitmap) {
    const mats = drawVector(ctx, ch, pose, base, cache);
    ctx.setTransform(saved);
    return mats;
  }
  // Device pixels per model unit (the context's own scale included, so the bitmaps are sharp).
  const px = Math.hypot(base[0], base[1]);
  const key = poseKey(pose, px);
  const held = cache.bakeFirst || key === cache.lastKey;
  cache.lastKey = key;
  let fig = cache.figure;
  if (fig && fig.key === key && fig.ch === ch) {
    setM(ctx, base);
    ctx.drawImage(fig.canvas as CanvasImageSource, 0, 0, fig.canvas.width, fig.canvas.height, fig.x0, fig.y0, fig.canvas.width / px, fig.canvas.height / px);
    ctx.setTransform(saved);
    return solvePose(pose, cache.mats);
  }
  if (!held) {
    // Moving: static runs from their bitmaps, the limbs as paths.
    const mats = drawLayered(ctx, ch, pose, base, px, cache);
    ctx.setTransform(saved);
    return mats;
  }
  // The pose holds: rasterise the whole figure once and draw it as one image from now on.
  const box = figureBox(ch);
  const x0 = box.x0 - 6;
  const y0 = box.y0 - 8;
  const w = Math.max(1, Math.ceil((box.x1 + 6 - x0) * px));
  const h = Math.max(1, Math.ceil((box.y1 + 4 - y0) * px));
  let canvas = fig && fig.canvas.width === w && fig.canvas.height === h ? fig.canvas : null;
  if (!canvas) canvas = newCanvas(w, h);
  const g = canvas?.getContext('2d') as Ctx | null | undefined;
  if (!canvas || !g) {
    const mats = drawLayered(ctx, ch, pose, base, px, cache);
    ctx.setTransform(saved);
    return mats;
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, canvas.width, canvas.height);
  drawLayered(g, ch, pose, [px, 0, 0, px, -x0 * px, -y0 * px], px, cache);
  fig = { key, canvas, x0, y0, px, ch };
  cache.figure = fig;
  cache.rebuilds += 1;
  setM(ctx, base);
  ctx.drawImage(fig.canvas as CanvasImageSource, 0, 0, fig.canvas.width, fig.canvas.height, fig.x0, fig.y0, fig.canvas.width / px, fig.canvas.height / px);
  ctx.setTransform(saved);
  return solvePose(pose, cache.mats);
}

/** A rest-pose model point of a bone, posed and placed with the same options (for props: stilts, strings). */
export function placePoint(mats: BoneMats, boneId: (typeof BONES)[number]['id'], x: number, y: number, o: DrawOptions): [number, number] {
  const m = mats[boneId];
  const mx = m[0] * x + m[2] * y + m[4];
  const my = m[1] * x + m[3] * y + m[5];
  const sx = (o.flip ? -1 : 1) * o.scale * mx;
  const sy = o.scale * my;
  const r = o.rot ?? 0;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [o.x + c * sx - s * sy, o.y + s * sx + c * sy];
}
