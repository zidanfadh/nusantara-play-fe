/**
 * The documented TYPICAL PLAYER of Galasin (Phase 40), used to tune rules.ts (Phase 40 report, "Tuning") and by
 * `?debug=1` autoplay. Not an opponent: the game has none.
 *
 * Model (all numbers in `TYPICAL_PLAYER`):
 * - looks at the next line every `glance` seconds, after a short `settle` when it lands;
 * - sees each guard's place with an error (`perception`), its way and its speed; predicts where the guard will be while
 *   the hop crosses the line, assuming it keeps walking (turning at its ends). A guard standing still (a feint) is
 *   assumed to walk on at once (cautious). A foot-stamp is noticed with `noticeStamp` probability; noticed, the guard
 *   is expected to turn back;
 * - hops when the predicted clearance is at least `margin`, and stays so for `buffer` seconds after the hop's touch
 *   window (a person waits for a guard to pass rather than slipping in front of one); margin and buffer shrink while
 *   waiting (`impatience` per second, down to `minMargin` share), and once in a while (`rash` per glance after
 *   `rashAfter` s of waiting) it hops anyway;
 * - the press comes `reaction` ± `timing` seconds after the decision (anticipation, not a full reaction time).
 * Deterministic for a seed (its own mulberry32, separate from the game's).
 */
import { DANGER } from './guards';
import { createRng, gaussian, type Rng } from './random';
import { BODY, HITBOX, HOP_SECONDS } from './rules';
import { hopEase, lineCrossed, lineY, zoneY } from './engine';
import type { GameState, GuardState, Input } from './types';

export interface PlayerProfile {
  glance: number;
  settle: readonly [number, number];
  perception: number;
  margin: number;
  buffer: number;
  impatience: number;
  minMargin: number;
  rash: number;
  rashAfter: number;
  noticeStamp: number;
  reaction: number;
  timing: number;
}

export const TYPICAL_PLAYER: PlayerProfile = {
  glance: 0.06,
  settle: [0.15, 0.4],
  perception: 0.02,
  margin: 0.07,
  buffer: 0.5,
  impatience: 0.12,
  minMargin: 0.35,
  rash: 0.01,
  rashAfter: 3,
  noticeStamp: 0.75,
  reaction: 0.1,
  timing: 0.045,
};

/** Seconds after a hop starts during which the player can touch a guard of the crossed line: [from, to]. */
export function dangerWindow(): [number, number] {
  const reach = HITBOX * (BODY.player.halfD + BODY.guard.halfD);
  // the hop goes from zone 0 to zone 1 across line 1 (every hop is the same shape)
  const y0 = zoneY(0);
  const y1 = zoneY(1);
  const ly = lineY(1);
  let a = -1;
  let b = -1;
  const n = 400;
  for (let i = 0; i <= n; i += 1) {
    const t = (i / n) * HOP_SECONDS;
    const y = y0 + (y1 - y0) * hopEase(t);
    if (Math.abs(y - ly) < reach) {
      if (a < 0) a = t;
      b = t;
    }
  }
  return a < 0 ? [HOP_SECONDS / 2, HOP_SECONDS / 2] : [a, b];
}

/** Where a guard walking on at its speed (turning at its range ends) is `t` seconds from now. */
export function predictX(x: number, dir: number, speed: number, min: number, max: number, t: number): number {
  const span = max - min;
  if (span <= 0) return x;
  // unfold the back-and-forth into a line of length 2·span
  let u = (dir > 0 ? x - min : 2 * span - (x - min)) + speed * t;
  u = ((u % (2 * span)) + 2 * span) % (2 * span);
  return u <= span ? min + u : max - (u - span);
}

function predictedClearance(g: Readonly<GuardState>, seenX: number, dir: number, from: number, to: number): number {
  let worst = Number.POSITIVE_INFINITY;
  const steps = Math.max(8, Math.ceil((to - from) / 0.02));
  for (let i = 0; i <= steps; i += 1) {
    const t = from + ((to - from) * i) / steps;
    worst = Math.min(worst, Math.abs(predictX(seenX, dir, g.speed, g.min, g.max, t)) - DANGER);
  }
  return worst;
}

export function createSimPlayer(seed: number, profile: PlayerProfile = TYPICAL_PLAYER): (s: Readonly<GameState>) => Input[] {
  const rng: Rng = createRng(seed);
  const [wa, wb] = dangerWindow();
  let nextGlance = 0;
  let pressAt: number | null = null;
  let waitingSince = 0;
  let lastZone = -1;
  let wasHopping = false;
  // stamps are noticed (or not) once per stamp
  const stampSeen = new Map<number, boolean>();
  return (s) => {
    if (s.over) return [];
    if (s.hop) {
      wasHopping = true;
      return [];
    }
    if (wasHopping || s.zone !== lastZone) {
      wasHopping = false;
      lastZone = s.zone;
      waitingSince = s.time;
      nextGlance = s.time + profile.settle[0] + rng() * (profile.settle[1] - profile.settle[0]);
      pressAt = null;
    }
    if (pressAt !== null) {
      if (s.time >= pressAt) {
        pressAt = null;
        return [{ type: 'hop' }];
      }
      return [];
    }
    if (s.time < nextGlance) return [];
    nextGlance = s.time + profile.glance;
    const line = lineCrossed(s.zone, s.dir);
    const lag = Math.max(0, profile.reaction + gaussian(rng) * profile.timing);
    const waited = s.time - waitingSince;
    if (waited > profile.rashAfter && rng() < profile.rash) {
      pressAt = s.time + lag;
      return [];
    }
    const share = Math.max(profile.minMargin, 1 - profile.impatience * waited);
    const margin = profile.margin * share;
    const buffer = profile.buffer * share;
    let ok = true;
    for (const g of s.guards) {
      if (g.line !== line) continue;
      if (g.stamp <= 0) stampSeen.delete(g.id);
      else if (!stampSeen.has(g.id)) stampSeen.set(g.id, rng() < profile.noticeStamp);
      const seenX = g.x + gaussian(rng) * profile.perception;
      const dir = g.stamp > 0 && stampSeen.get(g.id) ? -g.dir : g.dir;
      // The decision is for a press `lag` from now (the player plans ahead by about its usual reaction).
      const c = predictedClearance(g, seenX, dir, profile.reaction + wa, profile.reaction + wb + buffer);
      if (c < margin) {
        ok = false;
        break;
      }
    }
    if (ok) pressAt = s.time + lag;
    return [];
  };
}
