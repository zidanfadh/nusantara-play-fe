/**
 * The Dapur Rasa engine (Phase 39): customers, patience, recipes, plate validation, cooking timers, scoring, combo,
 * lives, pacing and game over. Pure and deterministic: a fixed step of 1/60 s (`STEP`), the seeded generator's state
 * kept in the game state, no DOM, no Date, no Math.random. `stepGame(state, inputs)` is THE step (it mutates the
 * state and returns what happened); `simulate` runs a whole round headless (tests, tuning).
 *
 * Inputs are processed at the start of the step they arrive in, then time advances by one step: stations cook and
 * burn, patience runs down, leaving customers clear their seat, new customers sit down, Jam Sibuk starts, the round
 * ends at 0:00 (or at once when the last life is lost).
 */
import { mulberry32Step } from './random';
import {
  COMPLEXITY_WEIGHTS,
  CUSTOMERS,
  DIFFICULTY,
  JAM_SIBUK_SECONDS,
  LIVES,
  PLATE_MAX,
  ROUND_SECONDS,
  SCORING,
  SEATS,
  STEP,
  multiplierFor,
} from './rules';
import { MENUS, PROVINCES } from './texts';
import type { CookMethod, Customer, Difficulty, DishDef, GameEvent, GameState, Input, MenuDef, Mood, ProvinceSlug, ServeScore } from './types';

export interface NewGame {
  province: ProvinceSlug;
  difficulty: Difficulty;
  seed: number;
}

export function createGame({ province, difficulty, seed }: NewGame): GameState {
  const menu = MENUS[province];
  return {
    province,
    difficulty,
    steps: 0,
    time: 0,
    rng: seed | 0,
    lives: LIVES,
    score: 0,
    combo: 0,
    bestCombo: 0,
    served: [],
    wrong: 0,
    missed: 0,
    clean: 0,
    plates: Array.from({ length: DIFFICULTY[difficulty].plates }, () => []),
    active: 0,
    stations: stationMethods(menu, difficulty).map((method) => ({ method, phase: 'idle', item: null, t: 0 })),
    seats: Array.from({ length: SEATS }, () => null),
    seatFreeAt: Array.from({ length: SEATS }, () => 0),
    lastDish: null,
    nextArrival: DIFFICULTY[difficulty].firstArrival,
    nextId: 1,
    jamSibuk: false,
    over: null,
  };
}

export function cloneGame(s: GameState): GameState {
  return {
    ...s,
    served: [...s.served],
    plates: s.plates.map((p) => [...p]),
    stations: s.stations.map((st) => ({ ...st })),
    seats: s.seats.map((c) => (c ? { ...c } : null)),
    seatFreeAt: [...s.seatFreeAt],
  };
}

// ---- menu helpers ---------------------------------------------------------------------------------------------------

/** The stoves of a round: the menu's two, plus its `extraStation` when the difficulty has three (Sulit, Phase 43). */
export function stationMethods(menu: MenuDef, difficulty: Difficulty): CookMethod[] {
  return DIFFICULTY[difficulty].stoves === 3 ? [...menu.stations, menu.extraStation] : [...menu.stations];
}

/** The plate trays and stoves fill (Phase 43: Sulit has two plates). */
export function activePlate(s: Pick<GameState, 'plates' | 'active'>): string[] {
  return s.plates[s.active];
}

/** A plate index of an input, or the active plate when it names none (or one that does not exist). */
function plateIndex(s: GameState, i: number | undefined): number {
  return i !== undefined && i >= 0 && i < s.plates.length ? i : s.active;
}

export function menuOf(s: Pick<GameState, 'province'>): MenuDef {
  return MENUS[s.province];
}

export function dishOf(menu: MenuDef, id: string): DishDef {
  const d = menu.dishes.find((x) => x.id === id);
  if (!d) throw new Error(`unknown dish ${id}`);
  return d;
}

/** Components that come from a cooking tray (they need a station). */
export function cookedComponents(menu: MenuDef): Set<string> {
  return new Set(menu.trays.filter((t) => t.cook).map((t) => t.component));
}

export function isBase(menu: MenuDef, component: string): boolean {
  return menu.components.find((c) => c.id === component)?.role === 'base';
}

export function cookedCount(menu: MenuDef, dish: DishDef): number {
  const cooked = cookedComponents(menu);
  return dish.components.filter((c) => cooked.has(c)).length;
}

