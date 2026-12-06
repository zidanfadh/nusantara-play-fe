import { describe, expect, it } from 'vitest';
import { cloneGame, createGame, clearance, lineY, playerY, simulate, stepGame, zoneY } from '@/lib/games/galasin/engine';
import { DANGER, createGuard, planPass, stepGuard } from '@/lib/games/galasin/guards';
import { createRng } from '@/lib/games/galasin/random';
import {
  ASSIST_SPEED,
  BODY,
  DIFFICULTY,
  HITBOX,
  HOP_SECONDS,
  LINES,
  MAX_LEVEL,
  NEAR_MISS,
  SCORING,
  STAMP_SECONDS,
  STEP,
  eligiblePatterns,
  speedFor,
  starsFor,
} from '@/lib/games/galasin/rules';
import { createSimPlayer, dangerWindow } from '@/lib/games/galasin/sim-player';
import type { Difficulty, GameEvent, GameState, Pattern } from '@/lib/games/galasin/types';

const DIFFS: readonly Difficulty[] = ['mudah', 'sedang', 'sulit'];
const HOP = { type: 'hop' } as const;
const HOP_STEPS = Math.ceil(HOP_SECONDS / STEP - 1e-9);

/** All guards frozen at the far left (nothing can touch the player). */
function freeze(s: GameState, x = -0.45): void {
  for (const g of s.guards) {
    g.speed = 0;
    g.x = x;
    g.pauseAt = null;
    g.turnAt = g.min;
  }
}

function run(s: GameState, steps: number, inputsAt: (i: number) => boolean = () => false): GameEvent[] {
  const out: GameEvent[] = [];
  for (let i = 0; i < steps; i += 1) out.push(...stepGame(s, inputsAt(i) ? [HOP] : []));
  return out;
}

describe('Galasin engine: basics', () => {
  it('starts at the home zone with L lines per difficulty and one guard per line', () => {
    for (const d of DIFFS) {
      const s = createGame({ difficulty: d, province: 'jawa-tengah', seed: 7 });
      expect(s.lines).toBe(LINES[d]);
      expect(s.zone).toBe(0);
      expect(s.dir).toBe(1);
      expect(s.lineStates.map((l) => l.index)).toEqual(Array.from({ length: LINES[d] }, (_, i) => i + 1));
      // lap 1: only the patterns eligible from lap 1
      for (const l of s.lineStates) expect(['sweep', ...eligiblePatterns(d, 1)]).toContain(l.pattern);
      expect(s.guards.length).toBe(LINES[d] + s.lineStates.filter((l) => l.pattern === 'pair').length);
    }
    expect(LINES).toEqual({ mudah: 4, sedang: 5, sulit: 6 });
  });

  it('is deterministic for a seed and inputs, also after cloning mid-run', () => {
    const play = (s: GameState) => simulate(s, createSimPlayer(5), 120);
    const a = play(createGame({ difficulty: 'sedang', province: 'aceh', seed: 42 }));
    const b = play(createGame({ difficulty: 'sedang', province: 'aceh', seed: 42 }));
    expect(b).toEqual(a);
    const c = createGame({ difficulty: 'sulit', province: 'aceh', seed: 9 });
    const ctl1 = createSimPlayer(3);
    for (let i = 0; i < 2000 && !c.over; i += 1) stepGame(c, ctl1(c));
    const d = cloneGame(c);
    const rest = (s: GameState) => {
      for (let i = 0; i < 3000 && !s.over; i += 1) stepGame(s, i % 97 === 0 ? [HOP] : []);
      return s;
    };
    expect(rest(d)).toEqual(rest(c));
  });

  it('one input = one hop of HOP_SECONDS; inputs during a hop are buffered ONCE', () => {
    const s = createGame({ difficulty: 'mudah', province: 'aceh', seed: 1 });
    freeze(s);
    const e1 = stepGame(s, [HOP]);
    expect(e1).toContainEqual({ type: 'hop', from: 0, to: 1, buffered: false });
    // three more presses during the hop: only one is kept
    stepGame(s, [HOP]);
    stepGame(s, [HOP, HOP]);
    let landed = 0;
    let hops = 0;
    for (let i = 0; i < HOP_STEPS * 4; i += 1) {
      for (const e of stepGame(s)) {
        if (e.type === 'land') landed += 1;
        if (e.type === 'hop') {
          hops += 1;
          expect(e.buffered).toBe(true);
        }
      }
    }
    expect(landed).toBe(2);
    expect(hops).toBe(1);
    expect(s.zone).toBe(2);
    expect(s.hop).toBeNull();
  });

  it('a hop lands after HOP_SECONDS with an eased path', () => {
    const s = createGame({ difficulty: 'mudah', province: 'aceh', seed: 1 });
    freeze(s);
    stepGame(s, [HOP]);
    const ys: number[] = [playerY(s)];
    let steps = 1;
    while (s.hop) {
      stepGame(s);
      ys.push(playerY(s));
      steps += 1;
    }
    expect(steps).toBe(HOP_STEPS);
    expect(ys[ys.length - 1]).toBeCloseTo(zoneY(1));
    // eased: slower at the ends than in the middle
    expect(ys[1] - ys[0]).toBeLessThan(ys[Math.floor(ys.length / 2)] - ys[Math.floor(ys.length / 2) - 1]);
  });
});

