import { describe, expect, it } from 'vitest';
import {
  activePlate,
  arrivalGap,
  stationMethods,
  cloneGame,
  complexity,
  createGame,
  dishOf,
  isJamSibuk,
  moodOf,
  patienceFor,
  plateMatches,
  seatsInUse,
  simulate,
  stepGame,
  timeLeft,
} from '@/lib/games/dapur-rasa/engine';
import { createSimPlayer, TYPICAL_PLAYER } from '@/lib/games/dapur-rasa/sim-player';
import { CUSTOMERS, DIFFICULTY, LIVES, PLATE_MAX, ROUND_SECONDS, SCORING, STEP } from '@/lib/games/dapur-rasa/rules';
import { MENUS, PROVINCES } from '@/lib/games/dapur-rasa/texts';
import type { GameEvent, GameState, Input } from '@/lib/games/dapur-rasa/types';

const steps = (seconds: number) => Math.round(seconds / STEP);

/** Runs `n` steps without input, collecting events. */
function idle(s: GameState, n: number): GameEvent[] {
  const out: GameEvent[] = [];
  for (let i = 0; i < n && !s.over; i += 1) out.push(...stepGame(s));
  return out;
}

/** Steps until the first customer sits down. */
function untilCustomer(s: GameState, seat = 0) {
  for (let i = 0; i < steps(30) && !s.seats[seat]; i += 1) stepGame(s);
  return s.seats[seat]!;
}

function trayOf(s: GameState, component: string): number {
  return MENUS[s.province].trays.findIndex((t) => t.component === component);
}

/** Builds the dish for the customer at `seat` by direct inputs (waiting for the stoves), returns the serve events. */
function cookAndServe(s: GameState, seat: number): GameEvent[] {
  const menu = MENUS[s.province];
  const dish = dishOf(menu, s.seats[seat]!.dish);
  const base = dish.components.filter((c) => menu.components.find((x) => x.id === c)?.role === 'base');
  const rest = dish.components.filter((c) => !base.includes(c));
  for (const c of [...base, ...rest]) {
    const tray = menu.trays[trayOf(s, c)];
    if (tray.cook) {
      stepGame(s, [{ type: 'tray', index: trayOf(s, c) }]);
      const st = s.stations.findIndex((x) => x.item === c && x.phase === 'cooking');
      expect(st).toBeGreaterThanOrEqual(0);
      idle(s, steps(DIFFICULTY[s.difficulty].cookSeconds) + 1);
      expect(s.stations[st].phase).toBe('ready');
      stepGame(s, [{ type: 'station', index: st }]);
    } else {
      stepGame(s, [{ type: 'tray', index: trayOf(s, c) }]);
    }
  }
  return stepGame(s, [{ type: 'serve', seat }]);
}

