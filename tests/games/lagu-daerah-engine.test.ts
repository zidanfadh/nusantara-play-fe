import { describe, expect, it } from 'vitest';
import { CALIBRATION, TOUCH_DEFAULT_OFFSET_MS, calibrationResult, clampOffset, tapOffsetMs } from '@/lib/games/lagu-daerah/calibration';
import { buildChart, chartedNotes, contourLanes, strongBeats } from '@/lib/games/lagu-daerah/chart';
import { heardTime, pauseClock, rebaseClock, resumeClock, songAt, startClock, timeAt } from '@/lib/games/lagu-daerah/clock';
import { accuracyOf, cloneGame, createGame, judgeError, stepGame } from '@/lib/games/lagu-daerah/engine';
import { MODES, WINDOWS, scoreFor, starsFor } from '@/lib/games/lagu-daerah/rules';
import { perfectInputs, planInputs, simulate } from '@/lib/games/lagu-daerah/sim-player';
import { songBySlug } from '@/lib/games/lagu-daerah/songs';
import { TOUCH_DEFAULT_OFFSET_MS as EGRANG_TOUCH } from '@/lib/games/egrang/calibration';
import type { Chart, GameEvent, LaneInput, Song } from '@/lib/games/lagu-daerah/types';

const song = songBySlug('cublak-cublak-suweng') as Song;
const tap = (lane: number, at: number): LaneInput => ({ kind: 'down', lane, at });
const up = (lane: number, at: number): LaneInput => ({ kind: 'up', lane, at });

/** A tiny hand-made chart (lanes, holds) for the judging tests. */
function chartOf(notes: { t: number; lane?: number; hold?: number }[], mode: Chart['mode'] = 'sedang', duration = 10): Chart {
  return {
    mode,
    lanes: MODES[mode].lanes,
    notes: notes.map((n, i) => ({ id: i, note: i, lane: n.lane ?? 0, time: n.t, hold: n.hold ?? 0, hz: 440 })),
    beats: [],
    sections: [{ order: 0, label: 'Bait', kind: 'bait', start: 0, end: duration }],
    duration,
  };
}

