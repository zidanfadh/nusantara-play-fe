/**
 * Galasin (Phase 40) types. Pure data: the engine, the simulated player, the UI and the tests share them.
 *
 * The court (top-down, "court units"): x across the court from −0.5 (left) to +0.5 (right), the player always on the
 * middle axis x = 0; y from the home line (bottom) upwards. The player stands in a ZONE: 0 = home (behind the first
 * line), 1 … L − 1 = the boxes between the lines, L = beyond the last line. Guard line k (1 … L) lies between zone
 * k − 1 and zone k. One input = one hop to the next zone, crossing exactly one guard line.
 */

export type Difficulty = 'mudah' | 'sedang' | 'sulit';

/** The five enterable provinces (the court's surroundings and the characters' costumes). */
export type ProvinceSlug = 'aceh' | 'sumatera-selatan' | 'kepulauan-riau' | 'jawa-tengah' | 'sulawesi-selatan';

/**
 * How a line's guard moves this lap:
 * - `sweep`: left and right along the line, turning at the ends;
 * - `feint`: a sweep that sometimes stops for a moment and then goes on (a feint);
 * - `pair`: a wide line with two guards moving in opposite directions, each over its own half and a little past the
 *   middle;
 * - `reverse`: a sweep that sometimes turns back early, after a foot-stamp 250 ms before (the telegraph).
 */
export type Pattern = 'sweep' | 'feint' | 'pair' | 'reverse';

export interface GuardState {
  /** Stable id: line − 1 for a line's own guard, lines + line − 1 for a pair's second guard (the UI's character). */
  id: number;
  /** Index of the line (1 … L). */
  line: number;
  x: number;
  /** +1 moving right, −1 moving left. */
  dir: 1 | -1;
  /** Speed (court widths per second) this lap, the assist included. */
  speed: number;
  /** The range of x this guard walks. */
  min: number;
  max: number;
  /** Where it turns next (an end of the range, or earlier for `reverse`). */
  turnAt: number;
  /** Seconds left in a feint pause (0 = walking). */
  pause: number;
  /** x where the next feint pause starts, or null. */
  pauseAt: number | null;
  /** Seconds left of the foot-stamp telegraph (> 0 = stamping, it turns when the stamp ends). */
  stamp: number;
  /** Seconds left standing still at a turn (a short plant of the feet). */
  hold: number;
  /** Walk phase (0 … 1, cycles), for the side-step animation; advances with the distance walked. */
  walk: number;
}

export interface LineState {
  /** 1 … L. */
  index: number;
  pattern: Pattern;
  /** Random speed factor of this line this lap (lines are never in step). */
  factor: number;
}

export interface Hop {
  from: number;
  to: number;
  /** Seconds into the hop. */
  t: number;
  /** Closest clearance (court units) between the inner bodies while they overlapped in depth, this hop. */
  closest: number;
}

export interface GameState {
  difficulty: Difficulty;
  province: ProvinceSlug;
  /** "Bantuan waktu": the guards are slower; the run is excluded from the best score. */
  assist: boolean;
  /** Number of guard lines (4 / 5 / 6). */
  lines: number;
  /** mulberry32 state (cloneable). */
  rng: number;
  /** Simulation time (s). */
  time: number;
  /** The zone the player stands in (or hops from). */
  zone: number;
  /** +1 going out (towards the last line), −1 coming home. */
  dir: 1 | -1;
  hop: Hop | null;
  /** One input that arrived during a hop (never more than one). */
  buffered: boolean;
  /** The player has hopped at least once (semangat drains only after that). */
  started: boolean;
  /** Completed laps (out and home again). */
  laps: number;
  /** Speed level (0 at the start, +1 per lap, capped by the rules). */
  level: number;
  linesCrossed: number;
  nearMisses: number;
  streak: number;
  bestStreak: number;
  score: number;
  /** 0 … 1: drains while the player waits after the first hop, refills a little per hop. Bonus points only. */
  semangat: number;
  lineStates: LineState[];
  guards: GuardState[];
  /** Patterns that have appeared in this run (each is announced once). */
  seenPatterns: Pattern[];
  over: boolean;
  /** The time of "mati" (the run ended), or null. */
  outAt: number | null;
  /** Which guard touched the player. */
  outBy: number | null;
}

/** One input: a hop (Space / tap / click / Enter). */
export interface HopInput {
  type: 'hop';
}

export type Input = HopInput;

export type GameEvent =
  | { type: 'hop'; from: number; to: number; buffered: boolean }
  | { type: 'land'; zone: number }
  | { type: 'cross'; line: number; points: number; bonus: number }
  | { type: 'nearMiss'; line: number; points: number; streak: number }
  | { type: 'turn' }
  | { type: 'lap'; laps: number; points: number }
  | { type: 'speedUp'; level: number }
  | { type: 'pattern'; pattern: Pattern }
  | { type: 'stamp'; guard: number }
  | { type: 'out'; guard: number; line: number }
  | { type: 'over' };
