/**
 * The characters of Lagu Daerah (Phase 42): the Phase 38 flat 2D characters (lib/character/flat), no textures.
 *
 * - The player: the user's choice (`useCharacterChoice()`) in the province's costume, standing in the pendopo, singing
 *   and playing: a small sway and head nod on the beat, a mallet stroke with the hand on the lane's side on every hit,
 *   surprised for a moment after a miss, happy on a long combo; a cheer at the end of a finished song, disappointed
 *   when the meter ran out.
 * - The audience: four characters of the same province in front of the pendopo, clapping on the beat (hands meet on
 *   every beat), cheering at the end.
 *
 * Drawing: one sprite bank per figure (one cached bitmap per quantised pose, the Galasin / Engklek pattern), costumes
 * loaded on demand and rebuilt when they arrive (`refreshCast`).
 */
import { createBlink, stepBlink, type BlinkState, type FaceFrame } from '@/lib/character/blink';
import {
  buildFlatCharacter,
  cheerPose,
  createFlatCanvasCache,
  disappointedPose,
  reachArm,
  refreshFlatCharacter,
  standPose,
  type FlatCanvasCache,
  type FlatCharacter,
  type FlatPose,
} from '@/lib/character/flat/canvas';
import { drawFlatCharacter } from '@/lib/character/flat/render-canvas';
import type { CharacterChoice, Gender, SkinToneId } from '@/lib/character/types';

export interface Figure {
  ch: FlatCharacter;
  bank: Map<string, FlatCanvasCache>;
  blink: BlinkState;
  frame: FaceFrame;
}

export interface Cast {
  player: Figure;
  audience: Figure[];
}

const otherGender = (g: Gender): Gender => (g === 'laki-laki' ? 'perempuan' : 'laki-laki');

function figure(province: string, gender: Gender, skinTone: SkinToneId, seed: number): Figure {
  return { ch: buildFlatCharacter({ province, gender, skinTone }), bank: new Map(), blink: createBlink(seed), frame: 0 };
}

/** Audience member i: genders alternate, skin tones spread over the five. */
export function audienceLook(i: number, choice: CharacterChoice): { gender: Gender; skinTone: SkinToneId } {
  return { gender: i % 2 === 0 ? otherGender(choice.gender) : choice.gender, skinTone: (((choice.skinTone + i * 2) % 5) + 1) as SkinToneId };
}

export function createCast(province: string, choice: CharacterChoice, audience = 4): Cast {
  return {
    player: figure(province, choice.gender, choice.skinTone, 11),
    audience: Array.from({ length: audience }, (_, i) => {
      const l = audienceLook(i, choice);
      return figure(province, l.gender, l.skinTone, 29 + i * 17);
    }),
  };
}

export function stepCast(cast: Cast, dt: number): void {
  for (const f of [cast.player, ...cast.audience]) f.frame = stepBlink(f.blink, dt);
}

export function refreshCast(cast: Cast): boolean {
  let changed = false;
  for (const f of [cast.player, ...cast.audience]) {
    const ch = refreshFlatCharacter(f.ch);
    if (ch !== f.ch) {
      f.ch = ch;
      f.bank.clear();
      changed = true;
    }
  }
  return changed;
}

export function clearBanks(cast: Cast): void {
  for (const f of [cast.player, ...cast.audience]) f.bank.clear();
}

export function drawFigure(ctx: CanvasRenderingContext2D, f: Figure, pose: FlatPose, key: string, x: number, y: number, scale: number, flip = false): void {
  let cache = f.bank.get(key);
  if (!cache) {
    cache = createFlatCanvasCache({ bitmap: true });
    f.bank.set(key, cache);
  }
  drawFlatCharacter(ctx, f.ch, pose, { x: Math.round(x), y: Math.round(y), scale, flip }, cache);
}

