/**
 * The sound of Engklek (Phase 41): which synthesized sound plays for what, on the Phase 21 engine (lib/audio, no files,
 * no samples). Pure: the page (`components/games/engklek/use-engklek-sound.ts`) plays these live, and `runCueSheet`
 * turns a recorded game into a cue sheet for the offline WAV render (`?debug=1`).
 *
 * - The throw: a short whoosh; the gacuk lands with a click and slides (a scrape, shorter on sand).
 * - A hop: a tiny whoosh; a landing: a soft "plok" (two thumps on two feet); too early: a soft tak.
 * - The turn at the top: a bonang note; "Ambil": the gacuk's soft click; a cleared box: the friends cheer and a chime.
 * - Meleset: a gentle "aduh" (and a soft thud when the foot goes down).
 * - The sawah: a sparkle; the end: the gong and a phrase (rising for 2 or 3 stars).
 * - Music: a light gamelan loop (saron in pelog bem over a kendang dang / tak) at 100 bpm, on the game clock.
 */
import type { SoundRef } from '@/lib/audio/core';
import { bemStep, GONG_HZ } from '@/lib/audio/pitch';
import type { Cue } from '@/lib/audio/scheduler';
import type { GameEvent, Surface } from './types';

export const ENGKLEK_SOUND_GROUP = 'engklek';

export interface GameSound {
  ref: SoundRef;
  gain: number;
  pan?: number;
  delay?: number;
  wet?: number;
  bus?: 'sfx' | 'music';
}

const THROW: SoundRef = { id: 'whoosh', len: 0.35, up: true };
const HOP: SoundRef = { id: 'whoosh', len: 0.2, up: true };
const SLIDE_TANAH: SoundRef = { id: 'slide', len: 0.35 };
const SLIDE_PASIR: SoundRef = { id: 'slide', len: 0.2 };
const TURN: SoundRef = { id: 'bonang', hz: bemStep(5, 1) };
const CLEAR_CHIME: SoundRef = { id: 'chime', hz: bemStep(7, 1) };
const OK_CHIME: SoundRef = { id: 'chime', hz: bemStep(5, 1) };
const SAWAH_SPARKLE: SoundRef = { id: 'sparkle', notes: [bemStep(5, 1), bemStep(7, 1), bemStep(9, 1), bemStep(10, 1)] };
const WIN_NOTES = [bemStep(5), bemStep(7), bemStep(9)];
const LOSE_NOTES = [bemStep(4), bemStep(2)];
/** The saron melody of the loop: 16 beats, pelog bem steps (−1 = rest). */
const MELODY = [5, -1, 7, 5, 4, -1, 2, 4, 5, -1, 7, 9, 7, -1, 5, -1];
export const MUSIC_BEAT = 60 / 100;

/** Pan for a court x (−1 … 1). */
export function panFor(x: number): number {
  return Math.max(-0.6, Math.min(0.6, x * 0.5));
}

/** Sounds of one engine event. */
export function eventSounds(e: GameEvent, surface: Surface = 'tanah'): GameSound[] {
  switch (e.type) {
    case 'throw':
      return [{ ref: THROW, gain: 0.2 }];
    case 'gacukLand':
      return [
        { ref: { id: 'gacuk', v: 0 }, gain: 0.42, pan: panFor(e.x) },
        { ref: surface === 'pasir' ? SLIDE_PASIR : SLIDE_TANAH, gain: surface === 'pasir' ? 0.14 : 0.2, pan: panFor(e.x), delay: 0.02 },
      ];
    case 'gacukRest':
      if (e.sawah) return [];
      return e.result === 'ok' ? [{ ref: OK_CHIME, gain: 0.16, wet: 0.3 }] : [];
    case 'hop':
      return [{ ref: HOP, gain: 0.1 }];
    case 'land':
      return [{ ref: { id: 'plok', v: e.feet === 2 ? 1 : 0 }, gain: 0.5 }];
    case 'early':
      return [{ ref: { id: 'tak' }, gain: 0.12 }];
    case 'turn':
      return [{ ref: TURN, gain: 0.26, wet: 0.25 }];
    case 'ambil':
      return [{ ref: { id: 'gacuk', v: 1 }, gain: 0.34, delay: 0.3 }];
    case 'meleset':
      return e.cause === 'balance'
        ? [
            { ref: { id: 'thud', v: 1 }, gain: 0.32 },
            { ref: { id: 'aduh' }, gain: 0.3, delay: 0.08 },
          ]
        : [{ ref: { id: 'aduh' }, gain: 0.3 }];
    case 'clear':
      return [
        { ref: { id: 'cheer' }, gain: 0.4, wet: 0.2 },
        { ref: CLEAR_CHIME, gain: 0.28, wet: 0.3, delay: 0.1 },
      ];
    case 'sawah':
      return e.box ? [{ ref: SAWAH_SPARKLE, gain: 0.22, wet: 0.35 }, { ref: { id: 'cheer' }, gain: 0.36, wet: 0.2, delay: 0.1 }] : [{ ref: { id: 'aduh' }, gain: 0.24 }];
    default:
      return [];
  }
}

