/**
 * The sound of Lagu Daerah (Phase 42) on the Phase 21 engine (lib/audio: synthesized, no files, no samples). Pure: the
 * page (`components/games/lagu-daerah/use-lagu-sound.ts`) plays these live, and the same planner builds the cue sheet
 * of the offline WAV render (`?debug=1`), so what is rendered is what is scheduled.
 *
 * - The lanes are instruments, low to high: gambang (wooden bars), bonang (kettles), saron (metal bars), siter (a
 *   plucked zither; the kecapi voice). A tap plays the NOTE'S pitch in its lane's instrument: the player plays the
 *   melody. Mode dengar's one lane is the kendang (dang).
 * - The guide: a soft suling plays every sung note, scheduled on the song clock. When the player hits a note, its guide
 *   note fades out (the player has taken over); a missed note is still heard, so the song never falls apart. In Mode
 *   dengar the guide carries the whole melody a little louder.
 * - Backing: kendang dang on beat 1, tak on beat 3 (4/4), very soft; the count-in is four taks; the audience claps
 *   softly on beats 2 and 4; a gong at every section's end; at the end a cheer (finished) or two falling bonang notes
 *   ("Coba lagi").
 */
import type { SoundRef } from '@/lib/audio/core';
import { GONG_HZ, bemStep } from '@/lib/audio/pitch';
import type { Cue } from '@/lib/audio/scheduler';
import { COUNT_IN_BEATS } from './rules';
import type { Chart, ChartNote, Song } from './types';

export const LAGU_SOUND_GROUP = 'lagu-daerah';

export type InstrumentId = 'gambang' | 'bonang' | 'saron' | 'siter' | 'kendang';

/** The lanes' instruments per lane count, left (low) to right (high). */
export const LANE_INSTRUMENTS: Readonly<Record<number, readonly InstrumentId[]>> = {
  1: ['kendang'],
  2: ['bonang', 'saron'],
  3: ['gambang', 'bonang', 'saron'],
  4: ['gambang', 'bonang', 'saron', 'siter'],
};

export const INSTRUMENT_NAMES: Readonly<Record<InstrumentId, string>> = {
  gambang: 'Gambang',
  bonang: 'Bonang',
  saron: 'Saron',
  siter: 'Siter',
  kendang: 'Kendang',
};

export interface GameSound {
  ref: SoundRef;
  gain: number;
  pan?: number;
  delay?: number;
  wet?: number;
  bus?: 'sfx' | 'music';
  /** Cut the sound after this many seconds (with a short release). */
  dur?: number;
}

/** The instrument's sound for a pitch. */
export function instrumentRef(inst: InstrumentId, hz: number): SoundRef {
  switch (inst) {
    case 'gambang':
      return { id: 'gambang', hz: round(hz) };
    case 'bonang':
      return { id: 'bonang', hz: round(hz) };
    case 'saron':
      return { id: 'saron', hz: round(hz) };
    case 'siter':
      return { id: 'kecapi', hz: round(hz) };
    default:
      return { id: 'dang' };
  }
}

const round = (hz: number) => Math.round(hz * 100) / 100;

/** Pan of a lane (−0.45 … 0.45). */
export function lanePan(lane: number, lanes: number): number {
  return lanes <= 1 ? 0 : -0.45 + (0.9 * lane) / (lanes - 1);
}

/** The sound of a tap on a lane: the hit note's pitch (or, for a stray tap, `hz` softer). */
export function hitSound(lane: number, lanes: number, hz: number, stray = false): GameSound {
  const inst = LANE_INSTRUMENTS[lanes]?.[lane] ?? 'saron';
  const gain = inst === 'kendang' ? 0.42 : inst === 'gambang' ? 0.5 : inst === 'siter' ? 0.42 : 0.36;
  return { ref: instrumentRef(inst, hz), gain: stray ? gain * 0.4 : gain, pan: lanePan(lane, lanes), wet: 0.18, bus: 'sfx' };
}

