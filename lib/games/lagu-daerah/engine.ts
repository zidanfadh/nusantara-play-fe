/**
 * The judging engine of Lagu Daerah (Phase 42). Pure and deterministic: no clock of its own, no Date, no randomness,
 * no DOM. The page tells it the song time it has reached (`stepGame(s, now, inputs)`) and hands it the lane inputs
 * stamped with their OWN song time (the moment of the tap, the calibration offset already taken off), so a tap is
 * judged at the moment it happened, not when the frame got to it.
 *
 * - A "down" on a lane takes the earliest pending note of that lane within ±WINDOWS.meleset: |error| ≤ pas → "Pas!",
 *   ≤ bagus → "Bagus", else "Meleset". No note in reach = a stray tap (no penalty; the lane still sounds).
 * - A note not tapped by its time + WINDOWS.meleset is missed ("Meleset").
 * - A hold: the head is judged like a tap; then the lane must stay pressed until the end (a let-go within
 *   HOLD_RELEASE_GRACE of the end counts): "tahan" (+score) or "lepas" (combo breaks). A missed head loses the hold too.
 * - Combo, score (with the combo bonus), accuracy (Pas 1, Bagus 0.7, Meleset 0; a hold's end counts as one more item),
 *   and the "Semangat" meter: up on good taps, down on misses; on Sedang and Sulit an empty meter ends the song
 *   ("Coba lagi"); on Mudah and in Mode dengar it never goes below its floor, so the song always finishes.
 */
import { ACCURACY, COMBO_MILESTONES, HOLD_RELEASE_GRACE, METER_LOW, MODES, SCORE, WINDOWS, scoreFor } from './rules';
import type { Chart, GameEvent, GameState, HoldResult, Judgement, LaneInput } from './types';

export function createGame(chart: Chart): GameState {
  const m = MODES[chart.mode];
  return {
    mode: chart.mode,
    chart,
    time: -Infinity,
    results: new Array(chart.notes.length).fill(undefined),
    holdResults: new Array(chart.notes.length).fill(undefined),
    holding: new Array(chart.lanes).fill(-1),
    cursor: 0,
    combo: 0,
    bestCombo: 0,
    score: 0,
    counts: { pas: 0, bagus: 0, meleset: 0, tahan: 0, lepas: 0 },
    meter: m.meter.start,
    meterLowSaid: false,
    nextSection: 0,
    nextSectionEnd: 0,
    over: false,
    failed: false,
  };
}

/** A deep copy (tests, the debug hook). */
export function cloneGame(s: GameState): GameState {
  return {
    ...s,
    results: [...s.results],
    holdResults: [...s.holdResults],
    holding: [...s.holding],
    counts: { ...s.counts },
  };
}

/** Accuracy so far (%), over the judged items (taps and hold ends); 100 before anything was judged. */
export function accuracyOf(s: Readonly<GameState>): number {
  const c = s.counts;
  const items = c.pas + c.bagus + c.meleset + c.tahan + c.lepas;
  if (!items) return 100;
  const sum = c.pas * ACCURACY.pas + c.bagus * ACCURACY.bagus + c.tahan * ACCURACY.tahan;
  return (sum / items) * 100;
}

/** The judgement of a tap error (s). */
export function judgeError(err: number): Judgement {
  const a = Math.abs(err);
  return a <= WINDOWS.pas + 1e-9 ? 'pas' : a <= WINDOWS.bagus + 1e-9 ? 'bagus' : 'meleset';
}

function meterChange(s: GameState, delta: number, out: GameEvent[], at: number): void {
  const m = MODES[s.mode];
  s.meter = Math.min(1, Math.max(m.canFail ? 0 : m.floor, s.meter + delta));
  if (s.meter < METER_LOW && !s.meterLowSaid) {
    s.meterLowSaid = true;
    out.push({ type: 'meterLow' });
  } else if (s.meter >= METER_LOW + 0.15) s.meterLowSaid = false;
  if (m.canFail && s.meter <= 1e-9 && !s.over) {
    s.over = true;
    s.failed = true;
    out.push({ type: 'over', failed: true, at });
  }
}

function judge(s: GameState, id: number, j: Judgement, err: number, at: number, out: GameEvent[]): void {
  const note = s.chart.notes[id];
  s.results[id] = j;
  s.counts[j] += 1;
  const m = MODES[s.mode].meter;
  if (j === 'meleset') {
    s.combo = 0;
    if (note.hold > 0) {
      s.holdResults[id] = 'lepas';
      s.counts.lepas += 1;
    }
  } else {
    s.combo += 1;
    s.bestCombo = Math.max(s.bestCombo, s.combo);
    s.score += scoreFor(SCORE[j], s.combo);
  }
  out.push({ type: 'judge', id, lane: note.lane, judgement: j, err, at, combo: s.combo });
  if (j !== 'meleset' && COMBO_MILESTONES.includes(s.combo)) out.push({ type: 'combo', combo: s.combo });
  meterChange(s, j === 'pas' ? m.pas : j === 'bagus' ? m.bagus : -m.meleset, out, at);
}

