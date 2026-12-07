/**
 * The characters of Engklek (Phase 41): the Phase 38 flat 2D characters (lib/character/flat), no textures.
 *
 * - Player: the user's choice (`useCharacterChoice()`, the default character when none is saved) in the province's
 *   costume; a red dotted ring under the feet (the same mark as Galasin's player).
 * - Friends: two or three characters of the same province at the side of the court (other genders and skin tones),
 *   watching: idle, cheering when a box is cleared, gasping (hands to the cheeks) at a Meleset.
 *
 * Poses (lib/character/flat/poses.ts, Phase 41, on the existing IK): one foot with the knee up and arms out (the wobble
 * sways them), the two-foot landing with a knee bend, the hop, the turn at the top, the bend to pick the gacuk up, the
 * throw's wind-up and release, the foot coming down (lost balance), the friends' cheer and gasp.
 *
 * Drawing: a SPRITE BANK per figure (one bitmap `FlatCanvasCache` per quantised pose), so a figure costs one drawImage
 * per frame (the Galasin lesson). Costumes load on demand (Phase 41): a figure built before its costume arrived is
 * rebuilt once it is there (`refreshCast`).
 */
import { createBlink, stepBlink, type BlinkState, type FaceFrame } from '@/lib/character/blink';
import {
  buildFlatCharacter,
  cheerPose,
  createFlatCanvasCache,
  disappointedPose,
  refreshFlatCharacter,
  standPose,
  type FlatCanvasCache,
  type FlatCharacter,
  type FlatPose,
} from '@/lib/character/flat/canvas';
import { bendPose, footDownPose, gaspPose, hopPose, landPose, oneFootPose, throwPose } from '@/lib/character/flat/hop-poses';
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
  friends: Figure[];
}

export function otherGender(g: Gender): Gender {
  return g === 'laki-laki' ? 'perempuan' : 'laki-laki';
}

function figure(province: string, gender: Gender, skinTone: SkinToneId, seed: number): Figure {
  return { ch: buildFlatCharacter({ province, gender, skinTone }), bank: new Map(), blink: createBlink(seed), frame: 0 };
}

/** Friend i: genders alternate (starting with the player's other gender), skin tones spread over the five. */
export function friendLook(i: number, choice: CharacterChoice): { gender: Gender; skinTone: SkinToneId } {
  const gender = i % 2 === 0 ? otherGender(choice.gender) : choice.gender;
  const skinTone = (((choice.skinTone - 1 + 1 + i * 2) % 5) + 1) as SkinToneId;
  return { gender, skinTone };
}

export function createCast(province: string, choice: CharacterChoice, friends: number): Cast {
  return {
    player: figure(province, choice.gender, choice.skinTone, 11),
    friends: Array.from({ length: friends }, (_, i) => {
      const l = friendLook(i, choice);
      return figure(province, l.gender, l.skinTone, 23 + i * 13);
    }),
  };
}

/** Blinking for everyone (real seconds, also while paused). */
export function stepCast(cast: Cast, dt: number): void {
  for (const f of [cast.player, ...cast.friends]) f.frame = stepBlink(f.blink, dt);
}

/** Rebuilds the figures whose costume arrived since they were built (a boolean check per figure). */
export function refreshCast(cast: Cast): boolean {
  let changed = false;
  for (const f of [cast.player, ...cast.friends]) {
    const ch = refreshFlatCharacter(f.ch);
    if (ch !== f.ch) {
      f.ch = ch;
      f.bank.clear();
      changed = true;
    }
  }
  return changed;
}

/** Forget every cached bitmap (resize, theme): the next frames rebuild them at the new size. */
export function clearBanks(cast: Cast): void {
  for (const f of [cast.player, ...cast.friends]) f.bank.clear();
}

/** Draws a figure in `pose`, cached under `key` (one bitmap cache per key). */
export function drawFigure(ctx: CanvasRenderingContext2D, f: Figure, pose: FlatPose, key: string, x: number, y: number, scale: number, flip = false): void {
  let cache = f.bank.get(key);
  if (!cache) {
    cache = createFlatCanvasCache({ bitmap: true });
    f.bank.set(key, cache);
  }
  drawFlatCharacter(ctx, f.ch, pose, { x: Math.round(x), y: Math.round(y), scale, flip }, cache);
}

// ---- what the player is doing -----------------------------------------------------------------------------------------

