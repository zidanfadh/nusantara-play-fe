/**
 * Phase 45: THE cue sheet of Gasing (pure; played by `sound-player.ts`). Phase 20 left `cueSound()` as a silent hook;
 * the game now has sound: every number is here, the table with the reasons in
 * nusantara-play-be/docs/phase-reports/phase-45.md ("Gasing cue sheet"). Synthesized by lib/audio (no files).
 *
 * - Wind-up: a looping rope creak (`tali`) that follows the drag's power continuously (smooth ramps, ≤ every 50 ms).
 * - Throw: a whoosh scaled by power (computer throws too); a perfect release adds a sparkle.
 * - Landing: a thud + a dust tick, scaled by the landing strength.
 * - Spinning: ONE sustained hum (`dengung` loop) per top; pitch and loudness from the spin rate, a wobble from tilt and
 *   precession (so a slowing top drops and wobbles), panned by x on desktop (mono on phones); updated with
 *   setTargetAtTime at most every 50 ms, never a node per frame.
 * - Collision: a wood "tak" (`kayu`) whose loudness and brightness follow the impact; strong hits add a crowd "ooh"
 *   (at most once per 4 s) and duck the music.
 * - Tipping over: the hum fades and a clatter, then silence. Leaving the arena: the hum fades, a scrape and a thud.
 * - Round start: a kentongan (two bamboo knocks; the game has no countdown). Round decided: one note (won / lost /
 *   draw). The match end keeps the Phase 43 gong and phrase (lib/games/end-sound.ts).
 * - Music: a livelier loop (104 bpm) whose kendang follows the intensity (nobody spinning / one top / both tops or a
 *   recent hit).
 */
import type { SoundRef } from '@/lib/audio/core';
import { GONG_HZ, bemStep } from '@/lib/audio/pitch';
import { matchEndSoundList } from '@/lib/games/end-sound';
import type { GameSound } from '@/lib/games/sound-kit';

export const GASING_SOUND_GROUP = 'gasing';
export const GASING_HUM_GROUP = 'gasing-hum';
export const GASING_MUSIC_GROUP = 'gasing-music';
/** Most voices of the game at once (the mix rule). */
export const GASING_MAX_VOICES = 10;
/** Parameter updates of the hums and the rope (s). */
export const UPDATE_GAP = 0.05;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

// Wind-up
export const TALI: SoundRef = { id: 'tali' };
export function windupParams(power: number): { rate: number; gain: number } {
  const p = clamp01(power);
  return { rate: 0.75 + 0.6 * p, gain: 0.03 + 0.14 * p };
}
export const WINDUP_TAU = 0.04;
export const WINDUP_FADE_MS = 60;

// Throw
const WHOOSH: SoundRef = { id: 'whoosh', len: 0.45 };
const SPARKLE: SoundRef = { id: 'sparkle', notes: [bemStep(5, 1), bemStep(7, 1), bemStep(9, 1)] };
/** The power of a thrown top from its flight time (physics: flight = 0.3 + 0.22 · power). */
export function powerFromFlight(flightDur: number): number {
  return clamp01((flightDur - 0.3) / 0.22);
}
export function throwSounds(power: number, perfect: boolean): GameSound[] {
  const p = clamp01(power);
  const out: GameSound[] = [{ ref: WHOOSH, gain: 0.12 + 0.2 * p, rate: 0.85 + 0.3 * p }];
  if (perfect) out.push({ ref: SPARKLE, gain: 0.1, delay: 0.05 });
  return out;
}

/** Stereo position of an arena x (−1..1): 0.7 x on desktop, none on phones. */
export function panFor(x: number, stereo: boolean): number | undefined {
  return stereo ? Math.max(-0.7, Math.min(0.7, 0.7 * x)) : undefined;
}

// Landing (strength measured 1.9 to 3.7 in Phase 45's scripted matches)
export function landSounds(strength: number, pan: number | undefined): GameSound[] {
  const k = clamp01((strength - 1.9) / 1.8);
  return [
    { ref: { id: 'thud', v: 1 }, gain: 0.16 + 0.1 * k, pan },
    { ref: { id: 'dust', len: 0.35 }, gain: 0.08, delay: 0.02, pan },
  ];
}

// Hum
export const DENGUNG: SoundRef = { id: 'dengung' };
/** The spin that sounds "full" (rad/s; throws start at 70 to 150). */
export const FULL_SPIN = 140;
export const HUM_TAU = 0.06;
export const HUM_FADE_IN = 0.08;
export interface TopSound {
  /** Spinning on the ground. */
  on: boolean;
  spin: number;
  tilt: number;
  precession: number;
  x: number;
}
export function humParams(t: TopSound): { rate: number; gain: number } {
  const s = clamp01(Math.abs(t.spin) / FULL_SPIN);
  const tilt = clamp01(t.tilt);
  const w = Math.sin(t.precession);
  return {
    rate: (0.5 + 0.7 * s) * (1 + 0.04 * tilt * w),
    gain: 0.2 * s ** 0.6 * (1 - 0.3 * tilt * (0.5 + 0.5 * w)),
  };
}

