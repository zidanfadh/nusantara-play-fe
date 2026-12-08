/**
 * The sound of Dapur Rasa (Phase 39): which synthesized sound plays for what, on the Phase 21 engine (lib/audio, no
 * files, no samples). Pure: the page (`components/games/dapur-rasa/use-dapur-sound.ts`) plays these live, and
 * `roundCueSheet` turns a recorded round into a cue sheet for the offline WAV render (`?debug=1`).
 *
 * - Stoves: goreng = sizzle, rebus and kukus = bubbling, bakar = charcoal crackle; one per station while it cooks and
 *   while its item is ready, faded out when the item leaves the stove (or burns).
 * - The plate: a clink per item; a soft tap when something is refused; a swish when the plate is emptied.
 * - Serving: a bell "ting" and coins for a correct dish (a sparkle more for a special customer); a soft buzz for a
 *   wrong one. Burnt: a puff. Ready: a small ding. A new customer: a soft door chime.
 * - Music: an upbeat loop of kendang (dang / tak) and saron in pelog bem, faster in Jam Sibuk (and a gong when it
 *   starts); the warung murmur underneath. The round ends with the gong and a short phrase (rising for 2+ stars).
 * - Time up (Phase 43): a kentongan (three quick bamboo knocks, the last one higher) and the gong with the "Waktu
 *   habis!" banner; the end phrase follows when the end screen shows, `TIME_UP_SECONDS` later.
 */
import type { SoundRef } from '@/lib/audio/core';
import { bemStep, GONG_HZ } from '@/lib/audio/pitch';
import type { Cue } from '@/lib/audio/scheduler';
import { DIFFICULTY, JAM_SIBUK_SECONDS, ROUND_SECONDS } from './rules';
import type { CookMethod, GameEvent } from './types';

export const DAPUR_SOUND_GROUP = 'dapur';

export interface GameSound {
  ref: SoundRef;
  gain: number;
  pan?: number;
  /** Seconds after the moment (phrases). */
  delay?: number;
  wet?: number;
  bus?: 'sfx' | 'music';
}

/** A stove loop is long enough for the slowest cooking + ready window (Mudah 4.5 + 4 s). */
export const STOVE_SECONDS = Math.ceil(Math.max(...Object.values(DIFFICULTY).map((d) => d.cookSeconds + d.readyWindow)) + 0.5);

export function stoveRef(method: CookMethod): SoundRef {
  return method === 'goreng' ? { id: 'sizzle', len: STOVE_SECONDS } : method === 'bakar' ? { id: 'crackle', len: STOVE_SECONDS } : { id: 'bubble', len: STOVE_SECONDS };
}

export function stoveSound(method: CookMethod, station: number): GameSound {
  return { ref: stoveRef(method), gain: method === 'goreng' ? 0.22 : method === 'bakar' ? 0.32 : 0.3, pan: station === 0 ? -0.35 : 0.35 };
}

const BELL: SoundRef = { id: 'chime', hz: bemStep(7, 1) };
const READY: SoundRef = { id: 'chime', hz: bemStep(5, 1) };
const DOOR: SoundRef = { id: 'chime', hz: bemStep(3, 1) };
const SPARKLE: SoundRef = { id: 'sparkle', notes: [bemStep(5, 1), bemStep(7, 1), bemStep(9, 1)] };
const JAM_NOTE: SoundRef = { id: 'bonang', hz: bemStep(5) };
const LEAVE_NOTE: SoundRef = { id: 'bonang', hz: bemStep(2) };
const WIN_NOTES = [bemStep(5), bemStep(7), bemStep(9)];
const LOSE_NOTES = [bemStep(4), bemStep(2)];