const q = (v: number, steps: number) => Math.round(Math.max(0, Math.min(1, v)) * steps) / steps;
/** The quarter of the beat (0 … 3) a phase 0 … 1 falls in. */
const quarter = (phase: number) => Math.min(3, Math.floor(Math.max(0, phase) * 4));

export type PlayerAct =
  | { kind: 'sing'; beat: number; happy: boolean }
  | { kind: 'strike'; side: 'L' | 'R'; k: number; happy: boolean }
  | { kind: 'oops'; t: number }
  | { kind: 'cheer'; t: number }
  | { kind: 'sad' };

/**
 * The player's pose. `beat` is the beat phase (0 … 1, 0 = on the beat): a nod and a small sway; `strike` a mallet
 * stroke (k 0 … 1 from the hit), the forearm on that side swinging down to the instrument and back.
 */
export function playerPose(act: PlayerAct, blink: FaceFrame): { pose: FlatPose; key: string } {
  switch (act.kind) {
    case 'sing': {
      const f = quarter(act.beat);
      const nod = [0.08, 0.04, 0, 0.04][f];
      const sway = [0, 0.03, 0, -0.03][f];
      const pose = standPose(act.happy ? 'happy' : 'neutral', blink);
      pose.rot = sway;
      pose.angles = { ...pose.angles, head: nod, upperArmL: -0.55, lowerArmL: -0.9, upperArmR: 0.55, lowerArmR: 0.9 };
      return { pose, key: `sing${f}${act.happy ? 'h' : ''}:${blink}` };
    }
    case 'strike': {
      const k = q(act.k, 4);
      const down = Math.sin(Math.min(1, k) * Math.PI);
      const pose = standPose(act.happy ? 'happy' : 'neutral', blink);
      const L = act.side === 'L';
      pose.angles = {
        ...pose.angles,
        head: 0.06,
        upperArmL: L ? -0.35 - 0.25 * down : -0.55,
        lowerArmL: L ? -1.2 + 0.9 * down : -0.9,
        upperArmR: !L ? 0.35 + 0.25 * down : 0.55,
        lowerArmR: !L ? 1.2 - 0.9 * down : 0.9,
      };
      return { pose, key: `strike${act.side}${k}${act.happy ? 'h' : ''}:${blink}` };
    }
    case 'oops': {
      const pose = standPose('surprised', blink);
      pose.angles = { ...pose.angles, upperArmL: -0.7, lowerArmL: -0.8, upperArmR: 0.7, lowerArmR: 0.8 };
      return { pose, key: `oops:${blink}` };
    }
    case 'cheer': {
      const f = Math.min(24, Math.floor(act.t / 0.08));
      return { pose: cheerPose(f * 0.08, blink), key: `cheer${f}:${blink}` };
    }
    case 'sad':
      return { pose: disappointedPose(0, blink), key: `sad:${blink}` };
  }
}

/**
 * An audience member clapping: `beat` phase 0 … 1 (0 = on the beat, the hands meet), quantised to 4 frames; or
 * cheering at the end. Reduced motion: no clapping cycle (hands together, still).
 */
export function audiencePose(state: 'clap' | 'still' | 'cheer' | 'sad', beat: number, t: number, blink: FaceFrame, i: number): { pose: FlatPose; key: string } {
  if (state === 'cheer') {
    const f = Math.min(24, Math.floor(t / 0.08));
    return { pose: cheerPose(f * 0.08 + i * 0.15, blink), key: `cheer${f}:${blink}` };
  }
  if (state === 'sad') return { pose: disappointedPose(0, blink), key: `sad:${blink}` };
  const f = state === 'still' ? 0 : quarter(beat);
  const apart = [0, 0.55, 1, 0.55][f];
  const pose = standPose('happy', blink);
  const x = 4 + 12 * apart;
  reachArm(pose, 'L', [x, -44]);
  reachArm(pose, 'R', [-x, -44]);
  return { pose, key: `clap${f}:${blink}` };
}
