/**
 * The documented TYPICAL PLAYER of Lagu Daerah (Phase 42): used to tune rules.ts (the Phase 42 report, "Tuning") and by
 * `?debug=1` autoplay. Deterministic for a seed (its own mulberry32, separate from everything else).
 *
 * Model (every number in `TYPICAL_PLAYER` and `INPUT_PROFILES`):
 * - Timing: each tap lands at the note's time + `bias` + a normal error of `sd` seconds; both per input type, AFTER
 *   the default compensation (touch +30 ms, mouse and keyboard 0), so they are what is left over. The error grows on
 *   crowded passages (`crowd`: × 1.15 when the previous hit is less than 0.35 s before, × 1.35 under 0.2 s) and with
 *   the lanes to watch (`laneLoad`: × 1.1 with three lanes, × 1.4 with four).
 * - Lapses: a single note is not tapped with `lapse`; a lapse STREAK (lost the line, looked away) starts with
 *   `streakStart` per note and lasts `streakNotes` notes.
 * - Wrong lane: with `wrongLane[lanes]` per note the tap goes to the neighbouring lane (a stray tap: the note is missed).
 * - Holds: let go too early with `earlyRelease` (somewhere in the first 30 to 80 % of the hold), else `releaseLate` s
 *   after the end.
 */
import { buildChart } from './chart';
import { accuracyOf, createGame, stepGame } from './engine';
import { createRng, gaussian, type Rng } from './random';
import type { Chart, Counts, GameState, LaneInput, PlayMode, Song } from './types';

export type InputType = 'keyboard' | 'mouse' | 'touch';

export interface InputProfile {
  /** Mean error (s, positive = late) and its standard deviation (s). */
  bias: number;
  sd: number;
}

export const INPUT_PROFILES: Readonly<Record<InputType, InputProfile>> = {
  keyboard: { bias: 0.006, sd: 0.026 },
  mouse: { bias: 0.01, sd: 0.028 },
  touch: { bias: 0.012, sd: 0.031 },
};

export interface PlayerProfile {
  lapse: number;
  streakStart: number;
  streakNotes: readonly [number, number];
  wrongLane: Readonly<Record<number, number>>;
  crowd: readonly [number, number];
  /** The timing spread grows with the lanes to watch: a factor per lane count. */
  laneLoad: Readonly<Record<number, number>>;
  earlyRelease: number;
  releaseLate: number;
}

export const TYPICAL_PLAYER: PlayerProfile = {
  lapse: 0.02,
  streakStart: 0.006,
  streakNotes: [4, 12],
  wrongLane: { 1: 0, 2: 0.006, 3: 0.014, 4: 0.045 },
  crowd: [1.15, 1.35],
  laneLoad: { 1: 1, 2: 1, 3: 1.1, 4: 1.4 },
  earlyRelease: 0.1,
  releaseLate: 0.04,
};

/** Every input the player will make in a song, in time order (song time, the offsets already applied). */
export function planInputs(chart: Chart, seed: number, input: InputType = 'touch', profile: PlayerProfile = TYPICAL_PLAYER): LaneInput[] {
  const rng: Rng = createRng(seed ^ 0x5a17);
  const p = INPUT_PROFILES[input];
  const out: LaneInput[] = [];
  let streak = 0;
  chart.notes.forEach((n, i) => {
    if (streak > 0) {
      streak -= 1;
      return;
    }
    if (rng() < profile.streakStart) {
      const [a, b] = profile.streakNotes;
      streak = a + Math.floor(rng() * (b - a + 1)) - 1;
      return;
    }
    if (rng() < profile.lapse) return;
    const gap = i > 0 ? n.time - chart.notes[i - 1].time : Infinity;
    const crowd = gap < 0.2 ? profile.crowd[1] : gap < 0.35 ? profile.crowd[0] : 1;
    const sd = p.sd * crowd * (profile.laneLoad[chart.lanes] ?? 1);
    const at = n.time + p.bias + gaussian(rng) * sd;
    let lane = n.lane;
    if (chart.lanes > 1 && rng() < (profile.wrongLane[chart.lanes] ?? 0)) lane = n.lane === 0 ? 1 : n.lane === chart.lanes - 1 ? n.lane - 1 : n.lane + (rng() < 0.5 ? -1 : 1);
    out.push({ kind: 'down', lane, at });
    if (n.hold > 0) {
      const up = rng() < profile.earlyRelease ? n.time + n.hold * (0.3 + rng() * 0.5) : n.time + n.hold + profile.releaseLate;
      out.push({ kind: 'up', lane, at: Math.max(at + 0.02, up) });
    } else out.push({ kind: 'up', lane, at: at + 0.08 });
  });
  return out.sort((a, b) => a.at - b.at);
}

/** Every note hit exactly on time and held to its end (the timing check: scheduled hits = chart times). */
export function perfectInputs(chart: Chart): LaneInput[] {
  const out: LaneInput[] = [];
  for (const n of chart.notes) out.push({ kind: 'down', lane: n.lane, at: n.time }, { kind: 'up', lane: n.lane, at: n.time + (n.hold > 0 ? n.hold + 0.02 : 0.08) });
  return out.sort((a, b) => a.at - b.at);
}

/** The autoplay of `?debug=1`: hands out the planned inputs whose moment has come (song time `now`). */
export function createSimPlayer(chart: Chart, seed: number, input: InputType | 'perfect' = 'touch'): (now: number) => LaneInput[] {
  const plan = input === 'perfect' ? perfectInputs(chart) : planInputs(chart, seed, input);
  let k = 0;
  return (now) => {
    const out: LaneInput[] = [];
    while (k < plan.length && plan[k].at <= now) out.push(plan[k++]);
    return out;
  };
}

export interface SimResult {
  accuracy: number;
  finished: boolean;
  score: number;
  bestCombo: number;
  counts: Counts;
  /** Song time (s) when the song ended (the end, or the moment the meter emptied). */
  endedAt: number;
}

/** One whole song by the typical player (headless): the inputs applied in small steps, like frames. */
export function simulate(song: Song, mode: PlayMode, seed: number, input: InputType = 'touch', profile: PlayerProfile = TYPICAL_PLAYER): SimResult {
  const chart = buildChart(song, mode);
  const s: GameState = createGame(chart);
  const plan = planInputs(chart, seed, input, profile);
  let k = 0;
  let endedAt = chart.duration;
  for (let t = -1; t <= chart.duration + 1 && !s.over; t += 1 / 60) {
    const batch: LaneInput[] = [];
    while (k < plan.length && plan[k].at <= t) batch.push(plan[k++]);
    for (const e of stepGame(s, t, batch)) if (e.type === 'over') endedAt = e.at;
  }
  return { accuracy: accuracyOf(s), finished: s.over && !s.failed, score: s.score, bestCombo: s.bestCombo, counts: { ...s.counts }, endedAt };
}