/** The player's pose, described by the live layer; quantised so the sprite bank stays small. */
export type PlayerAct =
  | { kind: 'idle' }
  | { kind: 'aim'; power: number }
  | { kind: 'release'; t: number }
  | { kind: 'oneFoot'; wobble: number; t: number }
  | { kind: 'land'; k: number }
  | { kind: 'hop'; u: number; feet: 1 | 2 }
  | { kind: 'turn'; u: number }
  | { kind: 'bend'; k: number; oneFoot: boolean }
  | { kind: 'footDown'; t: number }
  | { kind: 'miss'; t: number }
  | { kind: 'cheer'; t: number }
  | { kind: 'sad'; t: number };

const q = (v: number, steps: number) => Math.round(Math.max(0, Math.min(1, v)) * steps) / steps;

/** A pose and its cache key for an act (quantised; the blink frame is part of the key). */
export function playerPose(act: PlayerAct, blink: FaceFrame): { pose: FlatPose; key: string; flip: boolean } {
  switch (act.kind) {
    case 'idle':
      return { pose: standPose('neutral', blink), key: `idle:${blink}`, flip: false };
    case 'aim': {
      const p = q(act.power, 8);
      return { pose: throwPose(p, blink), key: `aim${p}:${blink}`, flip: false };
    }
    case 'release': {
      const p = q(act.t / 0.3, 6);
      return { pose: throwPose(1 + p, blink), key: `rel${p}:${blink}`, flip: false };
    }
    case 'oneFoot': {
      const w = q(act.wobble, 6);
      // the sway cycles (oneFootPose: sin(t · (5 + 7w))); 10 frames a cycle
      const cycle = (Math.PI * 2) / (5 + 7 * w);
      const f = Math.floor((act.t / cycle) * 10) % 10;
      return { pose: oneFootPose('L', w, (f / 10) * cycle, 'neutral', blink), key: `one${w}:${f}:${blink}`, flip: false };
    }
    case 'land': {
      const k = q(act.k, 4);
      return { pose: landPose(k, 'neutral', blink), key: `land${k}:${blink}`, flip: false };
    }
    case 'hop': {
      const u = q(act.u, 8);
      return { pose: hopPose(u, act.feet, 'L', blink), key: `hop${act.feet}:${u}:${blink}`, flip: false };
    }
    case 'turn': {
      const u = q(act.u, 6);
      // a quick turn: arms out, the figure mirrored halfway (it faces the other way going down)
      const pose = landPose(0.3, 'happy', blink);
      pose.angles = { ...pose.angles, upperArmL: -1.4, upperArmR: 1.4 };
      return { pose, key: `turn${u > 0.5 ? 1 : 0}:${blink}`, flip: u > 0.5 };
    }
    case 'bend': {
      const k = q(act.k, 6);
      return { pose: bendPose(k, 'R', act.oneFoot ? 'L' : null, blink), key: `bend${act.oneFoot ? 1 : 2}:${k}:${blink}`, flip: false };
    }
    case 'footDown': {
      const t = Math.min(6, Math.floor(act.t / 0.07));
      return { pose: footDownPose(t * 0.07, blink), key: `down${t}:${blink}`, flip: false };
    }
    case 'miss': {
      const pose = standPose('surprised', blink);
      pose.angles = { ...pose.angles, upperArmL: -0.9, lowerArmL: -1.2, upperArmR: 0.9, lowerArmR: 1.2 };
      return { pose, key: `miss:${blink}`, flip: false };
    }
    case 'cheer': {
      const f = Math.min(20, Math.floor(act.t / 0.08));
      return { pose: cheerPose(f * 0.08, blink), key: `cheer${f}:${blink}`, flip: false };
    }
    case 'sad':
      return { pose: disappointedPose(0, blink), key: `sad:${blink}`, flip: false };
  }
}

/** A friend's pose: cheering after a clear, gasping after a miss, else watching (a small idle sway). */
export function friendPose(state: 'idle' | 'cheer' | 'gasp', t: number, blink: FaceFrame, i: number): { pose: FlatPose; key: string } {
  if (state === 'cheer') {
    const f = Math.min(20, Math.floor(t / 0.08));
    return { pose: cheerPose(f * 0.08 + i * 0.2, blink), key: `cheer${f}:${blink}` };
  }
  if (state === 'gasp') {
    const f = Math.min(12, Math.floor(t / 0.1));
    return { pose: gaspPose(f * 0.1, blink), key: `gasp${f}:${blink}` };
  }
  const pose = standPose('neutral', blink);
  // watching: hands behind the back on even friends, relaxed on odd ones
  if (i % 2 === 0) pose.behind = { L: true, R: true };
  return { pose, key: `idle${i % 2}:${blink}` };
}
