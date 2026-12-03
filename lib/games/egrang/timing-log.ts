/**
 * The Batok timing log (Phase 36, `?debug=1` only): for every player input, the event's own time, when the page
 * handled it, the simulation step it was applied in, the beat it was judged against, when that beat was HEARD
 * (AudioContext.getOutputTimestamp) and SHOWN (the frame in which the beat marker reached the hit line), and the
 * verdict. Pure: the page fills it, `window.__nlEgrang.timing()` returns it, the debug overlay shows the summary.
 *
 * Times: `*Ts` / `*At` / `*Frame` are performance.now() milliseconds; `*Sim` are world seconds (world.t, the
 * countdown included); `err*` are seconds.
 */
import type { Foot } from './types';

/** The audio output clock as the browser reports it (see use-egrang-sound.ts `outputClock`). */
export interface OutputClock {
  /** Context time being heard at `performanceTime`. */
  contextTime: number;
  performanceTime: number;
  currentTime: number;
  outputLatency: number;
  baseLatency: number;
}

/** 'duplicate' (Phase 36): dropped as the same physical tap as the previous input (input.ts DUPLICATE_WINDOW). */
export type StepVerdict = 'pending' | 'step' | 'perfect' | 'slip' | 'ignored' | 'duplicate';

export interface StepLogEntry {
  n: number;
  foot: Foot;
  /** 'touch' | 'mouse' | 'pen' | 'key' | 'hook'. */
  src: string;
  /** event.timeStamp (ms). */
  evTs: number;
  /** performance.now() when the handler ran (ms). */
  handlerAt: number;
  /** The event's moment in world time (s). */
  evSim: number;
  /** World time of the end of the fixed step that applied it (s), and the rAF timestamp of that frame (ms). */
  appliedSim: number | null;
  appliedFrame: number | null;
  /** The time the engine judged the step at (s, world time). */
  judgedSim: number | null;
  /** Beat index (race beats, 1 = first after the start signal) and its world time (s). */
  beat: number | null;
  beatSim: number | null;
  /** Judged error (s): judged time minus the beat's time; for an ignored step null. */
  err: number | null;
  verdict: StepVerdict;
  /** Slip reason ('early', 'late', 'sameFoot', 'beatUsed') or why it was ignored ('countdown', 'penalty'). */
  reason: string | null;
}

export interface BeatLogEntry {
  k: number;
  /** The beat's world time (s). */
  sim: number;
  /** performance.now() when the sound was scheduled (ms) and the world time then (s). */
  scheduledAt: number;
  scheduledSim: number;
  /** The context time it was scheduled for (null: sound off). */
  ctxWhen: number | null;
  /** When it is heard (performance ms and world s), from the output clock; null without one. */
  heardPerf: number | null;
  heardSim: number | null;
  outputLatency: number | null;
  baseLatency: number | null;
  /** The frame that first drew the beat on the hit line: rAF time (ms) and the world time it showed (s). */
  shownFrame: number | null;
  shownSim: number | null;
}

/** performance.now() milliseconds at which context time `when` is heard. */
export function heardPerfOf(when: number, clock: OutputClock): number {
  return clock.performanceTime + (when - clock.contextTime) * 1000;
}

export interface TimingRow extends StepLogEntry {
  /** The step's moment relative to when its beat was heard / shown (s); null when unknown. */
  errHeard: number | null;
  errShown: number | null;
}

/** Joins the step log with the beat log (heard / shown error per step). */
export function joinTiming(steps: readonly StepLogEntry[], beats: ReadonlyMap<number, BeatLogEntry>): TimingRow[] {
  return steps.map((s) => {
    const b = s.beat !== null ? beats.get(s.beat) : undefined;
    return {
      ...s,
      errHeard: b && b.heardSim !== null ? s.evSim - b.heardSim : null,
      errShown: b && b.shownSim !== null ? s.evSim - b.shownSim : null,
    };
  });
}

const mean = (xs: readonly number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const sd = (xs: readonly number[]) => {
  const m = mean(xs);
  if (m === null || xs.length < 2) return null;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
};
const ms = (v: number | null) => (v === null ? null : Math.round(v * 10000) / 10);

export interface TimingSummary {
  inputs: number;
  steps: number;
  slips: number;
  ignored: number;
  duplicates: number;
  /** Judged error over the accepted and slipped steps (ms). */
  meanErrMs: number | null;
  sdErrMs: number | null;
  /** The beat as heard / shown, minus the beat as judged (ms): positive = heard / shown late. */
  audioOffsetMs: number | null;
  visualOffsetMs: number | null;
  /** Event time → handler (ms) and handler → applied frame (ms). */
  dispatchMs: number | null;
  applyDelayMs: number | null;
  /** Judged time minus the event's own time (ms): 0 = judged at the event's moment. */
  judgeShiftMs: number | null;
}

export function summarizeTiming(steps: readonly StepLogEntry[], beats: ReadonlyMap<number, BeatLogEntry>): TimingSummary {
  const judged = steps.filter((s) => s.err !== null);
  const bs = [...beats.values()];
  return {
    inputs: steps.length,
    steps: steps.filter((s) => s.verdict === 'step' || s.verdict === 'perfect').length,
    slips: steps.filter((s) => s.verdict === 'slip').length,
    ignored: steps.filter((s) => s.verdict === 'ignored').length,
    duplicates: steps.filter((s) => s.verdict === 'duplicate').length,
    meanErrMs: ms(mean(judged.map((s) => s.err!))),
    sdErrMs: ms(sd(judged.map((s) => s.err!))),
    audioOffsetMs: ms(mean(bs.filter((b) => b.heardSim !== null).map((b) => b.heardSim! - b.sim))),
    visualOffsetMs: ms(mean(bs.filter((b) => b.shownSim !== null).map((b) => b.shownSim! - b.sim))),
    dispatchMs: ms(mean(steps.map((s) => (s.handlerAt - s.evTs) / 1000))),
    applyDelayMs: ms(mean(steps.filter((s) => s.appliedFrame !== null).map((s) => (s.appliedFrame! - s.handlerAt) / 1000))),
    judgeShiftMs: ms(mean(steps.filter((s) => s.judgedSim !== null).map((s) => s.judgedSim! - s.evSim))),
  };
}
