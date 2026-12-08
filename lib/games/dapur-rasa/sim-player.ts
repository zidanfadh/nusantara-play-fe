/**
 * The documented TYPICAL PLAYER of Dapur Rasa (Phase 39), used to tune rules.ts (tests/games/dapur-rasa-tuning.test.ts
 * and the Phase 39 report) and by `?debug=1`'s autoplay. It plays through the same inputs as a person and sees only
 * what a person sees (orders, the plate, the stations). Seeded; no Math.random.
 *
 * The model (`TYPICAL_PLAYER`):
 * - one tap every `tapMean` ± `tapSd` s (at least `tapMin`); `thinkTime` s to settle on a new order;
 * - works on the waiting order with the least patience left that the plate still fits;
 * - starts cooking first (a station that is free), then the base, then the other ready items, takes a cooked item
 *   when it is ready; while the order's cooking runs it may pre-cook for the next order (`precook`);
 * - `slip` chance per item of tapping a neighbouring tray instead; it notices `notice` of those and empties the plate,
 *   otherwise it serves the wrong dish (it believes the plate is right);
 * - bins burnt items; `distraction` chance per tap of looking away for 1.5 to 3 s.
 *
 * Two plates (Sulit, Phase 43; `createTwoPlatePlayer`): the same hands and eyes, but each plate works on its own order
 * (the two most urgent ones that fit). Cooking is started for both orders; a switch ("Piring 1" / "Piring 2", Tab / Q)
 * is one tap; a finished plate on the other side is DRAGGED onto its customer (one tap + `dragExtra` s). When a switch
 * is due, `forgetSwitch` of the time the player taps on as if it had switched (the item lands on the wrong plate); it
 * notices that like a slip (`notice`), otherwise it believes both plates are right.
 */
import { mulberry32Step } from './random';
import { activePlate, cookedComponents, dishOf, isBase } from './engine';
import { MENUS } from './texts';
import type { GameState, Input, MenuDef } from './types';

export interface PlayerModel {
  tapMean: number;
  tapSd: number;
  tapMin: number;
  thinkTime: number;
  slip: number;
  notice: number;
  precook: number;
  distraction: number;
  /** Two plates (Phase 43): extra seconds of a drag-serve, chance to forget a needed switch. */
  dragExtra: number;
  forgetSwitch: number;
}

export const TYPICAL_PLAYER: PlayerModel = {
  tapMean: 0.55,
  tapSd: 0.12,
  tapMin: 0.3,
  thinkTime: 0.6,
  slip: 0.03,
  notice: 0.6,
  precook: 0.5,
  distraction: 0.02,
  dragExtra: 0.25,
  forgetSwitch: 0.015,
};

/** Multiset difference a − b (items of a not matched in b), or null when b has an item a does not. */
function minus(a: readonly string[], b: readonly string[]): string[] | null {
  const rest = [...a];
  for (const x of b) {
    const i = rest.indexOf(x);
    if (i < 0) return null;
    rest.splice(i, 1);
  }
  return rest;
}

/** The documented player for the round's plates: one plate = the Phase 39 player, two = `createTwoPlatePlayer`. */
export function createSimPlayer(seed: number, model: PlayerModel = TYPICAL_PLAYER, plates = 1) {
  return plates >= 2 ? createTwoPlatePlayer(seed, model) : createOnePlatePlayer(seed, model);
}

/** A controller that picks the player by the state's plate count on its first call (autoplay, tests). */
export function createRoundPlayer(seed: number, model: PlayerModel = TYPICAL_PLAYER) {
  let c: ((s: Readonly<GameState>) => Input[]) | null = null;
  return (s: Readonly<GameState>): Input[] => {
    c ??= createSimPlayer(seed, model, s.plates.length);
    return c(s);
  };
}

