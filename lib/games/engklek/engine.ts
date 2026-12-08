/**
 * Engklek engine (Phase 41): pure, deterministic, seeded (the mulberry32 STATE lives in the game state, so a game can
 * be cloned and replayed); no Date, Math.random or DOM. `stepGame(state, inputs)` advances one fixed step (rules.ts
 * `STEP`, 1/120 s) and returns the events of that step; `simulate` is the headless runner (tuning, tests).
 *
 * A turn: (1) throw the gacuk into the target box (`throw` input: angle and power from the drag); it flies, lands and
 * slides on; resting fully inside the target box starts the trip, anything else is a Meleset. (2) The trip: each "1
 * KAKI" / "2 KAKI" press hops one row along the path (court.ts: the gacuk's single box or head is jumped over; a double
 * row holding the gacuk takes one foot), the player turns at the top, picks the gacuk up with "Ambil" at the row before
 * it on the way back and hops home: the target box is cleared and the next one becomes the target. On one foot the
 * wobble grows from the landing (rules.ts BALANCE); a press in the first `settle` seconds is too early (not executed,
 * more wobble); a wobble of 1 puts the foot down. A Meleset ends the turn (the target stays); `melesetLimit` (5 / 4 / 3,
 * Phase 43) end the game. After all nine boxes, the bonus "Sawah" throw, then the game ends. Phase 43: on Mudah the gacuk
 * is picked up by itself; a game created with `guided` starts in practice (Meleset not counted until the first clear).
 */
import { boxCenter, insideBox, locate, nextRow, pickupRow, rowNeed, rowOfBox, standPoint, topRow, INSIDE_MARGIN } from './court';
import { gaussian, mulberry32Step } from './random';
import {
  BALANCE,
  BEND_SECONDS,
  CLEAR_PAUSE,
  DIFFICULTY,
  FLIGHT_SECONDS,
  HOP_SECONDS,
  MELESET_PAUSE,
  SAWAH,
  SCORING,
  SKIP_HOP_SECONDS,
  SLIDE_SECONDS,
  STEP,
  SURFACES,
  THROW,
  THROW_ORIGIN,
  TURN_SECONDS,
  holdFor,
  melesetLimit,
  settleFor,
  surfaceOf,
} from './rules';
import type { Difficulty, Feet, Gacuk, GameEvent, GameState, Input, MelesetCause, ProvinceSlug, Surface, ThrowResult, Trip } from './types';

export interface NewGame {
  difficulty: Difficulty;
  province: ProvinceSlug;
  seed: number;
  assist?: boolean;
  /** Phase 43: the guided first turn (Meleset not counted until the first box is cleared). */
  guided?: boolean;
}

export function createGame(o: NewGame): GameState {
  return {
    difficulty: o.difficulty,
    province: o.province,
    surface: surfaceOf(o.province),
    assist: !!o.assist,
    rng: o.seed | 0,
    time: 0,
    phase: 'aim',
    wait: 0,
    next: 'aim',
    target: 1,
    cleared: 0,
    meleset: 0,
    tries: 0,
    missedTarget: false,
    streak: 0,
    bestStreak: 0,
    score: 0,
    gacuk: null,
    trip: null,
    lastCause: null,
    sawah: null,
    complete: false,
    over: false,
    practice: !!o.guided,
  };
}

export function cloneGame(s: Readonly<GameState>): GameState {
  return {
    ...s,
    gacuk: s.gacuk ? { ...s.gacuk, from: [...s.gacuk.from], land: [...s.gacuk.land], rest: [...s.gacuk.rest] } : null,
    trip: s.trip ? { ...s.trip, hop: s.trip.hop ? { ...s.trip.hop } : null } : null,
  };
}

function rand(s: GameState): number {
  const [v, next] = mulberry32Step(s.rng);
  s.rng = next;
  return v;
}

// ---- the throw -------------------------------------------------------------------------------------------------------

/** How far a throw of `power` flies (court units). */
export function flightDistance(power: number): number {
  const p = Math.min(1, Math.max(0, power));
  return THROW.flightMin + p * (THROW.flightMax - THROW.flightMin);
}

/** The power that makes the gacuk REST (flight + the mean slide on `surface`) at distance `d`. */
export function powerFor(d: number, surface: Surface): number {
  const flight = d / (1 + SURFACES[surface].slide);
  return Math.min(1, Math.max(0, (flight - THROW.flightMin) / (THROW.flightMax - THROW.flightMin)));
}

