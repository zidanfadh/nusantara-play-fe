/**
 * Phase 43 regression tests for the Lagu Daerah song clock on phones: the audio timeline guard (audio-clock.ts) and the
 * conductor (conductor.ts), driven by a scriptable fake AudioContext that can start suspended, stall, return stale
 * output timestamps, jump, be interrupted (iOS), be closed and recreated. Each test names the boss's bug it guards.
 */
import { describe, expect, it } from 'vitest';
import { AUDIO_GUARD, createAudioTimeline, stampUsable, type AudioSample } from '@/lib/games/lagu-daerah/audio-clock';
import { CONDUCTOR, createConductor, type Conductor, type Tick } from '@/lib/games/lagu-daerah/conductor';

const START_SONG = -2.5;
const OPTS = { startSong: START_SONG, startLead: 0.15, resumeLead: 3 * 0.625 };
const FRAME = 1000 / 60;

/** A fake context: its time runs from `ct0` at perf `p0` (quantised to 10 ms render callbacks) unless frozen. */
class FakeCtx {
  state = 'running';
  private p0: number;
  private ct0: number;
  private frozenAt: number | null = null;
  latency = 0.02;
  staleStamp: { contextTime: number; performanceTime: number } | null = null;
  constructor(p0: number, ct0 = 0, state = 'running') {
    this.p0 = p0;
    this.ct0 = ct0;
    this.state = state;
    if (state !== 'running') this.frozenAt = ct0;
  }
  ct(perf: number): number {
    if (this.frozenAt !== null) return this.frozenAt;
    const t = this.ct0 + (perf - this.p0) / 1000;
    return Math.floor(t * 100) / 100;
  }
  freeze(perf: number, state = this.state) {
    this.frozenAt = this.ct(perf);
    this.state = state;
  }
  run(perf: number) {
    if (this.frozenAt !== null) {
      this.ct0 = this.frozenAt;
      this.p0 = perf;
      this.frozenAt = null;
    }
    this.state = 'running';
  }
  /** The time jumps forward by `s` seconds at once (a broken device clock). */
  jump(s: number) {
    this.ct0 += s;
  }
  sample(perf: number): AudioSample {
    const ct = this.ct(perf);
    const stamp = this.staleStamp ?? (this.state === 'running' ? { contextTime: Math.max(0, ct - this.latency), performanceTime: perf - 4 } : null);
    return { state: this.state, currentTime: ct, stamp, latency: this.latency };
  }
}

interface Run {
  c: Conductor;
  perf: number;
  last: Tick;
}

/** Frames from `run.perf` for `ms`, the context given by `ctx()` (it may change). */
function frames(run: Run, ms: number, ctx: () => FakeCtx | null, wants = true): Tick {
  const end = run.perf + ms;
  while (run.perf < end) {
    run.perf += FRAME;
    const x = ctx();
    run.last = run.c.tick(run.perf, FRAME, { wants, sample: x ? x.sample(run.perf) : null });
  }
  return run.last;
}

const newRun = (perf: number): Run => ({ c: createConductor(OPTS), perf, last: null as unknown as Tick });

describe('audio timeline guard (Phase 43)', () => {
  it('is not ready while suspended, while "running" with the time standing still, and only after ~100 ms of real progress', () => {
    const tl = createAudioTimeline();
    const ctx = new FakeCtx(0, 0, 'suspended');
    for (let p = 0; p < 1000; p += FRAME) tl.observe(ctx.sample(p), p);
    expect(tl.ready(1000)).toBe(false);
    // "running" but currentTime frozen (a phone's output device still starting)
    ctx.state = 'running';
    for (let p = 1000; p < 2000; p += FRAME) tl.observe(ctx.sample(p), p);
    expect(tl.ready(2000)).toBe(false);
    expect(tl.healthy(2000)).toBe(false);
    ctx.run(2000);
    let p = 2000;
    for (; p < 2060; p += FRAME) tl.observe(ctx.sample(p), p);
    expect(tl.ready(p)).toBe(false);
    for (; p < 2200; p += FRAME) tl.observe(ctx.sample(p), p);
    expect(tl.ready(p)).toBe(true);
  });

  it('never believes a stale output timestamp (the pair from before a suspension reads seconds ahead)', () => {
    const now = 30_000;
    const s: AudioSample = { state: 'running', currentTime: 2.31, latency: 0.02, stamp: { contextTime: 1.84, performanceTime: now - 20_000 } };
    expect(stampUsable(s, now)).toBe(false);
    const tl = createAudioTimeline();
    tl.observe(s, now);
    expect(tl.source).toBe('currentTime');
    expect(Math.abs(tl.heard(now)! - (2.31 - 0.02))).toBeLessThan(0.001);
    // a fresh, consistent stamp is used
    const fresh: AudioSample = { state: 'running', currentTime: 2.31, latency: 0.02, stamp: { contextTime: 2.3, performanceTime: now - 5 } };
    expect(stampUsable(fresh, now)).toBe(true);
  });

  it('smooths small jitter and snaps a real change', () => {
    const tl = createAudioTimeline();
    tl.observe({ state: 'running', currentTime: 1, latency: 0, stamp: null }, 1000);
    const a = tl.heard(1000)!;
    tl.observe({ state: 'running', currentTime: 1.03, latency: 0, stamp: null }, 1020); // +10 ms jitter
    expect(Math.abs(tl.heard(1020)! - (a + 0.02))).toBeLessThan(0.002);
    tl.observe({ state: 'running', currentTime: 2, latency: 0, stamp: null }, 1040); // a real change
    expect(Math.abs(tl.heard(1040)! - 2)).toBeLessThan(1e-9);
    expect(AUDIO_GUARD.SNAP).toBeLessThan(0.05);
  });
});