function createOnePlatePlayer(seed: number, model: PlayerModel) {
  let rng = seed | 0;
  const rand = () => {
    const [v, next] = mulberry32Step(rng);
    rng = next;
    return v;
  };
  const gauss = () => {
    const u = Math.max(rand(), 1e-12);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
  };
  let nextAt = 0;
  let target: number | null = null;
  let targetId = -1;
  /** What the player believes is on the plate (differs from the real plate after an unnoticed slip). */
  let believed: string[] = [];
  let pendingNotice = false;

  const wait = (s: Readonly<GameState>, seconds: number) => {
    nextAt = s.time + seconds;
  };
  const tapped = (s: Readonly<GameState>) => {
    let dt = Math.max(model.tapMin, model.tapMean + model.tapSd * gauss());
    if (rand() < model.distraction) dt += 1.5 + rand() * 1.5;
    wait(s, dt);
  };

  function chooseTarget(s: Readonly<GameState>, menu: MenuDef): number | null {
    let best: number | null = null;
    let bestLeft = Infinity;
    s.seats.forEach((c, k) => {
      if (!c || c.state !== 'waiting') return;
      if (minus(dishOf(menu, c.dish).components, believed) === null) return;
      if (c.left < bestLeft) {
        best = k;
        bestLeft = c.left;
      }
    });
    return best;
  }

  return function controller(s: Readonly<GameState>): Input[] {
    if (s.over || s.time < nextAt) return [];
    const menu = MENUS[s.province];
    const cooked = cookedComponents(menu);

    // The real plate was emptied by the game (a serve): forget the belief.
    if (activePlate(s).length === 0) believed = [];

    if (pendingNotice) {
      pendingNotice = false;
      if (rand() < model.notice) {
        believed = [];
        tapped(s);
        return [{ type: 'trash' }];
      }
    }

    // Target the most urgent order the plate still fits.
    const c0 = target !== null ? s.seats[target] : null;
    if (!c0 || c0.state !== 'waiting' || c0.id !== targetId || minus(dishOf(menu, c0.dish).components, believed) === null) {
      const next = chooseTarget(s, menu);
      if (next === null) {
        if (believed.length > 0) {
          // nothing fits what is on the plate any more
          believed = [];
          tapped(s);
          return [{ type: 'trash' }];
        }
        target = null;
        // idle: bin burnt items
        const burnt = s.stations.findIndex((st) => st.phase === 'burnt');
        if (burnt >= 0) {
          tapped(s);
          return [{ type: 'station', index: burnt }];
        }
        return [];
      }
      target = next;
      targetId = s.seats[next]!.id;
      wait(s, model.thinkTime);
      return [];
    }
    const dish = dishOf(menu, c0.dish);
    const need = minus(dish.components, believed) ?? [];

    if (need.length === 0) {
      tapped(s);
      return [{ type: 'serve', seat: target! }];
    }

    // A ready cooked item that the order needs: take it (when the base rule allows).
    const baseNeeded = need.find((c) => isBase(menu, c));
    const baseFirst = !!baseNeeded && believed.length === 0;
    const ready = baseFirst ? -1 : s.stations.findIndex((st) => st.phase === 'ready' && st.item !== null && need.includes(st.item));
    if (ready >= 0) {
      believed.push(s.stations[ready].item!);
      tapped(s);
      return [{ type: 'station', index: ready }];
    }

    // Cooking the order needs: start it on a free station.
    const cookingNow = s.stations.filter((st) => st.phase !== 'idle' && st.phase !== 'burnt').map((st) => st.item!);
    const missingCooked = minus(need.filter((c) => cooked.has(c)), cookingNow) ?? need.filter((c) => cooked.has(c));
    for (const comp of missingCooked) {
      const tray = menu.trays.findIndex((t) => t.component === comp);
      const method = menu.trays[tray].cook;
      if (s.stations.some((st) => st.method === method && st.phase === 'idle')) {
        tapped(s);
        return [{ type: 'tray', index: tray }];
      }
      const burnt = s.stations.findIndex((st) => st.method === method && st.phase === 'burnt');
      if (burnt >= 0) {
        tapped(s);
        return [{ type: 'station', index: burnt }];
      }
    }

    // Ready-made items from the trays: the base first.
    const readyItems = need.filter((c) => !cooked.has(c));
    const pick = baseNeeded && believed.length === 0 ? baseNeeded : readyItems.find((c) => !isBase(menu, c));
    if (pick) {
      let tray = menu.trays.findIndex((t) => t.component === pick);
      believed.push(pick);
      if (rand() < model.slip) {
        const others = menu.trays.map((t, i) => i).filter((i) => i !== tray && !menu.trays[i].cook);
        if (others.length) {
          tray = others[Math.floor(rand() * others.length) % others.length];
          pendingNotice = true;
        }
      }
      tapped(s);
      return [{ type: 'tray', index: tray }];
    }

    // Waiting for the stove: pre-cook for another order, or bin a burnt item.
    const burnt = s.stations.findIndex((st) => st.phase === 'burnt');
    if (burnt >= 0) {
      tapped(s);
      return [{ type: 'station', index: burnt }];
    }
    if (rand() < model.precook) {
      for (const c of s.seats) {
        if (!c || c.state !== 'waiting' || c.id === targetId) continue;
        for (const comp of dishOf(menu, c.dish).components) {
          if (!cooked.has(comp)) continue;
          const tray = menu.trays.findIndex((t) => t.component === comp);
          const method = menu.trays[tray].cook;
          if (s.stations.some((st) => st.method === method && st.phase === 'idle')) {
            tapped(s);
            return [{ type: 'tray', index: tray }];
          }
        }
      }
    }
    wait(s, 0.25);
    return [];
  };
}