describe('Lagu Daerah: charts (Phase 42)', () => {
  it('are deterministic and follow the difficulty: lanes, density, holds', () => {
    for (const mode of ['mudah', 'sedang', 'sulit', 'dengar'] as const) {
      const a = buildChart(song, mode);
      expect(JSON.stringify(buildChart(songBySlug('cublak-cublak-suweng')!, mode))).toBe(JSON.stringify(a));
      expect(a.lanes).toBe(MODES[mode].lanes);
      for (const n of a.notes) {
        expect(n.lane).toBeGreaterThanOrEqual(0);
        expect(n.lane).toBeLessThan(a.lanes);
      }
      for (let i = 1; i < a.notes.length; i += 1) expect(a.notes[i].time).toBeGreaterThan(a.notes[i - 1].time);
      // every lane is used
      expect(new Set(a.notes.map((n) => n.lane)).size).toBe(a.lanes);
    }
    const [m, s, h, d] = (['mudah', 'sedang', 'sulit', 'dengar'] as const).map((x) => buildChart(song, x));
    // Phase 43 (owner): Sedang leaves out half of the weak-beat notes (117 of Sulit's 147, 79.6 %); Sulit keeps every note
    expect([m.notes.length, s.notes.length, h.notes.length, d.notes.length]).toEqual([75, 117, 147, 84]);
    expect(s.notes.length / h.notes.length).toBeGreaterThanOrEqual(0.75);
    expect(s.notes.length / h.notes.length).toBeLessThanOrEqual(0.85);
    // what Sedang leaves out: weak-beat notes only, never two in a row, never a lyric line's first note
    const kept = new Set(chartedNotes(song, 'sedang').map((n) => n.index));
    song.notes.forEach((n, i) => {
      if (kept.has(n.index)) return;
      expect([1, 3]).toContain(n.inBar);
      expect(i === 0 || song.notes[i - 1].line !== n.line).toBe(false);
      expect(kept.has(song.notes[i - 1].index)).toBe(true);
    });
    expect(h.notes.length).toBe(song.notes.length); // Sulit: all notes
    expect(m.notes.length).toBeLessThan(s.notes.length);
    expect(h.notes.filter((n) => n.hold > 0).length).toBe(12); // the long notes (2 and 3 beats), four per section
    expect([...m.notes, ...s.notes, ...d.notes].every((n) => n.hold === 0)).toBe(true);
    // Mudah: strong beats or long notes, never closer than its minimum gap
    for (const n of chartedNotes(song, 'mudah')) expect(strongBeats(4).includes(n.inBar) || n.beats >= 2).toBe(true);
    for (let i = 1; i < m.notes.length; i += 1) expect(m.notes[i].time - m.notes[i - 1].time).toBeGreaterThanOrEqual(MODES.mudah.minGap - 1e-9);
    // Mode dengar: beat 1 and 3 of every bar
    expect(d.notes.map((n) => n.beat).slice(0, 4)).toEqual([0, 2, 4, 6]);
    expect(d.notes.every((n) => n.lane === 0)).toBe(true);
  });

  it('lanes follow the melodic contour (higher → right, steps move, repeats stay) and holds keep their lane free', () => {
    expect(contourLanes([0, 1, 2, 3, 4], 4)).toEqual([0, 1, 2, 3, 3]);
    expect(contourLanes([4, 3, 2, 1, 0], 4)).toEqual([3, 2, 1, 0, 0]);
    expect(contourLanes([2, 2, 2], 3)).toEqual([1, 1, 1]);
    // a repeated pitch stays where it is
    expect(contourLanes([0, 1, 1, 1], 3)).toEqual([0, 2, 2, 2]); // the highest pitch takes the rightmost lane
    // a hold on lane 3 until t=2 pushes the next note (the same top pitch) to the nearest free lane
    expect(contourLanes([0, 4, 4], 4, [0, 1, 1.5], [0, 2, 1.5])).toEqual([0, 3, 2]);
    expect(contourLanes([1, 2], 1)).toEqual([0, 0]);
    const chart = buildChart(song, 'sulit');
    for (let i = 1; i < chart.notes.length; i += 1) {
      const a = song.notes[chart.notes[i - 1].note];
      const b = song.notes[chart.notes[i].note];
      if (b.rank > a.rank) expect(chart.notes[i].lane).toBeGreaterThanOrEqual(chart.notes[i - 1].lane);
      if (b.rank < a.rank) expect(chart.notes[i].lane).toBeLessThanOrEqual(chart.notes[i - 1].lane);
    }
  });

  it('a song can place notes by hand (laneOverrides)', () => {
    const custom: Song = { ...song, source: { ...song.source, laneOverrides: { sedang: { 0: 2, 1: 9 } } } };
    const c = buildChart(custom, 'sedang');
    expect(c.notes[0].lane).toBe(2);
    expect(c.notes[1].lane).toBe(2); // clamped into the lanes
    expect(buildChart(song, 'sedang').notes[0].lane).not.toBe(2);
  });
});