/** Complexity tier 0..4 = components + cooked components − 2. */
export function complexity(menu: MenuDef, dish: DishDef): number {
  return Math.max(0, Math.min(4, dish.components.length + cookedCount(menu, dish) - 2));
}

/** True when the plate holds exactly the dish's components (a multiset; order is free, the base rule is checked on add). */
export function plateMatches(plate: readonly string[], dish: DishDef): boolean {
  if (plate.length !== dish.components.length) return false;
  const a = [...plate].sort();
  const b = [...dish.components].sort();
  return a.every((c, i) => c === b[i]);
}

// ---- pacing ---------------------------------------------------------------------------------------------------------

/** 0 at the start, 1 at the end of the round. */
function progress(time: number): number {
  return Math.min(1, Math.max(0, time / ROUND_SECONDS));
}

export function isJamSibuk(time: number): boolean {
  return time >= ROUND_SECONDS - JAM_SIBUK_SECONDS;
}

/** Seconds until the next arrival at `time` (before jitter). */
export function arrivalGap(difficulty: Difficulty, time: number): number {
  const d = DIFFICULTY[difficulty];
  const ramp = Math.min(1, time / (ROUND_SECONDS - JAM_SIBUK_SECONDS));
  const gap = d.arrivalStart + (d.arrivalEnd - d.arrivalStart) * ramp;
  return isJamSibuk(time) ? gap * d.jamSibukArrival : gap;
}

export function seatsInUse(difficulty: Difficulty, time: number): number {
  return time >= DIFFICULTY[difficulty].threeSeatsFrom ? SEATS : Math.min(2, SEATS);
}

export function patienceFor(difficulty: Difficulty, menu: MenuDef, dish: DishDef, time: number): number {
  const d = DIFFICULTY[difficulty];
  const items = dish.components.length - 2 + cookedCount(menu, dish);
  const factor = 1 + (d.patienceEnd - 1) * progress(time);
  return (d.patienceBase + d.patiencePerItem * items) * factor;
}

/** The face a customer shows (the UI's expression; never the only cue: the patience bar and texts too). */
export function moodOf(c: Customer): Mood {
  if (c.state === 'leaving') return c.outcome === 'served' ? 'happy' : 'tired';
  if (c.reaction > 0) return 'surprised';
  return c.left / c.patience < 0.35 ? 'tired' : 'neutral';
}

// ---- random ---------------------------------------------------------------------------------------------------------

function rand(s: GameState): number {
  const [v, next] = mulberry32Step(s.rng);
  s.rng = next;
  return v;
}

function pickWeighted<T>(s: GameState, items: readonly T[], weights: readonly number[]): T {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rand(s) * total;
  for (let i = 0; i < items.length; i += 1) {
    r -= weights[i];
    if (r < 0) return items[i];
  }
  return items[items.length - 1];
}

// ---- customers ------------------------------------------------------------------------------------------------------

function chooseDish(s: GameState, menu: MenuDef): DishDef {
  const p = progress(s.time);
  const waiting = new Set(s.seats.filter((c) => c && c.state === 'waiting').map((c) => c!.dish));
  const weights = menu.dishes.map((d) => {
    const tier = complexity(menu, d);
    let w = COMPLEXITY_WEIGHTS.start[tier] + (COMPLEXITY_WEIGHTS.end[tier] - COMPLEXITY_WEIGHTS.start[tier]) * p;
    if (d.id === s.lastDish) w *= 0.5;
    if (waiting.has(d.id)) w *= 0.6;
    return w;
  });
  return pickWeighted(s, menu.dishes, weights);
}

function spawnCustomer(s: GameState, menu: MenuDef, seat: number): Customer {
  const dish = chooseDish(s, menu);
  const guest = rand(s) < CUSTOMERS.guestShare;
  const others = PROVINCES.filter((p) => p !== s.province);
  const costume = guest ? others[Math.floor(rand(s) * others.length) % others.length] : s.province;
  const gender = rand(s) < 0.5 ? 'laki-laki' : 'perempuan';
  const skinTone = (1 + (Math.floor(rand(s) * 5) % 5)) as Customer['skinTone'];
  const specialRoll = rand(s);
  const anySpecial = s.seats.some((c) => c && c.special && c.state === 'waiting');
  const special = !anySpecial && specialRoll < SCORING.specialChance;
  const patience = patienceFor(s.difficulty, menu, dish, s.time);
  const c: Customer = {
    id: s.nextId,
    dish: dish.id,
    patience,
    left: patience,
    special,
    costume,
    gender,
    skinTone,
    age: 0,
    state: 'waiting',
    outcome: null,
    reaction: 0,
    leaveAge: 0,
  };
  s.nextId += 1;
  s.lastDish = dish.id;
  s.seats[seat] = c;
  return c;
}