describe('Galasin engine: touches, near-misses, scoring', () => {
  it('a guard in the middle of the next line touches the player during the hop: "mati", the run ends', () => {
    const s = createGame({ difficulty: 'sedang', province: 'aceh', seed: 3 });
    freeze(s);
    const g = s.guards.find((x) => x.line === 1)!;
    g.x = 0;
    const events = run(s, HOP_STEPS + 5, (i) => i === 0);
    expect(events.map((e) => e.type)).toContain('out');
    expect(events[events.length - 1].type).toBe('over');
    expect(s.over).toBe(true);
    expect(s.outBy).toBe(g.id);
    expect(s.zone).toBe(0);
    // nothing happens after the end
    expect(stepGame(s, [HOP])).toEqual([]);
  });

  it('standing in a box is safe even with a guard right in front (depth overlap needed)', () => {
    const s = createGame({ difficulty: 'sedang', province: 'aceh', seed: 3 });
    freeze(s, 0);
    run(s, 600);
    expect(s.over).toBe(false);
    // and the depth reach is shorter than half a zone
    expect(HITBOX * (BODY.player.halfD + BODY.guard.halfD)).toBeLessThan((lineY(1) - zoneY(0)) * 0.9);
    expect(clearance(s.guards[0], zoneY(0))).toBeNull();
  });

  it('the touch uses the inner 70 % of both bodies', () => {
    expect(DANGER).toBeCloseTo(HITBOX * (BODY.player.halfW + BODY.guard.halfW));
    const g = createGame({ difficulty: 'sedang', province: 'aceh', seed: 3 }).guards[0];
    g.x = DANGER + 0.001;
    expect(clearance(g, lineY(g.line))!).toBeGreaterThan(0);
    g.x = -(DANGER - 0.001);
    expect(clearance(g, lineY(g.line))!).toBeLessThan(0);
  });

  it('a close pass is a near-miss ("Nyaris!"): +25, streaks counted', () => {
    const s = createGame({ difficulty: 'sedang', province: 'aceh', seed: 3 });
    freeze(s);
    for (const g of s.guards) if (g.line <= 2) g.x = DANGER + NEAR_MISS / 2;
    const events = run(s, HOP_STEPS * 2 + 4, (i) => i === 0 || i === HOP_STEPS + 1);
    const nm = events.filter((e) => e.type === 'nearMiss');
    expect(nm).toHaveLength(2);
    expect(nm[1]).toMatchObject({ points: SCORING.nearMiss, streak: 2 });
    expect(s.bestStreak).toBe(2);
    // a wide pass is not one, and breaks the streak
    const t = createGame({ difficulty: 'sedang', province: 'aceh', seed: 3 });
    freeze(t);
    t.guards[0].x = DANGER + NEAR_MISS * 1.5;
    expect(run(t, HOP_STEPS + 2, (i) => i === 0).some((e) => e.type === 'nearMiss')).toBe(false);
  });

  it('a whole lap: "Balik!" at the far end, "Pulang!" at home, points, speed up, new lines', () => {
    const s = createGame({ difficulty: 'sedang', province: 'aceh', seed: 11 });
    const L = s.lines;
    const events: GameEvent[] = [];
    for (let h = 0; h < 2 * L; h += 1) {
      freeze(s);
      events.push(...run(s, HOP_STEPS + 1, (i) => i === 0));
    }
    expect(events.filter((e) => e.type === 'cross')).toHaveLength(2 * L);
    expect(events.filter((e) => e.type === 'turn')).toHaveLength(1);
    const lap = events.find((e) => e.type === 'lap');
    expect(lap).toMatchObject({ laps: 1, points: SCORING.lap });
    expect(events.some((e) => e.type === 'speedUp')).toBe(true);
    expect(s.laps).toBe(1);
    expect(s.level).toBe(1);
    expect(s.zone).toBe(0);
    expect(s.dir).toBe(1);
    const crossPoints = events.reduce((sum, e) => sum + (e.type === 'cross' ? e.points + e.bonus : 0), 0);
    expect(s.score).toBe(crossPoints + SCORING.lap);
    expect(s.linesCrossed).toBe(2 * L);
  });

  it('semangat drains only after the first hop, refills per hop, never ends the run, and gives a bonus', () => {
    const s = createGame({ difficulty: 'mudah', province: 'aceh', seed: 2 });
    freeze(s);
    run(s, 1200);
    expect(s.semangat).toBe(1);
    run(s, HOP_STEPS + 1, (i) => i === 0);
    run(s, 120 * 30);
    expect(s.semangat).toBe(0);
    expect(s.over).toBe(false);
    const ev = run(s, HOP_STEPS + 1, (i) => i === 0);
    expect(ev.find((e) => e.type === 'cross')).toMatchObject({ bonus: Math.floor(SCORING.semangat * 0.12) });
  });

  it('speed grows per lap up to the cap; assist is 40 % slower; stars by thresholds', () => {
    for (const d of DIFFS) {
      const r = DIFFICULTY[d];
      expect(speedFor(d, 0)).toBeCloseTo(r.startSpeed);
      expect(speedFor(d, 1)).toBeGreaterThan(speedFor(d, 0));
      expect(speedFor(d, MAX_LEVEL)).toBeLessThanOrEqual(r.maxSpeed);
      const [one, two, three] = r.stars;
      expect([starsFor(one - 1, d), starsFor(one, d), starsFor(two, d), starsFor(three, d)]).toEqual([0, 1, 2, 3]);
    }
    expect(ASSIST_SPEED).toBe(0.6);
    const a = createGame({ difficulty: 'sedang', province: 'aceh', seed: 4, assist: true });
    const b = createGame({ difficulty: 'sedang', province: 'aceh', seed: 4 });
    a.guards.forEach((g, i) => expect(g.speed).toBeCloseTo(b.guards[i].speed * ASSIST_SPEED));
  });

  it('patterns arrive gradually: none before their lap, at most one pair line per lap, each announced once', () => {
    for (const d of DIFFS) {
      const from = DIFFICULTY[d].patternFrom;
      for (let seed = 1; seed <= 40; seed += 1) {
        const s = createGame({ difficulty: d, province: 'aceh', seed });
        const seen: Pattern[] = [];
        for (let lap = 1; lap <= 7; lap += 1) {
          for (const l of s.lineStates) if (l.pattern !== 'sweep') expect(lap).toBeGreaterThanOrEqual(from[l.pattern]);
          expect(s.lineStates.filter((l) => l.pattern === 'pair').length).toBeLessThanOrEqual(1);
          // complete a lap with frozen guards
          for (let h = 0; h < 2 * s.lines; h += 1) {
            freeze(s);
            for (const e of run(s, HOP_STEPS + 1, (i) => i === 0)) if (e.type === 'pattern') seen.push(e.pattern);
          }
        }
        expect(new Set(seen).size).toBe(seen.length);
      }
    }
  });
});

