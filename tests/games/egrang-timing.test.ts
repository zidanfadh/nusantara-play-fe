/**
 * Phase 36: Egrang Batok timing fixes. Timestamp judging, slip recovery on the beat, the latency-compensated beat
 * schedule, the optional "Kalibrasi ketukan", the beat track (indicator) states and the timing log. Duplicate
 * suppression and stall catch-up of the page loop are in egrang-input.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { DT, TUNING, beatTime, createWorld, firstCountInBeat, stepWorld, wrapAngle, idealPhase } from '@/lib/games/egrang/engine';
import { ATURAN_DASAR } from '@/lib/games/egrang/rules';
import { whenHeardAt } from '@/lib/games/egrang/audio-clock';
import { CALIBRATION, calibrationResult, clampOffset, clearBeatOffset, readBeatOffset, readStoredBeatOffset, saveBeatOffset, tapOffsetMs, TOUCH_DEFAULT_OFFSET_MS } from '@/lib/games/egrang/calibration';
import { beatTrackState, TRACK_TIMING } from '@/lib/games/egrang/beat-track';
import { heardPerfOf, joinTiming, summarizeTiming, type BeatLogEntry, type StepLogEntry } from '@/lib/games/egrang/timing-log';
import type { Foot, RaceEvent, World } from '@/lib/games/egrang/types';

const CD = ATURAN_DASAR.countdownSeconds;

/** Runs the world to (just before) world time `t` with no input. */
function runTo(w: World, t: number) {
  while (w.t + DT <= t + 1e-9) stepWorld(w);
}

/** One input at world time `at` (judged there), returns the events of that step. */
function tapAt(w: World, foot: Foot, at: number): RaceEvent[] {
  runTo(w, at - 1e-9);
  stepWorld(w, [{ side: 0, foot, at }]);
  return w.events;
}

const beatAt = (k: number) => CD + beatTime(k);

describe('timestamp judging (engine)', () => {
  it('a Batok step is judged at its own moment, anywhere inside the fixed step', () => {
    for (const f of [0.05, 0.5, 0.95]) {
      const w = createWorld('batok', 3);
      runTo(w, beatAt(1) - DT);
      // The input's moment lies inside the next fixed step; judged there, not at the step's end.
      const at = w.t + f * DT;
      stepWorld(w, [{ side: 0, foot: 'L', at }]);
      const st = w.events.find((e) => e.type === 'step');
      expect(st && st.type === 'step' && st.err).toBeCloseTo(at - beatAt(1), 9);
    }
  });

  it('a moment outside the step is kept inside it (never judged in the past or the future)', () => {
    const w = createWorld('batok', 3);
    runTo(w, beatAt(2));
    stepWorld(w, [{ side: 0, foot: 'L', at: beatAt(2) - 1 }]);
    const st = w.events.find((e) => e.type === 'step' || e.type === 'slip')!;
    expect(st.type === 'step' && Math.abs(st.err!)).toBeLessThanOrEqual(DT + 1e-9);
  });

  it('without a moment (the AI, the headless runners) a step is judged at the end of its step, as before', () => {
    const w = createWorld('batok', 3);
    runTo(w, beatAt(1) - DT);
    stepWorld(w, [{ side: 0, foot: 'L' }]);
    const st = w.events.find((e) => e.type === 'step')!;
    expect(st.type === 'step' && st.err).toBeCloseTo(w.t - beatAt(1), 9);
  });

  it('Bambu judges the sway phase at the step\'s own moment', () => {
    const a = createWorld('bambu', 3);
    const b = createWorld('bambu', 3);
    for (const w of [a, b]) {
      runTo(w, CD + 0.5);
      stepWorld(w, [{ side: 0, foot: 'L' }]); // the first step starts the sway on L's ideal moment
      runTo(w, CD + 0.5 + TUNING.bambu.swayPeriod / 2 - DT);
    }
    // Same step, one judged at the start of the fixed step, the other at its end: the end is closer to R's ideal.
    stepWorld(a, [{ side: 0, foot: 'R', at: a.t + 1e-9 }]);
    stepWorld(b, [{ side: 0, foot: 'R', at: b.t }]);
    const qa = a.events.find((e) => e.type === 'step');
    const qb = b.events.find((e) => e.type === 'step');
    expect(qa && qb && qa.type === 'step' && qb.type === 'step').toBe(true);
    expect(Math.abs(wrapAngle(idealPhase('R')))).toBeGreaterThan(0);
    expect((qb as { quality: number }).quality).not.toBe((qa as { quality: number }).quality);
  });

  it('the obstacle window is ±100 ms (Phase 36; was ±75 ms)', () => {
    expect(TUNING.batok.obstacleWindow).toBe(0.1);
    expect(TUNING.batok.goodWindow).toBe(0.13);
    expect(TUNING.batok.perfectWindow).toBe(0.045);
  });
});

