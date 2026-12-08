/**
 * Every number of Lagu Daerah (Phase 42), in one place: lanes and density per difficulty, the judgement windows, the
 * score, accuracy and stars, the "Semangat" meter, the count-in and the resume countdown. Pure.
 *
 * The windows are the usual ones for a tap rhythm game on phones: "Pas!" within ±50 ms of the note, "Bagus" within
 * ±100 ms, a tap up to ±150 ms away still takes the note but as "Meleset"; a note not tapped by +150 ms is missed
 * ("Meleset"). Touch latency is handled by the calibration (and the +30 ms touch default), not by wider windows.
 */
import type { Difficulty, PlayMode } from './types';

export const RULES_NAME = 'Aturan dasar';

/** Judgement windows (s, |tap − note|). */
export const WINDOWS = { pas: 0.05, bagus: 0.1, meleset: 0.15 } as const;

/** A hold counts as held to the end when it is let go at most this early (s). */
export const HOLD_RELEASE_GRACE = 0.12;

export interface ModeRules {
  lanes: number;
  /** Chart density (chart.ts): which song notes become hits. */
  density: 'strong' | 'most' | 'all' | 'beats';
  /** Song notes at least this long (beats) become holds; Infinity = no holds. */
  holdMinBeats: number;
  /** The shortest gap between two hits (s); a closer note is left out (Mudah). */
  minGap: number;
  /** Density 'most' (Sedang, Phase 43): the share of weak-beat notes left out (chart.ts `mostNotes`); 0 = none. */
  weakDrop: number;
  /** Semangat: the start, the gain per Pas / Bagus, the loss per Meleset and per early let-go. */
  meter: { start: number; pas: number; bagus: number; meleset: number; lepas: number };
  /** True: an empty meter ends the song ("Coba lagi"); false: the meter never goes below `floor`. */
  canFail: boolean;
  floor: number;
  /** Stars by accuracy (%): 1, 2 and 3 stars. */
  stars: readonly [number, number, number];
}

export const MODES: Readonly<Record<PlayMode, ModeRules>> = {
  mudah: {
    lanes: 2,
    density: 'strong',
    holdMinBeats: Infinity,
    minGap: 0.55,
    weakDrop: 0,
    meter: { start: 0.7, pas: 0.04, bagus: 0.025, meleset: 0.08, lepas: 0 },
    canFail: false,
    floor: 0.08,
    stars: [50, 75, 94],
  },
  sedang: {
    lanes: 3,
    density: 'most',
    holdMinBeats: Infinity,
    minGap: 0,
    weakDrop: 0.5,
    meter: { start: 0.7, pas: 0.03, bagus: 0.018, meleset: 0.085, lepas: 0 },
    canFail: true,
    floor: 0,
    // Phase 43: A4 melody 60 / 83 / 92; with the weak-beat drop (117 of Sulit's 147 notes) 64 / 83 / 93 keep the
    // Phase 42 star shares (typical player, 300 songs).
    stars: [64, 83, 93],
  },
  sulit: {
    lanes: 4,
    density: 'all',
    holdMinBeats: 1.5,
    minGap: 0,
    weakDrop: 0,
    meter: { start: 0.7, pas: 0.022, bagus: 0.012, meleset: 0.085, lepas: 0.05 },
    canFail: true,
    floor: 0,
    stars: [58, 74, 85], // Phase 43 (A4 melody): was 55 / 72 / 83
  },
  dengar: {
    lanes: 1,
    density: 'beats',
    holdMinBeats: Infinity,
    minGap: 0,
    weakDrop: 0,
    meter: { start: 0.7, pas: 0.04, bagus: 0.03, meleset: 0.06, lepas: 0 },
    canFail: false,
    floor: 0.08,
    stars: [50, 75, 94],
  },
};

export const DIFFICULTIES: readonly Difficulty[] = ['mudah', 'sedang', 'sulit'];

/** Score per judgement before the combo bonus, and per hold held to the end. */
export const SCORE = { pas: 100, bagus: 60, meleset: 0, tahan: 40 } as const;
/** The combo bonus: +COMBO_STEP of the base per COMBO_EVERY in the current combo, at most COMBO_MAX. */
export const COMBO_EVERY = 10;
export const COMBO_STEP = 0.1;
export const COMBO_MAX = 0.5;
/** Combo counts announced and popped. */
export const COMBO_MILESTONES: readonly number[] = [10, 25, 50, 75, 100, 150];

/** Accuracy weights per judged item (taps and hold ends). */
export const ACCURACY = { pas: 1, bagus: 0.7, meleset: 0, tahan: 1, lepas: 0 } as const;

/** The meter says "Semangat menurun!" once when it falls below this. */
export const METER_LOW = 0.3;

/** Beats of kendang before the first note (song time runs from −COUNT_IN beats). */
export const COUNT_IN_BEATS = 4;
/** Resume after a pause: the song stands still for this many beats (a countdown) and then goes on where it stopped. */
export const RESUME_BEATS = 3;

/** Stars for an accuracy (%). A song that was not finished (failed) gets none. */
export function starsFor(accuracy: number, mode: PlayMode, failed = false): 0 | 1 | 2 | 3 {
  if (failed) return 0;
  const [a, b, c] = MODES[mode].stars;
  return accuracy >= c ? 3 : accuracy >= b ? 2 : accuracy >= a ? 1 : 0;
}

/** Score of one judgement at the combo it reaches. */
export function scoreFor(base: number, combo: number): number {
  const bonus = Math.min(COMBO_MAX, Math.floor(combo / COMBO_EVERY) * COMBO_STEP);
  return Math.round(base * (1 + bonus));
}