describe('Galasin guards: every box stays reachable (simulation proof)', () => {
  const [wa, wb] = dangerWindow();
  const winFrom = Math.floor(wa / STEP);
  const winTo = Math.ceil(wb / STEP);

  /** The longest wait (s) for a safe hop start over `seconds` of a line's guard(s), and the safe share. */
  function longestWait(d: Difficulty, pattern: Pattern, speed: number, seed: number, seconds = 90) {
    const rand = createRng(seed);
    const guards = pattern === 'pair' ? [createGuard({ id: 0, line: 1, pattern, speed, half: 0 }, rand), createGuard({ id: 1, line: 1, pattern, speed, half: 1 }, rand)] : [createGuard({ id: 0, line: 1, pattern, speed }, rand)];
    for (const g of guards) planPass(g, pattern, d, rand);
    const n = Math.round(seconds / STEP);
    const blocked: boolean[] = new Array(n);
    for (let i = 0; i < n; i += 1) {
      blocked[i] = guards.some((g) => Math.abs(g.x) < DANGER);
      for (const g of guards) stepGuard(g, pattern, d, STEP, rand);
    }
    let lastSafe = 0;
    let worst = 0;
    let safe = 0;
    for (let i = 0; i + winTo < n; i += 1) {
      let ok = true;
      for (let j = winFrom; j <= winTo && ok; j += 1) if (blocked[i + j]) ok = false;
      if (ok) {
        safe += 1;
        worst = Math.max(worst, (i - lastSafe) * STEP);
        lastSafe = i;
      }
    }
    return { worst, share: safe / (n - winTo) };
  }

  for (const d of DIFFS) {
    for (const pattern of ['sweep', 'feint', 'pair', 'reverse'] as const) {
      it(`${d} / ${pattern}: at the speed cap a safe hop start comes within 3 s, ≥ 15 % of the time`, () => {
        const factor = pattern === 'pair' ? 0.8 : 1;
        for (const assist of [false, true]) {
          // the fastest line: the cap times the largest spread
          const speed = DIFFICULTY[d].maxSpeed * (1 + DIFFICULTY[d].lineSpread) * factor * (assist ? ASSIST_SPEED : 1);
          for (let seed = 1; seed <= 12; seed += 1) {
            const { worst, share } = longestWait(d, pattern, speed, seed);
            expect(worst).toBeLessThan(3);
            expect(share).toBeGreaterThan(0.15);
          }
        }
      });
    }
  }

  it('the early reverse is fair: a hop started when the stamp begins is never touched by that guard', () => {
    for (const d of DIFFS) {
      const speed = DIFFICULTY[d].maxSpeed * (1 + DIFFICULTY[d].lineSpread);
      const rand = createRng(77);
      const g = createGuard({ id: 0, line: 1, pattern: 'reverse', speed }, rand);
      planPass(g, 'reverse', d, rand);
      let stamps = 0;
      for (let i = 0; i < 120 * 120; i += 1) {
        const r = stepGuard(g, 'reverse', d, STEP, rand);
        if (!r.stamped) continue;
        stamps += 1;
        // from the stamp's start, the guard stays out of the middle band for longer than a hop's touch window
        const copy = { ...g };
        for (let j = 0; j <= winTo + 2; j += 1) {
          expect(Math.abs(copy.x)).toBeGreaterThanOrEqual(DANGER);
          stepGuard(copy, 'reverse', d, STEP, rand);
        }
        expect(g.stamp).toBeGreaterThan(STAMP_SECONDS - STEP);
      }
      expect(stamps).toBeGreaterThan(3);
    }
  });
});