describe('slip recovery', () => {
  it.each([
    ['late', 0.16],
    ['early', -0.16],
  ])('a %s slip always costs exactly one beat: the next beat is ignored ("penalty"), the one after counts', (_name, off) => {
    const w = createWorld('batok', 9);
    tapAt(w, 'L', beatAt(5));
    const slip = tapAt(w, 'R', beatAt(6) + off).find((e) => e.type === 'slip');
    expect(slip?.type === 'slip' && slip.reason).toBe(off > 0 ? 'late' : 'early');
    expect(w.racers[0].resumeBeat).toBe(8);
    const skipped = tapAt(w, 'L', beatAt(7)).find((e) => e.type === 'ignored');
    expect(skipped && skipped.type === 'ignored' && skipped.why).toBe('penalty');
    const back = tapAt(w, 'R', beatAt(8));
    expect(back.some((e) => e.type === 'step')).toBe(true);
  });

  it('the shell is back exactly when the resume beat\'s window opens, never later', () => {
    const w = createWorld('batok', 9);
    tapAt(w, 'L', beatAt(3));
    tapAt(w, 'L', beatAt(4)); // the same foot twice
    expect(w.racers[0].phase).toBe('stumbling');
    expect(w.racers[0].resumeBeat).toBe(6);
    // Early in beat 6's window it counts.
    const ev = tapAt(w, 'R', beatAt(6) - TUNING.batok.goodWindow + 0.02);
    expect(ev.some((e) => e.type === 'step')).toBe(true);
  });

  it('slips never chain by themselves: on-beat taps right after the penalty all count', () => {
    const w = createWorld('batok', 11);
    tapAt(w, 'L', beatAt(2));
    tapAt(w, 'R', beatAt(3) + 0.2); // late → slip, resume at 5
    let steps = 0;
    for (let k = 4; k < 14; k += 1) steps += tapAt(w, k % 2 ? 'L' : 'R', beatAt(k)).filter((e) => e.type === 'step').length;
    expect(steps).toBe(9); // beat 4 skipped, 5..13 all count
    expect(w.racers[0].stats.slips).toBe(1);
  });
});

describe('heard-time scheduling (output latency compensation)', () => {
  it('with getOutputTimestamp: the context time heard at a performance moment', () => {
    const out = { contextTime: 10, performanceTime: 5000, currentTime: 10.06, outputLatency: 0.05, baseLatency: 0.01 };
    // Heard at 5420 ms = 0.42 s after the moment the output clock reported context time 10.
    expect(whenHeardAt(5420, out, { currentTime: 10.06, perfNow: 5010, latency: 0.05 })).toBeCloseTo(10.42, 9);
    // And back: that context time is heard at 5420 ms.
    expect(heardPerfOf(10.42, out)).toBeCloseTo(5420, 6);
  });

  it('without it: currentTime minus the full reported latency (no 80 ms cap, no frame discount)', () => {
    const when = whenHeardAt(2500, null, { currentTime: 3, perfNow: 2000, latency: 0.15 });
    expect(when).toBeCloseTo(3 + 0.5 - 0.15, 9);
  });
});

