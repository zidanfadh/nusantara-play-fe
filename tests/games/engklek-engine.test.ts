import { describe, expect, it } from 'vitest';
import { HEAD, INSIDE_MARGIN, ROWS, boxCenter, insideBox, locate, nextRow, pickupRow, rowNeed, rowOfBox, standPoint, topRow } from '@/lib/games/engklek/court';
import { aimAt, ambilNeeded, cloneGame, createGame, nextNeed, playerPoint, powerFor, simulate, stepGame, wobbleOf, type Controller } from '@/lib/games/engklek/engine';
import { createSimPlayer, TYPICAL_PLAYER } from '@/lib/games/engklek/sim-player';
import { BALANCE, DIFFICULTY, MAX_MELESET, PROVINCE_SURFACE, SAWAH, SCORING, STEP, guideFor, holdFor, melesetLimit, settleFor, starsFor, surfaceOf } from '@/lib/games/engklek/rules';
import type { Difficulty, Feet, GameEvent, GameState, Input, MelesetCause, ProvinceSlug } from '@/lib/games/engklek/types';

const PROVINCES: ProvinceSlug[] = ['aceh', 'sumatera-selatan', 'kepulauan-riau', 'jawa-tengah', 'sulawesi-selatan'];
const DIFFS: Difficulty[] = ['mudah', 'sedang', 'sulit'];

/** A throw aimed exactly at a box's centre, with the power for this surface. */
function perfectThrow(s: Readonly<GameState>, box = s.target): Input {
  const [x, y] = boxCenter(box);
  const { angle, distance } = aimAt(x, y);
  return { type: 'throw', angle, power: powerFor(distance, s.surface) };
}

/**
 * A scripted player: perfect throws; on the trip it does what is needed `delay` s after the settle (or `plan` decides
 * the input for a given stance). Every input is sent once per stance.
 */
function scripted(o: { delay?: number; plan?: (s: Readonly<GameState>) => Input | 'wait' | null } = {}): Controller {
  let key = '';
  return (s) => {
    if (s.phase === 'aim') return [perfectThrow(s)];
    if (s.phase === 'sawahAim') return [perfectThrow(s, 6)];
    const t = s.trip;
    if (s.phase !== 'trip' || !t || t.hop) return [];
    const need = nextNeed(t);
    if (need === null) return [];
    const k = `${t.pos}:${t.dir}:${t.holding}:${t.hops}`;
    if (k === key) return [];
    if (t.stance < settleFor(s.difficulty, s.assist) + (o.delay ?? 0.15)) return [];
    const custom = o.plan?.(s);
    if (custom === 'wait') return [];
    key = k;
    if (custom) return [custom];
    return [need === 'ambil' ? { type: 'ambil' } : { type: 'feet', feet: need }];
  };
}

function run(s: GameState, c: Controller, max = 900): GameEvent[] {
  const events: GameEvent[] = [];
  simulate(s, c, max, (e) => events.push(e));
  return events;
}

/** Plays until the trip has started (the throw rested in the target). */
function toTrip(s: GameState): void {
  for (let i = 0; i < 2000 && s.phase !== 'trip'; i += 1) stepGame(s, s.phase === 'aim' ? [perfectThrow(s)] : []);
  expect(s.phase).toBe('trip');
}