describe('Galasin tuning: the documented typical player (Phase 40 report: 300 runs per difficulty and province)', () => {
  const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  const runs = (d: Difficulty, n: number) =>
    Array.from({ length: n }, (_, i) => simulate(createGame({ difficulty: d, province: 'jawa-tengah', seed: 9000 + i }), createSimPlayer(19000 + i), 900));
  it('Sedang: a median run of about 60 to 90 s and 2 to 4 laps; Mudah forgiving; Sulit tense', () => {
    const [m, s, h] = (['mudah', 'sedang', 'sulit'] as const).map((d) => runs(d, 80));
    const t = (r: GameState[]) => median(r.map((x) => x.time));
    const laps = (r: GameState[]) => median(r.map((x) => x.laps));
    expect(t(s)).toBeGreaterThanOrEqual(50);
    expect(t(s)).toBeLessThanOrEqual(95);
    expect(laps(s)).toBeGreaterThanOrEqual(2);
    expect(laps(s)).toBeLessThanOrEqual(4);
    expect(laps(m)).toBeGreaterThan(laps(s));
    expect(laps(h)).toBeLessThanOrEqual(laps(s));
    // Mudah: hardly anyone is out before the first "Pulang!"
    expect(m.filter((x) => x.laps === 0).length / m.length).toBeLessThan(0.1);
    // every run ends (the guards keep the cap, the player eventually misses)
    for (const r of [...m, ...s, ...h]) expect(r.over).toBe(true);
  });
});
