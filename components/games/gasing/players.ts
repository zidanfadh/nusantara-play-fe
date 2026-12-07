/**
 * The two players of Gasing as flat 2D characters (Phase 40; the Phase 38 characters, lib/character/flat). Only the
 * look changes: rules, physics, AI and timing are untouched (the match never reads anything here).
 *
 * - Player: the user's choice (`useCharacterChoice()`; the default character when none is saved) in the costume of
 *   the gasing record's province, Kepulauan Riau (provisional, as in the villages). Computer: a character from ANOTHER
 *   province, chosen per match from the match seed (gender and skin tone seeded too), with the "alt" headwear.
 * - Where: beside the ring on wide screens; next to its own top in hand on portrait phones (player bottom right,
 *   computer top left), sized to fit the canvas (`playerSpots`, pure).
 * - Poses: idle with a slow sway (a small side shift, so the cached bitmap is reused), the wind-up while the
 *   throw is being aimed / charged (arm back, by the winding), the throw (the arm swings through, quantised frames,
 *   started by the engine's `throw` event: synced to the launch), a small reaction to the round, and at the end a
 *   cheer for the winner and disappointment for the loser. Blinking throughout.
 * - Tags "Kamu" / "Komputer" above the heads, placed with Egrang's `placeTag` so they never cover the banner, the
 *   flash or a result card.
 */
import { createBlink, stepBlink, type BlinkState, type FaceFrame } from '@/lib/character/blink';
import { buildFlatCharacter, loadFlatCostumes, refreshFlatCharacter, cheerPose, createFlatCanvasCache, disappointedPose, standPose, type Expression, type FlatCanvasCache, type FlatCharacter, type FlatPose } from '@/lib/character/flat/canvas';
import { drawFlatCharacter } from '@/lib/character/flat/render-canvas';
import type { CharacterChoice, Gender, SkinToneId } from '@/lib/character/types';
import { createRng } from '@/lib/games/gasing/random';
import type { Side } from '@/lib/games/gasing/types';
import { placeTag, type TagRect } from '../egrang/tag-place';
import { HELD_DISTANCE, SQUASH, type View } from './render';

/**
 * The player's default costume: the province of the archive record "Gasing" (Kepulauan Riau). Phase 41: opened from a
 * village (`provinsi=` / `from=jelajah-<slug>`), the player wears that village's costume instead.
 */
export const PLAYER_PROVINCE = 'kepulauan-riau';

/** The provinces with a flat costume (the enterable villages; games may not import lib/character/provinces). */
export const COSTUME_PROVINCES = ['aceh', 'sumatera-selatan', 'kepulauan-riau', 'jawa-tengah', 'sulawesi-selatan'] as const;

export interface PlayerLook {
  ch: FlatCharacter;
  province: string;
  bank: Map<string, FlatCanvasCache>;
  blink: BlinkState;
  frame: FaceFrame;
}

function look(province: string, gender: Gender, skinTone: SkinToneId, tint: 'default' | 'alt', seed: number): PlayerLook {
  return { ch: buildFlatCharacter({ province, gender, skinTone, headwearTint: tint }), province, bank: new Map(), blink: createBlink(seed), frame: 0 };
}

/** The computer's province, gender and tone for a match seed: never the player's province. */
export function opponentFor(seed: number, playerProvince: string = PLAYER_PROVINCE): { province: string; gender: Gender; skinTone: SkinToneId } {
  const rng = createRng((seed ^ 0x5a17) | 0);
  const others = COSTUME_PROVINCES.filter((p) => p !== playerProvince);
  const province = others[Math.floor(rng() * others.length) % others.length];
  const gender: Gender = rng() < 0.5 ? 'laki-laki' : 'perempuan';
  const skinTone = (1 + (Math.floor(rng() * 5) % 5)) as SkinToneId;
  return { province, gender, skinTone };
}

export function createPlayers(choice: CharacterChoice, seed: number, playerProvince: string = PLAYER_PROVINCE): [PlayerLook, PlayerLook] {
  const o = opponentFor(seed, playerProvince);
  void loadFlatCostumes([playerProvince, o.province]);
  return [look(playerProvince, choice.gender, choice.skinTone, 'default', 13), look(o.province, o.gender, o.skinTone, 'alt', 31)];
}