// Collision
export const STRONG_HIT = 1.6;
export const OOH_GAP = 4;
export function hitSounds(strength: number, pan: number | undefined): GameSound[] {
  const v = strength < 0.8 ? 0 : strength < STRONG_HIT ? 1 : 2;
  const out: GameSound[] = [{ ref: { id: 'kayu', v }, gain: 0.14 + 0.3 * Math.min(1, strength / 2.5), pan }];
  return out;
}
export const OOH: GameSound = { ref: { id: 'ooh' }, gain: 0.2, delay: 0.12, wet: 0.2 };
export const HIT_DUCK = { level: 0.5, hold: 0.8 };

// Stop / out
export const STOP_HUM_FADE_MS = 120;
export const OUT_HUM_FADE_MS = 100;
export function stopSounds(pan: number | undefined): GameSound[] {
  return [{ ref: { id: 'clatter' }, gain: 0.3, pan }];
}
export function outSounds(pan: number | undefined): GameSound[] {
  return [
    { ref: { id: 'slide', len: 0.4 }, gain: 0.24, pan },
    { ref: { id: 'thud', v: 0 }, gain: 0.22, delay: 0.25, pan },
  ];
}

// Round start (kentongan) and round decided
export function roundStartSounds(): GameSound[] {
  return [
    { ref: { id: 'bamboo', v: 0 }, gain: 0.18 },
    { ref: { id: 'bamboo', v: 0 }, gain: 0.18, delay: 0.2 },
  ];
}
export type RoundResult = 'win' | 'lose' | 'draw';
export function roundOverSounds(r: RoundResult): GameSound[] {
  if (r === 'win') return [{ ref: { id: 'saron', hz: bemStep(7) }, gain: 0.16, wet: 0.25 }];
  return [{ ref: { id: 'bonang', hz: bemStep(r === 'lose' ? 2 : 4) }, gain: 0.16, wet: 0.25, dur: 1.4 }];
}

// Music: 104 bpm, a 16-beat cycle; the saron on every second beat, the gong at the cycle's start, the kendang by intensity.
export const GASING_BPM = 104;
export const GASING_BEAT = 60 / GASING_BPM;
export type Intensity = 0 | 1 | 2;
const SARON: number[] = [2, 3, 5, 3, 6, 5, 3, 2];

export function musicBeat(beat: number, intensity: Intensity): GameSound[] {
  const i = ((beat % 16) + 16) % 16;
  const out: GameSound[] = [];
  if (i === 0) out.push({ ref: { id: 'gong', hz: GONG_HZ }, gain: 0.15, bus: 'music', wet: 0.3 });
  if (i % 2 === 1) out.push({ ref: { id: 'saron', hz: bemStep(SARON[(i - 1) / 2]) }, gain: 0.09, dur: 1.0, bus: 'music' });
  const j = i % 8;
  if (j === 0 || j === 4) out.push({ ref: { id: 'dang' }, gain: 0.14, bus: 'music' });
  if (intensity >= 1 && (j === 2 || j === 6)) out.push({ ref: { id: 'tak' }, gain: 0.1, bus: 'music' });
  if (intensity >= 2) out.push({ ref: { id: 'tak' }, gain: 0.07, delay: GASING_BEAT / 2, bus: 'music' });
  return out;
}

/** Every sound Gasing can play, in first-use order. */
export function gasingSoundList(): SoundRef[] {
  const out: SoundRef[] = [];
  const seen = new Set<string>();
  const add = (r: SoundRef) => {
    const k = JSON.stringify(r);
    if (!seen.has(k)) {
      seen.add(k);
      out.push(r);
    }
  };
  roundStartSounds().forEach((s) => add(s.ref));
  add(TALI);
  throwSounds(1, true).forEach((s) => add(s.ref));
  landSounds(2, undefined).forEach((s) => add(s.ref));
  add(DENGUNG);
  for (const s of [0.5, 1, 2]) hitSounds(s, undefined).forEach((x) => add(x.ref));
  add(OOH.ref);
  stopSounds(undefined).forEach((s) => add(s.ref));
  outSounds(undefined).forEach((s) => add(s.ref));
  for (const r of ['win', 'lose', 'draw'] as const) roundOverSounds(r).forEach((s) => add(s.ref));
  for (let b = 0; b < 16; b += 1) musicBeat(b, 2).forEach((s) => add(s.ref));
  matchEndSoundList().forEach(add);
  return out;
}