/** The suling guide note of a song note (octave up: the flute's own register). */
export function guideSound(hz: number, dur: number, listenMode: boolean): GameSound {
  return { ref: { id: 'suling', hz: round(hz * 2), len: 2 }, gain: listenMode ? 0.24 : 0.13, wet: 0.3, bus: 'music', dur: Math.max(0.12, Math.min(2, dur * 0.95)) };
}

/** A planned sound at a song time (s): the backing and the guide, before they are scheduled. */
export interface PlannedSound {
  at: number;
  sound: GameSound;
  kind: 'guide' | 'kendang' | 'clap' | 'countIn' | 'gong';
  /** The song note a guide note belongs to (to fade it when the player hits that note). */
  note?: number;
  /** Stable key, so a sound is never scheduled twice. */
  key: string;
}

/** The backing and the guide planned for song times in [from, to). Song time 0 = the first beat. */
/**
 * The sounds of song time [from, to). `lite` (Phase 43, low device tiers and phones): the minimal layers, i.e. the
 * count-in, the dang on each bar, the guide and the gongs (no claps, no tak on beat 3): fewer voices and fewer nodes.
 */
export function planSounds(song: Song, chart: Chart, from: number, to: number, opts: { lite?: boolean } = {}): PlannedSound[] {
  const lite = !!opts.lite;
  const out: PlannedSound[] = [];
  const spb = song.spb;
  const listen = chart.mode === 'dengar';
  const bpb = song.beatsPerBar;
  // count-in and the beats
  const firstBeat = Math.ceil(from / spb - 1e-9);
  for (let b = Math.max(-COUNT_IN_BEATS, firstBeat); b * spb < to - 1e-9 && b < song.totalBeats; b += 1) {
    const at = b * spb;
    if (at < from - 1e-9) continue;
    if (b < 0) {
      out.push({ at, kind: 'countIn', key: `c${b}`, sound: { ref: { id: 'tak' }, gain: b === -COUNT_IN_BEATS ? 0.2 : 0.15, bus: 'music' } });
      continue;
    }
    const inBar = b % bpb;
    if (inBar === 0) out.push({ at, kind: 'kendang', key: `k${b}`, sound: { ref: { id: 'dang' }, gain: listen ? 0.12 : 0.15, bus: 'music' } });
    else if (!lite && bpb === 4 && inBar === 2) out.push({ at, kind: 'kendang', key: `k${b}`, sound: { ref: { id: 'tak' }, gain: 0.08, bus: 'music' } });
    if (!lite && (bpb === 4 ? inBar % 2 === 1 : inBar > 0)) out.push({ at, kind: 'clap', key: `p${b}`, sound: { ref: { id: 'clap' }, gain: 0.07, bus: 'music', pan: inBar === 1 ? -0.3 : 0.3 } });
  }
  for (const n of song.notes) {
    if (n.time < from - 1e-9 || n.time >= to - 1e-9) continue;
    out.push({ at: n.time, kind: 'guide', note: n.index, key: `g${n.index}`, sound: guideSound(n.hz, n.dur, listen) });
  }
  for (const s of song.sections) {
    if (s.end >= from - 1e-9 && s.end < to - 1e-9) out.push({ at: s.end, kind: 'gong', key: `s${s.order}`, sound: { ref: { id: 'gong', hz: GONG_HZ }, gain: 0.42, wet: 0.3, bus: 'music' } });
  }
  return out.sort((a, b) => a.at - b.at);
}

const WIN_NOTES = [bemStep(5), bemStep(7), bemStep(9)];
const LOSE_NOTES = [bemStep(4), bemStep(2)];

/** The end: a cheer and a rising phrase (finished), or two falling bonang notes ("Coba lagi"). */
export function endSounds(failed: boolean): GameSound[] {
  if (failed) return [{ ref: { id: 'aduh' }, gain: 0.22 }, ...LOSE_NOTES.map((hz, i) => ({ ref: { id: 'bonang' as const, hz }, gain: 0.22, delay: 0.5 + i * 0.3, wet: 0.3, bus: 'music' as const }))];
  return [{ ref: { id: 'cheer' }, gain: 0.42, wet: 0.2, delay: 0.2 }, ...WIN_NOTES.map((hz, i) => ({ ref: { id: 'saron' as const, hz }, gain: 0.26, delay: 0.5 + i * 0.16, wet: 0.3, bus: 'music' as const }))];
}

