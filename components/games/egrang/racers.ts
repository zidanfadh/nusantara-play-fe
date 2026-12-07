/**
 * The Egrang racers as the flat 2D characters (Phase 38, Canva "Tampilan Baru Egrang Bambu / Batok": "Pake karakter
 * baru"). Only the racers' look and their props change; every rule, timing and the AI are untouched (the engine never
 * reads anything here).
 *
 * - Player: the user's gender and skin tone (lib/character, the Phase 37 choice) in the variant's costume (Bambu =
 *   Jawa Tengah, Batok = Sulawesi Selatan). Computer: the other gender, another skin tone, the "alt" headwear (silver /
 *   indigo instead of gold / brown), the "Komputer" tag and a blue striped lane marker (the player's is red with dots):
 *   never colour alone.
 * - Poses come from the existing visual foot animation (`RacerAnim`): the feet are placed with leg IK on the stilts'
 *   foot rests (Bambu) or on the coconut shells (Batok), the hands with arm IK on the poles or the strings.
 *   Falls / slips: the figure tips (as before) with a surprised face; climbing back: a tired face; the finish: a cheer
 *   for the racer who crossed first ("JUARA"), disappointment for the other. Blinking throughout (the 3D rhythm).
 * - Drawing: the character through `drawFlatCharacter` in sprite mode (its static parts are rasterised once per size,
 *   rebuilt on resize only); props are a few flat fills per frame.
 */
import { createBlink, stepBlink, type BlinkState, type FaceFrame } from '@/lib/character/blink';
import {
  buildFlatCharacter,
  cheerPose,
  createFlatCanvasCache,
  loadFlatCostumes,
  refreshFlatCharacter,
  disappointedPose,
  reachArm,
  reachLeg,
  type Expression,
  type FlatCanvasCache,
  type FlatCharacter,
  type FlatPose,
} from '@/lib/character/flat/canvas';
import { drawFlatCharacter } from '@/lib/character/flat/render-canvas';
import type { CharacterChoice, Gender, SkinToneId } from '@/lib/character/types';
import { heightAt, otherFoot } from '@/lib/games/egrang/engine';
import type { Foot, Side, Track, Variant } from '@/lib/games/egrang/types';

/** Metres per character model unit: the figure (skull top at 100 units) is 1.6 m tall, as the old racers. */
export const UNIT_M = 0.016;

/** The variant's costume (the record's province). */
export const VARIANT_PROVINCE: Readonly<Record<Variant, string>> = { bambu: 'jawa-tengah', batok: 'sulawesi-selatan' };

/** Lane markers on the ground under each racer: colour AND pattern (the HUD chips use the same). */
export const LANE_MARKERS: Readonly<Record<Side, { colour: string; pattern: 'dots' | 'stripes'; ink: string }>> = {
  0: { colour: '#c8382c', pattern: 'dots', ink: '#ffe7b0' },
  1: { colour: '#2563a8', pattern: 'stripes', ink: '#9fd6ef' },
};

export function otherGender(g: Gender): Gender {
  return g === 'laki-laki' ? 'perempuan' : 'laki-laki';
}

/** A clearly different skin tone for the computer: two steps away from the player's. */
export function otherTone(t: SkinToneId): SkinToneId {
  return (t <= 3 ? t + 2 : t - 2) as SkinToneId;
}

export interface RacerLook {
  character: FlatCharacter;
  cache: FlatCanvasCache;
  blink: BlinkState;
  frame: FaceFrame;
}

/**
 * The two racers: the player in the variant's costume (Phase 41: in the visited village's when the game was opened from
 * one, `playerProvince`), the computer always in the variant's.
 */
export function createRacerLooks(variant: Variant, choice: CharacterChoice, playerProvince?: string | null): [RacerLook, RacerLook] {
  const own = VARIANT_PROVINCE[variant];
  const mine = playerProvince ?? own;
  void loadFlatCostumes([mine, own]);
  const mk = (province: string, gender: Gender, skinTone: SkinToneId, tint: 'default' | 'alt', seed: number): RacerLook => ({
    character: buildFlatCharacter({ province, gender, skinTone, headwearTint: tint }),
    cache: createFlatCanvasCache({ bitmap: true }),
    blink: createBlink(seed),
    frame: 0,
  });
  return [mk(mine, choice.gender, choice.skinTone, 'default', 11), mk(own, otherGender(choice.gender), otherTone(choice.skinTone), 'alt', 29)];
}