/** Phase 41: rebuilds a player whose costume arrived after it was built (per frame; a boolean check). */
export function refreshPlayers(p: readonly PlayerLook[]): void {
  for (const l of p) {
    const ch = refreshFlatCharacter(l.ch);
    if (ch !== l.ch) {
      l.ch = ch;
      l.bank.clear();
    }
  }
}

export function stepPlayers(p: readonly PlayerLook[], dt: number): void {
  for (const l of p) l.frame = stepBlink(l.blink, dt);
}

// ---- where -----------------------------------------------------------------------------------------------------------

export interface PlayerSpot {
  /** Feet (ground point between the feet), CSS px. */
  x: number;
  y: number;
  /** Figure height (skull top to feet), CSS px. */
  height: number;
}

/** Where both characters stand for this view (index = side: 0 player, 1 computer). Pure. */
export function playerSpots(v: View): [PlayerSpot, PlayerSpot] {
  const room = v.w / 2 - v.R;
  if (room >= v.R * 0.5) {
    // wide: beside the ring, the computer a little further back
    const h = Math.min(v.R * 0.95, room * 1.7, v.h * 0.42);
    return [
      { x: v.cx + v.R + room * 0.45, y: Math.min(v.h - 6, v.cy + v.R * 0.62), height: h },
      { x: v.cx - v.R - room * 0.45, y: Math.min(v.h - 6, v.cy + v.R * 0.2), height: h * 0.88 },
    ];
  }
  // portrait: beside its own top in hand
  const heldBottom = v.cy + HELD_DISTANCE * v.R * SQUASH;
  const heldTop = v.cy - HELD_DISTANCE * v.R * SQUASH;
  const y0 = Math.min(v.h - 4, heldBottom + v.R * 0.3);
  const y1 = heldTop + v.R * 0.08;
  return [
    { x: v.cx + v.R * 0.62, y: y0, height: Math.max(30, Math.min(v.R * 0.62, y0 - (v.cy + v.R * 0.2))) },
    { x: v.cx - v.R * 0.62, y: y1, height: Math.max(26, Math.min(v.R * 0.5, y1 - 6)) },
  ];
}

// ---- poses -----------------------------------------------------------------------------------------------------------

export type PlayerAction =
  | { kind: 'idle' }
  /** Aiming or charging: `wind` 0 … 1. */
  | { kind: 'windup'; wind: number }
  /** `t` seconds since the launch. */
  | { kind: 'throw'; t: number }
  | { kind: 'react'; happy: boolean }
  /** The match is over: `t` seconds since. */
  | { kind: 'end'; won: boolean; t: number };

export const THROW_SECONDS = 0.36;

/**
 * The throwing arm is the character's right arm (on the viewer's left when facing the viewer); `side` 1 is drawn
 * mirrored so both throw towards the ring.
 */
export function playerPose(a: PlayerAction, blink: FaceFrame): { pose: FlatPose; key: string } {
  switch (a.kind) {
    case 'windup': {
      const q = Math.round(Math.min(1, Math.max(0, a.wind)) * 4) / 4;
      const pose = standPose('neutral', blink);
      // the arm goes back and up, the body leans away a little
      pose.angles = { ...pose.angles, upperArmR: 0.5 + q * 1.5, lowerArmR: 0.4 + q * 0.6, torso: -0.05 * q, head: -0.04 * q };
      pose.behind = { R: q > 0.5 };
      return { pose, key: `wind${q}:${blink}` };
    }
    case 'throw': {
      const f = Math.min(5, Math.floor((a.t / THROW_SECONDS) * 6));
      const k = f / 5;
      const pose = standPose(f < 3 ? 'surprised' : 'happy', blink);
      // swing through: from behind (2.0) to forward and down (−0.9)
      pose.angles = { ...pose.angles, upperArmR: 2.0 - k * 2.9, lowerArmR: 0.5 - k * 0.5, torso: 0.06 * Math.sin(k * Math.PI), head: 0.03 * k };
      return { pose, key: `throw${f}:${blink}` };
    }
    case 'react':
      return { pose: standPose(a.happy ? 'happy' : 'tired', blink), key: `react${a.happy ? 1 : 0}:${blink}` };
    case 'end': {
      const f = Math.floor(a.t / 0.1) % 12;
      if (a.won) return { pose: cheerPose(f * 0.1, blink), key: `cheer${f}:${blink}` };
      return { pose: disappointedPose(0, blink), key: `sad:${blink}` };
    }
    default:
      return { pose: standPose('neutral', blink), key: `idle:${blink}` };
  }
}