function createTwoPlatePlayer(seed: number, model: PlayerModel) {
  let rng = seed | 0;
  const rand = () => {
    const [v, next] = mulberry32Step(rng);
    rng = next;
    return v;
  };
  const gauss = () => {
    const u = Math.max(rand(), 1e-12);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
  };
  let nextAt = 0;
  /** Per plate: the order it works on (seat and customer id) and what the player believes is on it. */
  const target: (number | null)[] = [null, null];
  const targetId = [-1, -1];
  const believed: string[][] = [[], []];
  /** A plate that got an item meant for the other one (a forgotten switch or a slip), to be noticed. */
  const pendingNotice = [false, false];
  /** The plate the player believes is active (differs from the real one after a forgotten switch). */
  let thinks = 0;

  const wait = (s: Readonly<GameState>, seconds: number) => {
    nextAt = s.time + seconds;
  };
  const tapped = (s: Readonly<GameState>, extra = 0) => {
    let dt = Math.max(model.tapMin, model.tapMean + model.tapSd * gauss()) + extra;
    if (rand() < model.distraction) dt += 1.5 + rand() * 1.5;
    wait(s, dt);
  };
  const fits = (menu: MenuDef, seat: number, p: number, s: Readonly<GameState>) => {
    const c = s.seats[seat];
    return !!c && c.state === 'waiting' && minus(dishOf(menu, c.dish).components, believed[p]) !== null;
  };
  /** Switch to plate p (one tap), or (forgetSwitch) tap on believing it switched. */
  const switchTo = (s: Readonly<GameState>, p: number): Input[] | null => {
    thinks = p;
    if (rand() < model.forgetSwitch) return null;
    tapped(s);
    return [{ type: 'plate', index: p }];
  };

  return function controller(s: Readonly<GameState>): Input[] {
    if (s.over || s.time < nextAt) return [];
    const menu = MENUS[s.province];
    const cooked = cookedComponents(menu);
    const real = s.active;
    if (thinks !== real && rand() < model.notice * 0.5) thinks = real; // looks at the highlighted plate again

    for (let p = 0; p < 2; p += 1) if (s.plates[p].length === 0) believed[p] = [];

    // A plate that got a wrong item: noticed (switch to it, empty it) or not (forgotten).
    for (let p = 0; p < 2; p += 1) {
      if (!pendingNotice[p]) continue;
      if (rand() >= model.notice) {
        pendingNotice[p] = false;
        continue;
      }
      if (real !== p) {
        tapped(s);
        thinks = p;
        return [{ type: 'plate', index: p }];
      }
      pendingNotice[p] = false;
      believed[p] = [];
      target[p] = null;
      tapped(s);
      return [{ type: 'trash' }];
    }

    // Orders: keep each plate's order while it still fits, else the most urgent free one that fits.
    for (let p = 0; p < 2; p += 1) {
      const k = target[p];
      if (k !== null && s.seats[k]?.id === targetId[p] && fits(menu, k, p, s)) continue;
      target[p] = null;
      let best: number | null = null;
      let bestLeft = Infinity;
      s.seats.forEach((c, seat) => {
        if (!c || c.state !== 'waiting' || seat === target[1 - p]) return;
        if (!fits(menu, seat, p, s)) return;
        if (c.left < bestLeft) {
          best = seat;
          bestLeft = c.left;
        }
      });
      if (best === null) {
        if (believed[p].length > 0) {
          // nothing fits this plate any more: empty it (switch to it first)
          if (real !== p) {
            const sw = switchTo(s, p);
            if (sw) return sw;
          }
          believed[real] = [];
          tapped(s);
          return [{ type: 'trash' }];
        }
        continue;
      }
      target[p] = best;
      targetId[p] = s.seats[best]!.id;
      wait(s, model.thinkTime);
      return [];
    }

    const needOf = (p: number) => {
      const k = target[p];
      return k === null ? null : (minus(dishOf(menu, s.seats[k]!.dish).components, believed[p]) ?? []);
    };
    const needs = [needOf(0), needOf(1)];
    const order = [thinks, 1 - thinks];

    // 1. A finished plate: serve it (a tap on the customer for the active plate, a drag for the other).
    for (const p of order) {
      if (needs[p] && needs[p]!.length === 0) {
        const seat = target[p]!;
        if (p === real) {
          tapped(s);
          return [{ type: 'serve', seat }];
        }
        tapped(s, model.dragExtra);
        return [{ type: 'serve', seat, plate: p }];
      }
    }

    const baseFirst = (p: number) => {
      const n = needs[p];
      return !!n && believed[p].length === 0 && n.some((c) => isBase(menu, c));
    };
    /** Add an item to plate p: switch first when needed (or forget to and add it to the other plate). */
    const addTo = (p: number, input: Input, item: string): Input[] => {
      if (p !== thinks) {
        const sw = switchTo(s, p);
        if (sw) return sw;
      }
      believed[p].push(item);
      if (real !== p) pendingNotice[real] = true;
      tapped(s);
      return [input];
    };

    // 2. A ready cooked item a plate needs.
    for (const p of order) {
      const n = needs[p];
      if (!n || baseFirst(p)) continue;
      const ready = s.stations.findIndex((st) => st.phase === 'ready' && st.item !== null && n.includes(st.item));
      if (ready >= 0) return addTo(p, { type: 'station', index: ready }, s.stations[ready].item!);
    }

    // 3. Cooking either order needs: start it on a free stove (no plate involved).
    const cookingNow = s.stations.filter((st) => st.phase !== 'idle' && st.phase !== 'burnt').map((st) => st.item!);
    const wantCooked: string[] = [];
    for (const p of order) for (const c of needs[p] ?? []) if (cooked.has(c)) wantCooked.push(c);
    const missingCooked = minus(wantCooked, cookingNow) ?? (() => {
      const rest = [...wantCooked];
      for (const x of cookingNow) {
        const i = rest.indexOf(x);
        if (i >= 0) rest.splice(i, 1);
      }
      return rest;
    })();
    for (const comp of missingCooked) {
      const tray = menu.trays.findIndex((t) => t.component === comp);
      const method = menu.trays[tray].cook;
      if (s.stations.some((st) => st.method === method && st.phase === 'idle')) {
        tapped(s);
        return [{ type: 'tray', index: tray }];
      }
      const burnt = s.stations.findIndex((st) => st.method === method && st.phase === 'burnt');
      if (burnt >= 0) {
        tapped(s);
        return [{ type: 'station', index: burnt }];
      }
    }

    // 4. Ready-made items from the trays, the active plate first (the base first on an empty plate).
    for (const p of order) {
      const n = needs[p];
      if (!n) continue;
      const baseNeeded = n.find((c) => isBase(menu, c));
      const readyItems = n.filter((c) => !cooked.has(c));
      const pick = baseNeeded && believed[p].length === 0 ? baseNeeded : readyItems.find((c) => !isBase(menu, c));
      if (!pick) continue;
      let tray = menu.trays.findIndex((t) => t.component === pick);
      if (p === thinks && rand() < model.slip) {
        const others = menu.trays.map((t, i) => i).filter((i) => i !== tray && !menu.trays[i].cook);
        if (others.length) {
          tray = others[Math.floor(rand() * others.length) % others.length];
          pendingNotice[real] = true;
        }
      }
      return addTo(p, { type: 'tray', index: tray }, pick);
    }

    // 5. Waiting for the stoves: bin a burnt item, or pre-cook for a third order.
    const burnt = s.stations.findIndex((st) => st.phase === 'burnt');
    if (burnt >= 0) {
      tapped(s);
      return [{ type: 'station', index: burnt }];
    }
    if (rand() < model.precook) {
      for (const c of s.seats) {
        if (!c || c.state !== 'waiting' || c.id === targetId[0] || c.id === targetId[1]) continue;
        for (const comp of dishOf(menu, c.dish).components) {
          if (!cooked.has(comp)) continue;
          const tray = menu.trays.findIndex((t) => t.component === comp);
          const method = menu.trays[tray].cook;
          if (s.stations.some((st) => st.method === method && st.phase === 'idle')) {
            tapped(s);
            return [{ type: 'tray', index: tray }];
          }
        }
      }
    }
    wait(s, 0.25);
    return [];
  };
}