describe('court geometry', () => {
  it('has the fixed 9-box layout: 1, 2, 3 single, 4-5 double, 6 single, 7-8 double, 9 the head', () => {
    expect(ROWS.map((r) => [r.kind, ...r.boxes])).toEqual([
      ['single', 1],
      ['single', 2],
      ['single', 3],
      ['double', 4, 5],
      ['single', 6],
      ['double', 7, 8],
      ['head', 9],
    ]);
    for (let b = 1; b <= 9; b += 1) {
      const [x, y] = boxCenter(b);
      expect(locate(x, y)?.box).toBe(b);
      expect(insideBox(x, y, b)).toBe(true);
    }
  });

  it('a gacuk touching a line is not inside; off the court is nowhere', () => {
    expect(insideBox(0, 1 - INSIDE_MARGIN + 0.01, 1)).toBe(false);
    expect(insideBox(0, 1 - INSIDE_MARGIN - 0.01, 1)).toBe(true);
    expect(insideBox(0.5 - INSIDE_MARGIN + 0.005, 0.5, 1)).toBe(false);
    expect(insideBox(-0.02, 3.5, 4)).toBe(false); // the middle line of the double row
    expect(insideBox(-0.5, 3.5, 4)).toBe(true);
    expect(locate(0.7, 0.5)).toBeNull();
    expect(locate(0, -0.2)).toBeNull();
    expect(locate(0, 7.1)).toBeNull();
    // the head: its curved edge and its straight edge are lines
    expect(insideBox(0, HEAD.y + HEAD.r - INSIDE_MARGIN + 0.01, 9)).toBe(false);
    expect(insideBox(0, HEAD.y + 0.02, 9)).toBe(false);
    expect(insideBox(0, HEAD.y + 0.5, 9)).toBe(true);
  });

  it('single boxes need 1 KAKI, double rows and the head 2 KAKI, home 2 KAKI', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((r) => rowNeed(r, 0, false).feet)).toEqual([1, 1, 1, 2, 1, 2, 2]);
    expect(rowNeed(0, 3, false)).toEqual({ blocked: false, feet: 2 });
  });

  it('the gacuk: a single box or the head is jumped over; a double row with it takes one foot in the free box', () => {
    expect(rowNeed(3, 3, false).blocked).toBe(true);
    expect(rowNeed(3, 3, true)).toEqual({ blocked: false, feet: 1 });
    expect(rowNeed(4, 5, false)).toEqual({ blocked: false, feet: 1 });
    expect(rowNeed(7, 9, false).blocked).toBe(true);
    expect(standPoint(4, 4, false)).toEqual([0.5, 3.5]);
    expect(standPoint(4, 5, false)).toEqual([-0.5, 3.5]);
    expect(standPoint(4, 5, true)).toEqual([0, 3.5]);
  });

  it('paths up skip the gacuk; the top is the head (row 6 when the gacuk lies in the head); pickup before the gacuk', () => {
    const up = (box: number) => {
      const out: number[] = [];
      let r = 0;
      for (;;) {
        const n = nextRow(r, 1, box, false);
        if (n === null) break;
        out.push(n);
        r = n;
        if (r === topRow(box)) break;
      }
      return out;
    };
    expect(up(1)).toEqual([2, 3, 4, 5, 6, 7]);
    expect(up(3)).toEqual([1, 2, 4, 5, 6, 7]);
    expect(up(4)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(up(6)).toEqual([1, 2, 3, 4, 6, 7]);
    expect(up(9)).toEqual([1, 2, 3, 4, 5, 6]);
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9].map(pickupRow)).toEqual([2, 3, 4, 5, 5, 6, 7, 7, 6]);
    expect(rowOfBox(8)).toBe(6);
  });
});

