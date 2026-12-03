/**
 * "Kalibrasi ketukan" (Phase 36, optional): the player taps along with 8 kendang beats; the median time between each
 * tap and the beat as HEARD becomes a per-browser offset that the race takes off every tap before judging it.
 *
 * Why it exists although the beat is already aligned with the judging clock (audio-clock.ts): what happens before the
 * browser sees a tap (a phone's touchscreen latency, about 20 to 100 ms and different on every phone) and audio
 * latency that the browser under-reports (Bluetooth headphones) cannot be measured by the page, so no single fixed
 * compensation fits every device. Default 0 (no calibration = the measured compensation only).
 *
 * Pure except the storage helpers (localStorage, every access in try/catch; games record nothing else).
 */
import { TUNING } from './engine';

export const CALIBRATION = {
  /** Beats to listen to first, then beats to tap along with. */
  listen: 4,
  tap: 8,
  /** Taps that must land near a beat for a result. */
  minTaps: 5,
  /** The stored offset is kept inside these limits (ms): a later value is surely a mistake. */
  minMs: -120,
  maxMs: 250,
  /** Taps spread more than this (median distance from the median, ms) give no result: "Coba lagi". */
  maxSpreadMs: 90,
  storageKey: 'games.egrang.beatOffset.v1',
} as const;

export interface CalibrationResult {
  /** Median of tap − heard beat (ms): positive = taps arrive after the beat. */
  offsetMs: number;
  /** Taps matched to a beat (one per beat). */
  matched: number;
  /** Median absolute deviation from the offset (ms). */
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
 * The calibration from tap moments and the heard moments of the beats to tap on (both performance.now() ms). Each
 * beat takes the nearest tap within half a beat period (one tap per beat). Null with too few matched taps or taps too
 * irregular to mean anything.
 */
export function calibrationResult(taps: readonly number[], beats: readonly number[]): CalibrationResult | null {
  const half = (TUNING.batok.beat * 1000) / 2;
  const diffs: number[] = [];
  for (const b of beats) {
    let best: number | null = null;
    for (const t of taps) if (Math.abs(t - b) < half && (best === null || Math.abs(t - b) < Math.abs(best - b))) best = t;
    if (best !== null) diffs.push(best - b);
  }
  if (diffs.length < CALIBRATION.minTaps) return null;
  const m = median(diffs);
  const spread = median(diffs.map((d) => Math.abs(d - m)));
  if (spread > CALIBRATION.maxSpreadMs) return null;
  return { offsetMs: clampOffset(m), matched: diffs.length, spreadMs: Math.round(spread) };
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function local(): Store | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The stored offset (ms), 0 when none, unreadable or out of range. */
export function readBeatOffset(store: Store | null = local()): number {
  try {
    const raw = store?.getItem(CALIBRATION.storageKey);
    if (!raw) return 0;
    const v = Number(raw);
    return Number.isFinite(v) && v >= CALIBRATION.minMs && v <= CALIBRATION.maxMs ? Math.round(v) : 0;
  } catch {
    return 0;
  }
}

export function saveBeatOffset(ms: number, store: Store | null = local()): void {
  try {
    store?.setItem(CALIBRATION.storageKey, String(clampOffset(ms)));
  } catch {
    // storage full or blocked: the offset just is not remembered
  }
}

export function clearBeatOffset(store: Store | null = local()): void {
  try {
    store?.removeItem(CALIBRATION.storageKey);
  } catch {
    // nothing to do
  }
}
