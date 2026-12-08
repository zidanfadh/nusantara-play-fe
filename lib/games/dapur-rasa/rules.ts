/**
 * Dapur Rasa rules config (Phase 39). Every GAME number lives in this ONE file, so a curator or a tuner can change the
 * round without touching the engine or the UI; the "Cara bermain" sheet (texts.ts) is generated from it. The MENUS
 * (dishes and their components) live in texts.ts.
 *
 * "Aturan dasar, menunggu tinjauan kurator": the boss's concept (3 minutes, orders keep coming, 3 lives, a wrong order
 * costs a life, points for every correct order) plus the owner's design (cooking stations, patience, combo, special
 * customers, pacing, "Jam Sibuk"). Tuned with the documented simulated player (sim-player.ts, Phase 39 report).
 *
 * No imports except types: the engine, the tests and the UI all read it.
 */
import type { Difficulty } from './types';

export const RULES_NAME = 'Aturan dasar';

/** Fixed simulation step (s). */
export const STEP = 1 / 60;

/** The round: 3 minutes. */
export const ROUND_SECONDS = 180;
export const LIVES = 3;
export const SEATS = 3;
/** Most items on the plate. */
export const PLATE_MAX = 4;
/** The last seconds are "Jam Sibuk!". */
export const JAM_SIBUK_SECONDS = 45;

export interface DifficultyRules {
  /** Patience (s) of a 2-component dish at the start, and per extra component / cooked component. */
  patienceBase: number;
  patiencePerItem: number;
  /** Patience share at the end of the round (it shrinks linearly from 1). */
  patienceEnd: number;
  /** Seconds between arrivals at the start and at the end of the round (linear), before Jam Sibuk. */
  arrivalStart: number;
  arrivalEnd: number;
  /** Arrival gap factor during Jam Sibuk. */
  jamSibukArrival: number;
  /** Seats in use: 2 until this second, then 3. */
  threeSeatsFrom: number;
  /** Cooking time (s) and the "Matang!" window before it burns (s). */
  cookSeconds: number;
  readyWindow: number;
  /** First customer arrives after this many seconds. */
  firstArrival: number;
  /** Score for 2 and 3 stars (1 star = at least one dish served). */
  stars: readonly [number, number];
  /** Phase 43: plates on the counter (Sulit 2: two orders built side by side) and stoves (Sulit 3: the menu's extra). */
  plates: 1 | 2;
  stoves: 2 | 3;
  /** Phase 43: this many correct serves in a row (no wrong dish between) give a lost heart back; null = never. */
  lifeBack: number | null;
}

export const DIFFICULTY: Readonly<Record<Difficulty, DifficultyRules>> = {
  mudah: {
    patienceBase: 40,
    patiencePerItem: 5,
    patienceEnd: 0.8,
    arrivalStart: 15,
    arrivalEnd: 10.5,
    jamSibukArrival: 0.75,
    threeSeatsFrom: 70,
    cookSeconds: 4.5,
    readyWindow: 4,
    firstArrival: 1,
    stars: [4800, 5800],
    plates: 1,
    stoves: 2,
    lifeBack: null,
  },
  sedang: {
    patienceBase: 30,
    patiencePerItem: 4,
    patienceEnd: 0.8,
    arrivalStart: 8.5,
    arrivalEnd: 6,
    jamSibukArrival: 0.7,
    threeSeatsFrom: 35,
    cookSeconds: 4,
    readyWindow: 3,
    firstArrival: 1,
    stars: [8000, 10000],
    plates: 1,
    stoves: 2,
    lifeBack: null,
  },
  sulit: {
    patienceBase: 24,
    patiencePerItem: 3,
    patienceEnd: 0.75,
    arrivalStart: 5.5,
    arrivalEnd: 3.8,
    jamSibukArrival: 0.7,
    threeSeatsFrom: 10,
    cookSeconds: 3.5,
    readyWindow: 2.5,
    firstArrival: 1,
    stars: [8000, 12000],
    plates: 2,
    stoves: 3,
    lifeBack: 5,
  },
};

/** Scoring. base = perComponent × components + perCooked × cooked components; bonus = speedBonus × patience share. */
export const SCORING = {
  perComponent: 30,
  perCooked: 20,
  speedBonus: 50,
  /** A correct serve with at least this share of patience left counts as FAST (it extends the combo). */
  fastShare: 0.4,
  /** Multiplier by the streak INCLUDING this serve: [from streak, multiplier]. */
  combo: [
    [1, 1],
    [3, 1.5],
    [5, 2],
    [8, 3],
  ] as readonly (readonly [number, number])[],
  /** "Pelanggan Istimewa": chance per arrival (never two at once) and the tip on a correct serve. */
  specialChance: 0.08,
  specialTip: 150,
} as const;

/** Customers: share of guests in another province's costume; seconds a leaving / surprised customer stays visible. */
export const CUSTOMERS = {
  guestShare: 0.15,
  leaveSeconds: 0.9,
  surprisedSeconds: 1.1,
  /** A seat that just emptied stays free this long before the next customer sits down. */
  seatCooldown: 0.8,
} as const;

/**
 * Dish choice over the round: the weight of a dish = complexity weights interpolated from the start to the end of the
 * round. Complexity tier = components + cooked components − 2 (0 for "2 ready items", up to 4).
 */
export const COMPLEXITY_WEIGHTS = {
  start: [5, 4, 2, 1, 1],
  end: [1, 2, 3, 3, 3],
} as const;

export function multiplierFor(streak: number): number {
  let m = 1;
  for (const [from, mult] of SCORING.combo) if (streak >= from) m = mult;
  return m;
}

export function starsFor(score: number, difficulty: Difficulty, served: number): 0 | 1 | 2 | 3 {
  if (served <= 0) return 0;
  const [two, three] = DIFFICULTY[difficulty].stars;
  if (score >= three) return 3;
  if (score >= two) return 2;
  return 1;
}