function endHold(s: GameState, lane: number, result: HoldResult, at: number, out: GameEvent[]): void {
  const id = s.holding[lane];
  if (id < 0) return;
  s.holding[lane] = -1;
  s.holdResults[id] = result;
  s.counts[result] += 1;
  if (result === 'tahan') s.score += SCORE.tahan;
  else s.combo = 0;
  out.push({ type: 'holdEnd', id, lane, result, at });
  if (result === 'lepas') meterChange(s, -MODES[s.mode].meter.lepas, out, at);
}

/** Judges everything that is due by song time `t`: missed notes and holds that reached their end. */
function expire(s: GameState, t: number, out: GameEvent[]): void {
  const notes = s.chart.notes;
  for (let lane = 0; lane < s.holding.length; lane += 1) {
    const id = s.holding[lane];
    if (id >= 0 && notes[id].time + notes[id].hold <= t) endHold(s, lane, 'tahan', notes[id].time + notes[id].hold, out);
  }
  while (s.cursor < notes.length && s.results[s.cursor] !== undefined) s.cursor += 1;
  for (let i = s.cursor; i < notes.length && !s.over; i += 1) {
    const n = notes[i];
    if (n.time + WINDOWS.meleset >= t) break;
    if (s.results[i] === undefined) judge(s, i, 'meleset', Infinity, n.time + WINDOWS.meleset, out);
  }
  while (s.cursor < notes.length && s.results[s.cursor] !== undefined) s.cursor += 1;
}

function sectionEvents(s: GameState, t: number, out: GameEvent[]): void {
  const secs = s.chart.sections;
  while (s.nextSection < secs.length && secs[s.nextSection].start <= t) {
    const sec = secs[s.nextSection];
    out.push({ type: 'section', order: sec.order, label: sec.label, at: sec.start });
    s.nextSection += 1;
  }
  while (s.nextSectionEnd < secs.length && secs[s.nextSectionEnd].end <= t) {
    out.push({ type: 'sectionEnd', order: secs[s.nextSectionEnd].order, at: secs[s.nextSectionEnd].end });
    s.nextSectionEnd += 1;
  }
}

/**
 * Advances to song time `now` with the inputs that happened since the last step (each with its own song time). Inputs
 * are applied in time order; everything due before an input is judged first. Returns the events in order.
 */
export function stepGame(s: GameState, now: number, inputs: readonly LaneInput[] = []): GameEvent[] {
  const out: GameEvent[] = [];
  if (s.over) return out;
  const sorted = [...inputs].sort((a, b) => a.at - b.at);
  for (const input of sorted) {
    if (s.over) break;
    const at = input.at;
    expire(s, at, out);
    sectionEvents(s, at, out);
    if (s.over) break;
    if (input.lane < 0 || input.lane >= s.chart.lanes) continue;
    if (input.kind === 'up') {
      const id = s.holding[input.lane];
      if (id >= 0) {
        const end = s.chart.notes[id].time + s.chart.notes[id].hold;
        endHold(s, input.lane, at >= end - HOLD_RELEASE_GRACE ? 'tahan' : 'lepas', at, out);
      }
      continue;
    }
    // down: the earliest pending note of this lane in reach
    let target = -1;
    for (let i = s.cursor; i < s.chart.notes.length; i += 1) {
      const n = s.chart.notes[i];
      if (n.time - WINDOWS.meleset > at) break;
      if (n.lane === input.lane && s.results[i] === undefined && Math.abs(at - n.time) <= WINDOWS.meleset + 1e-9) {
        target = i;
        break;
      }
    }
    if (target < 0) {
      out.push({ type: 'stray', lane: input.lane, at });
      continue;
    }
    const err = at - s.chart.notes[target].time;
    const j = judgeError(err);
    judge(s, target, j, err, at, out);
    if (j !== 'meleset' && s.chart.notes[target].hold > 0 && !s.over) {
      // a second head on a lane that is still held ends the old hold first (cannot happen with chart.ts lanes)
      if (s.holding[input.lane] >= 0) endHold(s, input.lane, 'lepas', at, out);
      s.holding[input.lane] = target;
      out.push({ type: 'holdStart', id: target, lane: input.lane });
    }
  }
  if (!s.over) {
    expire(s, now, out);
    sectionEvents(s, now, out);
  }
  s.time = Math.max(s.time, now);
  if (!s.over && now >= s.chart.duration && s.cursor >= s.chart.notes.length && s.holding.every((h) => h < 0)) {
    s.over = true;
    out.push({ type: 'over', failed: false, at: now });
  }
  return out;
}

/** Notes left to judge (for the end of the song: the last note's window). */
export function pendingCount(s: Readonly<GameState>): number {
  return s.results.filter((r) => r === undefined).length;
}
