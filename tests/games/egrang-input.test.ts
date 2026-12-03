import { describe, expect, it } from 'vitest';
import { DT, TUNING, beatTime, createWorld, stepWorld } from '@/lib/games/egrang/engine';
import {
  DUPLICATE_WINDOW,
  MAX_LAG_SECONDS,
  MAX_STEPS_PER_FRAME,
  clearInputs,
  createInputQueue,
  createSimClock,
  footFromKey,
  footFromPointer,
  pauseClock,
  queueStep,
  resumeClock,
  simAt,
  takeInputs,
} from '@/lib/games/egrang/input';
import type { Foot, RaceEvent, Variant, World } from '@/lib/games/egrang/types';

describe('egrang input mapping (Phase 23)', () => {
  it('maps keys: ← / A left, → / L right, others nothing', () => {
    expect(footFromKey('ArrowLeft')).toBe('L');
    expect(footFromKey('a')).toBe('L');
    expect(footFromKey('A')).toBe('L');
    expect(footFromKey('ArrowRight')).toBe('R');
    expect(footFromKey('l')).toBe('R');
    expect(footFromKey('L')).toBe('R');
    for (const k of ['ArrowUp', ' ', 'Enter', 'd', 'Escape']) expect(footFromKey(k)).toBeNull();
  });

  it('maps taps by the half of the play area', () => {
    expect(footFromPointer(10, 0, 400)).toBe('L');
    expect(footFromPointer(199, 0, 400)).toBe('L');
    expect(footFromPointer(200, 0, 400)).toBe('R');
    expect(footFromPointer(390, 0, 400)).toBe('R');
    expect(footFromPointer(120, 100, 400)).toBe('L');
    expect(footFromPointer(320, 100, 400)).toBe('R');
  });

  it('keeps steps ordered with their own moments, never in the past, and drains them per fixed step', () => {
    const q = createInputQueue();
    expect(queueStep(q, 'R', 1.3, 1)).toBe(true);
    expect(queueStep(q, 'L', 1.15, 1)).toBe(true);
    expect(queueStep(q, 'L', 0.5, 1)).toBe(true); // stamped before "now": counts at the next step
    expect(q.items.map((i) => i.at)).toEqual([1, 1.15, 1.3]);
    expect(takeInputs(q, 1 + DT)).toEqual([{ foot: 'L', at: 1 }]);
    expect(takeInputs(q, 1 + 2 * DT)).toEqual([]);
    expect(takeInputs(q, 1.2)).toEqual([{ foot: 'L', at: 1.15 }]);
    expect(takeInputs(q, 1.31)).toEqual([{ foot: 'R', at: 1.3 }]);
    queueStep(q, 'L', 2, 2);
    clearInputs(q);
    expect(q.items).toEqual([]);
  });

  it('Phase 36: one physical tap never counts twice (two fingers, a touch and a key at once)', () => {
    const q = createInputQueue();
    expect(queueStep(q, 'L', 2, 2)).toBe(true);
    // The other foot 10 ms later (two fingers at once) and the same foot 50 ms later: dropped.
    expect(queueStep(q, 'R', 2.01, 2)).toBe(false);
    expect(queueStep(q, 'L', 2.05, 2)).toBe(false);
    // Out of order too: an earlier stamp within the window of an accepted one.
    expect(queueStep(q, 'R', 1.95, 2)).toBe(false);
    // Just outside the window: a real second step.
    expect(queueStep(q, 'R', 2 + DUPLICATE_WINDOW + 0.001, 2)).toBe(true);
    expect(q.items.map((i) => i.foot)).toEqual(['L', 'R']);
    // No real step is that fast: the window is far below a Batok beat and a Bambu half swing.
    expect(DUPLICATE_WINDOW).toBeLessThan(TUNING.batok.beat / 4);
    expect(DUPLICATE_WINDOW).toBeLessThan(TUNING.bambu.swayPeriod / 4);
  });

  it('maps real time to simulation time with pauses taken out', () => {
    const c = createSimClock(1000);
    expect(simAt(c, 1500)).toBeCloseTo(0.5);
    pauseClock(c, 2000);
    expect(simAt(c, 9000)).toBeCloseTo(1);
    resumeClock(c, 9000);
    expect(simAt(c, 9500)).toBeCloseTo(1.5);
    expect(MAX_LAG_SECONDS).toBeGreaterThan(0);
  });
});