/** Sounds of one engine event (the stove loops are handled by the caller: they need starting and stopping). */
export function eventSounds(e: GameEvent): GameSound[] {
  switch (e.type) {
    case 'arrive':
      return e.customer.special ? [{ ref: DOOR, gain: 0.16, wet: 0.3 }, { ref: SPARKLE, gain: 0.1, wet: 0.3, delay: 0.1 }] : [{ ref: DOOR, gain: 0.13, wet: 0.3 }];
    case 'add':
      return [{ ref: { id: 'clink', v: e.index % 3 }, gain: 0.42 }];
    case 'refused':
      return [{ ref: { id: 'tap' }, gain: 0.28 }];
    case 'cooked':
      return [{ ref: READY, gain: 0.26, pan: e.station === 0 ? -0.3 : 0.3, wet: 0.2 }];
    case 'burnt':
      return [{ ref: { id: 'puff' }, gain: 0.5, pan: e.station === 0 ? -0.3 : 0.3 }];
    case 'binned':
      return [{ ref: { id: 'puff' }, gain: 0.32 }, { ref: { id: 'tap' }, gain: 0.25 }];
    case 'trash':
      return [{ ref: { id: 'paper' }, gain: 0.35 }];
    case 'serveOk': {
      const out: GameSound[] = [
        { ref: BELL, gain: 0.42, wet: 0.25 },
        { ref: { id: 'coin' }, gain: 0.34, delay: 0.1 },
      ];
      if (e.special) out.push({ ref: SPARKLE, gain: 0.16, wet: 0.3, delay: 0.18 });
      return out;
    }
    case 'serveWrong':
      return [{ ref: { id: 'buzz' }, gain: 0.42 }];
    case 'leave':
      return [{ ref: LEAVE_NOTE, gain: 0.12, wet: 0.2 }];
    case 'jamSibuk':
      return [
        { ref: { id: 'gong', hz: GONG_HZ }, gain: 0.5, wet: 0.3, bus: 'music' },
        { ref: JAM_NOTE, gain: 0.3, wet: 0.25, bus: 'music', delay: 0.05 },
      ];
    default:
      return [];
  }
}

/** Phase 43: how long the "Waktu habis!" banner shows before the end screen (s). */
export const TIME_UP_SECONDS = 1.2;
const KENTONGAN: readonly SoundRef[] = [
  { id: 'bamboo', v: 0 },
  { id: 'bamboo', v: 0 },
  { id: 'bamboo', v: 1 },
];

/** Time is up: the kentongan (tok-tok-TOK) and the gong under the banner. */
export function timeUpSounds(): GameSound[] {
  return [...KENTONGAN.map((ref, i) => ({ ref, gain: 0.5, delay: i * 0.15, wet: 0.2 })), { ref: { id: 'gong', hz: GONG_HZ }, gain: 0.55, wet: 0.3, bus: 'music', delay: 0.42 }];
}

/** The end of the round: the gong and a short phrase (rising when the round earned 2 or 3 stars); `gong` false after the time-up sounds. */
export function endPhrase(stars: number, gong = true): GameSound[] {
  const out = endNotes(stars);
  return gong ? [{ ref: { id: 'gong', hz: GONG_HZ }, gain: 0.55, wet: 0.3, bus: 'music' }, ...out] : out;
}

function endNotes(stars: number): GameSound[] {
  if (stars >= 2) return [...WIN_NOTES.map((hz, i) => ({ ref: { id: 'saron' as const, hz }, gain: 0.3, delay: 0.25 + i * 0.16, wet: 0.3, bus: 'music' as const }))];
  return [...LOSE_NOTES.map((hz, i) => ({ ref: { id: 'bonang' as const, hz }, gain: 0.24, delay: 0.3 + i * 0.28, wet: 0.3, bus: 'music' as const }))];
}

// ---- music ---------------------------------------------------------------------------------------------------------

/** Seconds per beat: 120 bpm, 158 bpm in Jam Sibuk. */
export const BEAT_SECONDS = 0.5;
export const JAM_BEAT_SECONDS = 0.38;

/** The saron line over 16 beats (pelog bem steps; null = rest): an upbeat, repeating balungan-like figure. */
const MELODY: readonly (number | null)[] = [2, null, 3, 4, 3, null, 2, 1, 2, null, 3, 5, 4, null, 3, 2];

export function beatSeconds(time: number): number {
  return time >= ROUND_SECONDS - JAM_SIBUK_SECONDS ? JAM_BEAT_SECONDS : BEAT_SECONDS;
}

/** The music of beat `k` (0, 1, 2 ...; the loop is 16 beats). Jam Sibuk doubles the melody on the bonang. */
export function musicBeat(k: number, jam: boolean): GameSound[] {
  const out: GameSound[] = [];
  const b = ((k % 16) + 16) % 16;
  if (b % 4 === 0) out.push({ ref: { id: 'dang' }, gain: 0.22, bus: 'music' });
  if (b % 4 === 2) out.push({ ref: { id: 'tak' }, gain: 0.15, bus: 'music' });
  if (b % 8 === 7) out.push({ ref: { id: 'tak' }, gain: 0.1, bus: 'music', delay: jam ? JAM_BEAT_SECONDS / 2 : BEAT_SECONDS / 2 });
  const note = MELODY[b];
  if (note !== null) out.push({ ref: { id: 'saron', hz: bemStep(note) }, gain: 0.11, bus: 'music', wet: 0.2 });
  if (jam && note !== null) out.push({ ref: { id: 'bonang', hz: bemStep(note, 1) }, gain: 0.06, bus: 'music', wet: 0.2, delay: jam ? JAM_BEAT_SECONDS / 2 : 0 });
  return out;
}

