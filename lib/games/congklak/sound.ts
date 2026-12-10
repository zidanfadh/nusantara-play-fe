/**
 * Phase 45: THE cue sheet of Congklak (pure; played by `sound-player.ts`). Every number of the game's sound is here:
 * which sound an engine event makes, how loud, and the music pattern. Synthesized by lib/audio (no files, no samples).
 * The table with the reasons is in nusantara-play-be/docs/phase-reports/phase-45.md ("Congklak cue sheet").
 *
 * - Sowing: one wooden "tok" (`biji`) per seed on a slendro-like pitch walk: n = the hole's place on the ring counted
 *   from the mover's first hole; across the mover's own holes the steps rise 0..6, across the other side they fall
 *   back 6..0, so a long lap is a gentle wave that never climbs into shrill notes (293.7 to 674.6 Hz) and never jumps
 *   more than one step. Three seeded timbre variants.
 * - Pickup / relay: a rattle whose size follows the seeds in the hand (capped); a store: a deeper "dug" + a tiny chime;
 *   capture: kendang dang + the seed-sweep rattle (music ducked); extra turn: a bonang ding; turn passes: a soft low
 *   two-note gambang cue, rising for the player (player 0), falling for the computer / player 2; an invalid tap: a muted
 *   dull thud. The end keeps the Phase 43 gong and phrase (lib/games/end-sound.ts).
 */
import type { SoundRef } from '@/lib/audio/core';
import { GONG_HZ, slendroStep } from '@/lib/audio/pitch';
import type { GameSound } from '@/lib/games/sound-kit';
import { matchEndSoundList } from '@/lib/games/end-sound';
import type { MoveEvent } from './engine';

export const CONGKLAK_SOUND_GROUP = 'congklak';
export const CONGKLAK_MUSIC_GROUP = 'congklak-music';
/** Most voices of the game at once (the mix rule; the engine's own cap is higher). */
export const CONGKLAK_MAX_VOICES = 8;

const STORES = new Set([7, 15]);
const BIJI_VARIANTS = 3;

/** The pitch-walk step of a hole for the player who is sowing (0..6). */
export function sowStep(pit: number, mover: 0 | 1): number {
  const n = (pit - 8 * mover + 16) % 16;
  // n 0..6 own holes (rise), 7 own store (dug), 8..14 the other side (fall), 15 the other store (never sown)
  if (n <= 6) return n;
  if (n === 7) return 6;
  if (n === 15) return 0;
  return 14 - n;
}

export function sowHz(pit: number, mover: 0 | 1): number {
  return slendroStep(sowStep(pit, mover));
}

/** The rattle's size for `count` seeds in the hand: 1 / 2–3 / 4–6 / 7–11 / 12+ → v 1..5. */
export function rattleSize(count: number): number {
  if (count <= 1) return 1;
  if (count <= 3) return 2;
  if (count <= 6) return 3;
  if (count <= 11) return 4;
  return 5;
}

const DUG: SoundRef = { id: 'dug' };
const STORE_CHIME: SoundRef = { id: 'chime', hz: slendroStep(4, 1) };
const DANG: SoundRef = { id: 'dang' };
const SWEEP: SoundRef = { id: 'rattle', v: 6 };
const EXTRA_BONANG: SoundRef = { id: 'bonang', hz: slendroStep(7) };
const INVALID: GameSound = { ref: { id: 'tap' }, gain: 0.16, rate: 0.55 };
/** Turn cues: steps 1 → 3 one octave down (player 0 rising), 3 → 1 (player 1 falling). */
const TURN_NOTES: Record<0 | 1, number[]> = { 0: [slendroStep(1, -1), slendroStep(3, -1)], 1: [slendroStep(3, -1), slendroStep(1, -1)] };
const TURN_GAIN: Record<0 | 1, number> = { 0: 0.17, 1: 0.15 };

/** Duck of the music bus under a cue: level and hold (s). */
export interface Duck {
  level: number;
  hold: number;
}

export interface CueResult {
  sounds: GameSound[];
  duck?: Duck;
}

/** The sound of one seed going into `pit` (a store gets the dug + chime instead of the tok). `step` = seconds to the next seed. */
export function sowSounds(pit: number, mover: 0 | 1, variant: number, step: number): GameSound[] {
  if (STORES.has(pit)) {
    return [
      { ref: DUG, gain: 0.4 },
      { ref: STORE_CHIME, gain: 0.08, dur: 1.2 },
    ];
  }
  const v = ((variant % BIJI_VARIANTS) + BIJI_VARIANTS) % BIJI_VARIANTS;
  return [{ ref: { id: 'biji', hz: sowHz(pit, mover), v }, gain: 0.3, dur: Math.min(0.28, 1.6 * step) }];
}