/**
 * The page's loop, headless: frames at the given times (ms); input events (ms + key or tap) are mapped to
 * a foot, queued with their own timestamp, and the simulation catches up to each frame in fixed steps.
 */
function runPage(variant: Variant, events: { ms: number; key?: string; tapX?: number }[], frameMs: number[]): World {
  const w = createWorld(variant, 77);
  const clock = createSimClock(0);
  const q = createInputQueue();
  let e = 0;
  for (const frame of frameMs) {
    while (e < events.length && events[e].ms <= frame) {
      const ev = events[e++];
      const foot: Foot | null = ev.key !== undefined ? footFromKey(ev.key) : footFromPointer(ev.tapX!, 0, 400);
      if (foot) queueStep(q, foot, simAt(clock, ev.ms), w.t);
    }
    const target = simAt(clock, frame);
    while (w.t + DT <= target + 1e-9 && !w.result) {
      const queued = takeInputs(q, w.t + DT);
      stepWorld(w, queued.map((s) => ({ side: 0 as const, foot: s.foot, at: s.at })));
    }
  }
  return w;
}

describe('egrang taps and keys give identical races (Phase 23)', () => {
  it.each(['bambu', 'batok'] as const)('%s', (variant) => {
    // Alternating steps every ~0.47 s after the countdown, with some jitter.
    const stamps = Array.from({ length: 70 }, (_, i) => 3000 + 420 + i * 460 + ((i * 37) % 50));
    const keys = stamps.map((ms, i) => ({ ms, key: i % 2 ? 'ArrowLeft' : 'ArrowRight' }));
    const taps = stamps.map((ms, i) => ({ ms, tapX: i % 2 ? 80 : 330 }));
    const keysAlt = stamps.map((ms, i) => ({ ms, key: i % 2 ? 'a' : 'L' }));
    const frames60 = Array.from({ length: 2400 }, (_, i) => (i + 1) * (1000 / 60));
    const framesUneven = Array.from({ length: 1700 }, (_, i) => (i + 1) * 23.7 + (i % 3) * 5);
    const a = runPage(variant, keys, frames60);
    const b = runPage(variant, taps, frames60);
    const c = runPage(variant, keysAlt, frames60);
    const d = runPage(variant, taps, framesUneven);
    expect(a.racers[0].stats.steps).toBeGreaterThan(20);
    expect(b).toEqual(a);
    expect(c).toEqual(a);
    // The frame rate does not change the race: steps are judged at the fixed step they happened in.
    const steps = Math.min(a.steps, d.steps);
    expect(steps).toBeGreaterThan(1000);
    const a2 = runPage(variant, keys, frames60.filter((f) => f <= steps * DT * 1000 + 1e-6));
    const d2 = runPage(variant, taps, framesUneven.filter((f) => f <= steps * DT * 1000 + 1e-6));
    const common = Math.min(a2.steps, d2.steps);
    expect(Math.abs(a2.steps - d2.steps)).toBeLessThanOrEqual(3);
    if (a2.steps === d2.steps) expect(d2).toEqual(a2);
    expect(d2.racers[0].stats).toEqual(a2.racers[0].stats);
    expect(common).toBeGreaterThan(0);
  });
});

/**
 * Phase 36: the page loop of the fixed build, headless: frames at the given times (ms), with the lag limit and the
 * per-frame step cap; inputs judged at their own moments. Returns the world and every player event.
 */