describe('Lagu Daerah: judging (Phase 42)', () => {
  it('windows: Pas ±50 ms, Bagus ±100 ms, Meleset ±150 ms; beyond that a stray tap', () => {
    expect(WINDOWS).toEqual({ pas: 0.05, bagus: 0.1, meleset: 0.15 });
    expect(judgeError(0)).toBe('pas');
    expect(judgeError(0.05)).toBe('pas');
    expect(judgeError(-0.0501)).toBe('bagus');
    expect(judgeError(0.1)).toBe('bagus');
    expect(judgeError(-0.12)).toBe('meleset');
    const s = createGame(chartOf([{ t: 1 }, { t: 2 }, { t: 3 }, { t: 4 }]));
    const ev = stepGame(s, 5, [tap(0, 1.03), tap(0, 2.08), tap(0, 2.88), tap(0, 3.7)]);
    const judged = ev.filter((e): e is Extract<GameEvent, { type: 'judge' }> => e.type === 'judge');
    expect(judged.map((e) => e.judgement)).toEqual(['pas', 'bagus', 'meleset', 'meleset']);
    expect(judged[0].err).toBeCloseTo(0.03, 9);
    expect(judged[2].err).toBeCloseTo(-0.12, 9);
    // 3.7 is 300 ms early: a stray tap; note 4 is missed when its window passes
    expect(ev.some((e) => e.type === 'stray' && e.at === 3.7)).toBe(true);
    expect(judged[3]).toMatchObject({ id: 3, err: Infinity });
    expect(s.counts).toEqual({ pas: 1, bagus: 1, meleset: 2, tahan: 0, lepas: 0 });
  });

  it('a tap takes the earliest pending note of ITS lane only; a wrong lane is a stray tap', () => {
    const s = createGame(chartOf([{ t: 1, lane: 0 }, { t: 1.1, lane: 0 }, { t: 1.1, lane: 2 }]));
    const ev = stepGame(s, 1.12, [tap(0, 1.08), tap(1, 1.1)]);
    expect(ev.find((e) => e.type === 'judge')).toMatchObject({ id: 0, judgement: 'bagus' });
    expect(ev.some((e) => e.type === 'stray' && e.lane === 1)).toBe(true);
    expect(s.results).toEqual(['bagus', undefined, undefined]);
  });

  it('judges each tap at its own moment, whatever the frame (one big step = many small ones)', () => {
    const chart = buildChart(song, 'sedang');
    const plan = planInputs(chart, 7, 'touch');
    const big = createGame(chart);
    stepGame(big, chart.duration + 1, plan);
    const small = createGame(chart);
    let k = 0;
    for (let t = -1; t <= chart.duration + 1; t += 1 / 15) {
      const batch: LaneInput[] = [];
      while (k < plan.length && plan[k].at <= t) batch.push(plan[k++]);
      stepGame(small, t, batch);
    }
    stepGame(small, chart.duration + 1, plan.slice(k));
    if (!big.failed) {
      expect(small.results).toEqual(big.results);
      expect(small.score).toBe(big.score);
    }
    expect(small.failed).toBe(big.failed);
  });

  it('holds: held to the end = tahan (+score), let go early = lepas (combo breaks); a missed head loses the hold', () => {
    const s = createGame(chartOf([{ t: 1, hold: 1 }, { t: 3, hold: 1 }, { t: 5, hold: 1 }], 'sulit'));
    let ev = stepGame(s, 1.5, [tap(0, 1.01)]);
    expect(ev.map((e) => e.type)).toContain('holdStart');
    ev = stepGame(s, 2.2, [up(0, 1.95)]); // within the 120 ms grace before the end (2.0)
    expect(ev.find((e) => e.type === 'holdEnd')).toMatchObject({ result: 'tahan' });
    stepGame(s, 3.5, [tap(0, 3.0)]);
    ev = stepGame(s, 3.6, [up(0, 3.4)]);
    expect(ev.find((e) => e.type === 'holdEnd')).toMatchObject({ result: 'lepas' });
    expect(s.combo).toBe(0);
    stepGame(s, 7, []); // the third head is never tapped
    expect(s.holdResults).toEqual(['tahan', 'lepas', 'lepas']);
    expect(s.counts).toEqual({ pas: 2, bagus: 0, meleset: 1, tahan: 1, lepas: 2 });
    expect(accuracyOf(s)).toBeCloseTo((3 / 6) * 100, 6);
    // a hold that is never let go ends by itself as tahan at its end
    const t = createGame(chartOf([{ t: 1, hold: 0.5 }], 'sulit'));
    stepGame(t, 1.1, [tap(0, 1)]);
    const end = stepGame(t, 2, []);
    expect(end.find((e) => e.type === 'holdEnd')).toMatchObject({ result: 'tahan', at: 1.5 });
  });

  it('combo, score with the combo bonus, milestones, accuracy weights', () => {
    expect(scoreFor(100, 1)).toBe(100);
    expect(scoreFor(100, 10)).toBe(110);
    expect(scoreFor(100, 200)).toBe(150);
    const notes = Array.from({ length: 12 }, (_, i) => ({ t: 1 + i * 0.5 }));
    const s = createGame(chartOf(notes));
    const ev = stepGame(s, 8, notes.map((n) => tap(0, n.t)));
    expect(s.combo).toBe(12);
    expect(s.bestCombo).toBe(12);
    expect(ev.filter((e) => e.type === 'combo').map((e) => (e as { combo: number }).combo)).toEqual([10]);
    expect(s.score).toBe(9 * 100 + 3 * 110);
    expect(accuracyOf(s)).toBe(100);
    const b = createGame(chartOf([{ t: 1 }, { t: 2 }]));
    stepGame(b, 3, [tap(0, 1.07)]);
    expect(accuracyOf(b)).toBeCloseTo(35, 9); // (0.7 + 0) / 2
  });

  it('the Semangat meter: Sedang and Sulit end at empty ("Coba lagi"); Mudah and Mode dengar never end early', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ t: 1 + i * 0.4 }));
    for (const mode of ['sedang', 'sulit'] as const) {
      const s = createGame(chartOf(many, mode, 20));
      const ev = stepGame(s, 20, []);
      expect(s.over && s.failed).toBe(true);
      expect(ev.filter((e) => e.type === 'over')).toHaveLength(1);
      expect(ev.some((e) => e.type === 'meterLow')).toBe(true);
      // ended right when the meter emptied: notes after that stay unjudged
      expect(s.results.filter((r) => r === undefined).length).toBeGreaterThan(20);
    }
    for (const mode of ['mudah', 'dengar'] as const) {
      const s = createGame(chartOf(many, mode, 20));
      const ev = stepGame(s, 21, []);
      expect(s.failed).toBe(false);
      expect(s.meter).toBeCloseTo(MODES[mode].floor, 9);
      expect(ev.find((e) => e.type === 'over')).toMatchObject({ failed: false });
    }
  });

  it('section starts and ends are events (the gong), the song ends after the last note', () => {
    const chart = buildChart(song, 'mudah');
    const s = createGame(chart);
    const ev = stepGame(s, chart.duration + 0.5, chart.notes.map((n) => tap(n.lane, n.time)));
    expect(ev.filter((e) => e.type === 'section').map((e) => (e as { label: string }).label)).toEqual(['Bait', 'Ulang 1', 'Ulang 2']);
    expect(ev.filter((e) => e.type === 'sectionEnd')).toHaveLength(3);
    expect(ev[ev.length - 1]).toMatchObject({ type: 'over', failed: false });
    expect(s.counts.pas).toBe(chart.notes.length);
    expect(starsFor(accuracyOf(s), 'mudah')).toBe(3);
    expect(starsFor(99, 'sedang', true)).toBe(0);
    // cloned state is independent
    const c = cloneGame(s);
    c.results[0] = 'meleset';
    expect(s.results[0]).toBe('pas');
  });
});