/** Direction (unit vector) of a throw angle: 0 = straight up the court, positive to the right. */
export function throwDir(angle: number): [number, number] {
  return [Math.sin(angle), Math.cos(angle)];
}

/** The angle and distance from the throwing spot to a court point. */
export function aimAt(x: number, y: number): { angle: number; distance: number } {
  const dx = x - THROW_ORIGIN[0];
  const dy = y - THROW_ORIGIN[1];
  return { angle: Math.atan2(dx, dy), distance: Math.hypot(dx, dy) };
}

/** Where a throw lands without any randomness (the aim guide shows the way towards it). */
export function predictLanding(angle: number, power: number): [number, number] {
  const [dx, dy] = throwDir(angle);
  const f = flightDistance(power);
  return [THROW_ORIGIN[0] + dx * f, THROW_ORIGIN[1] + dy * f];
}

function judge(x: number, y: number, target: number): { result: ThrowResult; box: number | null } {
  const at = locate(x, y);
  if (!at) return { result: 'out', box: null };
  if (at.clearance < INSIDE_MARGIN) return { result: 'line', box: null };
  return { result: at.box === target ? 'ok' : 'box', box: at.box };
}

/** 0 … 1: how close to the box's centre (1 = dead centre, 0 = touching the margin). */
export function accuracyOf(x: number, y: number, box: number): number {
  const [cx, cy] = boxCenter(box);
  const reach = box === 9 ? 0.55 : 0.5 - INSIDE_MARGIN;
  return Math.max(0, Math.min(1, 1 - Math.hypot(x - cx, y - cy) / (reach + 0.12)));
}

function startThrow(s: GameState, angle: number, power: number, sawah: boolean, events: GameEvent[]): void {
  const [dx, dy] = throwDir(angle);
  const flight = flightDistance(power);
  const surf = SURFACES[s.surface];
  const slide = flight * surf.slide * (1 + surf.slideVar * (2 * rand(s) - 1));
  const scatter = sawah ? SAWAH.scatter : DIFFICULTY[s.difficulty].scatter;
  const g1 = gaussian(() => rand(s));
  const g2 = gaussian(() => rand(s));
  const land: [number, number] = [THROW_ORIGIN[0] + dx * flight + g1 * scatter * 0.6, THROW_ORIGIN[1] + dy * flight + g2 * scatter * 0.6];
  const rest: [number, number] = [land[0] + dx * slide + g1 * scatter * 0.4, land[1] + dy * slide + g2 * scatter * 0.4];
  s.gacuk = { from: [THROW_ORIGIN[0], THROW_ORIGIN[1]], land, rest, t: 0, result: null, box: null, sawah };
  s.tries += sawah ? 0 : 1;
  s.phase = sawah ? 'sawahFlight' : 'flight';
  events.push({ type: 'throw', sawah, angle, power });
}

function endFlight(s: GameState, events: GameEvent[]): void {
  const g = s.gacuk!;
  const [x, y] = g.rest;
  if (g.sawah) {
    const at = locate(x, y);
    const box = at && at.clearance >= INSIDE_MARGIN ? at.box : null;
    g.result = box ? 'ok' : at ? 'line' : 'out';
    g.box = box;
    const points = box ? SAWAH.base + SAWAH.perBox * box : 0;
    s.sawah = box;
    s.score += points;
    events.push({ type: 'gacukRest', result: g.result, box, target: 0, accuracy: 0, points, sawah: true });
    events.push({ type: 'sawah', box, points });
    s.complete = true;
    finish(s, events);
    return;
  }
  const j = judge(x, y, s.target);
  g.result = j.result;
  g.box = j.box;
  if (j.result === 'ok') {
    const accuracy = accuracyOf(x, y, s.target);
    const points = SCORING.throwBase + Math.round(SCORING.throwAccuracy * accuracy);
    s.score += points;
    events.push({ type: 'gacukRest', result: 'ok', box: j.box, target: s.target, accuracy, points, sawah: false });
    s.trip = newTrip(s.target);
    s.phase = 'trip';
  } else {
    events.push({ type: 'gacukRest', result: j.result, box: j.box, target: s.target, accuracy: 0, points: 0, sawah: false });
    meleset(s, 'throw', events);
  }
}

