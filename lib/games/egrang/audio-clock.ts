/**
 * Phase 36: schedule a sound so it is HEARD at a given performance.now() moment. The Batok kendang must sound exactly
 * on the judging clock's beat; Phase 23 scheduled "delay from currentTime" with a capped latency guess
 * (lib/audio/context.ts `outputLead`: outputLatency − one frame, at most 80 ms), which was heard 27 to 35 ms late here
 * and more on phones (Phase 36 report, step 0).
 *
 * With AudioContext.getOutputTimestamp() the browser tells which context time is being heard at which
 * performance.now() moment, so the context time of a wanted moment follows directly. Without it: currentTime is
 * what is being rendered now and outputLatency (or baseLatency) is how much later it is heard. Pure.
 */
import type { OutputClock } from './timing-log';

export interface AudioNow {
  /** AudioContext.currentTime. */
  currentTime: number;
  /** performance.now() at the same moment (ms). */
  perfNow: number;
  /** outputLatency || baseLatency (s). */
  latency: number;
}

/** The context time at which a sound must start to be heard at `perfMs`. */
export function whenHeardAt(perfMs: number, out: OutputClock | null, now: AudioNow): number {
  if (out && out.performanceTime > 0) return out.contextTime + (perfMs - out.performanceTime) / 1000;
  return now.currentTime + (perfMs - now.perfNow) / 1000 - now.latency;
}

/** A sound later than this past its moment is not played at all (s); earlier ones play at once. */
export const LATE_DROP = 0.03;
