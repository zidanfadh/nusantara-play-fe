/**
 * Phase 38: the Egrang racers as the flat 2D characters (components/games/egrang/racers.ts). Only the look changes:
 * the engine, the AI and the timing never read this module (their own tests are unchanged).
 */
// Phase 41: the province costumes load on demand; register them all for the drawing checks.
import '@/lib/character/flat/costumes/all';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  LANE_MARKERS,
  UNIT_M,
  VARIANT_PROVINCE,
  animFace,
  animSlip,
  bodyMotion,
  createRacerAnim,
  createRacerLooks,
  drawFlatRacer,
  expressionOf,
  otherTone,
  stepLooks,
  type RacerPose,
} from '@/components/games/egrang/racers';
import { figureHeight } from '@/components/games/egrang/render';
import { createWorld } from '@/lib/games/egrang/engine';
import { SKIN_TONES, type SkinToneId } from '@/lib/character/types';

const pose = (o: Partial<RacerPose> = {}): RacerPose => ({ side: 0, x: 5, tilt: 0, phase: 'walking', progress: 0, finished: false, outcome: 'racing', ...o });

/** Records the canvas calls a racer makes (node has no canvas). */
function fakeCtx() {
  const calls: Record<string, number> = {};
  const count = (n: string) => () => {
    calls[n] = (calls[n] ?? 0) + 1;
  };
  let t = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    save: count('save'),
    restore: count('restore'),
    translate: count('translate'),
    rotate: count('rotate'),
    beginPath: count('beginPath'),
    moveTo: count('moveTo'),
    lineTo: count('lineTo'),
    quadraticCurveTo: count('quadraticCurveTo'),
    closePath: count('closePath'),
    ellipse: count('ellipse'),
    fillRect: count('fillRect'),
    stroke: count('stroke'),
    fill: count('fill'),
    drawImage: count('drawImage'),
    createPattern: () => null,
    getTransform: () => ({ ...t }),
    setTransform: (...a: number[]) => {
      count('setTransform')();
      if (a.length === 6) t = { a: a[0], b: a[1], c: a[2], d: a[3], e: a[4], f: a[5] };
    },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

describe('Egrang racers: who is who (Phase 38)', () => {
  it('the costume follows the variant: Bambu = Jawa Tengah, Batok = Sulawesi Selatan', () => {
    expect(VARIANT_PROVINCE).toEqual({ bambu: 'jawa-tengah', batok: 'sulawesi-selatan' });
  });

  it('player = the user choice; computer = the other gender, another skin tone, the alt headwear', () => {
    for (const variant of ['bambu', 'batok'] as const) {
      for (const g of ['laki-laki', 'perempuan'] as const) {
        for (const t of SKIN_TONES) {
          const [p, c] = createRacerLooks(variant, { gender: g, skinTone: t.id });
          expect(p.character.spec).toEqual({ province: VARIANT_PROVINCE[variant], gender: g, skinTone: t.id, headwearTint: 'default' });
          expect(c.character.spec.gender).not.toBe(g);
          expect(Math.abs(c.character.spec.skinTone - t.id)).toBe(2);
          expect(c.character.spec.headwearTint).toBe('alt');
          expect(p.character.spec.province).toBe(c.character.spec.province);
        }
      }
    }
    expect([1, 2, 3, 4, 5].map((t) => otherTone(t as SkinToneId))).toEqual([3, 4, 5, 2, 3]);
  });

  it('never colour alone: markers differ in colour AND pattern, plus the tag and the headwear', () => {
    expect(LANE_MARKERS[0].pattern).toBe('dots');
    expect(LANE_MARKERS[1].pattern).toBe('stripes');
    const src = readFileSync('components/games/egrang/EgrangRace.tsx', 'utf8');
    expect(src).toMatch(/drawTag\(ctx, NAMES\[1\]/);
  });

  it('the figure keeps the old racers height, so the layout and the tags are unchanged', () => {
    expect(UNIT_M * 100).toBeCloseTo(1.6, 6);
    expect(figureHeight('bambu')).toBeCloseTo(0.95 + 1.61, 6);
  });
});

describe('Egrang racers: animation (Phase 38)', () => {
  it('faces: neutral walking, a short smile after a perfect step, surprised in a fall or a slip, tired climbing, the result', () => {
    const a = createRacerAnim(0);
    expect(expressionOf(pose(), a, 1)).toBe('neutral');
    animFace(a, 'happy', 1, 0.35);
    expect(expressionOf(pose(), a, 1.2)).toBe('happy');
    expect(expressionOf(pose(), a, 1.5)).toBe('neutral');
    expect(expressionOf(pose({ phase: 'fallen' }), a, 2)).toBe('surprised');
    expect(expressionOf(pose({ phase: 'stumbling' }), a, 2)).toBe('surprised');
    expect(expressionOf(pose({ phase: 'climbing' }), a, 2)).toBe('tired');
    expect(expressionOf(pose({ outcome: 'won' }), a, 2)).toBe('happy');
    expect(expressionOf(pose({ outcome: 'lost' }), a, 2)).toBe('tired');
  });

  it('the body motion is the old one: sway lean, fall and climb, Batok stumble', () => {
    const a = createRacerAnim(0);
    expect(bodyMotion(pose({ tilt: 0.5 }), a, 'bambu').rot).toBeCloseTo(0.1, 6);
    const fall = bodyMotion(pose({ phase: 'fallen', progress: 1, tilt: -0.3 }), a, 'bambu');
    expect(fall.rot).toBeCloseTo(-1.25, 6);
    expect(fall.drop).toBeCloseTo(0.76, 6);
    expect(bodyMotion(pose({ phase: 'stumbling', progress: 1 / 3 }), a, 'batok').rot).toBeCloseTo(0.35, 6);
  });

  it('blinks: frames advance with real time, independently per racer', () => {
    const looks = createRacerLooks('bambu', { gender: 'laki-laki', skinTone: 3 });
    const seen = [new Set<number>(), new Set<number>()];
    for (let i = 0; i < 60 * 20; i += 1) {
      stepLooks(looks, 1 / 60);
      looks.forEach((l, k) => seen[k].add(l.frame));
    }
    for (const s of seen) expect([...s].sort()).toEqual([0, 1, 2]);
  });
});

describe('Egrang racers: drawing (Phase 38)', () => {
  const track = createWorld('bambu', 3).track;
  const trackB = createWorld('batok', 3).track;

  it.each([
    ['bambu', pose()],
    ['bambu', pose({ phase: 'fallen', progress: 0.6, tilt: 1.1 })],
    ['bambu', pose({ outcome: 'won', finished: true, phase: 'finished' })],
    ['bambu', pose({ outcome: 'lost', finished: true, phase: 'finished' })],
    ['batok', pose()],
    ['batok', pose({ phase: 'stumbling', progress: 0.4 })],
    ['batok', pose({ outcome: 'won', finished: true, phase: 'finished' })],
  ] as const)('%s draws the marker, props and the character (%o)', (variant, p) => {
    const { ctx, calls } = fakeCtx();
    const [look] = createRacerLooks(variant, { gender: 'perempuan', skinTone: 2 });
    look.cache.makePath = (d) => ({ d }) as unknown as Path2D;
    const anim = createRacerAnim(p.x);
    if (variant === 'batok' && p.phase === 'stumbling') animSlip(anim, 'L', 0);
    drawFlatRacer(ctx, { bx: 200, by: 600, k: 80, pose: p, anim, now: 0.3, real: 1.2, variant, track: variant === 'bambu' ? track : trackB, look });
    expect(calls.save).toBe(calls.restore);
    // Lane marker + shadow + the character's shapes.
    expect(calls.ellipse).toBeGreaterThanOrEqual(2);
    expect(calls.fill).toBeGreaterThan(40);
    // Batok strings while racing (not while cheering).
    if (variant === 'batok') expect(calls.stroke ?? 0).toBe(p.outcome === 'won' ? 0 : 1);
    else expect(calls.stroke ?? 0).toBe(0);
  });

  it('the engine, the AI and the input never import the racers (only the look changed)', () => {
    for (const f of ['engine', 'ai', 'input', 'rules', 'beat-track', 'calibration']) {
      const src = readFileSync(`lib/games/egrang/${f}.ts`, 'utf8');
      expect(src, f).not.toMatch(/from\s+['"][^'"]*(egrang\/racers|lib\/character)/);
    }
  });
});