/**
 * Advances both racers' blinking (real seconds; also while paused, like the 3D character). Phase 41: a racer built
 * before its costume arrived is rebuilt (with a fresh figure cache) once it is there.
 */
export function stepLooks(looks: RacerLook[], dt: number): void {
  for (const l of looks) {
    l.frame = stepBlink(l.blink, dt);
    const ch = refreshFlatCharacter(l.character);
    if (ch !== l.character) {
      l.character = ch;
      l.cache = createFlatCanvasCache({ bitmap: true });
    }
  }
}

// ---- visual animation (render side; the engine never reads it) -------------------------------------------------

export interface RacerAnim {
  plant: Record<Foot, number>;
  swing: { foot: Foot; from: number; to: number; start: number; dur: number } | null;
  /** Lean added by the last step, decays. */
  bob: number;
  /** Batok: the shell that slipped and when (it slides away under the stumble). */
  slip: { foot: Foot; start: number } | null;
  /** A short expression after an event (a perfect step: happy), until `until` (simulation seconds). */
  face: { expression: Expression; until: number } | null;
}

export function createRacerAnim(x: number): RacerAnim {
  return { plant: { L: x - 0.12, R: x + 0.12 }, swing: null, bob: 0, slip: null, face: null };
}

/** A step was taken: the foot swings from its old plant to just ahead of where the body glides to. */
export function animStep(a: RacerAnim, foot: Foot, bodyTarget: number, now: number, variant: Variant): void {
  if (a.swing) a.plant[a.swing.foot] = a.swing.to;
  const ahead = variant === 'bambu' ? 0.28 : 0.18;
  a.swing = { foot, from: a.plant[foot], to: bodyTarget + ahead, start: now, dur: variant === 'bambu' ? 0.28 : 0.2 };
  a.bob = 1;
}

export function animSlip(a: RacerAnim, foot: Foot, now: number): void {
  a.slip = { foot, start: now };
}

export function animFace(a: RacerAnim, expression: Expression, now: number, seconds: number): void {
  a.face = { expression, until: now + seconds };
}

export function animReset(a: RacerAnim, x: number): void {
  a.plant = { L: x - 0.12, R: x + 0.12 };
  a.swing = null;
  a.bob = 0;
  a.slip = null;
}

export function animUpdate(a: RacerAnim, now: number, dt: number): void {
  if (a.swing && now - a.swing.start >= a.swing.dur) {
    a.plant[a.swing.foot] = a.swing.to;
    a.swing = null;
  }
  a.bob = Math.max(0, a.bob - dt * 4);
  if (a.face && now > a.face.until) a.face = null;
}

/** Ground x and lift (m) of a foot right now. */
export function footAt(a: RacerAnim, foot: Foot, now: number): [number, number] {
  const s = a.swing;
  if (s && s.foot === foot) {
    const t = Math.min(1, Math.max(0, (now - s.start) / s.dur));
    const e = t * t * (3 - 2 * t);
    return [s.from + (s.to - s.from) * e, Math.sin(Math.PI * t) * 0.22];
  }
  return [a.plant[foot], 0];
}

export interface RacerPose {
  side: Side;
  x: number;
  /** Bambu lean −1 … 1 (beyond = falling). */
  tilt: number;
  phase: 'walking' | 'fallen' | 'climbing' | 'stumbling' | 'finished';
  /** 0 … 1 through the current penalty phase. */
  progress: number;
  finished: boolean;
  /** After the finish: 'won' (crossed first: cheer), 'lost' (disappointed), else 'racing'. */
  outcome: 'racing' | 'won' | 'lost';
}