describe('Kalibrasi ketukan', () => {
  const beats = Array.from({ length: 8 }, (_, i) => 1000 + i * 420);

  it('the offset is the median of tap − heard beat; a stray tap does not move it', () => {
    const taps = beats.map((b, i) => b + 40 + (i % 3) * 6 - 6);
    taps.push(beats[3] + 200); // a stray extra tap
    const r = calibrationResult(taps, beats)!;
    expect(r.matched).toBe(8);
    expect(r.offsetMs).toBeGreaterThanOrEqual(34);
    expect(r.offsetMs).toBeLessThanOrEqual(46);
  });

  it('too few taps or a random spread give no result', () => {
    expect(calibrationResult(beats.slice(0, 3).map((b) => b + 20), beats)).toBeNull();
    const random = beats.map((b, i) => b + [-180, 170, -150, 160, -190, 140, -160, 180][i]);
    expect(calibrationResult(random, beats)).toBeNull();
  });

  it('is clamped and stored per browser with every access guarded', () => {
    expect(clampOffset(900)).toBe(CALIBRATION.maxMs);
    expect(clampOffset(-900)).toBe(CALIBRATION.minMs);
    const mem = new Map<string, string>();
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
    expect(readBeatOffset(store)).toBe(0);
    saveBeatOffset(57.4, store);
    expect(mem.get(CALIBRATION.storageKey)).toBe('57');
    expect(readBeatOffset(store)).toBe(57);
    mem.set(CALIBRATION.storageKey, 'nonsense');
    expect(readBeatOffset(store)).toBe(0);
    mem.set(CALIBRATION.storageKey, '9999');
    expect(readBeatOffset(store)).toBe(0);
    clearBeatOffset(store);
    expect(mem.has(CALIBRATION.storageKey)).toBe(false);
    const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => { throw new Error('blocked'); } };
    expect(readBeatOffset(broken)).toBe(0);
    expect(() => saveBeatOffset(10, broken)).not.toThrow();
    expect(() => clearBeatOffset(broken)).not.toThrow();
    expect(readBeatOffset(null)).toBe(0);
  });

  it('Phase 37: touch taps get +30 ms while nothing is calibrated; a stored calibration replaces it for every input', () => {
    expect(TOUCH_DEFAULT_OFFSET_MS).toBe(30);
    expect(tapOffsetMs('touch', null)).toBe(30);
    expect(tapOffsetMs('mouse', null)).toBe(0);
    expect(tapOffsetMs('key', null)).toBe(0);
    expect(tapOffsetMs('pen', null)).toBe(0);
    expect(tapOffsetMs('touch', 57)).toBe(57);
    expect(tapOffsetMs('touch', 0)).toBe(0);
    expect(tapOffsetMs('mouse', 57)).toBe(57);
    const mem = new Map<string, string>();
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
    expect(readStoredBeatOffset(store)).toBeNull();
    saveBeatOffset(0, store);
    expect(readStoredBeatOffset(store)).toBe(0);
    mem.set(CALIBRATION.storageKey, '9999');
    expect(readStoredBeatOffset(store)).toBeNull();
  });
});

