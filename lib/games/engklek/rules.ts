/**
 * Engklek rules config (Phase 41). Every GAME number lives in this ONE file, so a curator or a tuner can change the game
 * without touching the engine or the UI; the "Cara bermain" sheet (texts.ts) is generated from it.
 *
 * The boss's rules (Canva) are FIXED: (a) a 9-box engklek layout; (b) the stone (gacuk) is thrown by drag, aim and
 * release; (c) the player moves with two buttons, "1 KAKI" and "2 KAKI"; (d) the HUD shows "Skor" and "Meleset".
 * Everything else is the owner's design ("Aturan dasar, menunggu tinjauan kurator"), tuned with the documented
 * simulated player (sim-player.ts, Phase 41 report).
 *
 * Units: court units (a box is 1 × 1), seconds. No imports except types.
 */
import type { Difficulty, ProvinceSlug, Surface } from './types';

export const RULES_NAME = 'Aturan dasar';

/** Fixed simulation step (s): 120 Hz, a timing game. */
export const STEP = 1 / 120;

/** Misses that end the game on the hardest difficulty (Phase 43: per difficulty, `DIFFICULTY[d].meleset`). */
export const MAX_MELESET = 3;

/** One hop to the next row (s); a hop over the gacuk's row takes longer. */
export const HOP_SECONDS = 0.26;
export const SKIP_HOP_SECONDS = 0.34;
/** The turn at the top (s); the bend to pick the gacuk up ("Ambil", s). Inputs wait meanwhile. */
export const TURN_SECONDS = 0.4;
export const BEND_SECONDS = 0.45;
/** The gacuk in the air, then sliding (s). */
export const FLIGHT_SECONDS = 0.55;
export const SLIDE_SECONDS = 0.35;
/** Pauses after a Meleset and after a cleared box (s), before the next throw. */
export const MELESET_PAUSE = 1.3;
export const CLEAR_PAUSE = 1.1;

/** The gacuk's radius and half the line width (court units): the gacuk must rest this far inside every line. */
export const GACUK_RADIUS = 0.09;
export const LINE_HALF = 0.035;

/** Where the player stands to throw (home, a little behind the base line). */
export const THROW_ORIGIN: readonly [number, number] = [0, -0.45];

/**
 * The throw: power 0 … 1 sets how far the gacuk flies (`flightMin` … `flightMax`); then it slides on along the same
 * way, `slide` × the flight on this surface, varied by ± `slideVar` (seeded). Packed earth lets it slide further.
 */
export const THROW = {
  flightMin: 0.3,
  flightMax: 6.6,
} as const;

export const SURFACES: Readonly<Record<Surface, { slide: number; slideVar: number }>> = {
  tanah: { slide: 0.15, slideVar: 0.25 },
  pasir: { slide: 0.07, slideVar: 0.2 },
};

/** The surface of each province's court (the look decides: sandy coasts vs packed earth). */
export const PROVINCE_SURFACE: Readonly<Record<ProvinceSlug, Surface>> = {
  aceh: 'tanah',
  'sumatera-selatan': 'tanah',
  'kepulauan-riau': 'pasir',
  'jawa-tengah': 'tanah',
  'sulawesi-selatan': 'pasir',
};

/**
 * Balance on one foot: the wobble grows from the landing, `wobble = penalty + (stance / (settle + hold))²`, and the
 * foot goes down (Meleset) when it reaches 1. A press during the first `settle` seconds is too early: it is not
 * executed and adds `EARLY_PENALTY`. A hop pressed while the wobble is below `CLEAN_WOBBLE` (and without an early
 * press in that stance) is clean. "Ambil" on one foot adds `AMBIL_WOBBLE` and starts the stance anew after the bend.
 * On two feet the wobble's penalty drains (`DRAIN` per s) and the player may rest; resting longer than `REST_LIMIT`
 * at once loses the trip's no-rest bonus.
 */
export const BALANCE = {
  EARLY_PENALTY: 0.3,
  AMBIL_WOBBLE: 0.3,
  CLEAN_WOBBLE: 0.55,
  DRAIN: 1.5,
  REST_LIMIT: 1.2,
} as const;