/** The whole-figure rotation and drop (m) of the old racers (falls, climbs, stumbles, the sway): unchanged. */
export function bodyMotion(pose: RacerPose, anim: RacerAnim, variant: Variant): { rot: number; drop: number } {
  const rest = variant === 'bambu' ? 0.95 : 0.12;
  if (variant === 'bambu') {
    if (pose.phase === 'fallen') {
      const e = Math.min(1, pose.progress * 1.4);
      return { rot: (pose.tilt >= 0 ? 1 : -1) * e * 1.25, drop: e * rest * 0.8 };
    }
    if (pose.phase === 'climbing') {
      const e = 1 - pose.progress;
      return {
        rot: (pose.tilt >= 0 ? 1 : -1) * e * 1.25 * Math.max(0, 1 - pose.progress * 1.6),
        drop: rest * (pose.progress < 0.5 ? 0.8 : 0.8 * (1 - (pose.progress - 0.5) * 2)),
      };
    }
    return { rot: Math.max(-1.2, Math.min(1.2, pose.tilt)) * 0.2, drop: 0 };
  }
  if (pose.phase === 'stumbling') return { rot: Math.sin(Math.PI * Math.min(1, pose.progress * 1.5)) * 0.35, drop: 0 };
  return { rot: anim.bob * 0.03, drop: 0 };
}

export function expressionOf(pose: RacerPose, anim: RacerAnim, now: number): Expression {
  if (pose.outcome === 'won') return 'happy';
  if (pose.outcome === 'lost') return 'tired';
  if (pose.phase === 'fallen' || pose.phase === 'stumbling') return 'surprised';
  if (pose.phase === 'climbing') return 'tired';
  if (anim.face && now <= anim.face.until) return anim.face.expression;
  return 'neutral';
}

// ---- drawing ------------------------------------------------------------------------------------------------------

type Ctx = CanvasRenderingContext2D;

const POLE = { light: '#C9D36A', dark: '#9FAA4C', node: '#7E8A35', rest: '#7A5A2A' } as const;
const SHELL = { outer: '#6E4826', back: '#5A3A1E', rim: '#3E2612', inner: '#8C5E34' } as const;
const STRING = 'rgba(244,234,206,0.95)';

/** Screen (relative to the ground point, before the body rotation) → model units of the mirrored figure. */
function toModel(sx: number, sy: number, unitPx: number, soleY: number): [number, number] {
  return [-sx / unitPx, (sy - soleY) / unitPx];
}

function bar(ctx: Ctx, ax: number, ay: number, bx: number, by: number, w: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const l = Math.hypot(dx, dy) || 1;
  const nx = (-dy / l) * (w / 2);
  const ny = (dx / l) * (w / 2);
  ctx.beginPath();
  ctx.moveTo(ax + nx, ay + ny);
  ctx.lineTo(bx + nx, by + ny);
  ctx.lineTo(bx - nx, by - ny);
  ctx.lineTo(ax - nx, ay - ny);
  ctx.closePath();
  ctx.fill();
}

/** The lane marker: an oval on the ground under the racer, in the side's colour with its pattern. */
function drawLaneMarker(ctx: Ctx, side: Side, bx: number, by: number, k: number, pattern: CanvasPattern | null) {
  ctx.fillStyle = LANE_MARKERS[side].colour;
  ctx.beginPath();
  ctx.ellipse(bx, by + k * 0.02, k * 0.5, k * 0.085, 0, 0, Math.PI * 2);
  ctx.fill();
  if (pattern) {
    ctx.fillStyle = pattern;
    ctx.fill();
  }
}

const markerPatterns = new WeakMap<Ctx, Map<string, CanvasPattern | null>>();

function markerPattern(ctx: Ctx, side: Side, k: number): CanvasPattern | null {
  const m = LANE_MARKERS[side];
  const cell = Math.max(4, Math.round(k * 0.07));
  const key = `${side}|${cell}`;
  let map = markerPatterns.get(ctx);
  if (!map) {
    map = new Map();
    markerPatterns.set(ctx, map);
  }
  if (map.has(key)) return map.get(key)!;
  let p: CanvasPattern | null = null;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = cell * 2;
    c.height = cell * 2;
    const g = c.getContext('2d');
    if (g) {
      g.fillStyle = m.ink;
      if (m.pattern === 'dots') {
        for (const [x, y] of [[cell * 0.5, cell * 0.5], [cell * 1.5, cell * 1.5]]) {
          g.beginPath();
          g.arc(x, y, Math.max(1, cell * 0.22), 0, Math.PI * 2);
          g.fill();
        }
      } else {
        const h = Math.max(1.5, cell * 0.36);
        g.fillRect(cell * 0.5 - h / 2, 0, h, cell * 2);
        g.fillRect(cell * 1.5 - h / 2, 0, h, cell * 2);
      }
      p = ctx.createPattern(c, 'repeat');
    }
  }
  map.set(key, p);
  return p;
}