function runFixedPage(events: { ms: number; foot: Foot }[], frameMs: number[]) {
  const w = createWorld('batok', 5);
  const clock = createSimClock(0);
  const q = createInputQueue();
  const out: RaceEvent[] = [];
  let e = 0;
  for (const frame of frameMs) {
    while (e < events.length && events[e].ms <= frame) {
      const ev = events[e++];
      queueStep(q, ev.foot, simAt(clock, ev.ms), w.t);
    }
    let target = simAt(clock, frame);
    if (target - w.t > MAX_LAG_SECONDS) {
      clock.origin += (target - w.t - MAX_LAG_SECONDS) * 1000;
      target = simAt(clock, frame);
    }
    let n = 0;
    while (w.t + DT <= target + 1e-9 && !w.result && n < MAX_STEPS_PER_FRAME) {
      const queued = takeInputs(q, w.t + DT);
      stepWorld(w, queued.map((s) => ({ side: 0 as const, foot: s.foot, at: s.at })));
      out.push(...w.events.filter((x) => 'side' in x && x.side === 0));
      n += 1;
    }
  }
  return { w, events: out };
}

/** Steps exactly on the beats `from`… (ms of the beat on the page clock + `lateMs`), alternating feet. */
function onBeat(from: number, count: number, lateMs = 0, countdown = 3) {
  return Array.from({ length: count }, (_, i) => ({ ms: (countdown + beatTime(from + i)) * 1000 + lateMs, foot: (i % 2 ? 'R' : 'L') as Foot }));
}

describe('Phase 36: timestamp judging', () => {
  const frames = (fps: number, seconds = 20, jitter = 0) => Array.from({ length: Math.ceil(seconds * fps) }, (_, i) => (i + 1) * (1000 / fps) + ((i * 7919) % 13) * jitter);

  it('a step on the beat is judged on the beat, at 60 fps, 15 fps and with uneven frames (not at the end of the step it is processed in)', () => {
    for (const f of [frames(60), frames(15), frames(24, 20, 3)]) {
      const { events } = runFixedPage(onBeat(1, 30, 0), f);
      const steps = events.filter((x): x is Extract<RaceEvent, { type: 'step' }> => x.type === 'step');
      expect(steps.length).toBe(30);
      for (const st of steps) expect(Math.abs(st.err!)).toBeLessThan(1e-6);
    }
  });

  it('a step 100 ms late is judged 100 ms late (and still counts, inside ±130 ms)', () => {
    const { events } = runFixedPage(onBeat(1, 20, 100), frames(30));
    const steps = events.filter((x): x is Extract<RaceEvent, { type: 'step' }> => x.type === 'step');
    expect(steps.length).toBe(20);
    for (const st of steps) expect(st.err!).toBeCloseTo(0.1, 5);
  });

  it('a 300 ms stall is caught up: the beat grid does not move and on-beat steps after it still count', () => {
    // 60 fps with one frame missing 300 ms before beat 10 (garbage collection, a slow phone).
    const stallAt = (3 + beatTime(10)) * 1000 - 300;
    const f = frames(60, 20).filter((t) => t < stallAt || t > stallAt + 300);
    const { events } = runFixedPage(onBeat(1, 30, 0), f);
    expect(events.filter((x) => x.type === 'slip')).toHaveLength(0);
    expect(events.filter((x) => x.type === 'step')).toHaveLength(30);
  });

  it('two inputs of one tap (both sides at once) make one step, not a slip', () => {
    const taps = onBeat(1, 10, 0).flatMap((t) => [t, { ms: t.ms + 12, foot: (t.foot === 'L' ? 'R' : 'L') as Foot }]);
    const { events } = runFixedPage(taps, frames(60));
    expect(events.filter((x) => x.type === 'slip')).toHaveLength(0);
    expect(events.filter((x) => x.type === 'step')).toHaveLength(10);
  });
});