describe('Lagu Daerah: the song clock, pause / resume (Phase 42)', () => {
  it('maps song time to source time and back; stands still before the anchor (count-in)', () => {
    const c = startClock(10, -2.5);
    expect(songAt(c, 9)).toBe(-2.5);
    expect(songAt(c, 10)).toBe(-2.5);
    expect(songAt(c, 13)).toBeCloseTo(0.5, 12);
    expect(timeAt(c, 0)).toBeCloseTo(12.5, 12);
    for (const x of [0, 1.234, 40]) expect(songAt(c, timeAt(c, x))).toBeCloseTo(x, 12);
  });

  it('pause stops the song; resume goes on from the same song time after the countdown, every later note keeps its place', () => {
    const c0 = startClock(0, 0);
    const p = pauseClock(c0, 7.3);
    expect(songAt(p, 7.3)).toBeCloseTo(7.3, 12);
    expect(songAt(p, 100)).toBeCloseTo(7.3, 12); // paused for a long time: nothing moves
    const r = resumeClock(p, 100, 1.875);
    expect(songAt(r, 100)).toBeCloseTo(7.3, 12); // the countdown: still
    expect(songAt(r, 101.875)).toBeCloseTo(7.3, 12);
    expect(songAt(r, 102.875)).toBeCloseTo(8.3, 12);
    // a note at song time 9 is heard 1.7 s after the countdown, exactly when the clock reads 9
    expect(timeAt(r, 9)).toBeCloseTo(101.875 + 1.7, 12);
    expect(songAt(r, timeAt(r, 9))).toBeCloseTo(9, 12);
    // pause twice in a row / resume while running: no change
    expect(pauseClock(p, 200).pausedSong).toBe(p.pausedSong);
    expect(resumeClock(r, 300, 1)).toEqual(r);
  });

  it('switching the time source keeps the song position (sound switched on mid-song)', () => {
    const c = startClock(5, 0);
    const moved = rebaseClock(c, 8, 1000); // 3 s into the song on the old source = 1000 on the new
    expect(songAt(moved, 1000)).toBeCloseTo(3, 12);
    expect(songAt(moved, 1002)).toBeCloseTo(5, 12);
    const early = rebaseClock(startClock(5, -2), 4, 50); // still 1 s before the anchor
    expect(songAt(early, 50.5)).toBe(-2);
    expect(songAt(early, 52)).toBeCloseTo(-1, 12);
  });

  it('heard time: from the output timestamp, else currentTime minus the latency', () => {
    expect(heardTime(2000, { contextTime: 5, performanceTime: 1900 }, 5.2, 2000, 0.03)).toBeCloseTo(5.1, 12);
    expect(heardTime(2000, null, 5.2, 2000, 0.03)).toBeCloseTo(5.17, 12);
    expect(heardTime(2100, { contextTime: 0, performanceTime: 0 }, 5.2, 2000, 0.03)).toBeCloseTo(5.27, 12);
  });
});