export interface DifficultyRules {
  /** The steady time on one foot at box 1 (s); it shrinks by `tighten` share up to box 9. */
  hold: number;
  tighten: number;
  /** Too-early time after each landing (s). */
  settle: number;
  /** The aim guide's length as a share of the predicted flight (0 = no guide). */
  guide: number;
  /** Seeded scatter of the rest point (court units, standard deviation). */
  scatter: number;
  /** Stars: score for 1, 2 and 3 stars. */
  stars: readonly [number, number, number];
  /** Phase 43: Meleset that end the game. */
  meleset: number;
  /** Phase 43: the gacuk is picked up by itself at the row before it ("Ambil" not needed). */
  autoAmbil: boolean;
  /** Phase 43: seconds after which the button the next row needs glows (0 = at once; null = never). */
  hint: number | null;
}

/**
 * Phase 43 (boss's playtest: "Engklek is too hard to start"): Meleset 5 / 4 / 3, the balance window +20 % (Mudah) and
 * +10 % (Sedang) over Phase 41 (1.6 → 1.92 s, 1.1 → 1.21 s), the aim guide full on Mudah and medium on Sedang, "Ambil"
 * by itself on Mudah; Sulit unchanged. Retuned with the typical player (Phase 43 report): Sedang's window tightens more
 * towards box 9 (0.3 → 0.55: median 8 boxes). Mudah clears all nine in about 94 % of games, above the ~75 % target:
 * Meleset 5 alone gives 84 %; only Meleset 3 (with the other helps, 76 %) or a much shorter window at box 9 (a cliff:
 * 84 % → 7 % between tighten 0.7 and 0.8) reach it, so Mudah keeps the boss's helps as specified (owner decision pending).
 */
export const DIFFICULTY: Readonly<Record<Difficulty, DifficultyRules>> = {
  mudah: { hold: 1.92, tighten: 0.2, settle: 0.08, guide: 1, scatter: 0.015, stars: [900, 2100, 2600], meleset: 5, autoAmbil: true, hint: 0 },
  sedang: { hold: 1.21, tighten: 0.55, settle: 0.12, guide: 0.6, scatter: 0.03, stars: [700, 1550, 2300], meleset: 4, autoAmbil: false, hint: 2 },
  sulit: { hold: 0.8, tighten: 0.35, settle: 0.16, guide: 0, scatter: 0.045, stars: [550, 1150, 1650], meleset: 3, autoAmbil: false, hint: null },
};

/** "Bantuan waktu": the hold window × this, the settle × `ASSIST_SETTLE`, and the guide at least `ASSIST_GUIDE`. */
export const ASSIST_HOLD = 1.6;
export const ASSIST_SETTLE = 0.6;
export const ASSIST_GUIDE = 0.45;

/** The bonus round "Sawah" (after all nine boxes): one backward throw, no guide, this extra scatter. */
export const SAWAH = {
  scatter: 0.3,
  /** Points: base + per box number. */
  base: 100,
  perBox: 25,
} as const;

/** Scoring. */
export const SCORING = {
  /** A throw that stops inside the target: `throwBase` + up to `throwAccuracy` for being close to the box's centre. */
  throwBase: 10,
  throwAccuracy: 40,
  /** Per clean hop. */
  cleanHop: 5,
  /** Per cleared box: × its number (box 9 = 180). */
  perBox: 20,
  /** A box cleared on the first try (no Meleset on it). */
  firstTry: 60,
  /** A trip without resting on two feet longer than the rest limit. */
  noRest: 40,
} as const;

/** The steady window on one foot for this difficulty and target box (s). */
export function holdFor(d: Difficulty, target: number, assist: boolean): number {
  const r = DIFFICULTY[d];
  const t = Math.min(9, Math.max(1, target));
  return r.hold * (1 - (r.tighten * (t - 1)) / 8) * (assist ? ASSIST_HOLD : 1);
}

export function settleFor(d: Difficulty, assist: boolean): number {
  return DIFFICULTY[d].settle * (assist ? ASSIST_SETTLE : 1);
}

/** The aim guide's length share (0 = none). */
export function guideFor(d: Difficulty, assist: boolean): number {
  const g = DIFFICULTY[d].guide;
  return assist ? Math.max(g, ASSIST_GUIDE) : g;
}

/** Phase 43: the Meleset that end a game on this difficulty. */
export function melesetLimit(d: Difficulty): number {
  return DIFFICULTY[d].meleset;
}

export function starsFor(score: number, d: Difficulty): 0 | 1 | 2 | 3 {
  const [one, two, three] = DIFFICULTY[d].stars;
  return score >= three ? 3 : score >= two ? 2 : score >= one ? 1 : 0;
}

export function surfaceOf(province: ProvinceSlug): Surface {
  return PROVINCE_SURFACE[province] ?? 'tanah';
}