// ---- inputs ---------------------------------------------------------------------------------------------------------

function addToPlate(s: GameState, menu: MenuDef, component: string, from: 'tray' | 'station', index: number, out: GameEvent[]): boolean {
  const plate = activePlate(s);
  if (plate.length >= PLATE_MAX) {
    out.push({ type: 'refused', reason: 'full', index });
    return false;
  }
  if (plate.length > 0 && isBase(menu, component)) {
    out.push({ type: 'refused', reason: 'baseFirst', index });
    return false;
  }
  plate.push(component);
  out.push({ type: 'add', component, from, index, plate: s.active });
  return true;
}

function serve(s: GameState, menu: MenuDef, seat: number, pi: number, out: GameEvent[]): void {
  const c = s.seats[seat];
  if (!c || c.state !== 'waiting') return;
  const plate = s.plates[pi];
  if (plate.length === 0) {
    out.push({ type: 'refused', reason: 'empty', index: seat });
    return;
  }
  const dish = dishOf(menu, c.dish);
  if (plateMatches(plate, dish)) {
    const cooked = cookedCount(menu, dish);
    const base = SCORING.perComponent * dish.components.length + SCORING.perCooked * cooked;
    const share = Math.max(0, c.left / c.patience);
    const bonus = Math.round(SCORING.speedBonus * share);
    const fast = share >= SCORING.fastShare;
    s.combo = fast ? s.combo + 1 : 0;
    const multiplier = fast ? multiplierFor(s.combo) : 1;
    const tip = c.special ? SCORING.specialTip : 0;
    const total = Math.round((base + bonus) * multiplier) + tip;
    const score: ServeScore = { base, bonus, multiplier, tip, total };
    s.score += total;
    s.served.push(dish.id);
    s.bestCombo = Math.max(s.bestCombo, s.combo);
    c.state = 'leaving';
    c.outcome = 'served';
    c.leaveAge = 0;
    s.plates[pi] = [];
    out.push({ type: 'serveOk', seat, dish: dish.id, score, combo: s.combo, special: c.special, plate: pi });
    s.clean += 1;
    const back = DIFFICULTY[s.difficulty].lifeBack;
    if (back !== null && s.clean >= back && s.lives < LIVES) {
      s.lives += 1;
      s.clean = 0;
      out.push({ type: 'lifeBack', lives: s.lives });
    }
    return;
  }
  s.lives -= 1;
  s.wrong += 1;
  s.clean = 0;
  s.combo = 0;
  s.plates[pi] = [];
  c.reaction = CUSTOMERS.surprisedSeconds;
  out.push({ type: 'serveWrong', seat, dish: dish.id, lives: s.lives, plate: pi });
  if (s.lives <= 0) {
    s.lives = 0;
    s.over = 'lives';
    out.push({ type: 'over', reason: 'lives' });
  }
}

function applyInput(s: GameState, menu: MenuDef, input: Input, out: GameEvent[]): void {
  switch (input.type) {
    case 'tray': {
      const tray = menu.trays[input.index];
      if (!tray) return;
      if (tray.cook) {
        const j = s.stations.findIndex((st) => st.method === tray.cook && st.phase === 'idle');
        if (j < 0) {
          out.push({ type: 'refused', reason: 'stationBusy', index: input.index });
          return;
        }
        const st = s.stations[j];
        st.phase = 'cooking';
        st.item = tray.component;
        st.t = 0;
        out.push({ type: 'cookStart', station: j, component: tray.component });
        return;
      }
      addToPlate(s, menu, tray.component, 'tray', input.index, out);
      return;
    }
    case 'station': {
      const st = s.stations[input.index];
      if (!st || !st.item) return;
      if (st.phase === 'cooking') {
        out.push({ type: 'refused', reason: 'notReady', index: input.index });
      } else if (st.phase === 'ready') {
        if (addToPlate(s, menu, st.item, 'station', input.index, out)) {
          st.phase = 'idle';
          st.item = null;
          st.t = 0;
        }
      } else if (st.phase === 'burnt') {
        out.push({ type: 'binned', station: input.index, component: st.item });
        st.phase = 'idle';
        st.item = null;
        st.t = 0;
      }
      return;
    }
    case 'serve':
      serve(s, menu, input.seat, plateIndex(s, input.plate), out);
      return;
    case 'trash': {
      const pi = plateIndex(s, input.plate);
      if (s.plates[pi].length > 0) {
        out.push({ type: 'trash', count: s.plates[pi].length, plate: pi });
        s.plates[pi] = [];
      }
      return;
    }
    case 'plate':
      if (input.index >= 0 && input.index < s.plates.length && input.index !== s.active) {
        s.active = input.index;
        out.push({ type: 'plate', plate: input.index });
      }
      return;
  }
}

