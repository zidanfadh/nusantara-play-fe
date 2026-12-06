/**
 * The sound of Galasin (Phase 40): which synthesized sound plays for what, on the Phase 21 engine (lib/audio, no files,
 * no samples). Pure: the page (`components/games/galasin/use-galasin-sound.ts`) plays these live, and `runCueSheet`
 * turns a recorded run into a cue sheet for the offline WAV render (`?debug=1`).
 *
 * - A hop: a short whoosh; the landing: a foot step (two variants, alternating).
 * - "Nyaris!": a fast whoosh and a sparkle. A guard's foot-stamp (the early-reverse telegraph): the stamp, panned to
 *   where the guard stands.
 * - "Balik!": a bonang note; "Pulang!": the team cheers and a chime; the guards speed up: a short whistle.
 * - "Mati!": the long whistle and a thud; then the end phrase (rising for 2 or 3 stars, falling otherwise).
 * - Music: a light kendang loop (dang / tak) whose tempo follows the guards' speed (`beatSeconds`).
 */
import type { SoundRef } from '@/lib/audio/core';
import { bemStep, GONG_HZ } from '@/lib/audio/pitch';
import type { Cue } from '@/lib/audio/scheduler';
import { ASSIST_SPEED, speedFor } from './rules';
import type { Difficulty, GameEvent } from './types';

export const GALASIN_SOUND_GROUP = 'galasin';

export interface GameSound {
  ref: SoundRef;
  gain: number;
  pan?: number;
  delay?: number;
  wet?: number;
  bus?: 'sfx' | 'music';
}

const HOP: SoundRef = { id: 'whoosh', len: 0.25, up: true };
const NEAR: SoundRef = { id: 'whoosh', len: 0.35, up: false };
const SPARKLE: SoundRef = { id: 'sparkle', notes: [bemStep(5, 1), bemStep(7, 1), bemStep(9, 1)] };
const TURN: SoundRef = { id: 'bonang', hz: bemStep(5, 1) };
const LAP_CHIME: SoundRef = { id: 'chime', hz: bemStep(7, 1) };
const SHORT_WHISTLE: SoundRef = { id: 'whistle', len: 0.3 };
const LONG_WHISTLE: SoundRef = { id: 'whistle', len: 0.9 };
const WIN_NOTES = [bemStep(5), bemStep(7), bemStep(9)];
const LOSE_NOTES = [bemStep(4), bemStep(2)];

/** Pan for a guard at court x (−0.5 … 0.5). */
export function panFor(x: number): number {
  return Math.max(-0.7, Math.min(0.7, x * 1.4));
}

/** Sounds of one engine event. `guardX` gives a guard's x (for the stamp's pan). */
export function eventSounds(e: GameEvent, guardX: (id: number) => number = () => 0): GameSound[] {
  switch (e.type) {
    case 'hop':
      return [{ ref: HOP, gain: 0.16 }];
    case 'land':
      return [{ ref: { id: 'step', v: e.zone % 2 }, gain: 0.5 }];
    case 'nearMiss':
      return [
        { ref: NEAR, gain: 0.3 },
        { ref: SPARKLE, gain: 0.14, wet: 0.3, delay: 0.05 },
      ];
    case 'stamp':
      return [{ ref: { id: 'stamp' }, gain: 0.34, pan: panFor(guardX(e.guard)) }];
    case 'turn':
      return [{ ref: TURN, gain: 0.3, wet: 0.25 }];
    case 'lap':
      return [
        { ref: { id: 'cheer' }, gain: 0.42, wet: 0.2 },
        { ref: LAP_CHIME, gain: 0.3, wet: 0.3, delay: 0.1 },
      ];
    case 'speedUp':
      return [{ ref: SHORT_WHISTLE, gain: 0.16, delay: 0.7 }];
    case 'out':
      return [
        { ref: LONG_WHISTLE, gain: 0.3 },
        { ref: { id: 'thud', v: 0 }, gain: 0.5 },
      ];
    default:
      return [];
  }
}

