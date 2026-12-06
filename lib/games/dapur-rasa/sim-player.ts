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
 */
import { mulberry32Step } from './random';
import { cookedComponents, dishOf, isBase } from './engine';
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

export function createSimPlayer(seed: number, model: PlayerModel = TYPICAL_PLAYER) {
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
    if (s.plate.length === 0) believed = [];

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