describe('beat track (indicator) states', () => {
  const racer = (over: Partial<World['racers'][0]> = {}) => ({ ...createWorld('batok', 1).racers[0], ...over });

  it('countdown: the count-in beats and the first beats for either foot; the next foot is either', () => {
    const s = beatTrackState(racer(), -0.5, CD);
    expect(s.status).toBe('countdown');
    expect(s.next).toBe('any');
    expect(s.markers.filter((m) => m.kind === 'countIn').every((m) => m.k <= 0 && m.foot === null)).toBe(true);
    expect(s.markers.find((m) => m.k === 1)?.foot).toBe('any');
    expect(s.markers[0].k).toBeGreaterThanOrEqual(firstCountInBeat(CD));
  });

  it('walking: markers alternate from the next foot and reach the line on their beat (dt = 0 at the beat)', () => {
    const t = beatTime(5) - 0.1;
    const s = beatTrackState(racer({ lastFoot: 'L', lastBeat: 4 }), t, CD, new Set([4]));
    expect(s.status).toBe('walk');
    expect(s.next).toBe('R');
    const steps = s.markers.filter((m) => m.kind === 'step');
    expect(steps.map((m) => [m.k, m.foot])).toEqual([
      [5, 'R'],
      [6, 'L'],
      [7, 'R'],
    ]);
    expect(steps[0].dt).toBeCloseTo(0.1, 9);
    expect(s.markers.filter((m) => m.dt > TRACK_TIMING.lead + 1e-9)).toHaveLength(0);
  });

  it('a beat passed without a step is "missed" and the labels stay with the next foot', () => {
    const t = beatTime(5) + 0.2;
    const s = beatTrackState(racer({ lastFoot: 'L', lastBeat: 4 }), t, CD, new Set([4]));
    expect(s.markers.find((m) => m.k === 5)?.kind).toBe('missed');
    expect(s.markers.find((m) => m.k === 6)?.foot).toBe('R');
  });

  it('a stepped beat shows as "hit"', () => {
    const s = beatTrackState(racer({ lastFoot: 'R', lastBeat: 5 }), beatTime(5) + 0.05, CD, new Set([5]));
    expect(s.markers.find((m) => m.k === 5)?.kind).toBe('hit');
  });

  it('after a slip: skipped beats rest, the resume beat says "either foot", no pad is highlighted', () => {
    const s = beatTrackState(racer({ phase: 'stumbling', lastFoot: null, lastBeat: 6, resumeBeat: 8 }), beatTime(6) + 0.2, CD);
    expect(s.status).toBe('stumble');
    expect(s.next).toBeNull();
    expect(s.resumeBeat).toBe(8);
    expect(s.markers.find((m) => m.k === 7)?.kind).toBe('rest');
    expect(s.markers.find((m) => m.k === 8)).toMatchObject({ kind: 'resume', foot: 'any' });
  });

  it('back on the stilts with no foot yet: either foot until the player chooses', () => {
    const s = beatTrackState(racer({ lastFoot: null, lastBeat: 6, resumeBeat: 8 }), beatTime(8) - 0.2, CD);
    expect(s.next).toBe('any');
    expect(s.markers.find((m) => m.k === 8)?.foot).toBe('any');
  });

  it('finished: no step markers', () => {
    const s = beatTrackState(racer({ phase: 'finished' }), 30, CD);
    expect(s.status).toBe('finished');
    expect(s.markers.filter((m) => m.kind === 'step')).toHaveLength(0);
  });
});

describe('timing log', () => {
  it('joins steps with their beats and summarizes the offsets', () => {
    const beats = new Map<number, BeatLogEntry>([
      [1, { k: 1, sim: 3.42, scheduledAt: 0, scheduledSim: 3.2, ctxWhen: 1, heardPerf: 3430, heardSim: 3.43, outputLatency: 0.04, baseLatency: 0.01, shownFrame: 3420, shownSim: 3.425 }],
    ]);
    const step: StepLogEntry = { n: 1, foot: 'L', src: 'touch', evTs: 3440, handlerAt: 3441, evSim: 3.44, appliedSim: 3.45, appliedFrame: 3460, judgedSim: 3.44, beat: 1, beatSim: 3.42, err: 0.02, verdict: 'step', reason: null };
    const dup: StepLogEntry = { ...step, n: 2, verdict: 'duplicate', err: null, judgedSim: null, appliedFrame: null };
    const [row] = joinTiming([step], beats);
    expect(row.errHeard).toBeCloseTo(0.01, 9);
    expect(row.errShown).toBeCloseTo(0.015, 9);
    const s = summarizeTiming([step, dup], beats);
    expect(s).toMatchObject({ inputs: 2, steps: 1, duplicates: 1, meanErrMs: 20, audioOffsetMs: 10, visualOffsetMs: 5, judgeShiftMs: 0 });
  });
});