/** The end of a run: the gong and a short phrase (rising when the run earned 2 or 3 stars). */
export function endPhrase(stars: number): GameSound[] {
  const gong: GameSound = { ref: { id: 'gong', hz: GONG_HZ }, gain: 0.5, wet: 0.3, bus: 'music', delay: 0.6 };
  if (stars >= 2) return [gong, ...WIN_NOTES.map((hz, i) => ({ ref: { id: 'saron' as const, hz }, gain: 0.3, delay: 0.85 + i * 0.16, wet: 0.3, bus: 'music' as const }))];
  return [gong, ...LOSE_NOTES.map((hz, i) => ({ ref: { id: 'bonang' as const, hz }, gain: 0.24, delay: 0.9 + i * 0.28, wet: 0.3, bus: 'music' as const }))];
}

// ---- music ---------------------------------------------------------------------------------------------------------

/** Seconds per beat for the guards' current speed (court widths / s): 92 bpm when slow, up to 150 bpm. */
export function beatSeconds(speed: number): number {
  const bpm = Math.min(150, Math.max(92, 70 + speed * 60));
  return 60 / bpm;
}

/** The guards' speed for the tempo (the assist slows the music too). */
export function runSpeed(d: Difficulty, level: number, assist: boolean): number {
  return speedFor(d, level) * (assist ? ASSIST_SPEED : 1);
}

/** Kendang beat `k` of an 8-beat loop: dang on 1 and 5, tak on 3, 7 and the off-beat before 1. */
export function musicBeat(k: number, beat: number): GameSound[] {
  const b = ((k % 8) + 8) % 8;
  const out: GameSound[] = [];
  if (b === 0 || b === 4) out.push({ ref: { id: 'dang' }, gain: 0.2, bus: 'music' });
  if (b === 2 || b === 6) out.push({ ref: { id: 'tak' }, gain: 0.13, bus: 'music' });
  if (b === 7) out.push({ ref: { id: 'tak' }, gain: 0.08, bus: 'music', delay: beat / 2 });
  return out;
}

/** Every sound a run can play (rendered once per page). */
export function galasinSoundList(): SoundRef[] {
  return [
    { id: 'dang' },
    { id: 'tak' },
    HOP,
    { id: 'step', v: 0 },
    { id: 'step', v: 1 },
    NEAR,
    SPARKLE,
    { id: 'stamp' },
    TURN,
    { id: 'cheer' },
    LAP_CHIME,
    SHORT_WHISTLE,
    LONG_WHISTLE,
    { id: 'thud', v: 0 },
    { id: 'gong', hz: GONG_HZ },
    ...WIN_NOTES.map((hz) => ({ id: 'saron' as const, hz })),
    ...LOSE_NOTES.map((hz) => ({ id: 'bonang' as const, hz })),
  ];
}

export interface TimedEvent {
  t: number;
  event: GameEvent;
  /** For stamps: the guard's x then. */
  x?: number;
}

/** A whole run as a cue sheet (ms of game time) for the offline WAV render: music, every event, the end phrase. */
export function runCueSheet(events: readonly TimedEvent[], d: Difficulty, assist: boolean, stars: number): Cue[] {
  const cues: Cue[] = [];
  let n = 0;
  const add = (at: number, s: GameSound, beat: string) => {
    cues.push({ id: `c${(n += 1)}`, at: Math.round((at + (s.delay ?? 0)) * 1000), ref: s.ref, bus: s.bus ?? 'sfx', gain: s.gain, pan: s.pan, wet: s.wet, scene: 'run', beat });
  };
  const end = events.find((e) => e.event.type === 'over')?.t ?? (events.length ? events[events.length - 1].t : 0);
  const levelAt = (t: number) => events.filter((e) => e.t <= t && e.event.type === 'lap').length;
  for (let t = 0, k = 0; t < end; k += 1) {
    const beat = beatSeconds(runSpeed(d, levelAt(t), assist));
    for (const s of musicBeat(k, beat)) add(t, s, `beat ${k}`);
    t += beat;
  }
  for (const { t, event, x } of events) {
    for (const s of eventSounds(event, () => x ?? 0)) add(t, s, event.type);
    if (event.type === 'over') for (const s of endPhrase(stars)) add(t, s, 'end');
  }
  cues.sort((a, b) => a.at - b.at);
  return cues;
}