// ---- drawing ---------------------------------------------------------------------------------------------------------

/** Draws one character (cached per pose key) at whole-pixel positions, with the idle sway as a side shift. */
export function drawPlayer(ctx: CanvasRenderingContext2D, l: PlayerLook, side: Side, spot: PlayerSpot, a: PlayerAction, time: number, reduced: boolean): void {
  const { pose, key } = playerPose(a, l.frame);
  let cache = l.bank.get(key);
  if (!cache) {
    cache = createFlatCanvasCache({ bitmap: true });
    l.bank.set(key, cache);
  }
  // The idle sway is a small side shift in whole pixels (an axis-aligned drawImage of the cached figure; a rotated
  // one costs much more where the canvas is rasterised in software).
  const sway = a.kind === 'idle' && !reduced ? Math.round(Math.sin(time * 1.4 + side * 1.7) * spot.height * 0.025) : 0;
  // soft shadow
  ctx.fillStyle = 'rgba(30,18,6,0.22)';
  ctx.beginPath();
  ctx.ellipse(spot.x, spot.y, spot.height * 0.2, spot.height * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();
  drawFlatCharacter(ctx, l.ch, pose, { x: Math.round(spot.x) + sway, y: Math.round(spot.y), scale: spot.height / 100, flip: side === 1 }, cache);
}

/** The name tag's rectangle above a character's head, moved off `avoid` (canvas CSS px). */
export function tagRect(spot: PlayerSpot, l: PlayerLook, text: string, measure: (t: string) => number, avoid: readonly TagRect[], view: View): TagRect {
  const w = measure(text) + 14;
  const h = 20;
  // hair spikes and the cheer bounce reach a little above the skull top
  const top = spot.y - spot.height * (1.1 + l.ch.headwearTop / 100) - h - 4;
  return placeTag({ x: spot.x - w / 2, y: top, w, h }, avoid, view.w, view.h);
}

/**
 * A name tag drawn once into a small canvas (per text and pixel ratio) and then blitted at whole pixels: drawing the
 * text every frame cost measurable frame time where the canvas is rasterised in software. Same look as `drawTag`.
 */
const tagImages = new Map<string, { canvas: HTMLCanvasElement; w: number; h: number }>();

export function drawTagImage(ctx: CanvasRenderingContext2D, text: string, rect: TagRect, dpr: number): void {
  const key = `${text}|${dpr}|${Math.round(rect.w)}`;
  let img = tagImages.get(key);
  if (!img && typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    const w = Math.ceil(rect.w);
    const h = Math.ceil(rect.h);
    canvas.width = Math.ceil(w * dpr);
    canvas.height = Math.ceil(h * dpr);
    const g = canvas.getContext('2d');
    if (g) {
      g.scale(dpr, dpr);
      g.fillStyle = 'rgba(20, 12, 4, 0.62)';
      g.beginPath();
      g.roundRect(0, 0, w, h, h / 2);
      g.fill();
      g.font = '600 12px ui-sans-serif, system-ui, sans-serif';
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, w / 2, h / 2 + 0.5);
    }
    img = { canvas, w, h };
    tagImages.set(key, img);
  }
  if (img) ctx.drawImage(img.canvas, Math.round(rect.x), Math.round(rect.y), img.w, img.h);
}

/** Forget the cached bitmaps (resize). */
export function clearPlayerCaches(p: readonly PlayerLook[]): void {
  for (const l of p) l.bank.clear();
}

export type { Expression };