// ---- the trip --------------------------------------------------------------------------------------------------------

function newTrip(target: number): Trip {
  return {
    target,
    gacukRow: rowOfBox(target),
    pos: 0,
    dir: 1,
    holding: false,
    feet: 2,
    hop: null,
    turning: 0,
    bending: 0,
    stance: 0,
    penalty: 0,
    early: false,
    restFor: 0,
    rested: false,
    hops: 0,
    cleanHops: 0,
    hopPoints: 0,
  };
}

/** The wobble right now (0 … 1+): on one foot it grows with the stance; on two feet only the penalty is left. */
export function wobbleOf(s: Readonly<GameState>): number {
  const t = s.trip;
  if (!t || t.hop) return 0;
  if (t.feet === 2) return t.penalty;
  const window = settleFor(s.difficulty, s.assist) + holdFor(s.difficulty, t.target, s.assist);
  const k = t.stance / window;
  return t.penalty + k * k;
}

/** True when "Ambil" is what the player must do now. */
export function ambilNeeded(t: Readonly<Trip>): boolean {
  return !t.holding && t.dir < 0 && !t.hop && t.turning <= 0 && t.bending <= 0 && t.pos === pickupRow(t.target);
}

/** What the next action must be: the feet for the next row, "ambil", or null (turning, hopping, bending, home). */
export function nextNeed(t: Readonly<Trip>): Feet | 'ambil' | null {
  if (t.hop || t.turning > 0 || t.bending > 0) return null;
  if (ambilNeeded(t)) return 'ambil';
  const to = nextRow(t.pos, t.dir, t.target, t.holding);
  return to === null ? null : rowNeed(to, t.target, t.holding).feet;
}

function meleset(s: GameState, cause: MelesetCause, events: GameEvent[]): void {
  s.lastCause = cause;
  if (s.trip) s.trip.hop = null;
  if (s.practice) {
    // the guided first turn: shown, not counted; the same target again
    events.push({ type: 'meleset', cause, count: s.meleset, practice: true });
    s.phase = 'pause';
    s.wait = MELESET_PAUSE;
    s.next = 'aim';
    return;
  }
  s.meleset += 1;
  s.missedTarget = true;
  s.streak = 0;
  events.push({ type: 'meleset', cause, count: s.meleset, practice: false });
  if (s.meleset >= melesetLimit(s.difficulty)) {
    // the fall / the miss stays on screen a moment before the end
    s.phase = 'pause';
    s.wait = MELESET_PAUSE;
    s.next = 'over';
    return;
  }
  s.phase = 'pause';
  s.wait = MELESET_PAUSE;
  s.next = 'aim';
}

function finish(s: GameState, events: GameEvent[]): void {
  s.phase = 'over';
  s.over = true;
  events.push({ type: 'over', complete: s.complete });
}

function tryHop(s: GameState, t: Trip, feet: Feet, events: GameEvent[]): void {
  // a press while still settling after the landing: too early (not executed, more wobble)
  if (t.feet === 1 && t.stance < settleFor(s.difficulty, s.assist)) {
    t.penalty += BALANCE.EARLY_PENALTY;
    t.early = true;
    events.push({ type: 'early', wobble: wobbleOf(s) });
    if (wobbleOf(s) >= 1) meleset(s, 'balance', events);
    return;
  }
  if (ambilNeeded(t)) {
    // a hop where "Ambil" was needed: onto the gacuk's box (stepping on it) or away from it (forgot it)
    const below = t.pos - 1;
    meleset(s, below === t.gacukRow ? 'gacuk' : 'wrong', events);
    return;
  }
  const to = nextRow(t.pos, t.dir, t.target, t.holding);
  if (to === null) return;
  const need = rowNeed(to, t.target, t.holding);
  const onGacuk = !t.holding && to === t.gacukRow;
  if (onGacuk && (need.blocked || feet === 2)) {
    // landing in the gacuk's box: a blocked row (down before the pickup), or both feet on a double row with the gacuk
    meleset(s, 'gacuk', events);
    return;
  }
  if (feet !== need.feet) {
    meleset(s, 'wrong', events);
    return;
  }
  const clean = !t.early && (t.feet === 2 || wobbleOf(s) < BALANCE.CLEAN_WOBBLE);
  const skip = Math.abs(to - t.pos) > 1;
  t.hop = { from: t.pos, to, t: 0, dur: skip ? SKIP_HOP_SECONDS : HOP_SECONDS, feet, skip, clean };
  t.hops += 1;
  if (clean) {
    t.cleanHops += 1;
    t.hopPoints += SCORING.cleanHop;
    s.score += SCORING.cleanHop;
  }
  events.push({ type: 'hop', from: t.pos, to, feet, skip });
}

