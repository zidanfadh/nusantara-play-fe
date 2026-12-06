/**
 * Flat 2D characters (Phase 38): drawing a posed character on a 2D canvas at any size (games). The shapes' `Path2D`
 * objects and the pattern tiles are built once and cached; per frame only the bone matrices change (one
 * `setTransform` per part, one `fill` per shape). No allocation per static shape per frame.
 *
 * Optional sprite mode (`sprites: true` in the cache): the parts that never change shape (everything except the
 * skirt's hem and the face) are rasterised once per size into small canvases and drawn with `drawImage`, which costs
 * far less than many path fills where the canvas is rasterised in software. The cache is rebuilt when the scale
 * changes (resize), never per frame.
 */
import { BONES, mul, rotate, scale as scaleM, solvePose, translate, type BoneMats, type Mat } from './skeleton';
import { drawList, type DrawItem } from './scene';
import type { FlatCharacter, FlatPose, PatternDef, Shape } from './types';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface FlatCanvasCache {
  paths: WeakMap<Shape, Path2D>;
  patterns: WeakMap<object, Map<string, CanvasPattern | null>>;
  /** Sprite mode: cached part images per character and pixel scale. */
  sprites: boolean;
  spriteSets: WeakMap<FlatCharacter, Map<string, Map<string, PartSprite | null>>>;
  /** Reused bone matrices (no allocation per frame for the solver's output object). */
  mats: BoneMats;
  /** Test hook: how to turn path data into a Path2D (default `new Path2D(d)`). */
  makePath?: (d: string) => Path2D;
}

interface PartSprite {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  /** The sprite's top-left in model units and its size in model units. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export function createFlatCanvasCache(opts: { sprites?: boolean } = {}): FlatCanvasCache {
  return { paths: new WeakMap(), patterns: new WeakMap(), sprites: !!opts.sprites, spriteSets: new WeakMap(), mats: {} as BoneMats };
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

// ---- sprites -----------------------------------------------------------------------------------------------------

function spriteFor(ch: FlatCharacter, cache: FlatCanvasCache, item: DrawItem, pxPerUnit: number): PartSprite | null {
  let byScale = cache.spriteSets.get(ch);
  if (!byScale) {
    byScale = new Map();
    cache.spriteSets.set(ch, byScale);
  }
  // Bucket the scale (2 % steps) so a slowly changing size does not rebuild every frame.
  const bucket = (Math.round(Math.log(pxPerUnit) / Math.log(1.02)) * 1).toString();
  let set = byScale.get(bucket);
  if (!set) {
    // Keep only the newest size per character.
    byScale.clear();
    set = new Map();
    byScale.set(bucket, set);
  }
  const key = item.id;
  if (set.has(key)) return set.get(key)!;
  const k = Math.pow(1.02, Number(bucket));
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const s of item.shapes) {
    x0 = Math.min(x0, s.box.x0);
    y0 = Math.min(y0, s.box.y0);
    x1 = Math.max(x1, s.box.x1);
    y1 = Math.max(y1, s.box.y1);
  }
  const pad = 1.5 / k;
  x0 -= pad;
  y0 -= pad;
  x1 += pad;
  y1 += pad;
  const w = Math.ceil((x1 - x0) * k);
  const h = Math.ceil((y1 - y0) * k);
  const c = w > 0 && h > 0 && w < 4096 && h < 4096 ? newCanvas(w, h) : null;
  const g = c?.getContext('2d') as Ctx | null | undefined;
  if (!c || !g) {
    set.set(key, null);
    return null;
  }
  g.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
  fillShapes(g, cache, ch, item.shapes);
  // Bone-local box in model units: the sprite is drawn with the item's own matrix.
  const sprite: PartSprite = { canvas: c, x: x0, y: y0, w: w / k, h: h / k };
  set.set(key, sprite);
  return sprite;
}

/**
 * Draws the character posed at `o`. Returns the bone matrices (model space) for games that attach props (a stilt
 * to the hand): `posePoint(mats, bone, x, y)` gives a rest point's posed position in model units.
 */
export function drawFlatCharacter(ctx: Ctx, ch: FlatCharacter, pose: FlatPose, o: DrawOptions, cache: FlatCanvasCache): BoneMats {
  const mats = solvePose(pose, cache.mats);
  const items = drawList(ch, pose, mats);
  const base = baseMatrix(ctx, o);
  const saved = ctx.getTransform();
  const px = Math.hypot(base[0], base[1]);
  for (const it of items) {
    const m = mul(base, it.mat);
    if (cache.sprites && !it.dynamic && it.id !== 'face') {
      const sp = spriteFor(ch, cache, it, px);
      if (sp) {
        setM(ctx, m);
        ctx.drawImage(sp.canvas as CanvasImageSource, sp.x, sp.y, sp.w, sp.h);
        continue;
      }
    }
    setM(ctx, m);
    fillShapes(ctx, cache, ch, it.shapes);
  }
  ctx.setTransform(saved);
  return mats;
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
