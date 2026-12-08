/**
 * The audio timeline guard of Lagu Daerah (Phase 43). Pure: it is fed samples of the AudioContext (state, currentTime,
 * the output timestamp, latencies) with the performance.now() moment they were read, and answers two questions:
 *
 * - Is the context really playing? `ready()`: state "running" AND its currentTime advanced over at least READY_MS (a phone
 *   can say "running" while its output device is still starting, or after a resume with the time standing still);
 *   `healthy()`: running and the time moved within STALL_MS.
 * - What context time is being HEARD at a performance.now() moment? From the output timestamp only when it agrees with
 *   currentTime (a suspended or just-resumed context keeps returning the pair from BEFORE the suspension: extrapolated
 *   with wall time it reads seconds ahead — the Phase 43 freeze), else currentTime minus the base + output latency.
 *   Smoothed (small jitter filtered, a change of more than SNAP s taken at once).
 *
 * Phase 42's `heard()` trusted any timestamp and never checked that the context was running; see the Phase 43 report.
 */
import { heardTime, type OutputStamp } from './clock';

export interface AudioSample {
  state: string;
  currentTime: number;
  stamp: OutputStamp | null;
  /** baseLatency + outputLatency as the browser reports them (s; 0 when it reports none). */
  latency: number;
}

export const AUDIO_GUARD = {
  /** The time must advance this long (ms) before the song clock may start on it. */
  READY_MS: 100,
  /** …by at least this share of the wall time. */
  READY_RATE: 0.5,
  /** No progress for this long (ms) = not healthy. */
  STALL_MS: 250,
  /** A timestamp whose heard time differs from currentTime − latency by more than this (s) is not believed. */
  STAMP_TOLERANCE: 0.15,
  /** A timestamp older than this (ms) is stale. */
  STAMP_MAX_AGE_MS: 400,
  SNAP: 0.03,
  SMOOTH: 0.08,
} as const;

export interface AudioTimeline {
  /** Feeds one sample read at performance.now() `perfNow` (ms). */
  observe(sample: AudioSample | null, perfNow: number): void;
  ready(perfNow: number): boolean;
  healthy(perfNow: number): boolean;
  /** The context time heard at `perfMs`, from the last observed sample (null before any running sample). */
  heard(perfMs: number): number | null;
  /** Where the last heard time came from (diagnostics). */
  readonly source: 'stamp' | 'currentTime' | null;
  readonly lastState: string | null;
  /** Forgets everything (a new context, a new song's start). */
  reset(): void;
}

export function stampUsable(sample: AudioSample, perfNow: number): boolean {
  const st = sample.stamp;
  if (!st || !(st.performanceTime > 0) || !(st.contextTime > 0)) return false;
  if (perfNow - st.performanceTime > AUDIO_GUARD.STAMP_MAX_AGE_MS) return false;
  const viaStamp = st.contextTime + (perfNow - st.performanceTime) / 1000;
  return Math.abs(viaStamp - (sample.currentTime - sample.latency)) <= AUDIO_GUARD.STAMP_TOLERANCE;
}

export function createAudioTimeline(): AudioTimeline {
  let lastCt = -1;
  let lastChange = -Infinity;
  /** The start of the current advancing run: (perf ms, currentTime). */
  let runFrom: { perf: number; ct: number } | null = null;
  let offset: number | null = null;
  let lastState: string | null = null;
  let source: 'stamp' | 'currentTime' | null = null;
  let lastPerf = -Infinity;

  return {
    observe(sample, perfNow) {
      lastPerf = perfNow;
      if (!sample) {
        lastState = null;
        runFrom = null;
        return;
      }
      lastState = sample.state;
      if (sample.state !== 'running') {
        runFrom = null;
        lastCt = sample.currentTime;
        return;
      }
      if (sample.currentTime !== lastCt) {
        if (sample.currentTime < lastCt - 1e-6) runFrom = null; // a new context starts at 0
        lastCt = sample.currentTime;
        lastChange = perfNow;
        if (!runFrom) runFrom = { perf: perfNow, ct: sample.currentTime };
      } else if (perfNow - lastChange > AUDIO_GUARD.STALL_MS) {
        runFrom = null;
      }
      // the heard time (only from a running sample)
      const useStamp = stampUsable(sample, perfNow);
      source = useStamp ? 'stamp' : 'currentTime';
      const atNow = heardTime(perfNow, useStamp ? sample.stamp : null, sample.currentTime, perfNow, sample.latency);
      const raw = atNow - perfNow / 1000;
      if (offset === null || Math.abs(raw - offset) > AUDIO_GUARD.SNAP) offset = raw;
      else offset += (raw - offset) * AUDIO_GUARD.SMOOTH;
    },
    ready(perfNow) {
      if (lastState !== 'running' || !runFrom || !this.healthy(perfNow)) return false;
      const ms = perfNow - runFrom.perf;
      return ms >= AUDIO_GUARD.READY_MS && (lastCt - runFrom.ct) * 1000 >= ms * AUDIO_GUARD.READY_RATE;
    },
    healthy(perfNow) {
      return lastState === 'running' && perfNow - lastChange <= AUDIO_GUARD.STALL_MS && perfNow - lastPerf <= AUDIO_GUARD.STALL_MS;
    },
    heard(perfMs) {
      return offset === null ? null : perfMs / 1000 + offset;
    },
    get source() {
      return source;
    },
    get lastState() {
      return lastState;
    },
    reset() {
      lastCt = -1;
      lastChange = -Infinity;
      runFrom = null;
      offset = null;
      source = null;
      lastState = null;
      lastPerf = -Infinity;
    },
  };
}
