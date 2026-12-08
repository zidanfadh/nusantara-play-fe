/**
 * Charts of Lagu Daerah (Phase 42): which sung notes the player taps, on which lane, generated from the melody. Pure and
 * deterministic (the same song and mode always give the same chart).
 *
 * - Mudah (2 lanes): notes that start on a strong beat (beat 1 and 3 in 4/4, beat 1 otherwise) or last two beats or
 *   more, at least `minGap` apart.
 * - Sedang (3 lanes): most notes: every note except an off-beat note that repeats the previous note's pitch and
 *   (Phase 43) an even share of the weak-beat notes (`mostNotes`), so it charts about 75 to 85 % of Sulit's notes.
 * - Sulit (4 lanes): every note; notes of `holdMinBeats` beats or longer become holds (tap, keep pressed, let go).
 * - Mode dengar (1 lane): every strong beat of the song (tap with the kendang), whatever the melody does.
 *
 * Lanes follow the melodic contour: the pitch's place between the song's lowest and highest charted note picks the lane
 * (higher → further right); a step up (down) from the previous hit moves at least one lane right (left) when it
 * would otherwise stay, a repeated pitch stays in its lane; a hold keeps its lane free until it ends. A song may place
 * single notes by hand (`laneOverrides[mode][note index]`).
 */
import { MODES } from './rules';
import type { Chart, ChartNote, PlayMode, Song, SongNote } from './types';

/** The strong beats of a bar (positions in beats from the downbeat). */
export function strongBeats(beatsPerBar: number): number[] {
  return beatsPerBar === 4 ? [0, 2] : [0];
}

const onStrongBeat = (n: SongNote, beatsPerBar: number) => strongBeats(beatsPerBar).some((b) => Math.abs(n.inBar - b) < 1e-6);
const onBeat = (n: SongNote) => Math.abs(n.inBar - Math.round(n.inBar)) < 1e-6;

/** A weak beat: on a beat, not a strong one (beats 2 and 4 in 4/4; 2 and 3 in 3/4). */
const onWeakBeat = (n: SongNote, beatsPerBar: number) => onBeat(n) && !onStrongBeat(n, beatsPerBar);

/**
 * Sedang (Phase 43, owner): every note except (a) an off-beat note repeating the previous pitch (Phase 42) and (b) a
 * deterministic share `weakDrop` of the weak-beat notes, spread evenly through the song by an accumulator. Never two
 * left-out notes in a row and never the first note of a lyric line (nor the song's first note).
 */
export function mostNotes(all: readonly SongNote[], beatsPerBar: number, weakDrop: number): SongNote[] {
  const out: SongNote[] = [];
  let acc = 0;
  let prevDropped = false;
  all.forEach((n, i) => {
    const lineStart = i === 0 || all[i - 1].line !== n.line;
    let drop = false;
    if (!lineStart && !prevDropped) {
      if (!onBeat(n) && all[i - 1].rank === n.rank) drop = true;
      else if (weakDrop > 0 && onWeakBeat(n, beatsPerBar)) {
        acc += weakDrop;
        if (acc >= 1 - 1e-9) {
          acc -= 1;
          drop = true;
        }
      }
    }
    if (!drop) out.push(n);
    prevDropped = drop;
  });
  return out;
}

/** The song notes a mode charts (not used for Mode dengar). */
export function chartedNotes(song: Song, mode: PlayMode): SongNote[] {
  const rules = MODES[mode];
  const all = song.notes;
  let picked: SongNote[];
  if (rules.density === 'strong') picked = all.filter((n) => onStrongBeat(n, song.beatsPerBar) || n.beats >= 2);
  else if (rules.density === 'most') picked = mostNotes(all, song.beatsPerBar, rules.weakDrop);
  else picked = [...all];
  if (rules.minGap > 0) {
    const out: SongNote[] = [];
    for (const n of picked) if (!out.length || n.time - out[out.length - 1].time >= rules.minGap - 1e-9) out.push(n);
    picked = out;
  }
  return picked;
}

/** Lanes for a sequence of pitch ranks (pure; exported for the tests). `holdsUntil[i]` = the time note i's hold ends. */
export function contourLanes(ranks: readonly number[], lanes: number, times?: readonly number[], holdEnds?: readonly number[]): number[] {
  if (lanes <= 1) return ranks.map(() => 0);
  const lo = Math.min(...ranks);
  const hi = Math.max(...ranks);
  const out: number[] = [];
  /** Per lane: the time until which a hold occupies it. */
  const busy = new Array<number>(lanes).fill(-Infinity);
  ranks.forEach((r, i) => {
    let lane = hi === lo ? Math.floor(lanes / 2) : Math.round(((r - lo) / (hi - lo)) * (lanes - 1));
    if (i > 0) {
      const prev = out[i - 1];
      const pr = ranks[i - 1];
      if (r > pr && lane <= prev) lane = Math.min(lanes - 1, prev + 1);
      else if (r < pr && lane >= prev) lane = Math.max(0, prev - 1);
      else if (r === pr) lane = prev;
    }
    const t = times?.[i] ?? 0;
    if (times && busy[lane] > t) {
      // the lane is held: the nearest free lane, towards the contour's direction first
      const dir = i > 0 && r < ranks[i - 1] ? -1 : 1;
      for (let d = 1; d < lanes; d += 1) {
        const a = lane + dir * d;
        const b = lane - dir * d;
        if (a >= 0 && a < lanes && busy[a] <= t) {
          lane = a;
          break;
        }
        if (b >= 0 && b < lanes && busy[b] <= t) {
          lane = b;
          break;
        }
      }
    }
    if (holdEnds && holdEnds[i] > t) busy[lane] = holdEnds[i];
    out.push(lane);
  });
  return out;
}

/** The chart of a song in a mode. */
export function buildChart(song: Song, mode: PlayMode): Chart {
  const rules = MODES[mode];
  const beats: number[] = [];
  for (let b = 0; b < song.totalBeats - 1e-9; b += 1) beats.push(b * song.spb);
  let notes: ChartNote[];
  if (rules.density === 'beats') {
    const strong = strongBeats(song.beatsPerBar);
    notes = [];
    for (let b = 0; b < song.totalBeats - 1e-9; b += 1) {
      if (!strong.includes(b % song.beatsPerBar)) continue;
      const t = b * song.spb;
      // the pitch heard at that beat (the tap plays it softly), or the last one before it
      const at = [...song.notes].reverse().find((n) => n.time <= t + 1e-6);
      notes.push({ id: notes.length, note: -1, lane: 0, time: t, hold: 0, hz: at?.hz ?? song.notes[0]?.hz ?? 0, beat: b });
    }
  } else {
    const picked = chartedNotes(song, mode);
    const holds = picked.map((n) => (n.beats >= rules.holdMinBeats ? (n.beats - 0.5) * song.spb : 0));
    const lanes = contourLanes(
      picked.map((n) => n.rank),
      rules.lanes,
      picked.map((n) => n.time),
      picked.map((n, i) => n.time + holds[i]),
    );
    const overrides = song.source.laneOverrides?.[mode] ?? {};
    notes = picked.map((n, i) => {
      const o = overrides[n.index];
      const lane = typeof o === 'number' ? Math.max(0, Math.min(rules.lanes - 1, Math.round(o))) : lanes[i];
      return { id: i, note: n.index, lane, time: n.time, hold: holds[i], hz: n.hz };
    });
  }
  return { mode, lanes: rules.lanes, notes, beats, sections: song.sections, duration: song.duration };
}
