/**
 * The characters of Galasin (Phase 40): the Phase 38 flat 2D characters (lib/character/flat), no new textures.
 *
 * - Player: the user's choice (`useCharacterChoice()`, default character when none is saved) in the selected province's
 *   costume, default headwear; a red dotted ring under the feet and the "Kamu" tag (never colour alone).
 * - Guards: characters of the same province, genders alternating and skin tones spread over the five official tones,
 *   the "alt" headwear (the other team); an arms-out guarding pose and a side-step walk cycle.
 * - Teammates: two characters at the home line who cheer on "Pulang!".
 *
 * Drawing: a SPRITE BANK per figure: one `FlatCanvasCache` (bitmap mode) per quantised pose (the side-step cycle has
 * `WALK_FRAMES` frames). A cache that always sees the same pose keeps it as ONE cached image, so walking guards cost one
 * drawImage each (the Egrang lesson: software rasterisation is the limit). The player's hop (a few frames) and the
 * teammates' cheer are drawn from their bitmaps' runs.
 */
import { createBlink, stepBlink, type BlinkState, type FaceFrame } from '@/lib/character/blink';
import { buildFlatCharacter, cheerPose, createFlatCanvasCache, reachLeg, refreshFlatCharacter, standPose, type Expression, type FlatCanvasCache, type FlatCharacter, type FlatPose } from '@/lib/character/flat/canvas';
import { drawFlatCharacter } from '@/lib/character/flat/render-canvas';
import type { CharacterChoice, Gender, SkinToneId } from '@/lib/character/types';

export const WALK_FRAMES = 6;
/** Teammates cheer this long after "Pulang!" (s), posed in frames of CHEER_FRAME s. */
export const CHEER_SECONDS = 1.6;
export const CHEER_FRAME = 0.08;

export interface Figure {
  ch: FlatCharacter;
  bank: Map<string, FlatCanvasCache>;
  blink: BlinkState;
  frame: FaceFrame;
}

export function otherGender(g: Gender): Gender {
  return g === 'laki-laki' ? 'perempuan' : 'laki-laki';
}

function figure(province: string, gender: Gender, skinTone: SkinToneId, tint: 'default' | 'alt', seed: number): Figure {
  return { ch: buildFlatCharacter({ province, gender, skinTone, headwearTint: tint }), bank: new Map(), blink: createBlink(seed), frame: 0 };
}

export interface Cast {
  player: Figure;
  /** By guard id (engine: line − 1, pairs' partners lines + line − 1). */
  guards: Figure[];
  team: [Figure, Figure];
}

/** Guard i: genders alternate (starting with the player's other gender), tones walk the palette in steps of 2. */
export function guardLook(i: number, choice: CharacterChoice): { gender: Gender; skinTone: SkinToneId } {
  const gender = i % 2 === 0 ? otherGender(choice.gender) : choice.gender;
  const skinTone = ((((choice.skinTone - 1 + 2 + i * 2) % 5) + 5) % 5 + 1) as SkinToneId;
  return { gender, skinTone };
}

export function createCast(province: string, choice: CharacterChoice, guardCount: number): Cast {
  const guards = Array.from({ length: guardCount }, (_, i) => {
    const g = guardLook(i, choice);
    return figure(province, g.gender, g.skinTone, 'alt', 101 + i * 7);
  });
  const t1 = ((choice.skinTone % 5) + 1) as SkinToneId;
  const t2 = (((choice.skinTone + 2) % 5) + 1) as SkinToneId;
  return {
    player: figure(province, choice.gender, choice.skinTone, 'default', 11),
    guards,
    team: [figure(province, otherGender(choice.gender), t1, 'default', 23), figure(province, choice.gender, t2, 'default', 37)],
  };
}

/**
 * Blinking for everyone (real seconds, also while paused). Phase 41: a figure built before the province's costume
 * arrived is rebuilt once it is there (its sprite bank emptied).
 */
export function stepCast(cast: Cast, dt: number): void {
  for (const f of [cast.player, ...cast.guards, ...cast.team]) {
    f.frame = stepBlink(f.blink, dt);
    const ch = refreshFlatCharacter(f.ch);
    if (ch !== f.ch) {
      f.ch = ch;
      f.bank.clear();
    }
  }
}

// ---- poses -----------------------------------------------------------------------------------------------------------

/** Arms held out to the sides, hands open: "you shall not pass". */
function guardArms(pose: FlatPose, lift = 0): FlatPose {
  pose.angles = { ...(pose.angles ?? {}), upperArmL: -1.5 - lift, lowerArmL: -0.45, handL: -0.25, upperArmR: 1.5 + lift, lowerArmR: 0.45, handR: 0.25 };
  return pose;
}

/**
 * A guard's side-step: frame f of `WALK_FRAMES` (the feet open and close; the trailing foot lifts a little), the knees a
 * little bent, the body low. `stamp` = the early-reverse telegraph: one knee up, then the foot slammed down.
 */