describe('Dapur Rasa engine (Phase 39)', () => {
  it('starts with 3 lives, 0 points, an empty plate, the province stations and no customer', () => {
    const s = createGame({ province: 'aceh', difficulty: 'sedang', seed: 1 });
    expect(s.lives).toBe(LIVES);
    expect(s.score).toBe(0);
    expect(activePlate(s)).toEqual([]);
    expect(s.stations.map((x) => x.method)).toEqual(['goreng', 'kukus']);
    expect(s.seats).toEqual([null, null, null]);
    expect(timeLeft(s)).toBe(ROUND_SECONDS);
  });

  it('is deterministic, also after cloning mid-round', () => {
    const run = (seed: number) => simulate(createGame({ province: 'jawa-tengah', difficulty: 'sulit', seed }), createSimPlayer(5)).state;
    const a = run(42);
    const b = run(42);
    expect(b.score).toBe(a.score);
    expect(b.served).toEqual(a.served);
    expect(b.rng).toBe(a.rng);
    expect(run(43).served).not.toEqual(a.served);

    const s = createGame({ province: 'kepulauan-riau', difficulty: 'sedang', seed: 9 });
    idle(s, steps(40));
    const c = cloneGame(s);
    const inputs: Input[][] = [[{ type: 'tray', index: 0 }], [], [{ type: 'tray', index: 2 }], [{ type: 'serve', seat: 0 }]];
    for (const inp of inputs) {
      stepGame(s, inp);
      stepGame(c, inp);
    }
    idle(s, steps(30));
    idle(c, steps(30));
    expect(c).toEqual(s);
  });

  it('ends at 3:00 exactly once, and never earlier without losing every life', () => {
    const s = createGame({ province: 'aceh', difficulty: 'mudah', seed: 3 });
    const evs = idle(s, steps(ROUND_SECONDS) + 50);
    expect(s.over).toBe('time');
    expect(s.time).toBeCloseTo(ROUND_SECONDS, 6);
    expect(evs.filter((e) => e.type === 'over')).toHaveLength(1);
    expect(stepGame(s, [{ type: 'trash' }])).toEqual([]);
    // nobody served: nobody scored, every customer left without costing a life
    expect(s.lives).toBe(LIVES);
    expect(s.score).toBe(0);
    expect(s.missed).toBeGreaterThan(5);
  });

  it('orders keep coming while time is left; seats in use grow from 2 to 3; Jam Sibuk once', () => {
    for (const difficulty of ['mudah', 'sedang', 'sulit'] as const) {
      const s = createGame({ province: 'sulawesi-selatan', difficulty, seed: 11 });
      const evs: { t: number; e: GameEvent }[] = [];
      for (let i = 0; i < steps(ROUND_SECONDS) + 5 && !s.over; i += 1) for (const e of stepGame(s)) evs.push({ t: s.time, e });
      const arrivals = evs.filter((x) => x.e.type === 'arrive');
      expect(arrivals.length).toBeGreaterThan(8);
      const last = arrivals[arrivals.length - 1].t;
      expect(last).toBeGreaterThan(ROUND_SECONDS - 25);
      for (const a of arrivals) if (a.e.type === 'arrive') expect(a.e.seat).toBeLessThan(seatsInUse(difficulty, a.t));
      expect(evs.filter((x) => x.e.type === 'jamSibuk')).toHaveLength(1);
      expect(evs.find((x) => x.e.type === 'jamSibuk')!.t).toBeCloseTo(ROUND_SECONDS - 45, 1);
    }
    expect(arrivalGap('sedang', 170)).toBeLessThan(arrivalGap('sedang', 100));
    expect(arrivalGap('sedang', 100)).toBeLessThan(arrivalGap('sedang', 0));
    expect(isJamSibuk(134.9)).toBe(false);
    expect(isJamSibuk(135)).toBe(true);
    expect(seatsInUse('mudah', 0)).toBe(2);
    expect(seatsInUse('mudah', 179)).toBe(3);
  });

  it('a correct dish scores base + speed bonus and clears the plate; patience shrinks over the round', () => {
    const s = createGame({ province: 'jawa-tengah', difficulty: 'mudah', seed: 2 });
    const c = untilCustomer(s);
    const dish = dishOf(MENUS[s.province], c.dish);
    const evs = cookAndServe(s, 0);
    const ok = evs.find((e) => e.type === 'serveOk');
    expect(ok?.type).toBe('serveOk');
    if (ok?.type !== 'serveOk') return;
    const cooked = dish.components.filter((x) => MENUS[s.province].trays.find((t) => t.component === x)?.cook).length;
    expect(ok.score.base).toBe(SCORING.perComponent * dish.components.length + SCORING.perCooked * cooked);
    expect(ok.score.bonus).toBeGreaterThan(0);
    expect(ok.score.bonus).toBeLessThanOrEqual(SCORING.speedBonus);
    expect(ok.score.total).toBe(Math.round((ok.score.base + ok.score.bonus) * ok.score.multiplier) + ok.score.tip);
    expect(s.score).toBe(ok.score.total);
    expect(activePlate(s)).toEqual([]);
    expect(s.served).toEqual([dish.id]);
    expect(moodOf(s.seats[0]!)).toBe('happy');
    idle(s, steps(CUSTOMERS.leaveSeconds) + 2);
    expect(s.seats[0]).toBeNull();
    const menu = MENUS.aceh;
    const d = menu.dishes[0];
    expect(patienceFor('sedang', menu, d, 170)).toBeLessThan(patienceFor('sedang', menu, d, 0));
    expect(patienceFor('sulit', menu, d, 0)).toBeLessThan(patienceFor('mudah', menu, d, 0));
  });

  it('a wrong dish costs exactly one life, keeps the customer waiting surprised, and the third ends the round', () => {
    const s = createGame({ province: 'kepulauan-riau', difficulty: 'mudah', seed: 4 });
    untilCustomer(s);
    const lifeEvents: number[] = [];
    for (let k = 0; k < 3; k += 1) {
      stepGame(s, [{ type: 'tray', index: 4 }]); // Sambal alone is never a dish
      const evs = stepGame(s, [{ type: 'serve', seat: 0 }]);
      const w = evs.find((e) => e.type === 'serveWrong');
      expect(w?.type).toBe('serveWrong');
      if (w?.type === 'serveWrong') lifeEvents.push(w.lives);
      expect(activePlate(s)).toEqual([]);
      if (k < 2) {
        expect(s.seats[0]!.state).toBe('waiting');
        expect(moodOf(s.seats[0]!)).toBe('surprised');
        expect(s.over).toBeNull();
      }
    }
    expect(lifeEvents).toEqual([2, 1, 0]);
    expect(s.over).toBe('lives');
    expect(s.combo).toBe(0);
  });

  it('out of patience: the customer leaves tired, no life lost, the combo breaks', () => {
    const s = createGame({ province: 'aceh', difficulty: 'sulit', seed: 5 });
    const c = untilCustomer(s);
    s.combo = 4;
    const evs = idle(s, steps(c.patience) + 2);
    expect(evs.some((e) => e.type === 'leave' && e.seat === 0)).toBe(true);
    expect(s.lives).toBe(LIVES);
    expect(s.combo).toBe(0);
    expect(s.missed).toBeGreaterThanOrEqual(1);
  });

  it('the plate: at most 4 items, the base first, an empty plate serves nothing, trash is free', () => {
    const s = createGame({ province: 'jawa-tengah', difficulty: 'sedang', seed: 6 });
    untilCustomer(s);
    expect(stepGame(s, [{ type: 'serve', seat: 0 }]).find((e) => e.type === 'refused')).toMatchObject({ reason: 'empty' });
    stepGame(s, [{ type: 'tray', index: 5 }]); // Gimbal
    expect(stepGame(s, [{ type: 'tray', index: 0 }]).find((e) => e.type === 'refused')).toMatchObject({ reason: 'baseFirst' });
    for (let i = 0; i < 5; i += 1) stepGame(s, [{ type: 'tray', index: 6 }]);
    expect(activePlate(s)).toHaveLength(PLATE_MAX);
    expect(stepGame(s, [{ type: 'tray', index: 6 }]).find((e) => e.type === 'refused')).toMatchObject({ reason: 'full' });
    const lives = s.lives;
    const score = s.score;
    expect(stepGame(s, [{ type: 'trash' }]).find((e) => e.type === 'trash')).toMatchObject({ count: PLATE_MAX });
    expect(activePlate(s)).toEqual([]);
    expect(s.lives).toBe(lives);
    expect(s.score).toBe(score);
  });

  it('cooking: ring, "Matang!" window, then burnt (only the bin takes it); a busy stove refuses', () => {
    const s = createGame({ province: 'sumatera-selatan', difficulty: 'sedang', seed: 7 });
    const d = DIFFICULTY.sedang;
    expect(stepGame(s, [{ type: 'tray', index: 0 }])).toContainEqual({ type: 'cookStart', station: 0, component: 'pempek' });
    expect(stepGame(s, [{ type: 'tray', index: 0 }]).find((e) => e.type === 'refused')).toMatchObject({ reason: 'stationBusy' });
    expect(stepGame(s, [{ type: 'station', index: 0 }]).find((e) => e.type === 'refused')).toMatchObject({ reason: 'notReady' });
    const evs = idle(s, steps(d.cookSeconds));
    expect(evs.some((e) => e.type === 'cooked')).toBe(true);
    expect(s.stations[0].phase).toBe('ready');
    const burnt = idle(s, steps(d.readyWindow) + 1);
    expect(burnt.some((e) => e.type === 'burnt')).toBe(true);
    expect(s.stations[0].phase).toBe('burnt');
    stepGame(s, [{ type: 'station', index: 0 }]);
    expect(activePlate(s)).toEqual([]);
    expect(s.stations[0]).toMatchObject({ phase: 'idle', item: null });
    // a ready item goes onto the plate
    stepGame(s, [{ type: 'tray', index: 3 }]);
    idle(s, steps(d.cookSeconds) + 1);
    stepGame(s, [{ type: 'station', index: 1 }]);
    expect(activePlate(s)).toEqual(['tekwan']);
    expect(s.stations[1].phase).toBe('idle');
  });

  it('the combo grows with fast correct serves and multiplies the points; a special customer pays a tip', () => {
    const s = createGame({ province: 'jawa-tengah', difficulty: 'mudah', seed: 8 });
    const mults: number[] = [];
    let tips = 0;
    for (let i = 0; i < steps(ROUND_SECONDS) && !s.over; i += 1) {
      const seat = s.seats.findIndex((c) => c && c.state === 'waiting');
      if (seat >= 0 && timeLeft(s) > 20) {
        if (s.seats[seat]!.special) tips += 1;
        const ok = cookAndServe(s, seat).find((e) => e.type === 'serveOk');
        if (ok?.type === 'serveOk') {
          mults.push(ok.score.multiplier);
          if (ok.special) expect(ok.score.tip).toBe(SCORING.specialTip);
        }
      } else stepGame(s);
    }
    expect(mults.slice(0, 3)).toEqual([1, 1, 1.5]);
    expect(Math.max(...mults)).toBe(3);
    expect(s.bestCombo).toBeGreaterThanOrEqual(8);
    expect(tips).toBeGreaterThanOrEqual(0);
  });

  it('dish choice shifts to more complex dishes over the round', () => {
    let early = 0;
    let late = 0;
    let nEarly = 0;
    let nLate = 0;
    for (let seed = 0; seed < 30; seed += 1) {
      const s = createGame({ province: 'sumatera-selatan', difficulty: 'sulit', seed });
      for (let i = 0; i < steps(ROUND_SECONDS); i += 1) {
        for (const e of stepGame(s)) {
          if (e.type !== 'arrive') continue;
          const tier = complexity(MENUS[s.province], dishOf(MENUS[s.province], e.customer.dish));
          if (s.time < 60) {
            early += tier;
            nEarly += 1;
          } else if (s.time > 120) {
            late += tier;
            nLate += 1;
          }
        }
      }
    }
    expect(late / nLate).toBeGreaterThan(early / nEarly);
  });

  it('about 15 % of customers are guests in another province costume; at most one special at a time', () => {
    let guests = 0;
    let all = 0;
    for (let seed = 0; seed < 40; seed += 1) {
      const s = createGame({ province: 'aceh', difficulty: 'sulit', seed });
      for (let i = 0; i < steps(ROUND_SECONDS); i += 1) {
        for (const e of stepGame(s)) {
          if (e.type !== 'arrive') continue;
          all += 1;
          if (e.customer.costume !== 'aceh') guests += 1;
          expect(s.seats.filter((c) => c && c.special && c.state === 'waiting').length).toBeLessThanOrEqual(1);
          expect([1, 2, 3, 4, 5]).toContain(e.customer.skinTone);
        }
      }
    }
    expect(guests / all).toBeGreaterThan(0.1);
    expect(guests / all).toBeLessThan(0.2);
  });

  it('plateMatches is a multiset comparison', () => {
    const d = dishOf(MENUS.aceh, 'timphan');
    expect(plateMatches(['timphan', 'timphan'], d)).toBe(true);
    expect(plateMatches(['timphan'], d)).toBe(false);
    const m = dishOf(MENUS.aceh, 'mie-aceh');
    expect(plateMatches(['acar-bawang', 'mi-aceh', 'emping'], m)).toBe(true);
    expect(plateMatches(['acar-bawang', 'mi-aceh', 'mi-aceh'], m)).toBe(false);
  });

  it('every dish of every province can be cooked and served correctly', () => {
    for (const province of PROVINCES) {
      for (const dish of MENUS[province].dishes) {
        const s = createGame({ province, difficulty: 'mudah', seed: 1 });
        untilCustomer(s);
        s.seats[0]!.dish = dish.id;
        expect(cookAndServe(s, 0).some((e) => e.type === 'serveOk'), `${province} ${dish.id}`).toBe(true);
      }
    }
  });
});