export interface DrawRacerInput {
  /** Screen position of the racer's ground point and the lane's pixels per metre. */
  bx: number;
  by: number;
  k: number;
  pose: RacerPose;
  anim: RacerAnim;
  /** Simulation seconds (foot swings) and real seconds (cheer bounce). */
  now: number;
  real: number;
  variant: Variant;
  track: Track;
  look: RacerLook;
}

/**
 * Draws one racer (lane marker, shadow, props, the character). The figure faces right (mirrored), walks with the
 * foot animation, holds the stilts or the strings.
 */
export function drawFlatRacer(ctx: Ctx, d: DrawRacerInput): void {
  const { bx, by, k, pose, anim, now, variant, track, look } = d;
  const bambu = variant === 'bambu';
  const rest = bambu ? 0.95 : 0.12;
  const unitPx = k * UNIT_M;

  drawLaneMarker(ctx, pose.side, bx, by, k, markerPattern(ctx, pose.side, k));
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(bx, by, k * 0.34, k * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();

  const { rot, drop } = bodyMotion(pose, anim, variant);
  const soleY = -(rest - drop) * k;
  const finished = pose.outcome !== 'racing';

  // Foot positions relative to the body (screen px; +x = ahead), lifts included.
  const feet = {} as Record<Foot, { x: number; y: number; lift: number }>;
  for (const foot of ['L', 'R'] as const) {
    let [fx, lift] = footAt(anim, foot, now);
    if (finished) {
      fx = pose.x + (foot === 'L' ? -0.1 : 0.1);
      lift = 0;
    }
    if (!bambu && anim.slip && anim.slip.foot === foot && pose.phase === 'stumbling') lift = Math.max(lift, 0.1 * Math.sin(Math.PI * Math.min(1, pose.progress * 1.4)));
    const groundDiff = heightAt(track, fx) - heightAt(track, pose.x);
    // In the picture the feet stay close under the body (the figure faces the viewer): a third of the stride.
    feet[foot] = { x: (fx - pose.x) * k * 0.45, y: -(lift + groundDiff) * k, lift };
  }

  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(rot);

  // The figure's pose: whole-figure lean, feet by IK, hands by IK (props) or the result pose.
  const exp = expressionOf(pose, anim, now);
  let fp: FlatPose;
  if (pose.outcome === 'won') fp = cheerPose(d.real);
  else if (pose.outcome === 'lost') fp = disappointedPose(d.real);
  // The torso stays still while racing (the renderer keeps the head and torso as cached bitmaps then); the lean of a
  // step is the whole-figure rotation (bodyMotion).
  else fp = { angles: {} };
  fp.expression = exp;
  fp.blink = exp === 'happy' ? 0 : look.frame;
  const back: Foot = anim.swing ? otherFoot(anim.swing.foot) : 'L';

  // Props geometry (screen px relative to the ground point, rotated frame).
  const poles = {} as Record<Foot, { gx: number; gy: number; tx: number; ty: number; rx: number; ry: number; hx: number; hy: number }>;
  const shells = {} as Record<Foot, { x: number; y: number; slide: number }>;
  for (const foot of ['L', 'R'] as const) {
    const f = feet[foot];
    if (bambu) {
      // The pole stands on the foot's ground point and leans a little towards the body; the foot rest is `rest` up.
      const gx = f.x * 1.1 + (foot === 'L' ? -0.05 : 0.05) * k;
      const gy = f.y;
      const tx = f.x * 0.5 + (foot === 'L' ? -0.11 : 0.11) * k;
      const ty = soleY - 0.95 * k;
      const t = Math.min(0.95, (rest * k) / Math.max(1, Math.hypot(tx - gx, ty - gy)));
      const rx = gx + (tx - gx) * t;
      const ry = gy + (ty - gy) * t;
      const th = Math.min(0.98, ((rest + 0.74) * k) / Math.max(1, Math.hypot(tx - gx, ty - gy)));
      poles[foot] = { gx, gy, tx, ty, rx, ry, hx: gx + (tx - gx) * th, hy: gy + (ty - gy) * th };
      // Feet on the foot rests.
      const [mx, my] = toModel(rx, ry - f.lift * k * 0.2, unitPx, soleY);
      reachLeg(fp, foot, [mx, my - 7], -1);
    } else {
      const slide = anim.slip && anim.slip.foot === foot && pose.phase === 'stumbling' ? Math.min(1, pose.progress * 2) * 0.3 * k : 0;
      shells[foot] = { x: f.x + slide, y: f.y + f.lift * k, slide };
      // The foot on its shell (lifted with it while stepping; off it while it slides away).
      const [mx, my] = toModel(f.x + (foot === 'L' ? -0.02 : 0.02) * k, f.y - rest * k, unitPx, soleY);
      reachLeg(fp, foot, [mx, my - 7 - (slide ? 3 : 0)], -1);
    }
  }
  if (!finished) {
    for (const foot of ['L', 'R'] as const) {
      if (bambu) {
        const p = poles[foot];
        reachArm(fp, foot, toModel(p.hx, p.hy, unitPx, soleY));
      } else {
        // Hands hold the strings up at the hips, rising with their foot.
        const f = feet[foot];
        reachArm(fp, foot, toModel(f.x * 0.6 + (foot === 'L' ? -0.13 : 0.13) * k, soleY - (0.5 + f.lift * 0.8) * k, unitPx, soleY));
      }
    }
  } else if (pose.outcome === 'won' && bambu) {
    // One hand keeps its stilt, the other waves.
    const p = poles.L;
    reachArm(fp, 'L', toModel(p.hx, p.hy, unitPx, soleY));
  } else if (bambu) {
    for (const foot of ['L', 'R'] as const) reachArm(fp, foot, toModel(poles[foot].hx, poles[foot].hy, unitPx, soleY));
  }
  if (bambu) {
    for (const foot of [back, otherFoot(back)] as const) {
      const p = poles[foot];
      ctx.fillStyle = foot === back ? POLE.dark : POLE.light;
      bar(ctx, p.gx, p.gy, p.tx, p.ty, Math.max(3, k * 0.065));
      ctx.fillStyle = POLE.node;
      for (let n = 1; n < 6; n += 1) {
        const t = n / 6;
        bar(ctx, p.gx + (p.tx - p.gx) * t - k * 0.035, p.gy + (p.ty - p.gy) * t, p.gx + (p.tx - p.gx) * t + k * 0.035, p.gy + (p.ty - p.gy) * t, Math.max(1, k * 0.012));
      }
      ctx.fillStyle = POLE.rest;
      ctx.fillRect(p.rx - k * 0.03, p.ry - k * 0.01, k * 0.14, k * 0.035);
    }
  } else {
    for (const foot of [back, otherFoot(back)] as const) {
      const s = shells[foot];
      ctx.fillStyle = foot === back ? SHELL.back : SHELL.outer;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y - k * 0.005, k * 0.13, k * 0.12, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = SHELL.rim;
      ctx.fillRect(s.x - k * 0.135, s.y - k * 0.012, k * 0.27, k * 0.014);
      ctx.fillStyle = SHELL.inner;
      ctx.beginPath();
      ctx.ellipse(s.x - k * 0.035, s.y - k * 0.075, k * 0.035, k * 0.022, -0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const mats = drawFlatCharacter(ctx, look.character, fp, { x: 0, y: soleY, scale: unitPx, flip: true }, look.cache);

  if (!bambu && pose.outcome !== 'won') {
    // Strings from the hands to the shells (taut while racing, slack after the finish).
    ctx.strokeStyle = STRING;
    ctx.lineWidth = Math.max(1, k * 0.012);
    ctx.beginPath();
    for (const foot of ['L', 'R'] as const) {
      const m = mats[foot === 'L' ? 'handL' : 'handR'];
      const hx = -(m[0] * (foot === 'L' ? 11.5 : -11.5) + m[2] * -36 + m[4]) * unitPx;
      const hy = (m[1] * (foot === 'L' ? 11.5 : -11.5) + m[3] * -36 + m[5]) * unitPx + soleY;
      const s = shells[foot];
      ctx.moveTo(hx, hy);
      if (finished) ctx.quadraticCurveTo((hx + s.x) / 2, s.y, s.x, s.y - k * 0.11);
      else ctx.lineTo(s.x, s.y - k * 0.11);
    }
    ctx.stroke();
  }
  ctx.restore();
}