/** A combo milestone: a short sparkle. */
export const COMBO_SOUND: GameSound = { ref: { id: 'sparkle', notes: [bemStep(5, 1), bemStep(7, 1), bemStep(9, 1)] }, gain: 0.12, wet: 0.35 };

/** Every sound a song can play in a mode (rendered once per page). */
export function laguSoundList(song: Song, chart: Chart): SoundRef[] {
  const pitches = [...new Set(song.notes.map((n) => n.hz))];
  const refs: SoundRef[] = [{ id: 'dang' }, { id: 'tak' }, { id: 'clap' }, { id: 'gong', hz: GONG_HZ }];
  for (const hz of pitches) refs.push(guideSound(hz, 1, false).ref);
  for (const inst of LANE_INSTRUMENTS[chart.lanes] ?? []) for (const hz of pitches) refs.push(instrumentRef(inst, hz));
  refs.push(COMBO_SOUND.ref, ...endSounds(false).map((s) => s.ref), ...endSounds(true).map((s) => s.ref));
  const seen = new Set<string>();
  return refs.filter((r) => {
    const k = JSON.stringify(r);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** The chart note a lane input is closest to (for a stray tap's pitch): the nearest note in time on that lane. */
export function nearestPitch(chart: Chart, lane: number, at: number): number {
  let best: ChartNote | null = null;
  for (const n of chart.notes) if (n.lane === lane && (!best || Math.abs(n.time - at) < Math.abs(best.time - at))) best = n;
  return best?.hz ?? chart.notes[0]?.hz ?? 262;
}

export interface RecordedHit {
  /** Song time the hit sound was scheduled for. */
  at: number;
  lane: number;
  hz: number;
  stray: boolean;
  /** The song note it hit (its guide note is faded). */
  note?: number;
}

/** The guide's release when it is cut to its note (ms). */
export const GUIDE_RELEASE_MS = 60;

/**
 * A whole round as a cue sheet for the offline render: the planned backing and guide, every recorded hit, and the end.
 * WAV time 0 = song time −COUNT_IN beats (the first count-in tap). `only: 'hits'` renders the hits alone (the timing
 * check finds their onsets).
 */
export function roundCueSheet(song: Song, chart: Chart, hits: readonly RecordedHit[], end: { at: number; failed: boolean } | null, only?: 'hits'): Cue[] {
  const t0 = -COUNT_IN_BEATS * song.spb;
  const cues: Cue[] = [];
  let n = 0;
  const add = (at: number, s: GameSound, beat: string) => {
    cues.push({ id: `c${(n += 1)}`, at: Math.round((at - t0 + (s.delay ?? 0)) * 1000), ref: s.ref, bus: s.bus ?? 'sfx', gain: s.gain, pan: s.pan, wet: s.wet, scene: 'run', beat, ...(s.dur ? { dur: Math.round(s.dur * 1000), release: GUIDE_RELEASE_MS } : {}) });
  };
  // a hit note's guide fades out live; offline it is simply left out
  const hitNotes = new Set<number>();
  for (const h of hits) {
    add(h.at, hitSound(h.lane, chart.lanes, h.hz, h.stray), 'hit');
    if (!h.stray && h.note !== undefined) hitNotes.add(h.note);
  }
  if (only !== 'hits') {
    const stop = end ? end.at : chart.duration;
    for (const p of planSounds(song, chart, t0, stop + 1e-6)) if (p.kind !== 'guide' || !hitNotes.has(p.note!)) add(p.at, p.sound, p.kind);
    if (end) for (const s of endSounds(end.failed)) add(end.at, s, 'end');
  }
  cues.sort((a, b) => a.at - b.at);
  return cues;
}