// ---- the step -------------------------------------------------------------------------------------------------------

/** One fixed step: the inputs, then STEP seconds of time. Returns the events (empty when the round is over). */
export function stepGame(s: GameState, inputs: readonly Input[] = []): GameEvent[] {
  const out: GameEvent[] = [];
  if (s.over) return out;
  const menu = MENUS[s.province];
  const d = DIFFICULTY[s.difficulty];
  for (const input of inputs) {
    applyInput(s, menu, input, out);
    if (s.over) return out;
  }

  for (let j = 0; j < s.stations.length; j += 1) {
    const st = s.stations[j];
    if (st.phase === 'idle' || !st.item) continue;
    st.t += STEP;
    if (st.phase === 'cooking' && st.t >= d.cookSeconds - 1e-9) {
      st.phase = 'ready';
      st.t = 0;
      out.push({ type: 'cooked', station: j, component: st.item });
    } else if (st.phase === 'ready' && st.t >= d.readyWindow - 1e-9) {
      st.phase = 'burnt';
      st.t = 0;
      out.push({ type: 'burnt', station: j, component: st.item });
    }
  }

  for (let k = 0; k < s.seats.length; k += 1) {
    const c = s.seats[k];
    if (!c) continue;
    c.age += STEP;
    if (c.state === 'waiting') {
      c.left -= STEP;
      c.reaction = Math.max(0, c.reaction - STEP);
      if (c.left <= 0) {
        c.left = 0;
        c.state = 'leaving';
        c.outcome = 'timeout';
        c.leaveAge = 0;
        c.reaction = 0;
        s.missed += 1;
        s.combo = 0;
        out.push({ type: 'leave', seat: k, dish: c.dish });
      }
    } else {
      c.leaveAge += STEP;
      if (c.leaveAge >= CUSTOMERS.leaveSeconds - 1e-9) {
        s.seats[k] = null;
        s.seatFreeAt[k] = s.time + STEP + CUSTOMERS.seatCooldown;
        out.push({ type: 'vacated', seat: k });
      }
    }
  }

  s.steps += 1;
  s.time = s.steps * STEP;

  if (!s.jamSibuk && isJamSibuk(s.time)) {
    s.jamSibuk = true;
    out.push({ type: 'jamSibuk' });
  }

  if (s.time < ROUND_SECONDS - 1e-9 && s.time >= s.nextArrival - 1e-9) {
    const inUse = seatsInUse(s.difficulty, s.time);
    let seat = -1;
    for (let k = 0; k < inUse; k += 1) {
      if (!s.seats[k] && s.time >= s.seatFreeAt[k] - 1e-9) {
        seat = k;
        break;
      }
    }
    if (seat >= 0) {
      const c = spawnCustomer(s, menu, seat);
      out.push({ type: 'arrive', seat, customer: { ...c } });
      const jitter = 0.85 + rand(s) * 0.3;
      s.nextArrival = s.time + arrivalGap(s.difficulty, s.time) * jitter;
    }
  }

  if (s.time >= ROUND_SECONDS - 1e-9) {
    s.over = 'time';
    out.push({ type: 'over', reason: 'time' });
  }
  return out;
}

/** Seconds left on the clock. */
export function timeLeft(s: Pick<GameState, 'time'>): number {
  return Math.max(0, ROUND_SECONDS - s.time);
}

export type Controller = (s: Readonly<GameState>) => readonly Input[];

export interface SimResult {
  state: GameState;
  events: { t: number; event: GameEvent }[];
}

/** Runs the round to its end (or `maxSteps`) with a controller choosing the inputs each step. Headless. */
export function simulate(s: GameState, controller: Controller, maxSteps = Math.ceil(ROUND_SECONDS / STEP) + 10, keepEvents = false): SimResult {
  const events: { t: number; event: GameEvent }[] = [];
  for (let i = 0; i < maxSteps && !s.over; i += 1) {
    const t = s.time;
    const evs = stepGame(s, controller(s));
    if (keepEvents) for (const event of evs) events.push({ t, event });
  }
  return { state: s, events };
}
