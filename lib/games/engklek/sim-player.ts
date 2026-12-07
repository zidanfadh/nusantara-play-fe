/**
 * The documented TYPICAL PLAYER of Engklek (Phase 41), used to tune rules.ts (Phase 41 report, "Tuning") and by
 * `?debug=1` autoplay. Not an opponent: the game has none.
 *
 * Model (all numbers in `TYPICAL_PLAYER`):
 * - Throw: takes `think` seconds to aim, aims at the target box's centre. The angle comes out with an error of
 *   `angleError` rad and the distance with a relative error of `distError` (standard deviations); a visible aim guide
 *   of length share g makes them smaller (× 1 − `guideHelp` · g for the angle, half of that for the distance). The
 *   player does not know the surface at first: it judges the distance as if the gacuk did not slide, and corrects
 *   `learn` of the distance error it saw after each throw (it learns the slide).
 * - Hops: after each landing it presses `reaction` ± `reactionSd` seconds after the settle; now and then too early
 *   (`early`, a press inside the settle), now and then it looks away (`lapse`, `lapseSeconds` longer). On both feet it
 *   rests now and then (`rest`, `restSeconds`). It presses the wrong button with `wrong` per hop, `wrongTricky` on the
 *   tricky hops (one foot onto a double row next to the gacuk, the first hop after a jump over the gacuk, coming home),
 *   and forgets "Ambil" with `forgetAmbil`.
 * - Sawah: aims at the middle of the court (box 6) with the same errors as without a guide.
 * Deterministic for a seed (its own mulberry32, separate from the game's).
 */
import { boxCenter, nextRow, rowDef, rowNeed } from './court';
import { aimAt, nextNeed, powerFor } from './engine';
import { createRng, gaussian, type Rng } from './random';
import { SURFACES, guideFor, settleFor } from './rules';
import type { Feet, GameState, Input } from './types';

export interface PlayerProfile {
  think: readonly [number, number];
  angleError: number;
  distError: number;
  guideHelp: number;
  learn: number;
  reaction: number;
  reactionSd: number;
  early: number;
  lapse: number;
  lapseSeconds: readonly [number, number];
  rest: number;
  restSeconds: readonly [number, number];
  wrong: number;
  wrongTricky: number;
  forgetAmbil: number;
}

export const TYPICAL_PLAYER: PlayerProfile = {
  think: [3, 7],
  angleError: 0.045,
  distError: 0.06,
  guideHelp: 0.8,
  learn: 0.6,
  reaction: 0.32,
  reactionSd: 0.13,
  early: 0.02,
  lapse: 0.012,
  lapseSeconds: [0.4, 1.4],
  rest: 0.3,
  restSeconds: [0.6, 2.2],
  wrong: 0.006,
  wrongTricky: 0.03,
  forgetAmbil: 0.02,
};

const other = (f: Feet): Feet => (f === 1 ? 2 : 1);

export function createSimPlayer(seed: number, profile: PlayerProfile = TYPICAL_PLAYER): (s: Readonly<GameState>) => Input[] {
  const rng: Rng = createRng(seed);
  const between = (r: readonly [number, number]) => r[0] + rng() * (r[1] - r[0]);
  /** The player's belief about how far the gacuk slides beyond the flight (a share; learned). */
  let slideBelief = 0;
  let throwAt: number | null = null;
  let lastAim: { d: number; target: number } | null = null;
  let pressAt: number | null = null;
  let pressInput: Input | null = null;
  let stanceKey = '';
  let lastSkip = false;
  return (s) => {
    if (s.over) return [];
    if (s.phase === 'aim' || s.phase === 'sawahAim') {
      pressAt = null;
      stanceKey = '';
      if (throwAt === null) throwAt = s.time + between(profile.think);
      if (s.time < throwAt) return [];
      throwAt = null;
      const sawah = s.phase === 'sawahAim';
      const [cx, cy] = boxCenter(sawah ? 6 : s.target);
      const { angle, distance } = aimAt(cx, cy);
      const g = sawah ? 0 : guideFor(s.difficulty, s.assist);
      const aErr = gaussian(rng) * profile.angleError * (1 - profile.guideHelp * g);
      const dErr = gaussian(rng) * profile.distError * (1 - 0.5 * profile.guideHelp * g);
      const judged = distance * (1 + dErr);
      // power for the judged distance with the believed slide
      const flight = judged / (1 + slideBelief);
      const power = powerFor(flight * (1 + SURFACES[s.surface].slide), s.surface);
      lastAim = sawah ? null : { d: distance, target: s.target };
      return [{ type: 'throw', angle: angle + aErr, power }];
    }
    if (s.phase === 'flight' || s.phase === 'sawahFlight') {
      const g = s.gacuk;
      if (g && lastAim && g.t > 0.85) {
        // learn the slide from where it stopped (once per throw)
        const got = Math.hypot(g.rest[0] - g.from[0], g.rest[1] - g.from[1]);
        const seen = got / Math.max(0.1, Math.hypot(g.land[0] - g.from[0], g.land[1] - g.from[1])) - 1;
        slideBelief += profile.learn * (seen - slideBelief);
        lastAim = null;
      }
      return [];
    }
    if (s.phase !== 'trip' || !s.trip) {
      pressAt = null;
      stanceKey = '';
      return [];
    }
    const t = s.trip;
    if (t.hop) {
      lastSkip = t.hop.skip;
      pressAt = null;
      return [];
    }
    const need = nextNeed(t);
    if (need === null) {
      pressAt = null;
      return [];
    }
    const key = `${t.pos}:${t.dir}:${t.holding}:${t.hops}`;
    if (key !== stanceKey) {
      stanceKey = key;
      const settle = settleFor(s.difficulty, s.assist);
      let delay: number;
      if (t.feet === 2 && t.pos > 0 && rng() < profile.rest) delay = between(profile.restSeconds);
      else delay = settle + Math.max(0.05, profile.reaction + gaussian(rng) * profile.reactionSd);
      if (t.feet === 1 && rng() < profile.early) delay = settle * rng();
      if (rng() < profile.lapse) delay += between(profile.lapseSeconds);
      // the button
      let input: Input;
      if (need === 'ambil') {
        if (rng() < profile.forgetAmbil) {
          const to = nextRow(t.pos, t.dir, t.target, true);
          input = { type: 'feet', feet: to === null ? 2 : rowNeed(to, t.target, true).feet };
        } else input = { type: 'ambil' };
      } else {
        const to = nextRow(t.pos, t.dir, t.target, t.holding);
        const tricky = lastSkip || (to !== null && rowDef(to)?.kind === 'double' && need === 1);
        input = { type: 'feet', feet: rng() < (tricky ? profile.wrongTricky : profile.wrong) ? other(need) : need };
      }
      pressAt = s.time + delay;
      pressInput = input;
    }
    if (pressAt !== null && s.time >= pressAt && pressInput) {
      const out = pressInput;
      pressAt = null;
      pressInput = null;
      // an early press is not executed: plan again for the same stance after it
      stanceKey = '';
      if (out.type === 'feet' && t.feet === 1 && t.stance < settleFor(s.difficulty, s.assist)) stanceKey = `${t.pos}:${t.dir}:${t.holding}:${t.hops}:early`;
      return [out];
    }
    return [];
  };
}