describe('conductor: the boss\'s phone bugs (Phase 43)', () => {
  it('A1/A2: a context still suspended at start → the song waits (no clock, prompt "Ketuk untuk mulai suara"); it starts on the count-in once the context really plays', () => {
    const ctx = new FakeCtx(0, 0, 'suspended');
    const run = newRun(0);
    let t = frames(run, 1000, () => ctx);
    expect(t.phase).toBe('waiting');
    expect(run.c.clock).toBeNull();
    expect(t.songReal).toBe(START_SONG);
    expect(t.prompt).toBe('start');
    expect(t.engineLimit).toBe(START_SONG);
    ctx.run(run.perf); // the tap resumed it
    t = frames(run, 300, () => ctx);
    expect(t.phase).toBe('running');
    expect(t.prompt).toBeNull();
    expect(t.songReal).toBeGreaterThanOrEqual(START_SONG);
    expect(t.songReal).toBeLessThan(START_SONG + 0.25);
  });

  it('A1: "running" with currentTime stalled never starts the song', () => {
    const ctx = new FakeCtx(0, 0, 'running');
    ctx.freeze(0, 'running');
    const run = newRun(0);
    const t = frames(run, 3000, () => ctx);
    expect(t.phase).toBe('waiting');
    expect(t.songReal).toBe(START_SONG);
  });

  it('A1 regression: a new song on a page whose context started 75 s after the page (performance time ≫ audio time) starts at its count-in, not past its end', () => {
    // the page was open 75 s before the first tap started the context: audio time ≈ performance time − 75 s
    const ctx = new FakeCtx(75_000, 0);
    const run = newRun(80_000);
    frames(run, 200, () => ctx);
    expect(run.c.phase).toBe('running');
    const t = frames(run, 1000, () => ctx);
    expect(t.songReal).toBeGreaterThan(START_SONG);
    expect(t.songReal).toBeLessThan(START_SONG + 1.2);
    expect(t.engineLimit).toBeLessThanOrEqual(t.songReal + 1e-6);
  });

  for (const how of ['finish', 'Coba lagi', 'pause'] as const) {
    it(`A1: restart after ${how}: a fresh conductor on the same running context starts at the count-in`, () => {
      const ctx = new FakeCtx(1000, 0);
      const first = newRun(5000);
      frames(first, 4000, () => ctx);
      if (how === 'pause') {
        first.c.pause(first.perf);
        frames(first, 2000, () => ctx);
      } else first.c.finish();
      expect(first.c.phase === 'over' || first.c.userPaused).toBe(true);
      // "Main lagi": a new song (the component remounts) on the same context, much later
      const second = newRun(first.perf + 60_000);
      frames(second, 300, () => ctx);
      const t = frames(second, 500, () => ctx);
      expect(t.phase).toBe('running');
      expect(t.songReal).toBeLessThan(START_SONG + 1);
      expect(t.songReal).toBeGreaterThanOrEqual(START_SONG);
    });
  }

  it('a source that jumps 70 s forward is absorbed: the song advances by real time only', () => {
    const ctx = new FakeCtx(0, 0);
    const run = newRun(0);
    frames(run, 4000, () => ctx);
    const before = run.last.songReal;
    ctx.jump(70);
    const t = frames(run, 500, () => ctx);
    expect(t.songReal - before).toBeLessThan(0.6);
    expect(t.songReal - before).toBeGreaterThan(0.4);
    expect(t.engineLimit).toBeLessThanOrEqual(t.songReal + 1e-6);
    expect(run.c.events.some((e) => e.type === 'jump')).toBe(true);
  });

  it('a stale output timestamp after a resume does not move the song (the Phase 42 freeze after the background)', () => {
    const ctx = new FakeCtx(0, 0);
    const run = newRun(0);
    frames(run, 4000, () => ctx);
    run.c.pause(run.perf);
    ctx.freeze(run.perf, 'suspended'); // hidden tab
    frames(run, 20_000, () => ctx);
    ctx.staleStamp = { contextTime: ctx.ct(run.perf), performanceTime: run.perf - 20_000 };
    ctx.run(run.perf); // visible again: resumed, the stamp still the old pair
    frames(run, 200, () => ctx);
    run.c.resume(run.perf); // "Lanjut"
    const t = frames(run, 400, () => ctx);
    expect(t.phase).toBe('running');
    // the countdown is the resume lead, not 20 s
    expect(t.waiting).toBeLessThanOrEqual(OPTS.resumeLead + 0.05);
    const t2 = frames(run, OPTS.resumeLead * 1000 + 600, () => ctx);
    expect(t2.waiting).toBe(0);
    expect(t2.songReal).toBeGreaterThan(t.songReal);
  });

  it('A2: audio stops mid-song (iOS "interrupted") → the song stands still, then "stalled" after 500 ms; after a tap and a playing context it counts down and goes on where it stopped', () => {
    const ctx = new FakeCtx(0, 0);
    const run = newRun(0);
    frames(run, 6000, () => ctx);
    const at = run.last.songReal;
    ctx.freeze(run.perf, 'interrupted');
    let t = frames(run, 300, () => ctx);
    expect(t.phase).toBe('running');
    expect(Math.abs(t.songReal - at)).toBeLessThan(0.1); // frozen with the audio
    t = frames(run, 400, () => ctx);
    expect(t.phase).toBe('stalled');
    expect(t.prompt).toBe('stall');
    const stalledAt = t.songReal;
    expect(Math.abs(stalledAt - at)).toBeLessThan(0.1);
    // the context comes back, but without a tap nothing goes on
    ctx.run(run.perf);
    t = frames(run, 1000, () => ctx);
    expect(t.phase).toBe('stalled');
    run.c.ack();
    t = frames(run, 300, () => ctx);
    expect(t.phase).toBe('running');
    expect(t.waiting).toBeGreaterThan(0);
    expect(Math.abs(t.songReal - stalledAt)).toBeLessThan(1e-6);
  });

  it('a closed context replaced by a new one (time from 0 again) resyncs from the song position', () => {
    let ctx: FakeCtx | null = new FakeCtx(0, 0);
    const run = newRun(0);
    frames(run, 8000, () => ctx);
    const at = run.last.songReal;
    ctx!.freeze(run.perf, 'closed');
    frames(run, 700, () => ctx);
    expect(run.c.phase).toBe('stalled');
    ctx = new FakeCtx(run.perf, 0); // recreated by the tap
    run.c.ack();
    frames(run, 300, () => ctx);
    expect(run.c.phase).toBe('running');
    const t = frames(run, OPTS.resumeLead * 1000 + 1000, () => ctx);
    expect(t.songReal).toBeGreaterThan(at);
    expect(t.songReal - at).toBeLessThan(1.5);
  });

  it('no context at all while sound is wanted counts as a stall, never as silent progress', () => {
    const run = newRun(0);
    const t = frames(run, 2000, () => null);
    expect(t.phase).toBe('waiting');
  });

  it('sound muted or unsupported: the clock runs on performance time at once', () => {
    const run = newRun(1234);
    const t = frames(run, 1000, () => null, false);
    expect(t.kind).toBe('perf');
    expect(t.phase).toBe('running');
    expect(t.songReal).toBeGreaterThan(START_SONG + 0.7);
  });

  it('muting mid-song rebases to performance time without a jump; unmuting goes back to audio once it plays', () => {
    const ctx = new FakeCtx(0, 0);
    const run = newRun(50_000);
    frames(run, 5000, () => ctx);
    const a = run.last.songReal;
    let t = frames(run, 500, () => ctx, false);
    expect(t.kind).toBe('perf');
    expect(t.songReal - a).toBeGreaterThan(0.4);
    expect(t.songReal - a).toBeLessThan(0.6);
    const b = t.songReal;
    t = frames(run, 500, () => ctx, true);
    expect(t.kind).toBe('audio');
    expect(t.songReal - b).toBeGreaterThan(0.4);
    expect(t.songReal - b).toBeLessThan(0.6);
  });

  it('the end needs real progress: engineLimit never runs ahead of the time the song actually played', () => {
    const ctx = new FakeCtx(0, 0);
    const run = newRun(0);
    const t = frames(run, 10_000, () => ctx);
    expect(t.engineLimit).toBeLessThanOrEqual(t.songReal + 1e-6);
    expect(t.engineLimit).toBeGreaterThan(t.songReal - 0.2);
    expect(CONDUCTOR.STALL_PAUSE_MS).toBe(500);
  });

  it('taps are judged on the clock\'s own source: a tap stamp maps to the song time of that moment', () => {
    const ctx = new FakeCtx(0, 0);
    const run = newRun(0);
    frames(run, 5000, () => ctx);
    const now = run.c.songAtPerf(run.perf)!;
    const earlier = run.c.songAtPerf(run.perf - 100)!;
    expect(now - earlier).toBeGreaterThan(0.09);
    expect(now - earlier).toBeLessThan(0.11);
  });
});