describe('Lagu Daerah: calibration (Phase 42)', () => {
  it('the median tap offset against the heard beats, clamped; too few or too irregular taps give no result', () => {
    const beats = Array.from({ length: 8 }, (_, i) => 1000 + i * 600);
    const taps = beats.map((b, i) => b + 40 + (i % 2 ? 6 : -6));
    expect(calibrationResult(taps, beats)).toEqual({ offsetMs: 40, matched: 8, spreadMs: 6 });
    expect(calibrationResult(taps.slice(0, 4), beats)).toBeNull();
    expect(calibrationResult(beats.map((b, i) => b + (i % 2 ? 200 : -200)), beats)).toBeNull();
    expect(calibrationResult(beats.map((b) => b + 280), beats)?.offsetMs).toBe(CALIBRATION.maxMs);
    expect(clampOffset(-500)).toBe(CALIBRATION.minMs);
  });

  it('defaults as Egrang Batok: touch +30 ms, mouse and keyboard 0; a stored calibration replaces them for every input', () => {
    expect(TOUCH_DEFAULT_OFFSET_MS).toBe(EGRANG_TOUCH);
    expect(tapOffsetMs('touch', null)).toBe(30);
    expect(tapOffsetMs('mouse', null)).toBe(0);
    expect(tapOffsetMs('key', null)).toBe(0);
    expect(tapOffsetMs('touch', 0)).toBe(0);
    expect(tapOffsetMs('key', -12)).toBe(-12);
  });
});

describe('Lagu Daerah: tuning with the typical player (Phase 42)', () => {
  const runs = (mode: 'sedang' | 'sulit', n: number) => Array.from({ length: n }, (_, i) => simulate(song, mode, 500 + i, 'touch'));
  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

  it('Sedang: median accuracy 85–92 %, about 85 % of songs finished', () => {
    const r = runs('sedang', 160);
    expect(median(r.map((x) => x.accuracy))).toBeGreaterThanOrEqual(85);
    expect(median(r.map((x) => x.accuracy))).toBeLessThanOrEqual(92);
    const fin = r.filter((x) => x.finished).length / r.length;
    expect(fin).toBeGreaterThanOrEqual(0.75);
    expect(fin).toBeLessThanOrEqual(0.95);
  });

  // Phase 43 (A4): the submitted melody has one note per beat (no eighth-note pairs), so the same player scores higher:
  // median 80.6 % (300 songs) against 78.2 % on the Phase 42 melody. The band follows the song (owner question in the
  // Phase 43 report: a harder Sulit chart, or accept it); the stars were moved to keep the Phase 42 star shares.
  it('Sulit: median accuracy 72–82 %', () => {
    const r = runs('sulit', 160);
    expect(median(r.map((x) => x.accuracy))).toBeGreaterThanOrEqual(72);
    expect(median(r.map((x) => x.accuracy))).toBeLessThanOrEqual(82);
  });

  it('the perfect player (the timing check) hits every note with Pas and holds every hold', () => {
    const chart = buildChart(song, 'sulit');
    const s = createGame(chart);
    stepGame(s, chart.duration + 1, perfectInputs(chart));
    expect(s.counts).toEqual({ pas: chart.notes.length, bagus: 0, meleset: 0, tahan: chart.notes.filter((n) => n.hold > 0).length, lepas: 0 });
    expect(accuracyOf(s)).toBe(100);
  });

  it('the plan is deterministic per seed', () => {
    const chart = buildChart(song, 'sulit');
    expect(planInputs(chart, 3)).toEqual(planInputs(chart, 3));
    expect(planInputs(chart, 3)).not.toEqual(planInputs(chart, 4));
  });
});
