/**
 * Engklek (Phase 41) types. Pure data: the engine, the simulated player, the UI and the tests share them.
 *
 * The court (top-down, "court units": one box is 1 × 1): x across (−1 … +1), y up from the base line. Rows from the
 * bottom: 1, 2, 3 single boxes (box 1, 2, 3; x −0.5 … 0.5), row 4 two boxes side by side (4 left, 5 right), row 5 single
 * (6), row 6 double (7 left, 8 right), row 7 the head ("gunung", box 9: a half disc of radius 1 on top of row 6). Row
 * 0 is home, behind the base line, where the player stands and throws.
 */

export type Difficulty = 'mudah' | 'sedang' | 'sulit';

/** The five enterable provinces (the court's surroundings, its surface and the characters' costumes). */
export type ProvinceSlug = 'aceh' | 'sumatera-selatan' | 'kepulauan-riau' | 'jawa-tengah' | 'sulawesi-selatan';

/** The ground the court is drawn on: packed earth (the gacuk slides further) or sand (it stops sooner). */
export type Surface = 'tanah' | 'pasir';

/** The two big buttons: "1 KAKI" (land on one foot) and "2 KAKI" (land on both feet). */
export type Feet = 1 | 2;

/**
 * Why a turn ended in "Meleset":
 * - `wrong`: the wrong button for the next row (1 KAKI on a double row or the head, 2 KAKI on a single box, a hop where
 *   "Ambil" was needed and no gacuk box is next);
 * - `gacuk`: stepping into the gacuk's box;
 * - `balance`: the foot went down (too long on one foot, or the wobble from early presses and the bend);
 * - `throw`: the gacuk did not stop fully inside the target box (on a line, in another box, off the court).
 */
export type MelesetCause = 'wrong' | 'gacuk' | 'balance' | 'throw';

/** Where a thrown gacuk came to rest. */
export type ThrowResult = 'ok' | 'line' | 'box' | 'out';

/**
 * The game's phase: aiming the throw, the gacuk in the air, the hop trip, a short pause after a Meleset or a clear,
 * the bonus "Sawah" throw, over.
 */
export type Phase = 'aim' | 'flight' | 'trip' | 'pause' | 'sawahAim' | 'sawahFlight' | 'over';

export interface RowDef {
  /** 1 … 7 (0 = home). */
  index: number;
  kind: 'single' | 'double' | 'head';
  /** The box numbers in this row, left to right. */
  boxes: readonly number[];
}

export interface Hop {
  from: number;
  to: number;
  /** Seconds into the hop, and its length (a hop over the gacuk's row takes longer). */
  t: number;
  dur: number;
  feet: Feet;
  /** True when the hop jumps over a row (the gacuk's single box). */
  skip: boolean;
  /** Pressed steadily (no early press, the wobble still low): a clean hop. */
  clean: boolean;
}

export interface Trip {
  /** The box the gacuk lies in (= the target). */
  target: number;
  /** The row of the target box. */
  gacukRow: number;
  /** The row the player stands on (0 = home), or hops from. */
  pos: number;
  /** +1 going up, −1 coming back. */
  dir: 1 | -1;
  /** The gacuk has been picked up ("Ambil"). */
  holding: boolean;
  /** Standing on one foot or on both. */
  feet: Feet;
  hop: Hop | null;
  /** Seconds left of the turn at the top, of the bend ("Ambil"); inputs wait meanwhile. */
  turning: number;
  bending: number;
  /** Seconds since the player landed (or finished the bend) on the current row. */
  stance: number;
  /** Extra wobble from early presses and the bend (0 … 1). */
  penalty: number;
  /** An early press happened in this stance (the next hop is not clean). */
  early: boolean;
  /** Seconds standing on two feet on the court since the last hop; `rested` once it passed the rest limit. */
  restFor: number;
  rested: boolean;
  hops: number;
  cleanHops: number;
  /** Clean-hop points earned on this trip so far. */
  hopPoints: number;
}

export interface Gacuk {
  /** Where it was thrown from, where it lands, where it comes to rest (court units). */
  from: [number, number];
  land: [number, number];
  rest: [number, number];
  /** Seconds into the flight + slide. */
  t: number;
  result: ThrowResult | null;
  /** The box it rests in (null: off the court or on a line between boxes). */
  box: number | null;
  sawah: boolean;
}

export interface GameState {
  difficulty: Difficulty;
  province: ProvinceSlug;
  surface: Surface;
  /** "Bantuan waktu": wider balance windows and the aim guide on every difficulty; no best score. */
  assist: boolean;
  /** mulberry32 state (cloneable). */
  rng: number;
  /** Simulation time (s). */
  time: number;
  phase: Phase;
  /** Seconds left in `pause`, and the phase that follows. */
  wait: number;
  next: Phase;
  /** The box to clear next (1 … 9; 10 after all nine). */
  target: number;
  /** Boxes cleared so far. */
  cleared: number;
  meleset: number;
  /** Throws so far on the current target (1 = this is the first try). */
  tries: number;
  /** A Meleset happened on the current target (no first-try bonus). */
  missedTarget: boolean;
  /** Boxes cleared in a row without a Meleset; the best such run. */
  streak: number;
  bestStreak: number;
  score: number;
  gacuk: Gacuk | null;
  trip: Trip | null;
  /** The last Meleset's cause (the UI shows it while pausing). */
  lastCause: MelesetCause | null;
  /** The box claimed as sawah in the bonus round, or null. */
  sawah: number | null;
  /** True when the game ended after the sawah throw (all nine cleared). */
  complete: boolean;
  over: boolean;
  /**
   * Phase 43: the guided first turn. Until the first box is cleared a Meleset is shown but not counted (the count, the
   * first-try bonus and the streak stay); then `practiceDone` and the game counts as usual.
   */
  practice: boolean;
}

export type Input =
  | { type: 'feet'; feet: Feet }
  | { type: 'ambil' }
  /** `angle`: radians from straight up the court, positive to the right; `power` 0 … 1. */
  | { type: 'throw'; angle: number; power: number };

export interface ClearPoints {
  box: number;
  hops: number;
  firstTry: number;
  noRest: number;
}

export type GameEvent =
  | { type: 'throw'; sawah: boolean; angle: number; power: number }
  | { type: 'gacukLand'; x: number; y: number }
  | { type: 'gacukRest'; result: ThrowResult; box: number | null; target: number; accuracy: number; points: number; sawah: boolean }
  | { type: 'hop'; from: number; to: number; feet: Feet; skip: boolean }
  | { type: 'land'; row: number; feet: Feet; clean: boolean; points: number; next: Feet | 'ambil' | null }
  | { type: 'early'; wobble: number }
  | { type: 'turn' }
  /** After the turn or the bend: the player can go on; `next` is what the next action must be. */
  | { type: 'ready'; next: Feet | 'ambil' | null }
  /** `auto`: picked up by itself (Mudah, Phase 43). */
  | { type: 'ambil'; auto: boolean }
  | { type: 'picked' }
  /** `practice`: in the guided first turn, not counted (`count` unchanged). */
  | { type: 'meleset'; cause: MelesetCause; count: number; practice: boolean }
  | { type: 'practiceDone' }
  | { type: 'clear'; box: number; points: ClearPoints; total: number }
  | { type: 'target'; box: number }
  | { type: 'sawahStart' }
  | { type: 'sawah'; box: number | null; points: number }
  | { type: 'over'; complete: boolean };