/** The warung murmur: one copy every AMBIENCE_EVERY s (each copy fades in and out, so they overlap smoothly). */
export const AMBIENCE: GameSound = { ref: { id: 'murmur', len: 12 }, gain: 0.1 };
export const AMBIENCE_EVERY = 10;

/** Every sound a round can play (rendered once per page, in this order). */
export function dapurSoundList(stations: readonly CookMethod[]): SoundRef[] {
  const notes = [...new Set(MELODY.filter((n): n is number => n !== null))];
  return [
    { id: 'dang' },
    { id: 'tak' },
    ...notes.map((n) => ({ id: 'saron' as const, hz: bemStep(n) })),
    DOOR,
    { id: 'clink', v: 0 },
    { id: 'clink', v: 1 },
    { id: 'clink', v: 2 },
    ...[...new Set(stations)].map(stoveRef),
    READY,
    BELL,
    { id: 'coin' },
    { id: 'buzz' },
    { id: 'tap' },
    { id: 'puff' },
    { id: 'paper' },
    SPARKLE,
    LEAVE_NOTE,
    AMBIENCE.ref,
    { id: 'gong', hz: GONG_HZ },
    JAM_NOTE,
    ...notes.map((n) => ({ id: 'bonang' as const, hz: bemStep(n, 1) })),
    ...WIN_NOTES.map((hz) => ({ id: 'saron' as const, hz })),
    ...LOSE_NOTES.map((hz) => ({ id: 'bonang' as const, hz })),
    ...KENTONGAN.slice(1),
  ];
}

/** A recorded moment: an engine event at game time `t` (s). */
export interface TimedEvent {
  t: number;
  event: GameEvent;
}

/**
 * A whole round as a cue sheet (ms of game time) for the offline WAV render: the music beats, the murmur, every
 * event's sounds, the stove loops (cut at the moment their item left the stove) and the end phrase.
 */
export function roundCueSheet(events: readonly TimedEvent[], stations: readonly CookMethod[], stars: number): Cue[] {
  const cues: Cue[] = [];
  let n = 0;
  const add = (at: number, s: GameSound, beat: string, dur?: number) => {
    cues.push({ id: `c${(n += 1)}`, at: Math.round((at + (s.delay ?? 0)) * 1000), ref: s.ref, bus: s.bus ?? 'sfx', gain: s.gain, pan: s.pan, wet: s.wet, scene: 'round', beat, ...(dur !== undefined ? { dur: Math.round(dur * 1000), release: 150 } : {}) });
  };
  const end = events.find((e) => e.event.type === 'over')?.t ?? ROUND_SECONDS;
  for (let t = 0, k = 0; t < end; k += 1) {
    for (const s of musicBeat(k, t >= ROUND_SECONDS - JAM_SIBUK_SECONDS)) add(t, s, `beat ${k}`);
    t += beatSeconds(t);
  }
  for (let t = 0; t < end; t += AMBIENCE_EVERY) add(t, AMBIENCE, 'ambience');
  const started = new Map<number, number>();
  for (const { t, event } of events) {
    if (event.type === 'cookStart') started.set(event.station, t);
    const stoveEnded = (j: number) => {
      const t0 = started.get(j);
      if (t0 === undefined) return;
      started.delete(j);
      add(t0, stoveSound(stations[j], j), 'stove', Math.max(0.2, t - t0));
    };
    if (event.type === 'add' && event.from === 'station') stoveEnded(event.index);
    if (event.type === 'burnt') stoveEnded(event.station);
    for (const s of eventSounds(event)) add(t, s, event.type);
    if (event.type === 'over' && event.reason === 'time') {
      for (const s of timeUpSounds()) add(t, s, 'timeUp');
      for (const s of endPhrase(stars, false)) add(t + TIME_UP_SECONDS, s, 'end');
    } else if (event.type === 'over') for (const s of endPhrase(stars)) add(t, s, 'end');
  }
  cues.sort((a, b) => a.at - b.at);
  return cues;
}