export function guardPose(frame: number, dir: number, stamp: number, expression: Expression, blink: FaceFrame): FlatPose {
  const pose: FlatPose = { y: 1.5, angles: { torso: 0.02 * dir }, expression, blink };
  guardArms(pose);
  if (stamp > 0) {
    // stamp: 0 … 1 (the share of the telegraph left); the lifting leg is the one on the side it walked to
    const up = stamp > 0.5 ? Math.sin(((1 - stamp) / 0.5) * (Math.PI / 2)) : stamp / 0.5;
    const side = dir > 0 ? 'L' : 'R';
    const other = side === 'L' ? 'R' : 'L';
    reachLeg(pose, side, [side === 'L' ? 8 : -8, -7 - up * 9], -1);
    reachLeg(pose, other, [other === 'L' ? 8 : -8, -7], -1);
    pose.expression = 'surprised';
    return pose;
  }
  const p = ((frame % WALK_FRAMES) + WALK_FRAMES) % WALK_FRAMES / WALK_FRAMES;
  const open = 0.5 - 0.5 * Math.cos(p * 2 * Math.PI);
  // the leading foot (towards dir) reaches out while the feet open; the trailing one follows (lifted) while they close
  const lead = dir > 0 ? 'L' : 'R';
  const trail = lead === 'L' ? 'R' : 'L';
  const sx = (s: 'L' | 'R') => (s === 'L' ? 1 : -1);
  const half = 6 + open * 4;
  const liftTrail = p >= 0.5 ? Math.sin((p - 0.5) * 2 * Math.PI) * 3.5 : 0;
  const liftLead = p < 0.5 ? Math.sin(p * 2 * Math.PI) * 2.5 : 0;
  reachLeg(pose, lead, [sx(lead) * half, -7 - liftLead], -1);
  reachLeg(pose, trail, [sx(trail) * half, -7 - liftTrail], -1);
  return pose;
}

/** Standing still in guard (a turn, a feint pause). */
export function guardStill(expression: Expression, blink: FaceFrame): FlatPose {
  const pose: FlatPose = { y: 1.5, angles: {}, expression, blink };
  guardArms(pose, 0.05);
  reachLeg(pose, 'L', [9, -7], -1);
  reachLeg(pose, 'R', [-9, -7], -1);
  return pose;
}

/** The player: ready (weight forward, fists by the hips). */
export function playerReady(expression: Expression, blink: FaceFrame): FlatPose {
  const pose = standPose(expression, blink);
  pose.angles = { ...(pose.angles ?? {}), upperArmL: -0.35, lowerArmL: -0.5, upperArmR: 0.35, lowerArmR: 0.5 };
  return pose;
}

/** The player mid-hop: `t` 0 … 1 of the hop; knees tucked and arms up a little at the top. */
export function playerHop(t: number, blink: FaceFrame): FlatPose {
  const arc = Math.sin(Math.PI * t);
  const pose: FlatPose = { y: -arc * 14, angles: { upperArmL: -0.6 - arc * 0.7, lowerArmL: -0.4, upperArmR: 0.6 + arc * 0.7, lowerArmR: 0.4 }, expression: 'happy', blink };
  reachLeg(pose, 'L', [6, -7 - arc * 7], -1);
  reachLeg(pose, 'R', [-6, -7 - arc * 7], -1);
  return pose;
}

/** Touched: surprised, tipping over. */
export function playerOut(t: number, blink: FaceFrame): FlatPose {
  const k = Math.min(1, t / 0.35);
  return { rot: 0.55 * k, y: 0, angles: { upperArmL: -1.9 * k, lowerArmL: -0.4, upperArmR: 1.9 * k, lowerArmR: 0.4, head: 0.1 * k }, expression: k < 1 ? 'surprised' : 'tired', blink };
}

/** Teammates: waiting at the home line, or cheering (`t` seconds into the cheer, quantised). */
export function teamPose(cheer: number | null, blink: FaceFrame): { pose: FlatPose; key: string } {
  if (cheer === null) return { pose: standPose('neutral', blink), key: `stand${blink}` };
  // 80 ms frames: a cheer (CHEER_SECONDS) has a few dozen poses, each cached once and reused every lap
  const f = Math.min(Math.floor(CHEER_SECONDS / CHEER_FRAME), Math.floor(cheer / CHEER_FRAME));
  return { pose: cheerPose(f * CHEER_FRAME, blink), key: `cheer${f}:${blink}` };
}

// ---- drawing ---------------------------------------------------------------------------------------------------------

/** Draws a figure in pose `pose`, cached under `key` (one bitmap cache per key). */
export function drawFigure(ctx: CanvasRenderingContext2D, f: Figure, pose: FlatPose, key: string, x: number, y: number, scale: number, rot = 0): void {
  let cache = f.bank.get(key);
  if (!cache) {
    cache = createFlatCanvasCache({ bitmap: true });
    f.bank.set(key, cache);
  }
  drawFlatCharacter(ctx, f.ch, pose, { x, y, scale, rot }, cache);
}

/** Forget every cached bitmap (resize, theme): the next frames rebuild them at the new size. */
export function clearBanks(cast: Cast): void {
  for (const f of [cast.player, ...cast.guards, ...cast.team]) f.bank.clear();
}