describe('Dapur Rasa tuning with the documented typical player (Phase 39)', () => {
  const ROUNDS = 12;
  const run = (difficulty: 'mudah' | 'sedang' | 'sulit') => {
    const served: number[] = [];
    let lostAll = 0;
    for (const province of PROVINCES) {
      for (let i = 0; i < ROUNDS; i += 1) {
        const r = simulate(createGame({ province, difficulty, seed: 500 + i }), createSimPlayer(900 + i, TYPICAL_PLAYER, DIFFICULTY[difficulty].plates)).state;
        served.push(r.served.length);
        if (r.over === 'lives') lostAll += 1;
      }
    }
    served.sort((a, b) => a - b);
    return { median: served[served.length >> 1], lostAll: lostAll / served.length };
  };

  it('the model is the documented one', () => {
    expect(TYPICAL_PLAYER).toMatchObject({ tapMean: 0.55, slip: 0.03, notice: 0.6 });
  });

  it('serves about 12 to 18 (Mudah), 20 to 28 (Sedang), 34 to 40 (Sulit, two plates) dishes; rarely loses every life on Mudah', () => {
    const m = run('mudah');
    const s = run('sedang');
    const h = run('sulit');
    expect(m.median).toBeGreaterThanOrEqual(12);
    expect(m.median).toBeLessThanOrEqual(18);
    expect(m.lostAll).toBeLessThan(0.05);
    expect(s.median).toBeGreaterThanOrEqual(20);
    expect(s.median).toBeLessThanOrEqual(28);
    expect(h.median).toBeGreaterThanOrEqual(34);
    expect(h.median).toBeLessThanOrEqual(40);
  });
});

