/**
 * "Kalibrasi" of Lagu Daerah (Phase 42): the player taps along with 8 kendang beats; the median time between each tap
 * and its beat AS HEARD is this device's offset, stored in the game's settings and taken off every tap before it is
 * judged. Same idea and numbers as Egrang Batok's "Kalibrasi ketukan" (Phase 36/37): a touchscreen's own latency and
 * under-reported Bluetooth latency cannot be measured by the page, so no fixed compensation fits every device. Until a
 * calibration is stored, touch taps get TOUCH_DEFAULT_OFFSET_MS (+30 ms), mouse and keyboard 0. Pure.
 */

export const CALIBRATION = {
  /** Beats to listen to first, then beats to tap along with. */
  listen: 4,
  tap: 8,
  /** The beat of the calibration (s): 100 bpm. */
  beat: 0.6,
  minTaps: 5,
  minMs: -120,
  maxMs: 250,
  maxSpreadMs: 90,
} as const;

/** The offset taken off a TOUCH tap while no calibration is stored (ms), as in Egrang Batok (Phase 37). */
export const TOUCH_DEFAULT_OFFSET_MS = 30;

/** The offset (ms) for one tap: the stored calibration for every input, else +30 ms for touch and 0 otherwise. */
export function tapOffsetMs(source: string, stored: number | null): number {
  if (stored !== null) return stored;
  return source === 'touch' ? TOUCH_DEFAULT_OFFSET_MS : 0;
}

export interface CalibrationResult {
  offsetMs: number;
  matched: number;
  spreadMs: number;
}

const median = (xs: readonly number[]) => {
  const a = [...xs].sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};

export function clampOffset(ms: number): number {
  return Math.round(Math.min(CALIBRATION.maxMs, Math.max(CALIBRATION.minMs, ms)));
}

/**
 * The calibration from tap moments and the heard moments of the beats to tap on (ms on one clock). Each beat takes the
 * nearest tap within half a beat (one tap per beat). Null with too few matched taps or taps too irregular.
 */
export function calibrationResult(taps: readonly number[], beats: readonly number[], beatMs: number = CALIBRATION.beat * 1000): CalibrationResult | null {
  const half = beatMs / 2;
  const diffs: number[] = [];
  const used = new Set<number>();
  for (const b of beats) {
    let best = -1;
    taps.forEach((t, i) => {
      if (used.has(i) || Math.abs(t - b) >= half) return;
      if (best < 0 || Math.abs(t - b) < Math.abs(taps[best] - b)) best = i;
    });
    if (best >= 0) {
      used.add(best);
      diffs.push(taps[best] - b);
    }
  }
  if (diffs.length < CALIBRATION.minTaps) return null;
  const m = median(diffs);
  const spread = median(diffs.map((d) => Math.abs(d - m)));
  if (spread > CALIBRATION.maxSpreadMs) return null;
  return { offsetMs: clampOffset(m), matched: diffs.length, spreadMs: Math.round(spread) };
}
