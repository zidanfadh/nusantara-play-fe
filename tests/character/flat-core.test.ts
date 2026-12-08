import { describe, expect, it } from 'vitest';
import { BLINK, createBlink, stepBlink, type FaceFrame } from '@/lib/character/blink';
import { SKIN_TONES, type SkinToneId } from '@/lib/character/types';
import {
  BONES,
  EXPRESSIONS,
  LAYERS,
  buildFlatCharacter,
  cheerPose,
  createFlatCanvasCache,
  disappointedPose,
  drawFlatCharacter,
  drawList,
  flatCharacterSvg,
  posePoint,
  reachArm,
  reachLeg,
  referencePose,
  solvePose,
  standPose,
  walkPose,
  type FlatPose,
} from '@/lib/character/flat';
import { apply } from '@/lib/character/flat/skeleton';
import { faceShapes } from '@/lib/character/flat/face';
import { mergeShapes } from '@/lib/character/flat/build';

/** A canvas context that only records what the renderer does (node has no canvas). */
function fakeCtx() {
  const calls = { fill: 0, setTransform: 0, drawImage: 0, fills: [] as string[] };
  let t = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const ctx = {
    fillStyle: '' as unknown,
    getTransform: () => ({ ...t }),
    setTransform: (...a: unknown[]) => {
      calls.setTransform += 1;
      if (a.length === 6) t = { a: a[0] as number, b: a[1] as number, c: a[2] as number, d: a[3] as number, e: a[4] as number, f: a[5] as number };
      else t = { ...(a[0] as typeof t) };
    },
    fill: () => {
      calls.fill += 1;
      calls.fills.push(String(ctx.fillStyle));
    },
    drawImage: () => {
      calls.drawImage += 1;
    },
    createPattern: () => null,
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

const fakePath = (d: string) => ({ d }) as unknown as Path2D;

describe('flat 2D characters: skeleton and pose (Phase 38)', () => {
  it('has the documented bone hierarchy (15 bones, one root)', () => {
    expect(BONES.map((b) => b.id)).toEqual(['pelvis', 'torso', 'head', 'upperArmL', 'lowerArmL', 'handL', 'upperArmR', 'lowerArmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']);
    expect(BONES.filter((b) => b.parent === null).map((b) => b.id)).toEqual(['pelvis']);
    // Parents come before their children (the solver walks the list once).
    const seen = new Set<string>();
    for (const b of BONES) {
      if (b.parent) expect(seen.has(b.parent)).toBe(true);
      seen.add(b.id);
    }
  });

  it('the rest pose maps every bone to the identity (shapes are authored in the rest pose)', () => {
    const mats = solvePose({});
    for (const b of BONES) for (const [i, v] of [1, 0, 0, 1, 0, 0].entries()) expect(mats[b.id][i]).toBeCloseTo(v, 12);
  });

  it('a pose is deterministic: the same pose gives the same matrices and the same SVG', () => {
    const ch = buildFlatCharacter({ province: 'plain', gender: 'laki-laki', skinTone: 3 });
    const a = solvePose(walkPose(0.37, 'neutral', 1));
    const b = solvePose(walkPose(0.37, 'neutral', 1));
    expect(a).toEqual(b);
    const ch2 = buildFlatCharacter({ province: 'plain', gender: 'laki-laki', skinTone: 3 });
    expect(flatCharacterSvg(ch, walkPose(0.37))).toBe(flatCharacterSvg(ch2, walkPose(0.37)));
    expect(flatCharacterSvg(ch, walkPose(0.37))).not.toBe(flatCharacterSvg(ch, walkPose(0.12)));
  });

  it('rotating a parent moves its children (the hierarchy is applied)', () => {
    const mats = solvePose({ angles: { upperArmL: -Math.PI / 2 } });
    // The left arm points out to +x: the wrist (rest 11.5, −40) is now level with the shoulder (−56.5), further out.
    const [x, y] = posePoint(mats, 'handL', 11.5, -40);
    expect(y).toBeCloseTo(-56.5, 6);
    expect(x).toBeCloseTo(11.5 + 16.5, 6);
  });

  it('reachArm and reachLeg place the hand grip and the ankle on the target (two-bone IK)', () => {
    for (const target of [[20, -50], [6, -70], [16, -36]] as const) {
      const pose: FlatPose = { rot: 0.1, angles: { torso: 0.05 } };
      reachArm(pose, 'L', target);
      const mats = solvePose(pose);
      // The grip point: 4 units below the wrist along the hand.
      const [gx, gy] = posePoint(mats, 'handL', 11.5, -36);
      expect(gx).toBeCloseTo(target[0], 4);
      expect(gy).toBeCloseTo(target[1], 4);
    }
    const leg: FlatPose = {};
    reachLeg(leg, 'R', [-8, -14], -1);
    const m2 = solvePose(leg);
    const [ax, ay] = posePoint(m2, 'footR', -5.5, -7);
    expect(ax).toBeCloseTo(-8, 4);
    expect(ay).toBeCloseTo(-14, 4);
    // The sole stays level: the foot's world angle is 0.
    expect(Math.atan2(m2.footR[1], m2.footR[0])).toBeCloseTo(0, 6);
  });
});

describe('flat 2D characters: body, face and skin tones (Phase 38)', () => {
  it('the head skin, hands and shins are the chosen skin tone (all five tones)', () => {
    for (const t of SKIN_TONES) {
      const ch = buildFlatCharacter({ province: 'plain', gender: 'perempuan', skinTone: t.id });
      expect(ch.skin).toBe(t.hex);
      const fillsOf = (id: string) => ch.parts.find((p) => p.id === id)!.shapes.map((s) => s.fill);
      expect(fillsOf('headSkin')[0]).toBe(t.hex);
      expect(fillsOf('handL')).toContain(t.hex);
      expect(fillsOf('shinR')).toEqual([t.hex]);
    }
  });

  it('has the expected parts (plain boy and girl), unique ids, known layers, no strokes', () => {
    const boy = buildFlatCharacter({ province: 'plain', gender: 'laki-laki', skinTone: 1 });
    const girl = buildFlatCharacter({ province: 'plain', gender: 'perempuan', skinTone: 1 });
    expect(boy.parts.map((p) => p.id).sort()).toEqual(
      ['armLowerL', 'armLowerR', 'ears', 'footL', 'footR', 'hairBack', 'hairFront', 'handL', 'handR', 'headSkin', 'neck', 'shinL', 'shinR', 'sleeveUpperL', 'sleeveUpperR', 'top', 'trouserShinL', 'trouserShinR', 'trouserThighL', 'trouserThighR'].sort(),
    );
    expect(boy.dynamic).toHaveLength(0);
    expect(girl.dynamic.map((d) => d.id)).toEqual(['skirt']);
    for (const ch of [boy, girl]) {
      expect(new Set(ch.parts.map((p) => p.id)).size).toBe(ch.parts.length);
      for (const p of ch.parts) expect(LAYERS).toContain(p.layer);
      const svg = flatCharacterSvg(ch, standPose());
      expect(svg).not.toMatch(/stroke|Gradient|filter/);
    }
  });

  it('every expression and blink frame gives a face; the blink closes the eyes', () => {
    const ch = buildFlatCharacter({ province: 'plain', gender: 'perempuan', skinTone: 4 });
    for (const e of EXPRESSIONS) {
      for (const f of [0, 1, 2] as FaceFrame[]) {
        expect(faceShapes(e, f, ch.skin, 'perempuan').length).toBeGreaterThan(3);
        expect(ch.face(e, f).length).toBeGreaterThan(0);
      }
    }
    // Raw shapes (the character merges same-colour neighbours for drawing).
    const whites = (f: FaceFrame) => faceShapes('neutral', f, ch.skin, 'perempuan').filter((s) => s.fill === '#FBF7F2').length;
    expect(whites(0)).toBe(2);
    expect(whites(1)).toBe(2);
    expect(whites(2)).toBe(0);
    expect(ch.face('neutral', 2).some((s) => s.fill === '#FBF7F2')).toBe(false);
    // Expressions differ from each other and the cache returns the same shapes.
    const keys = EXPRESSIONS.map((e) => ch.face(e, 0).map((s) => s.d).join('|'));
    expect(new Set(keys).size).toBe(EXPRESSIONS.length);
    expect(ch.face('happy', 0)).toBe(ch.face('happy', 0));
  });

  it('blinks with the 3D character rhythm: 2 to 6 s apart, 0.18 s long, frames 0 → 1 → 2 → 1 → 0', () => {
    const state = createBlink(7);
    const dt = 1 / 120;
    const starts: number[] = [];
    let prev: FaceFrame = 0;
    const seq: FaceFrame[] = [];
    for (let i = 0; i < 120 * 60; i += 1) {
      const f = stepBlink(state, dt);
      if (prev === 0 && f !== 0) starts.push(i * dt);
      if (starts.length === 1 && seq.length < 40) seq.push(f);
      prev = f;
    }
    expect(starts.length).toBeGreaterThanOrEqual(60 / BLINK.maxGap - 1);
    for (let i = 1; i < starts.length; i += 1) {
      const gap = starts[i] - starts[i - 1];
      // Either a double blink (0.14 s gap after a 0.18 s blink) or 2 to 6 s.
      expect(gap < 0.5 || (gap >= BLINK.minGap - 0.2 && gap <= BLINK.maxGap + 0.2)).toBe(true);
    }
    const dedup = seq.filter((f, i) => i === 0 || f !== seq[i - 1]);
    expect(dedup.slice(0, 4)).toEqual([1, 2, 1, 0]);
  });

  it('ready poses: cheer raises the arms, disappointed lowers the head, walk alternates the feet', () => {
    const up = solvePose(cheerPose(0.2));
    const [, handY] = posePoint(up, 'handL', 11.5, -40);
    // Chibi arms are short: raised hands reach beside the head, well above the shoulders (−56.5).
    expect(handY).toBeLessThan(-70);
    expect(cheerPose(0.2).expression).toBe('happy');
    expect(disappointedPose(0).expression).toBe('tired');
    const ankle = (p: FlatPose, side: 'L' | 'R') => posePoint(solvePose(p), side === 'L' ? 'footL' : 'footR', side === 'L' ? 5.5 : -5.5, -7)[1];
    expect(ankle(walkPose(0.25), 'L')).toBeLessThan(ankle(walkPose(0.25), 'R') - 3);
    expect(ankle(walkPose(0.75), 'R')).toBeLessThan(ankle(walkPose(0.75), 'L') - 3);
    expect(referencePose().angles?.upperArmL).toBeLessThan(-0.8);
  });
});

describe('flat 2D characters: renderers (Phase 38)', () => {
  it('the SVG is accessible when labelled and decorative otherwise', () => {
    const ch = buildFlatCharacter({ province: 'plain', gender: 'laki-laki', skinTone: 2 });
    expect(flatCharacterSvg(ch, standPose(), { label: 'Karaktermu' })).toContain('role="img" aria-label="Karaktermu"');
    expect(flatCharacterSvg(ch, standPose())).toContain('aria-hidden="true"');
    expect(flatCharacterSvg(ch, standPose(), { label: '<x>' })).not.toContain('<x>');
  });

  it('the draw list puts arms marked "behind" before the torso', () => {
    const ch = buildFlatCharacter({ province: 'plain', gender: 'laki-laki', skinTone: 2 });
    const ids = (p: FlatPose) => drawList(ch, p).map((i) => i.id);
    const front = ids({});
    expect(front.indexOf('handL')).toBeGreaterThan(front.indexOf('top'));
    const back = ids({ behind: { L: true } });
    expect(back.indexOf('handL')).toBeLessThan(back.indexOf('top'));
    expect(back.indexOf('sleeveUpperL')).toBeLessThan(back.indexOf('handL'));
    expect(back.indexOf('handR')).toBeGreaterThan(back.indexOf('top'));
  });

  it('the canvas renderer fills every shape once per frame and reuses its paths', () => {
    const ch = buildFlatCharacter({ province: 'plain', gender: 'perempuan', skinTone: 5 as SkinToneId });
    const cache = createFlatCanvasCache();
    cache.makePath = fakePath;
    const { ctx, calls } = fakeCtx();
    const pose = walkPose(0.3, 'neutral', 0);
    const items = drawList(ch, pose);
    const shapes = items.reduce((s, i) => s + i.shapes.length, 0);
    drawFlatCharacter(ctx, ch, pose, { x: 100, y: 200, scale: 3, flip: true }, cache);
    expect(calls.fill).toBe(shapes);
    expect(calls.fills).toContain(SKIN_TONES[4].hex);
    const before = calls.fill;
    drawFlatCharacter(ctx, ch, pose, { x: 100, y: 200, scale: 3, flip: true }, cache);
    expect(calls.fill - before).toBe(shapes);
    // The context's transform is restored after drawing.
    expect(ctx.getTransform()).toMatchObject({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
  });

  it('merges only neighbouring shapes of the same paint, keeping the order', () => {
    const box = { x0: 0, y0: 0, x1: 1, y1: 1 };
    const m = mergeShapes([
      { d: 'A', fill: '#111111', box },
      { d: 'B', fill: '#111111', box },
      { d: 'C', fill: '#222222', box },
      { d: 'D', fill: '#111111', box },
      { d: 'E', fill: { pattern: 'p' }, box },
      { d: 'F', fill: { pattern: 'p' }, box },
    ]);
    expect(m.map((s) => s.d)).toEqual(['AB', 'C', 'D', 'EF']);
  });

  it('figure cache: a held pose is drawn as ONE image; moving limbs keep the head and torso as cached images', () => {
    const ch = buildFlatCharacter({ province: 'jawa-tengah', gender: 'laki-laki', skinTone: 3 });
    const cache = createFlatCanvasCache({ bitmap: true });
    cache.makePath = fakePath;
    const made: { w: number; h: number }[] = [];
    const g = { ...fakeCtx().ctx, clearRect: () => {} } as unknown as CanvasRenderingContext2D;
    (globalThis as unknown as { OffscreenCanvas: unknown }).OffscreenCanvas = class {
      width: number;
      height: number;
      constructor(w: number, h: number) {
        this.width = w;
        this.height = h;
        made.push({ w, h });
      }
      getContext() {
        return g;
      }
    };
    try {
      const { ctx, calls } = fakeCtx();
      const still = standPose();
      drawFlatCharacter(ctx, ch, still, { x: 0, y: 0, scale: 2 }, cache);
      // First frame of a pose: drawn in layers (the static runs become images, the limbs are filled).
      expect(cache.rebuilds).toBe(0);
      const fillsMoving = calls.fill;
      expect(fillsMoving).toBeGreaterThan(0);
      drawFlatCharacter(ctx, ch, still, { x: 0, y: 0, scale: 2 }, cache);
      expect(cache.rebuilds).toBe(1);
      const before = { fill: calls.fill, img: calls.drawImage };
      drawFlatCharacter(ctx, ch, still, { x: 30, y: 10, scale: 2, rot: 0.2 }, cache);
      // Held pose: exactly one image, no path fill (moving and rotating the figure does not redraw it).
      expect(calls.fill - before.fill).toBe(0);
      expect(calls.drawImage - before.img).toBe(1);
      expect(cache.rebuilds).toBe(1);
      // A step: only the limbs change; the static runs are reused (no new offscreen canvas).
      const n = made.length;
      const step = standPose();
      step.angles = { ...step.angles, thighL: 0.3, upperArmR: 0.5 };
      drawFlatCharacter(ctx, ch, step, { x: 0, y: 0, scale: 2 }, cache);
      expect(made.length).toBe(n);
      // A blink changes the face: the head run is redrawn.
      drawFlatCharacter(ctx, ch, { ...step, blink: 2 }, { x: 0, y: 0, scale: 2 }, cache);
      expect(made.length).toBeGreaterThan(n);
    } finally {
      delete (globalThis as unknown as { OffscreenCanvas?: unknown }).OffscreenCanvas;
    }
  });

  it('bakeFirst (Phase 43): a sprite bank cache rasterises the figure on the FIRST draw (one raster, not two)', () => {
    const ch = buildFlatCharacter({ province: 'jawa-tengah', gender: 'perempuan', skinTone: 2 });
    const cache = createFlatCanvasCache({ bitmap: true, bakeFirst: true });
    cache.makePath = fakePath;
    const g = { ...fakeCtx().ctx, clearRect: () => {} } as unknown as CanvasRenderingContext2D;
    (globalThis as unknown as { OffscreenCanvas: unknown }).OffscreenCanvas = class {
      width: number;
      height: number;
      constructor(w: number, h: number) {
        this.width = w;
        this.height = h;
      }
      getContext() {
        return g;
      }
    };
    try {
      const { ctx, calls } = fakeCtx();
      drawFlatCharacter(ctx, ch, standPose(), { x: 0, y: 0, scale: 2 }, cache);
      expect(cache.rebuilds).toBe(1);
      expect(calls.fill).toBe(0);
      expect(calls.drawImage).toBe(1);
      drawFlatCharacter(ctx, ch, standPose(), { x: 5, y: 0, scale: 2 }, cache);
      expect(cache.rebuilds).toBe(1);
      expect(calls.drawImage).toBe(2);
      // the default keeps the Phase 38 behaviour
      expect(createFlatCanvasCache({ bitmap: true }).bakeFirst).toBe(false);
    } finally {
      delete (globalThis as unknown as { OffscreenCanvas?: unknown }).OffscreenCanvas;
    }
  });

  it('places the figure: the ground point at (x, y), mirrored with flip, scaled', () => {
    const ch = buildFlatCharacter({ province: 'plain', gender: 'laki-laki', skinTone: 3 });
    const cache = createFlatCanvasCache();
    cache.makePath = fakePath;
    const seen: number[][] = [];
    const { ctx } = fakeCtx();
    const orig = ctx.setTransform.bind(ctx);
    (ctx as unknown as { setTransform: (...a: number[]) => void }).setTransform = (...a: number[]) => {
      if (a.length === 6) seen.push(a);
      orig(...(a as [number, number, number, number, number, number]));
    };
    drawFlatCharacter(ctx, ch, {}, { x: 50, y: 300, scale: 2, flip: true }, cache);
    // Rest pose: every part's matrix = the placement (scale −2 / 2, translate 50 / 300).
    expect(seen[0]).toEqual([-2, 0, -0, 2, 50, 300].map((v) => v + 0));
    const [x, y] = apply(seen[0] as never, 0, -100);
    expect([x, y]).toEqual([50, 100]);
  });
});