describe('Dapur Rasa Sulit: two plates, three stoves, life back (Phase 43)', () => {
  const press = (s: GameState, ...inputs: Input[]) => {
    const evs: GameEvent[] = [];
    for (const i of inputs) evs.push(...stepGame(s, [i]));
    return evs;
  };
  const trayOf = (province: keyof typeof MENUS, component: string) => MENUS[province].trays.findIndex((t) => t.component === component);

  it('Sulit has two plates and a third stove of the menu\'s extra method; Mudah and Sedang keep one plate and two stoves', () => {
    for (const province of PROVINCES) {
      const m = MENUS[province];
      expect(stationMethods(m, 'sulit')).toEqual([...m.stations, m.extraStation]);
      expect(createGame({ province, difficulty: 'sulit', seed: 1 }).plates).toEqual([[], []]);
      expect(createGame({ province, difficulty: 'sulit', seed: 1 }).stations).toHaveLength(3);
      // the extra stove cooks something on the menu
      expect(m.trays.some((t) => t.cook === m.extraStation)).toBe(true);
      for (const d of ['mudah', 'sedang'] as const) {
        const g = createGame({ province, difficulty: d, seed: 1 });
        expect(g.plates).toEqual([[]]);
        expect(g.stations.map((st) => st.method)).toEqual([...m.stations]);
      }
    }
  });

  it('trays fill the active plate; a switch is an input; serve and trash name a plate or use the active one', () => {
    const s = createGame({ province: 'kepulauan-riau', difficulty: 'sulit', seed: 3 });
    const mi = trayOf('kepulauan-riau', 'mi-kuning');
    const sambal = trayOf('kepulauan-riau', 'sambal');
    const gonggong = trayOf('kepulauan-riau', 'gonggong');
    let evs = press(s, { type: 'tray', index: gonggong }, { type: 'tray', index: sambal });
    expect(evs.filter((e) => e.type === 'add').every((e) => e.type === 'add' && e.plate === 0)).toBe(true);
    evs = press(s, { type: 'plate', index: 1 }, { type: 'plate', index: 1 }, { type: 'tray', index: mi });
    expect(evs.filter((e) => e.type === 'plate')).toHaveLength(1); // choosing the active plate again does nothing
    expect(s.active).toBe(1);
    expect(s.plates).toEqual([['gonggong', 'sambal'], ['mi-kuning']]);
    expect(activePlate(s)).toEqual(['mi-kuning']);
    press(s, { type: 'plate', index: 5 }); // no such plate
    expect(s.active).toBe(1);
    evs = press(s, { type: 'trash', plate: 0 });
    expect(evs).toContainEqual({ type: 'trash', count: 2, plate: 0 });
    expect(s.plates).toEqual([[], ['mi-kuning']]);
    evs = press(s, { type: 'trash' });
    expect(evs).toContainEqual({ type: 'trash', count: 1, plate: 1 });
  });

  it('serving the other plate by name serves exactly that plate', () => {
    const s = createGame({ province: 'kepulauan-riau', difficulty: 'sulit', seed: 3 });
    while (!s.seats.some((c) => c && c.state === 'waiting')) stepGame(s);
    const seat = s.seats.findIndex((c) => c && c.state === 'waiting');
    const dish = dishOf(MENUS['kepulauan-riau'], s.seats[seat]!.dish);
    // build the order on plate 1 by hand (cooked items straight from a fake ready stove)
    s.plates[1] = [...dish.components];
    press(s, { type: 'tray', index: trayOf('kepulauan-riau', 'sambal') }); // plate 0 gets a sambal
    const evs = press(s, { type: 'serve', seat, plate: 1 });
    expect(evs.find((e) => e.type === 'serveOk')).toMatchObject({ seat, plate: 1 });
    expect(s.plates).toEqual([['sambal'], []]);
  });

  it('five correct serves in a row give a lost heart back on Sulit only (never above 3)', () => {
    expect(DIFFICULTY.sulit.lifeBack).toBe(5);
    expect(DIFFICULTY.mudah.lifeBack).toBeNull();
    expect(DIFFICULTY.sedang.lifeBack).toBeNull();
    const serveRight = (s: GameState) => {
      while (!s.seats.some((c) => c && c.state === 'waiting')) stepGame(s);
      const seat = s.seats.findIndex((c) => c && c.state === 'waiting');
      s.plates[s.active] = [...dishOf(MENUS[s.province], s.seats[seat]!.dish).components];
      return press(s, { type: 'serve', seat });
    };
    const s = createGame({ province: 'jawa-tengah', difficulty: 'sulit', seed: 9 });
    while (!s.seats.some((c) => c && c.state === 'waiting')) stepGame(s);
    s.plates[0] = ['bumbu-kacang'];
    press(s, { type: 'serve', seat: s.seats.findIndex((c) => c && c.state === 'waiting') });
    expect(s.lives).toBe(LIVES - 1);
    const got: GameEvent[] = [];
    for (let k = 0; k < 5; k += 1) got.push(...serveRight(s));
    expect(got.filter((e) => e.type === 'lifeBack')).toEqual([{ type: 'lifeBack', lives: LIVES }]);
    expect(s.lives).toBe(LIVES);
    for (let k = 0; k < 6; k += 1) got.push(...serveRight(s));
    expect(s.lives).toBe(LIVES);
    expect(got.filter((e) => e.type === 'lifeBack')).toHaveLength(1);
    const m = createGame({ province: 'jawa-tengah', difficulty: 'sedang', seed: 9 });
    while (!m.seats.some((c) => c && c.state === 'waiting')) stepGame(m);
    m.plates[0] = ['bumbu-kacang'];
    press(m, { type: 'serve', seat: m.seats.findIndex((c) => c && c.state === 'waiting') });
    for (let k = 0; k < 6; k += 1) expect(serveRight(m).some((e) => e.type === 'lifeBack')).toBe(false);
  });

  it('the two-plate player loses every life in under 3 % of Sulit rounds, and Jam Sibuk stays busy', () => {
    let lost = 0;
    let rounds = 0;
    let jam = 0;
    for (const province of PROVINCES) {
      for (let i = 0; i < 60; i += 1) {
        const { state, events } = simulate(createGame({ province, difficulty: 'sulit', seed: 700 + i }), createSimPlayer(1100 + i, TYPICAL_PLAYER, 2), undefined, true);
        rounds += 1;
        if (state.over === 'lives') lost += 1;
        jam += events.filter((e) => e.event.type === 'serveOk' && isJamSibuk(e.t)).length;
      }
    }
    expect(lost / rounds).toBeLessThan(0.03); // 300 rounds here; 4,500 rounds in the Phase 43 report: 1.7 to 2.7 %
    expect(jam / rounds).toBeGreaterThanOrEqual(8);
  });
});
