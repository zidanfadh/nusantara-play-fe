/**
 * Galasin rules config (Phase 40). Every GAME number lives in this ONE file, so a curator or a tuner can change the run
 * without touching the engine or the UI; the "Cara bermain" sheet (texts.ts) is generated from it.
 *
 * The boss's rules (Canva "Variasi Mini Games") are FIXED: (a) get past the guards (penjaga) who move left and right
 * along their lines; (b) the guards speed up as the game goes on; (c) one input moves the player forward (Space / tap /
 * click, Enter for keyboard users); (d) touched by a guard = "mati" (the run ends); (e) it is a timing game. Everything
 * else is the owner's design ("Aturan dasar, menunggu tinjauan kurator"), tuned with the documented simulated player
 * (sim-player.ts, Phase 40 report).
 *
 * Units: the court is 1 wide (x −0.5 … +0.5); a zone (a box between two lines) is `ZONE_DEPTH` deep; speeds in court
 * widths per second. No imports except types.
 */
import type { Difficulty, Pattern } from './types';

export const RULES_NAME = 'Aturan dasar';

/** Fixed simulation step (s): 120 Hz, a timing game. */
export const STEP = 1 / 120;

/** Depth of one zone in court units (the court is 1 wide). */
export const ZONE_DEPTH = 0.26;

/** One hop to the next zone (s), eased (smoothstep). */
export const HOP_SECONDS = 0.18;

/**
 * Bodies as boxes around their ground point (court units). The guard's half width includes its arms held out. The
 * collision uses the inner `HITBOX` share of both bodies (fair: a touch must really look like one), checked every step
 * during a hop and while standing.
 */
export const BODY = {
  player: { halfW: 0.055, halfD: 0.05 },
  guard: { halfW: 0.14, halfD: 0.05 },
} as const;
export const HITBOX = 0.7;
/** A crossing whose closest clearance stays under this (≈ 8 px on a 320 px wide court) is a near-miss, "Nyaris!". */
export const NEAR_MISS = 0.025;

/** Guards walk between these x (their body stays on the court). */
export const GUARD_RANGE = 0.5 - BODY.guard.halfW + 0.04;
/** A guard stands still this long at each turn (s). */
export const TURN_HOLD = 0.06;

/** Scoring. */
export const SCORING = {
  /** Per guard line crossed. */
  line: 10,
  /** "Pulang!": per completed lap × the lap's number (lap 1 = 100, lap 2 = 200, …). */
  lap: 100,
  /** "Nyaris!": per near-miss. */
  nearMiss: 25,
  /** Per crossing: up to this many extra points, × the semangat meter (0 … 1). */
  semangat: 10,
} as const;

/** The "Semangat" meter: drains while waiting (after the first hop), refills per hop. It never ends a run. */
export const SEMANGAT = {
  drainPerSecond: 0.1,
  perHop: 0.12,
} as const;

/** "Bantuan waktu" (assist for keyboard and screen-reader players): every guard this much slower (40 % slower). */
export const ASSIST_SPEED = 0.6;

/** Guard lines per difficulty. */
export const LINES: Readonly<Record<Difficulty, number>> = { mudah: 4, sedang: 5, sulit: 6 };

export interface DifficultyRules {
  /** Guard speed at lap 1 (court widths / s). */
  startSpeed: number;
  /** × per completed lap ("speed step"). */
  speedStep: number;
  /** Speed cap (keeps every box reachable; tested). */
  maxSpeed: number;
  /** Each line's speed factor is drawn from 1 ± this, per lap. */
  lineSpread: number;
  /** The lap from which each pattern may appear (1 = from the start). */
  patternFrom: Readonly<Record<Exclude<Pattern, 'sweep'>, number>>;
  /** Share of the lines that get an eligible pattern other than `sweep` per lap (the rest sweep). */
  patternShare: number;
  /** Feint: chance per pass to stop, and how long (s). */
  feintChance: number;
  feintSeconds: readonly [number, number];
  /** Early reverse: chance per pass to turn back early. */
  reverseChance: number;
  /** Stars: score for 1, 2 and 3 stars. */
  stars: readonly [number, number, number];
}

export const DIFFICULTY: Readonly<Record<Difficulty, DifficultyRules>> = {
  mudah: {
    startSpeed: 0.36,
    speedStep: 1.12,
    maxSpeed: 0.95,
    lineSpread: 0.08,
    patternFrom: { feint: 3, pair: 4, reverse: 5 },
    patternShare: 0.34,
    feintChance: 0.35,
    feintSeconds: [0.35, 0.5],
    reverseChance: 0.3,
    stars: [800, 3500, 6000],
  },
  sedang: {
    startSpeed: 0.45,
    speedStep: 1.2,
    maxSpeed: 1.35,
    lineSpread: 0.1,
    patternFrom: { feint: 2, pair: 3, reverse: 3 },
    patternShare: 0.45,
    feintChance: 0.45,
    feintSeconds: [0.3, 0.45],
    reverseChance: 0.4,
    stars: [400, 1300, 2300],
  },
  sulit: {
    startSpeed: 0.6,
    speedStep: 1.2,
    maxSpeed: 1.75,
    lineSpread: 0.12,
    patternFrom: { feint: 1, pair: 2, reverse: 2 },
    patternShare: 0.6,
    feintChance: 0.55,
    feintSeconds: [0.25, 0.4],
    reverseChance: 0.5,
    stars: [250, 700, 1200],
  },
};

/**
 * Pair lines (a wide line, two guards walking the whole line in opposite directions, so they cross each other): their
 * speed factor and the second guard's phase offset (a share of a round trip; 0 = they meet exactly in the middle).
 */
export const PAIR = {
  speedFactor: 0.7,
  offset: 0.08,
} as const;

/** Early reverse: the turn point lies between these x past the middle (on the side it walks to). */
export const REVERSE_RANGE: readonly [number, number] = [0.22, 0.34];
/** The foot-stamp telegraph before an early reverse (s). */
export const STAMP_SECONDS = 0.25;

/** Highest speed level (laps beyond it keep the capped speed). */
export const MAX_LEVEL = 12;

export function speedFor(d: Difficulty, level: number): number {
  const r = DIFFICULTY[d];
  return Math.min(r.maxSpeed, r.startSpeed * Math.pow(r.speedStep, Math.min(level, MAX_LEVEL)));
}

export function starsFor(score: number, d: Difficulty): 0 | 1 | 2 | 3 {
  const [one, two, three] = DIFFICULTY[d].stars;
  return score >= three ? 3 : score >= two ? 2 : score >= one ? 1 : 0;
}

/** Patterns that may appear in lap `lap` (1-based). */
export function eligiblePatterns(d: Difficulty, lap: number): Pattern[] {
  const from = DIFFICULTY[d].patternFrom;
  return (['feint', 'pair', 'reverse'] as const).filter((p) => lap >= from[p]);
}