function land(s: GameState, t: Trip, events: GameEvent[]): void {
  const hop = t.hop!;
  const done = { clean: hop.clean, points: hop.clean ? SCORING.cleanHop : 0 };
  t.pos = hop.to;
  t.feet = hop.feet;
  t.hop = null;
  t.stance = 0;
  t.early = false;
  t.restFor = 0;
  if (t.feet === 1) t.penalty = 0;
  if (t.pos === 0) {
    // home with the gacuk: the box is cleared
    events.push({ type: 'land', row: 0, feet: 2, ...done, next: null });
    clear(s, t, events);
    return;
  }
  if (t.dir > 0 && t.pos === topRow(t.target)) {
    t.dir = -1;
    t.turning = TURN_SECONDS;
    events.push({ type: 'land', row: t.pos, feet: t.feet, ...done, next: null });
    events.push({ type: 'turn' });
    return;
  }
  events.push({ type: 'land', row: t.pos, feet: t.feet, ...done, next: nextNeed(t) });
}

function clear(s: GameState, t: Trip, events: GameEvent[]): void {
  const box = t.target;
  const points = {
    box: SCORING.perBox * box,
    hops: t.hopPoints,
    firstTry: s.missedTarget ? 0 : SCORING.firstTry,
    noRest: t.rested ? 0 : SCORING.noRest,
  };
  s.score += points.box + points.firstTry + points.noRest;
  s.cleared += 1;
  s.streak += 1;
  s.bestStreak = Math.max(s.bestStreak, s.streak);
  events.push({ type: 'clear', box, points, total: points.box + points.hops + points.firstTry + points.noRest });
  if (s.practice) {
    s.practice = false;
    events.push({ type: 'practiceDone' });
  }
  s.target = box + 1;
  s.tries = 0;
  s.missedTarget = false;
  s.phase = 'pause';
  s.wait = CLEAR_PAUSE;
  s.next = s.target > 9 ? 'sawahAim' : 'aim';
}

function startBend(s: GameState, t: Trip, auto: boolean, events: GameEvent[]): void {
  t.bending = BEND_SECONDS;
  // picked up by itself (Mudah): no extra wobble
  if (t.feet === 1 && !auto) t.penalty += BALANCE.AMBIL_WOBBLE;
  events.push({ type: 'ambil', auto });
  if (wobbleOf(s) >= 1) meleset(s, 'balance', events);
}

function stepTrip(s: GameState, inputs: readonly Input[], events: GameEvent[]): void {
  const t = s.trip!;
  // Phase 43: on Mudah the gacuk is picked up as soon as the player stands at the row before it
  if (DIFFICULTY[s.difficulty].autoAmbil && ambilNeeded(t)) startBend(s, t, true, events);
  // inputs first (they apply at this step)
  for (const input of inputs) {
    if (s.phase !== 'trip') break;
    if (t.hop || t.turning > 0 || t.bending > 0) continue;
    if (input.type === 'ambil') {
      if (!ambilNeeded(t)) continue;
      startBend(s, t, false, events);
    } else if (input.type === 'feet') {
      tryHop(s, t, input.feet, events);
    }
  }
  if (s.phase !== 'trip') return;
  if (t.hop) {
    t.hop.t += STEP;
    if (t.hop.t >= t.hop.dur - 1e-9) land(s, t, events);
    return;
  }
  if (t.turning > 0) {
    t.turning = Math.max(0, t.turning - STEP);
    if (t.turning === 0) {
      t.stance = 0;
      events.push({ type: 'ready', next: nextNeed(t) });
    }
    return;
  }
  if (t.bending > 0) {
    t.bending = Math.max(0, t.bending - STEP);
    if (t.bending === 0) {
      t.holding = true;
      t.stance = 0;
      events.push({ type: 'picked' });
      events.push({ type: 'ready', next: nextNeed(t) });
    }
    return;
  }
  t.stance += STEP;
  if (t.feet === 1) {
    if (wobbleOf(s) >= 1) meleset(s, 'balance', events);
  } else {
    t.penalty = Math.max(0, t.penalty - BALANCE.DRAIN * STEP);
    if (t.pos > 0) {
      t.restFor += STEP;
      if (t.restFor > BALANCE.REST_LIMIT) t.rested = true;
    }
  }
}