describe('engine', () => {
  it('is deterministic: the same seed and inputs give the same game, also after cloning', () => {
    const a = createGame({ difficulty: 'sedang', province: 'jawa-tengah', seed: 42 });
    const b = createGame({ difficulty: 'sedang', province: 'jawa-tengah', seed: 42 });
    simulate(a, createSimPlayer(7), 300);
    simulate(b, createSimPlayer(7), 300);
    expect(b).toEqual(a);
    // a clone continues exactly like the original
    const c = createGame({ difficulty: 'sedang', province: 'jawa-tengah', seed: 9 });
    simulate(c, createSimPlayer(3), 40);
    const d = cloneGame(c);
    simulate(c, createSimPlayer(5), 400);
    simulate(d, createSimPlayer(5), 400);
    expect(d).toEqual(c);
  });

  it('a perfect player clears all nine boxes on every difficulty and province, then throws for a sawah', () => {
    for (const d of DIFFS)
      for (const p of PROVINCES) {
        const s = createGame({ difficulty: d, province: p, seed: 77 });
        const ev = run(s, scripted());
        expect(s.cleared, `${d} ${p}`).toBe(9);
        expect(ev.filter((e) => e.type === 'clear').map((e) => (e as { box: number }).box)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
        expect(ev.some((e) => e.type === 'sawahStart')).toBe(true);
        expect(s.complete).toBe(true);
        expect(s.over).toBe(true);
        // the backward throw has a large scatter: a box (from the court) or nothing
        expect(s.sawah === null || (s.sawah >= 1 && s.sawah <= 9)).toBe(true);
        expect(ev[ev.length - 1]).toEqual({ type: 'over', complete: true });
      }
  });

  it('the trip visits the rows of the path, turns at the top and picks the gacuk up at the row before it', () => {
    const paths: Record<number, number[]> = {};
    for (let box = 1; box <= 9; box += 1) {
      const s = createGame({ difficulty: 'mudah', province: 'aceh', seed: 5 });
      s.target = box;
      const rows: number[] = [];
      let pickedAt = -1;
      let turnedAt = -1;
      let done = false;
      simulate(s, scripted(), 200, (e, g) => {
        if (done) return;
        if (e.type === 'clear') done = true;
        if (e.type === 'land') rows.push(e.row);
        if (e.type === 'turn') turnedAt = g.trip!.pos;
        if (e.type === 'picked') pickedAt = g.trip!.pos;
      });
      paths[box] = rows;
      expect(pickedAt, `box ${box}`).toBe(pickupRow(box));
      expect(turnedAt).toBe(topRow(box));
    }
    expect(paths[1]).toEqual([2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1, 0]);
    expect(paths[3]).toEqual([1, 2, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1, 0]);
    expect(paths[5]).toEqual([1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1, 0]);
    expect(paths[9]).toEqual([1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1, 0]);
  });

  it('scores a clear: throw accuracy, clean hops, the box, the first try and no rest', () => {
    const s = createGame({ difficulty: 'mudah', province: 'aceh', seed: 2 });
    const ev = run(s, scripted(), 40);
    const rest = ev.find((e) => e.type === 'gacukRest') as Extract<GameEvent, { type: 'gacukRest' }>;
    expect(rest.result).toBe('ok');
    expect(rest.points).toBeGreaterThanOrEqual(SCORING.throwBase);
    const clear = ev.find((e) => e.type === 'clear') as Extract<GameEvent, { type: 'clear' }>;
    expect(clear.points).toEqual({ box: SCORING.perBox, hops: 13 * SCORING.cleanHop, firstTry: SCORING.firstTry, noRest: SCORING.noRest });
  });

  const meleset = (ev: GameEvent[]): MelesetCause[] => ev.filter((e) => e.type === 'meleset').map((e) => (e as { cause: MelesetCause }).cause);

  it('Meleset: the wrong button (2 KAKI on a single box, 1 KAKI on a double row)', () => {
    // box 1 holds the gacuk: the first hop goes over it onto box 2 (a single box: 1 KAKI)
    const s2 = createGame({ difficulty: 'sedang', province: 'aceh', seed: 1 });
    toTrip(s2);
    expect(meleset(stepGame(s2, [{ type: 'feet', feet: 2 }]))).toEqual(['wrong']);
    // 1 KAKI onto a double row (box 3 is the target: rows 1, 2 single, then over 3 onto 4-5 needs 2 KAKI)
    const s3 = createGame({ difficulty: 'mudah', province: 'aceh', seed: 1 });
    s3.target = 3;
    const ev3 = run(s3, scripted({ plan: (g) => (g.trip!.pos === 2 && g.trip!.dir > 0 ? { type: 'feet', feet: 1 } : null) }), 30);
    expect(meleset(ev3)[0]).toBe('wrong');
    expect(s2.meleset).toBe(1);
    expect(s2.phase).toBe('pause');
    // the target stays after the pause
    simulate(s2, () => [], s2.time + 2);
    expect(s2.phase).toBe('aim');
    expect(s2.target).toBe(1);
  });

  it('Meleset: stepping on the gacuk (both feet on its double row; a hop instead of Ambil)', () => {
    const s = createGame({ difficulty: 'mudah', province: 'aceh', seed: 3 });
    s.target = 4;
    const ev = run(s, scripted({ plan: (g) => (g.trip!.pos === 3 && g.trip!.dir > 0 ? { type: 'feet', feet: 2 } : null) }), 20);
    expect(meleset(ev)[0]).toBe('gacuk');
    // (Sedang: on Mudah the gacuk is picked up by itself, Phase 43)
    const s2 = createGame({ difficulty: 'sedang', province: 'aceh', seed: 3 });
    s2.target = 2;
    const ev2 = run(s2, scripted({ plan: (g) => (ambilNeeded(g.trip!) ? { type: 'feet', feet: 1 } : null) }), 30);
    expect(meleset(ev2)[0]).toBe('gacuk');
    // the head: forgetting Ambil means leaving it behind (no gacuk box below): the wrong button
    const s3 = createGame({ difficulty: 'sedang', province: 'aceh', seed: 3 });
    s3.target = 9;
    const ev3 = run(s3, scripted({ plan: (g) => (ambilNeeded(g.trip!) ? { type: 'feet', feet: 1 } : null) }), 30);
    expect(meleset(ev3)[0]).toBe('wrong');
  });

  it('Meleset: balance lost when waiting too long on one foot; on two feet the player may rest', () => {
    const s = createGame({ difficulty: 'sedang', province: 'aceh', seed: 4 });
    s.target = 2;
    toTrip(s);
    stepGame(s, [{ type: 'feet', feet: 1 }]); // onto box 1, one foot
    let t = 0;
    const ev: GameEvent[] = [];
    while (s.phase === 'trip' && t < 5) {
      ev.push(...stepGame(s));
      t += STEP;
    }
    expect(meleset(ev)).toEqual(['balance']);
    const window = settleFor('sedang', false) + holdFor('sedang', 2, false);
    // the foot went down when the window (from the landing) was over
    expect(t).toBeGreaterThan(window);
    expect(t).toBeLessThan(window + 0.4);
    // two feet: standing 10 s on the double row is fine
    const r = createGame({ difficulty: 'sulit', province: 'aceh', seed: 4 });
    r.target = 1;
    const ev2 = run(r, scripted({ plan: (g) => (g.trip!.pos === 4 && g.trip!.dir > 0 && g.trip!.restFor < 10 ? 'wait' : null) }), 60);
    expect(meleset(ev2)).toEqual([]);
    expect(r.cleared).toBeGreaterThanOrEqual(1);
    const clear = ev2.find((e) => e.type === 'clear') as Extract<GameEvent, { type: 'clear' }>;
    expect(clear.points.noRest).toBe(0);
  });

  it('a press too early (inside the settle) is not executed and adds wobble; three early presses put the foot down', () => {
    const s = createGame({ difficulty: 'sulit', province: 'aceh', seed: 8 });
    s.target = 2;
    toTrip(s);
    stepGame(s, [{ type: 'feet', feet: 1 }]);
    while (s.trip!.hop) stepGame(s);
    expect(s.trip!.pos).toBe(1);
    const ev = stepGame(s, [{ type: 'feet', feet: 1 }]);
    expect(ev.map((e) => e.type)).toContain('early');
    expect(s.trip!.pos).toBe(1);
    expect(s.trip!.hop).toBeNull();
    expect(wobbleOf(s)).toBeGreaterThanOrEqual(BALANCE.EARLY_PENALTY);
    const ev2 = [...stepGame(s, [{ type: 'feet', feet: 1 }]), ...stepGame(s, [{ type: 'feet', feet: 1 }]), ...stepGame(s, [{ type: 'feet', feet: 1 }])];
    expect(meleset(ev2)).toEqual(['balance']);
  });

  it('Meleset: a throw onto a line, into another box or off the court; the turn ends and the target stays', () => {
    for (const [x, y, result] of [
      [0, 1, 'line'],
      [0, 1.5, 'box'],
      [1.5, 1, 'out'],
    ] as const) {
      const s = createGame({ difficulty: 'mudah', province: 'kepulauan-riau', seed: 11 });
      const { angle, distance } = aimAt(x, y);
      const ev: GameEvent[] = [];
      ev.push(...stepGame(s, [{ type: 'throw', angle, power: powerFor(distance, s.surface) }]));
      simulate(s, () => [], 2, (e) => ev.push(e));
      const rest = ev.find((e) => e.type === 'gacukRest') as Extract<GameEvent, { type: 'gacukRest' }>;
      expect(rest.result, `${x},${y}`).toBe(result);
      expect(meleset(ev)).toEqual(['throw']);
      expect(s.target).toBe(1);
    }
  });

  it('Meleset 5 / 4 / 3 end the game (Phase 43: per difficulty)', () => {
    expect(DIFFS.map(melesetLimit)).toEqual([5, 4, 3]);
    expect(MAX_MELESET).toBe(melesetLimit('sulit'));
    for (const d of DIFFS) {
      const s = createGame({ difficulty: d, province: 'aceh', seed: 12 });
      const ev = run(s, (g) => (g.phase === 'aim' ? [{ type: 'throw', angle: 1.2, power: 0.2 }] : []), 60);
      expect(meleset(ev), d).toEqual(Array(melesetLimit(d)).fill('throw'));
      expect(s.meleset).toBe(melesetLimit(d));
      expect(s.over).toBe(true);
      expect(s.complete).toBe(false);
      expect(ev[ev.length - 1]).toEqual({ type: 'over', complete: false });
    }
  });

  it('the guided first turn: Meleset are shown but not counted until the first box is cleared (Phase 43)', () => {
    const s = createGame({ difficulty: 'sulit', province: 'aceh', seed: 12, guided: true });
    expect(s.practice).toBe(true);
    // five missed throws in practice: none counted, the game goes on, the target stays
    let misses = 0;
    const ev = run(s, (g) => (g.phase === 'aim' && misses < 5 ? (misses++, [{ type: 'throw', angle: 1.2, power: 0.2 }]) : []), 30);
    const ms = ev.filter((e) => e.type === 'meleset') as Extract<GameEvent, { type: 'meleset' }>[];
    expect(ms.length).toBe(5);
    expect(ms.every((e) => e.practice && e.count === 0)).toBe(true);
    expect(s.meleset).toBe(0);
    expect(s.over).toBe(false);
    expect(s.target).toBe(1);
    // then box 1 is cleared: practice ends, the first-try bonus is still given, later Meleset count
    const ev2 = run(s, scripted(), s.time + 20);
    const clear = ev2.find((e) => e.type === 'clear') as Extract<GameEvent, { type: 'clear' }>;
    expect(clear.box).toBe(1);
    expect(clear.points.firstTry).toBe(SCORING.firstTry);
    expect(ev2.findIndex((e) => e.type === 'practiceDone')).toBe(ev2.indexOf(clear) + 1);
    expect(s.practice).toBe(false);
    const s2 = cloneGame(s);
    simulate(s2, () => [], s2.time + 2);
    const before = s2.meleset;
    const ev3 = run(s2, (g) => (g.phase === 'aim' ? [{ type: 'throw', angle: 1.2, power: 0.2 }] : []), s2.time + 5);
    expect(ev3.find((e) => e.type === 'meleset')).toEqual({ type: 'meleset', cause: 'throw', count: before + 1, practice: false });
    // a game without guidance never practises
    expect(createGame({ difficulty: 'mudah', province: 'aceh', seed: 1 }).practice).toBe(false);
  });

  it('Mudah picks the gacuk up by itself (no Ambil, no extra wobble); Sedang and Sulit need Ambil (Phase 43)', () => {
    for (const d of DIFFS) {
      const s = createGame({ difficulty: d, province: 'aceh', seed: 3 });
      s.target = 2;
      // a player who never presses Ambil, and presses the next row's feet once it can
      const all = run(s, scripted({ plan: (g) => (ambilNeeded(g.trip!) ? 'wait' : null) }), 40);
      const firstClear = all.findIndex((e) => e.type === 'clear');
      const ev = firstClear >= 0 ? all.slice(0, firstClear + 1) : all;
      const ambils = ev.filter((e) => e.type === 'ambil') as Extract<GameEvent, { type: 'ambil' }>[];
      if (DIFFICULTY[d].autoAmbil) {
        expect(d).toBe('mudah');
        expect(ambils).toEqual([{ type: 'ambil', auto: true }]);
        expect(ev.some((e) => e.type === 'clear')).toBe(true);
      } else {
        expect(ambils).toEqual([]);
        expect(ev.some((e) => e.type === 'clear')).toBe(false);
      }
    }
  });

  it('hints: Mudah glows at once, Sedang after 2 s, Sulit never; windows and guides follow the Phase 43 rules', () => {
    expect(DIFFS.map((d) => DIFFICULTY[d].hint)).toEqual([0, 2, null]);
    expect(holdFor('mudah', 1, false)).toBeCloseTo(1.6 * 1.2, 5);
    expect(holdFor('sedang', 1, false)).toBeCloseTo(1.1 * 1.1, 5);
    expect(holdFor('sulit', 1, false)).toBeCloseTo(0.8, 5);
    expect(DIFFS.map((d) => guideFor(d, false))).toEqual([1, 0.6, 0]);
  });

  it('the sawah throw claims the box it rests in, or nothing', () => {
    const s = createGame({ difficulty: 'mudah', province: 'aceh', seed: 13 });
    s.target = 10;
    s.phase = 'sawahAim';
    const ev = run(s, scripted(), 10);
    const sawah = ev.find((e) => e.type === 'sawah') as Extract<GameEvent, { type: 'sawah' }>;
    if (sawah.box) expect(sawah.points).toBe(SAWAH.base + SAWAH.perBox * sawah.box);
    else expect(sawah.points).toBe(0);
    expect(s.over && s.complete).toBe(true);
  });

  it('the player hops along the court between stand points (the arc peaks mid-hop)', () => {
    const s = createGame({ difficulty: 'mudah', province: 'aceh', seed: 14 });
    toTrip(s);
    expect(playerPoint(s)).toEqual({ x: 0, y: -0.5, air: 0 });
    stepGame(s, [{ type: 'feet', feet: 1 }]);
    for (let i = 0; i < 15; i += 1) stepGame(s);
    const mid = playerPoint(s);
    expect(mid.air).toBeGreaterThan(0.9);
  });

  it('rules: windows tighten with difficulty and the box number; the assist widens them and shows the guide', () => {
    expect(holdFor('mudah', 1, false)).toBeGreaterThan(holdFor('sedang', 1, false));
    expect(holdFor('sedang', 1, false)).toBeGreaterThan(holdFor('sulit', 1, false));
    for (const d of DIFFS) expect(holdFor(d, 9, false)).toBeLessThan(holdFor(d, 1, false));
    expect(holdFor('sulit', 5, true)).toBeGreaterThan(holdFor('sulit', 5, false));
    expect(guideFor('mudah', false)).toBeGreaterThan(guideFor('sedang', false));
    expect(guideFor('sulit', false)).toBe(0);
    for (const d of DIFFS) expect(guideFor(d, true)).toBeGreaterThan(0);
    expect(starsFor(DIFFICULTY.sedang.stars[1], 'sedang')).toBe(2);
    expect(PROVINCES.map(surfaceOf)).toEqual(PROVINCES.map((p) => PROVINCE_SURFACE[p]));
  });

  it('a perfect aim stops inside the target at least 95 % of the time on every difficulty (the scatter is fair)', () => {
    for (const d of DIFFS)
      for (const box of [1, 5, 8, 9]) {
        let ok = 0;
        for (let i = 0; i < 100; i += 1) {
          const s = createGame({ difficulty: d, province: 'jawa-tengah', seed: 300 + i });
          s.target = box;
          const ev: GameEvent[] = [...stepGame(s, [perfectThrow(s)])];
          simulate(s, () => [], 2, (e) => ev.push(e));
          if ((ev.find((e) => e.type === 'gacukRest') as { result: string }).result === 'ok') ok += 1;
        }
        expect(ok, `${d} box ${box}`).toBeGreaterThanOrEqual(95);
      }
  });
});

describe('tuning (the documented typical player)', () => {
  const N = 120;
  const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  const stats = (d: Difficulty, province: ProvinceSlug) => {
    const minutes: number[] = [];
    const cleared: number[] = [];
    let all = 0;
    for (let i = 0; i < N; i += 1) {
      const s = createGame({ difficulty: d, province, seed: 1000 + i });
      simulate(s, createSimPlayer(5000 + i), 1500);
      minutes.push(s.time / 60);
      cleared.push(s.cleared);
      if (s.cleared === 9) all += 1;
    }
    return { minutes: median(minutes), cleared: median(cleared), all: all / N };
  };

  it('Phase 43: Sedang median 7 to 8 boxes in 2.5 to 4 minutes; Mudah clears all 9 in most games; Sulit unchanged', () => {
    expect(TYPICAL_PLAYER.reaction).toBeGreaterThan(0.2);
    const sedang = stats('sedang', 'jawa-tengah');
    expect(sedang.minutes).toBeGreaterThanOrEqual(2.4);
    expect(sedang.minutes).toBeLessThanOrEqual(4);
    expect(sedang.cleared).toBeGreaterThanOrEqual(7);
    expect(sedang.cleared).toBeLessThanOrEqual(8);
    // the boss's helps (Meleset 5, wider window, full guide, Ambil by itself) give ~94 %, above the ~75 % target
    // (Phase 43 report: only Meleset 3 or a cliff at box 9 reach it; owner decision pending)
    const mudah = stats('mudah', 'kepulauan-riau');
    expect(mudah.all).toBeGreaterThan(0.75);
    // Sulit is unchanged from Phase 41: median 5 boxes, all nine rarely
    const sulit = stats('sulit', 'aceh');
    expect(sulit.cleared).toBe(5);
    expect(sulit.all).toBeLessThan(0.1);
  });

  it('the typical player never sends a feet input that is not 1 or 2', () => {
    const s = createGame({ difficulty: 'sedang', province: 'aceh', seed: 2 });
    const player = createSimPlayer(2);
    const seen = new Set<Feet>();
    simulate(s, (g) => {
      const out = player(g);
      for (const i of out) if (i.type === 'feet') seen.add(i.feet);
      return out;
    });
    for (const f of seen) expect([1, 2]).toContain(f);
  });
});
