/**
 * Galasin guards (Phase 40): how a guard walks its line. Pure and deterministic: every random choice takes the next
 * number from a `rand()` the engine backs with the game state's mulberry32 state.
 *
 * A guard walks at constant speed, stands still for `TURN_HOLD` at each end and turns. Per pass (from one turn to the
 * next) its line's pattern may add one surprise:
 * - feint: it stops for a moment somewhere outside the middle and then goes on;
 * - reverse: it turns back early on the far side of the middle; it first stands and stamps for `STAMP_SECONDS` (the
 *   telegraph), so a player who sees the stamp has time to wait;
 * - pair: two guards share a wide line, both walking the whole line in opposite directions (they cross each other),
 *   the second one `PAIR.offset` of a round trip behind the mirror image of the first.
 */
import { BODY, DIFFICULTY, GUARD_RANGE, HITBOX, PAIR, REVERSE_RANGE, STAMP_SECONDS, TURN_HOLD } from './rules';
import type { Difficulty, GuardState, Pattern } from './types';

/** Half width of the middle band where a guard can touch the player (inner hitboxes). */
export const DANGER = HITBOX * (BODY.player.halfW + BODY.guard.halfW);

/** Feint pauses happen outside this band around the middle (so a feint never simply blocks the way). */
const FEINT_CLEAR = DANGER + 0.04;

/** Distance (court units) of one side-step, for the walk animation's phase. */
export const SIDE_STEP = 0.09;

export type Rand = () => number;

export interface GuardSpec {
  id: number;
  line: number;
  pattern: Pattern;
  speed: number;
  /** For pairs: 0 = the guard starting at the left end, 1 = its partner starting at the right end. */
  half?: 0 | 1;
}

export function rangeOf(): [number, number] {
  return [-GUARD_RANGE, GUARD_RANGE];
}

/** A new guard: at a random place of its range, walking a random way (pairs: the left one from its left end). */
export function createGuard(spec: GuardSpec, rand: Rand): GuardState {
  const [min, max] = rangeOf();
  let x: number;
  let dir: 1 | -1;
  if (spec.pattern === 'pair') {
    // Opposite directions: the first guard starts at the left end walking right; the second is PAIR.offset of a round
    // trip behind the mirror image (it walks left from the right end, then back).
    const span = max - min;
    if (spec.half === 1) {
      const d = (PAIR.offset * 2 * span) % (2 * span);
      if (d <= span) {
        x = max - d;
        dir = -1;
      } else {
        x = min + (d - span);
        dir = 1;
      }
    } else {
      x = min;
      dir = 1;
    }
  } else {
    x = min + rand() * (max - min);
    dir = rand() < 0.5 ? -1 : 1;
  }
  return { id: spec.id, line: spec.line, x, dir, speed: spec.speed, min, max, turnAt: dir > 0 ? max : min, pause: 0, pauseAt: null, stamp: 0, hold: 0, walk: rand() };
}

/** A pass begins (after a turn, or a new lap): where it turns and whether it feints on the way. */
export function planPass(g: GuardState, pattern: Pattern, d: Difficulty, rand: Rand): void {
  const r = DIFFICULTY[d];
  const end = g.dir > 0 ? g.max : g.min;
  g.turnAt = end;
  g.pauseAt = null;
  if (pattern === 'reverse') {
    // Only a pass that crosses the whole middle can turn back early (never twice in a row).
    const fromEnd = Math.abs(g.x) > GUARD_RANGE - 0.12;
    if (fromEnd && rand() < r.reverseChance) {
      const at = REVERSE_RANGE[0] + rand() * (REVERSE_RANGE[1] - REVERSE_RANGE[0]);
      g.turnAt = g.dir * at;
    }
  } else if (pattern === 'feint' && rand() < r.feintChance) {
    // Somewhere on the way, outside the middle band.
    const lo = Math.min(g.x, g.turnAt);
    const hi = Math.max(g.x, g.turnAt);
    const spots: [number, number][] = [];
    if (lo < -FEINT_CLEAR) spots.push([lo + 0.03, Math.min(hi, -FEINT_CLEAR)]);
    if (hi > FEINT_CLEAR) spots.push([Math.max(lo, FEINT_CLEAR), hi - 0.03]);
    const usable = spots.filter(([a, b]) => b > a);
    if (usable.length) {
      const [a, b] = usable[Math.floor(rand() * usable.length) % usable.length];
      g.pauseAt = a + rand() * (b - a);
      // feint length is drawn when it starts
    }
  }
}

export interface GuardStepResult {
  /** The guard started its foot-stamp telegraph this step. */
  stamped: boolean;
}

/** Advances one guard by `dt` seconds. */
export function stepGuard(g: GuardState, pattern: Pattern, d: Difficulty, dt: number, rand: Rand): GuardStepResult {
  let left = dt;
  let stamped = false;
  // A step is small (1/120 s), but a long dt (tests) is walked in pieces so no turn is skipped.
  for (let guardLoop = 0; left > 1e-9 && guardLoop < 64; guardLoop += 1) {
    if (g.hold > 0) {
      const use = Math.min(g.hold, left);
      g.hold -= use;
      left -= use;
      continue;
    }
    if (g.pause > 0) {
      const use = Math.min(g.pause, left);
      g.pause -= use;
      left -= use;
      continue;
    }
    if (g.stamp > 0) {
      const use = Math.min(g.stamp, left);
      g.stamp -= use;
      left -= use;
      if (g.stamp <= 1e-9) {
        g.stamp = 0;
        g.dir = g.dir > 0 ? -1 : 1;
        planPass(g, pattern, d, rand);
      }
      continue;
    }
    const target = g.pauseAt !== null && (g.pauseAt - g.x) * g.dir > 0 ? g.pauseAt : g.turnAt;
    const dist = Math.abs(target - g.x);
    const can = g.speed * left;
    if (can < dist) {
      g.x += g.dir * can;
      g.walk = (g.walk + can / SIDE_STEP) % 1;
      left = 0;
      break;
    }
    // Reaches the target within this step.
    g.x = target;
    g.walk = (g.walk + dist / SIDE_STEP) % 1;
    left -= g.speed > 0 ? dist / g.speed : left;
    if (target === g.pauseAt) {
      g.pauseAt = null;
      const [a, b] = DIFFICULTY[d].feintSeconds;
      g.pause = a + rand() * (b - a);
      continue;
    }
    const atEnd = Math.abs(target - (g.dir > 0 ? g.max : g.min)) < 1e-9;
    if (atEnd) {
      g.dir = g.dir > 0 ? -1 : 1;
      g.hold = TURN_HOLD;
      planPass(g, pattern, d, rand);
    } else {
      // Early reverse: stand and stamp, then turn.
      g.stamp = STAMP_SECONDS;
      stamped = true;
    }
  }
  return { stamped };
}