/** The end of a game: the gong and a short phrase (rising when the game earned 2 or 3 stars). */
export function endPhrase(stars: number): GameSound[] {
  const gong: GameSound = { ref: { id: 'gong', hz: GONG_HZ }, gain: 0.48, wet: 0.3, bus: 'music', delay: 0.5 };
  if (stars >= 2) return [gong, ...WIN_NOTES.map((hz, i) => ({ ref: { id: 'saron' as const, hz }, gain: 0.28, delay: 0.75 + i * 0.16, wet: 0.3, bus: 'music' as const }))];
  return [gong, ...LOSE_NOTES.map((hz, i) => ({ ref: { id: 'bonang' as const, hz }, gain: 0.22, delay: 0.8 + i * 0.28, wet: 0.3, bus: 'music' as const }))];
}

/** Beat `k` of the 16-beat loop: dang on 1 and 9, tak on 5 and 13 (and an off-beat tak), a soft saron note. */
export function musicBeat(k: number): GameSound[] {
  const b = ((k % 16) + 16) % 16;
  const out: GameSound[] = [];
  if (b === 0 || b === 8) out.push({ ref: { id: 'dang' }, gain: 0.16, bus: 'music' });
  if (b === 4 || b === 12) out.push({ ref: { id: 'tak' }, gain: 0.1, bus: 'music' });
  if (b === 15) out.push({ ref: { id: 'tak' }, gain: 0.06, bus: 'music', delay: MUSIC_BEAT / 2 });
  const step = MELODY[b];
  if (step >= 0) out.push({ ref: { id: 'saron', hz: bemStep(step) }, gain: 0.09, bus: 'music', wet: 0.25 });
  return out;
}

/** Every sound a game can play (rendered once per page). */
export function engklekSoundList(): SoundRef[] {
  const melody = [...new Set(MELODY.filter((m) => m >= 0))].map((m) => ({ id: 'saron' as const, hz: bemStep(m) }));
  return [
    { id: 'dang' },
    { id: 'tak' },
    ...melody,
    THROW,
    HOP,
    { id: 'gacuk', v: 0 },
    { id: 'gacuk', v: 1 },
    SLIDE_TANAH,
    SLIDE_PASIR,
    OK_CHIME,
    { id: 'plok', v: 0 },
    { id: 'plok', v: 1 },
    TURN,
    { id: 'thud', v: 1 },
    { id: 'aduh' },
    { id: 'cheer' },
    CLEAR_CHIME,
    SAWAH_SPARKLE,
    { id: 'gong', hz: GONG_HZ },
    ...WIN_NOTES.map((hz) => ({ id: 'saron' as const, hz })),
    ...LOSE_NOTES.map((hz) => ({ id: 'bonang' as const, hz })),
  ];
}

export interface TimedEvent {
  t: number;
  event: GameEvent;
}

/** A whole game as a cue sheet (ms of game time) for the offline WAV render: music, every event, the end phrase. */
export function runCueSheet(events: readonly TimedEvent[], surface: Surface, stars: number): Cue[] {
  const cues: Cue[] = [];
  let n = 0;
  const add = (at: number, s: GameSound, beat: string) => {
    cues.push({ id: `c${(n += 1)}`, at: Math.round((at + (s.delay ?? 0)) * 1000), ref: s.ref, bus: s.bus ?? 'sfx', gain: s.gain, pan: s.pan, wet: s.wet, scene: 'run', beat });
  };
  const end = events.find((e) => e.event.type === 'over')?.t ?? (events.length ? events[events.length - 1].t : 0);
  for (let t = 0, k = 0; t < end; k += 1, t += MUSIC_BEAT) for (const s of musicBeat(k)) add(t, s, `beat ${k}`);
  for (const { t, event } of events) {
    for (const s of eventSounds(event, surface)) add(t, s, event.type);
    if (event.type === 'over') for (const s of endPhrase(stars)) add(t, s, 'end');
  }
  cues.sort((a, b) => a.at - b.at);
  return cues;
}