/**
 * The sounds of one engine event (sow excluded: `sowSounds`). `mover` = the player who is sowing now.
 */
export function eventCue(event: MoveEvent): CueResult {
  switch (event.type) {
    case 'pickup':
    case 'relay':
      return { sounds: [{ ref: { id: 'rattle', v: rattleSize(event.count) }, gain: 0.26 }] };
    case 'capture':
      return {
        sounds: [
          { ref: DANG, gain: 0.42 },
          { ref: SWEEP, gain: 0.28, delay: 0.08 },
        ],
        duck: { level: 0.5, hold: 0.7 },
      };
    case 'extra-turn':
      return { sounds: [{ ref: EXTRA_BONANG, gain: 0.28, dur: 1.4, wet: 0.25 }], duck: { level: 0.7, hold: 0.6 } };
    case 'turn-end': {
      const next = event.next as 0 | 1;
      return { sounds: TURN_NOTES[next].map((hz, i) => ({ ref: { id: 'gambang' as const, hz }, gain: TURN_GAIN[next], delay: i * 0.17 })) };
    }
    case 'sweep':
      return {
        sounds: [
          { ref: SWEEP, gain: 0.24 },
          { ref: DUG, gain: 0.3, delay: 0.3 },
        ],
      };
    default:
      return { sounds: [] };
  }
}

/** A tap on a hole that cannot be played (at most one per `INVALID_GAP` s). */
export const INVALID_GAP = 0.18;
export function invalidSound(): GameSound {
  return INVALID;
}

/** A compressed move (instant mode, "Lewati animasi"): at most this many toks, this far apart. */
export const SUMMARY_TOKS = 8;
export const SUMMARY_GAP = 0.045;

// Music: a calm low gamelan loop, 63 bpm, a 16-beat slendro balungan on the gambang, the low bonang every 4 beats and
// the gong at each cycle's start. Quiet (the music bus is ducked under captures and the end).
export const CONGKLAK_BPM = 63;
export const CONGKLAK_BEAT = 60 / CONGKLAK_BPM;
/** The balungan: slendro steps (octave −1), one per beat; null = rest. */
const BALUNGAN: (number | null)[] = [2, 1, 2, 3, null, 3, 2, 1, 5, 3, 2, 1, null, 2, 1, 0];

export function musicBeat(beat: number): GameSound[] {
  const i = ((beat % 16) + 16) % 16;
  const out: GameSound[] = [];
  if (i === 0) out.push({ ref: { id: 'gong', hz: GONG_HZ }, gain: 0.16, bus: 'music', wet: 0.3 });
  const note = BALUNGAN[i];
  if (note !== null) out.push({ ref: { id: 'gambang', hz: slendroStep(note, -1) }, gain: 0.1, bus: 'music' });
  if (i % 4 === 3) out.push({ ref: { id: 'bonang', hz: slendroStep(BALUNGAN[i - 1] ?? 1, -1) }, gain: 0.08, dur: 1.4, bus: 'music', wet: 0.2 });
  return out;
}

/** Every sound Congklak can play, in first-use order (the toks and the rattle first). */
export function congklakSoundList(): SoundRef[] {
  const out: SoundRef[] = [];
  const seen = new Set<string>();
  const add = (r: SoundRef) => {
    const k = JSON.stringify(r);
    if (!seen.has(k)) {
      seen.add(k);
      out.push(r);
    }
  };
  for (let step = 0; step <= 6; step += 1) for (let v = 0; v < BIJI_VARIANTS; v += 1) add({ id: 'biji', hz: slendroStep(step), v });
  for (let v = 1; v <= 5; v += 1) add({ id: 'rattle', v });
  [DUG, STORE_CHIME, DANG, SWEEP, EXTRA_BONANG, INVALID.ref].forEach(add);
  for (const p of [0, 1] as const) for (const hz of TURN_NOTES[p]) add({ id: 'gambang', hz });
  for (let b = 0; b < 16; b += 1) musicBeat(b).forEach((s) => add(s.ref));
  matchEndSoundList().forEach(add);
  return out;
}