// ---- the step --------------------------------------------------------------------------------------------------------

/** One fixed step. Mutates `s`; returns the events of this step. */
export function stepGame(s: GameState, inputs: readonly Input[] = []): GameEvent[] {
  const events: GameEvent[] = [];
  if (s.over) return events;
  switch (s.phase) {
    case 'aim':
    case 'sawahAim': {
      const th = inputs.find((i) => i.type === 'throw');
      if (th && th.type === 'throw') startThrow(s, th.angle, th.power, s.phase === 'sawahAim', events);
      break;
    }
    case 'flight':
    case 'sawahFlight': {
      const g = s.gacuk!;
      const before = g.t;
      g.t += STEP;
      if (before < FLIGHT_SECONDS && g.t >= FLIGHT_SECONDS) events.push({ type: 'gacukLand', x: g.land[0], y: g.land[1] });
      if (g.t >= FLIGHT_SECONDS + SLIDE_SECONDS - 1e-9) endFlight(s, events);
      break;
    }
    case 'trip':
      stepTrip(s, inputs, events);
      break;
    case 'pause': {
      s.wait -= STEP;
      if (s.wait <= 1e-9) {
        s.wait = 0;
        s.trip = null;
        if (s.next === 'over') finish(s, events);
        else {
          s.phase = s.next;
          s.gacuk = null;
          if (s.phase === 'sawahAim') events.push({ type: 'sawahStart' });
          else events.push({ type: 'target', box: s.target });
        }
      }
      break;
    }
    default:
      break;
  }
  s.time += STEP;
  return events;
}

/** The player's position right now (court units) and how high in the air (0 … 1 of the hop's arc). */
export function playerPoint(s: Readonly<GameState>): { x: number; y: number; air: number } {
  const t = s.trip;
  if (!t) return { x: 0, y: -0.5, air: 0 };
  if (!t.hop) {
    const [x, y] = standPoint(t.pos, t.target, t.holding);
    return { x, y, air: 0 };
  }
  const [x0, y0] = standPoint(t.hop.from, t.target, t.holding);
  const [x1, y1] = standPoint(t.hop.to, t.target, t.holding);
  const u = Math.min(1, t.hop.t / t.hop.dur);
  return { x: x0 + (x1 - x0) * u, y: y0 + (y1 - y0) * u, air: Math.sin(Math.PI * u) };
}

/** The gacuk's position during the flight / slide (court units) and its height (0 … 1). */
export function gacukPoint(g: Readonly<Gacuk>): { x: number; y: number; air: number } {
  if (g.t < FLIGHT_SECONDS) {
    const u = g.t / FLIGHT_SECONDS;
    return { x: g.from[0] + (g.land[0] - g.from[0]) * u, y: g.from[1] + (g.land[1] - g.from[1]) * u, air: Math.sin(Math.PI * u) };
  }
  // the slide decelerates evenly (friction): distance ∝ 1 − (1 − u)²
  const u = Math.min(1, (g.t - FLIGHT_SECONDS) / SLIDE_SECONDS);
  const k = 1 - (1 - u) * (1 - u);
  return { x: g.land[0] + (g.rest[0] - g.land[0]) * k, y: g.land[1] + (g.rest[1] - g.land[1]) * k, air: 0 };
}

/** A controller for the headless runner: inputs for the next step. */
export type Controller = (s: Readonly<GameState>) => Input[];

/** Runs until the game ends or `maxSeconds` (default 1200) of game time. */
export function simulate(s: GameState, controller: Controller, maxSeconds = 1200, onEvent?: (e: GameEvent, s: Readonly<GameState>) => void): GameState {
  while (!s.over && s.time < maxSeconds) {
    for (const e of stepGame(s, controller(s))) onEvent?.(e, s);
  }
  return s;
}

export { insideBox };
