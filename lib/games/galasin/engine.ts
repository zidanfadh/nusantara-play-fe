/**
 * Galasin engine (Phase 40): pure, deterministic, seeded (the mulberry32 STATE lives in the game state, so a game can
 * be cloned and replayed); no Date, Math.random or DOM. `stepGame(state, inputs)` advances one fixed step (rules.ts
 * `STEP`, 1/120 s) and returns the events of that step; `simulate` is the headless runner (tuning, tests).
 *
 * One input = one hop to the next zone (`HOP_SECONDS`, smoothstep). An input during a hop is buffered ONCE (more are
 * dropped) and starts the next hop as soon as the player lands. Reaching the zone beyond the last line turns the player
 * round ("Balik!"); coming back to the home zone completes a lap ("Pulang!"): bonus points, the guards speed up one
 * step and the lines get the next lap's patterns. A touch by a guard (inner hitboxes, every step: hopping or standing)
 * ends the run ("mati").
 */
import { DANGER, createGuard, planPass, stepGuard, type Rand } from './guards';
import { mulberry32Step } from './random';
import {
  ASSIST_SPEED,
  BODY,
  DIFFICULTY,
  HITBOX,
  HOP_SECONDS,
  LINES,
  MAX_LEVEL,
  NEAR_MISS,
  PAIR,
  SCORING,
  SEMANGAT,
  STEP,
  ZONE_DEPTH,
  eligiblePatterns,
  speedFor,
} from './rules';
import type { Difficulty, GameEvent, GameState, GuardState, Input, LineState, Pattern, ProvinceSlug } from './types';

export interface NewGame {
  difficulty: Difficulty;
  province: ProvinceSlug;
  seed: number;
  assist?: boolean;
}

/** y (court units) of a zone's middle: the home zone is 0, the zone beyond the last line `lines`. */
export function zoneY(zone: number): number {
  return zone * ZONE_DEPTH;
}

/** y of guard line k (1 … L): between zone k − 1 and zone k. */
export function lineY(line: number): number {
  return (line - 0.5) * ZONE_DEPTH;
}

/** Smoothstep easing of a hop (0 … 1). */
export function hopEase(t: number): number {
  const u = Math.min(1, Math.max(0, t / HOP_SECONDS));
  return u * u * (3 - 2 * u);
}

/** The player's y right now. */
export function playerY(s: Readonly<GameState>): number {
  if (!s.hop) return zoneY(s.zone);
  const e = hopEase(s.hop.t);
  return zoneY(s.hop.from) + (zoneY(s.hop.to) - zoneY(s.hop.from)) * e;
}

function randOf(s: GameState): Rand {
  return () => {
    const [v, next] = mulberry32Step(s.rng);
    s.rng = next;
    return v;
  };
}

function guardSpeed(s: GameState, line: LineState): number {
  return speedFor(s.difficulty, s.level) * line.factor * (line.pattern === 'pair' ? PAIR.speedFactor : 1) * (s.assist ? ASSIST_SPEED : 1);
}

/**
 * The lines of a lap: a speed factor each (lines are never in step) and a pattern. From the lap where a pattern is
 * eligible, `patternShare` of the lines get one of the eligible patterns; at most one pair line per lap.
 */
function planLines(s: GameState, rand: Rand): LineState[] {
  const r = DIFFICULTY[s.difficulty];
  const lap = s.laps + 1;
  const eligible = eligiblePatterns(s.difficulty, lap);
  let pairUsed = false;
  const out: LineState[] = [];
  for (let k = 1; k <= s.lines; k += 1) {
    const factor = 1 + r.lineSpread * (2 * rand() - 1);
    let pattern: Pattern = 'sweep';
    if (eligible.length && rand() < r.patternShare) {
      const options = eligible.filter((p) => p !== 'pair' || !pairUsed);
      if (options.length) pattern = options[Math.floor(rand() * options.length) % options.length];
      if (pattern === 'pair') pairUsed = true;
    }
    out.push({ index: k, pattern, factor });
  }
  return out;
}

/** Guards for the lines: the line's own guard keeps its place and way (no jumps between laps); pairs add a partner. */
function placeGuards(s: GameState, rand: Rand): GuardState[] {
  const out: GuardState[] = [];
  for (const line of s.lineStates) {
    const speed = guardSpeed(s, line);
    const old = s.guards.find((g) => g.id === line.index - 1);
    const fresh = createGuard({ id: line.index - 1, line: line.index, pattern: line.pattern, speed, half: line.pattern === 'pair' ? 0 : undefined }, rand);
    let g: GuardState;
    if (old) {
      g = { ...old, speed, min: fresh.min, max: fresh.max, pause: 0, pauseAt: null, stamp: 0 };
      g.x = Math.min(g.max, Math.max(g.min, g.x));
      if (g.x >= g.max) g.dir = -1;
      if (g.x <= g.min) g.dir = 1;
      planPass(g, line.pattern, s.difficulty, rand);
    } else {
      g = fresh;
      planPass(g, line.pattern, s.difficulty, rand);
    }
    out.push(g);
    if (line.pattern === 'pair') {
      const partner = createGuard({ id: s.lines + line.index - 1, line: line.index, pattern: 'pair', speed, half: 1 }, rand);
      planPass(partner, 'pair', s.difficulty, rand);
      out.push(partner);
    }
  }
  return out;
}

export function createGame(o: NewGame): GameState {
  const s: GameState = {
    difficulty: o.difficulty,
    province: o.province,
    assist: !!o.assist,
    lines: LINES[o.difficulty],
    rng: o.seed | 0,
    time: 0,
    zone: 0,
    dir: 1,
    hop: null,
    buffered: false,
    started: false,
    laps: 0,
    level: 0,
    linesCrossed: 0,
    nearMisses: 0,
    streak: 0,
    bestStreak: 0,
    score: 0,
    semangat: 1,
    lineStates: [],
    guards: [],
    seenPatterns: [],
    over: false,
    outAt: null,
    outBy: null,
  };
  const rand = randOf(s);
  s.lineStates = planLines(s, rand);
  s.guards = placeGuards(s, rand);
  for (const l of s.lineStates) if (l.pattern !== 'sweep' && !s.seenPatterns.includes(l.pattern)) s.seenPatterns.push(l.pattern);
  return s;
}

export function cloneGame(s: Readonly<GameState>): GameState {
  return {
    ...s,
    hop: s.hop ? { ...s.hop } : null,
    lineStates: s.lineStates.map((l) => ({ ...l })),
    guards: s.guards.map((g) => ({ ...g })),
    seenPatterns: [...s.seenPatterns],
  };
}

/** The line a hop from `zone` in direction `dir` crosses. */
export function lineCrossed(zone: number, dir: 1 | -1): number {
  return dir > 0 ? zone + 1 : zone;
}

/** The pattern of a guard's line. */
export function patternOf(s: Readonly<GameState>, g: Readonly<GuardState>): Pattern {
  return s.lineStates[g.line - 1]?.pattern ?? 'sweep';
}

/**
 * Clearance (court units) between the inner bodies of the player at `py` and guard `g`, or null when they do not
 * overlap in depth (the guard cannot touch). < 0 = touching.
 */
export function clearance(g: Readonly<GuardState>, py: number): number | null {
  const dy = Math.abs(py - lineY(g.line));
  if (dy >= HITBOX * (BODY.player.halfD + BODY.guard.halfD)) return null;
  return Math.abs(g.x) - DANGER;
}

function startHop(s: GameState, buffered: boolean, events: GameEvent[]): void {
  const to = s.zone + s.dir;
  s.hop = { from: s.zone, to, t: 0, closest: Number.POSITIVE_INFINITY };
  s.started = true;
  s.semangat = Math.min(1, s.semangat + SEMANGAT.perHop);
  events.push({ type: 'hop', from: s.zone, to, buffered });
}

function land(s: GameState, rand: Rand, events: GameEvent[]): void {
  const hop = s.hop!;
  const line = lineCrossed(hop.from, s.dir);
  s.zone = hop.to;
  s.hop = null;
  events.push({ type: 'land', zone: s.zone });
  // The line is crossed.
  const bonus = Math.floor(SCORING.semangat * s.semangat);
  s.linesCrossed += 1;
  s.score += SCORING.line + bonus;
  events.push({ type: 'cross', line, points: SCORING.line, bonus });
  if (hop.closest >= 0 && hop.closest < NEAR_MISS) {
    s.nearMisses += 1;
    s.streak += 1;
    s.bestStreak = Math.max(s.bestStreak, s.streak);
    s.score += SCORING.nearMiss;
    events.push({ type: 'nearMiss', line, points: SCORING.nearMiss, streak: s.streak });
  } else {
    s.streak = 0;
  }
  if (s.dir > 0 && s.zone === s.lines) {
    s.dir = -1;
    events.push({ type: 'turn' });
  } else if (s.dir < 0 && s.zone === 0) {
    s.laps += 1;
    const points = SCORING.lap * s.laps;
    s.score += points;
    s.dir = 1;
    events.push({ type: 'lap', laps: s.laps, points });
    const before = speedFor(s.difficulty, s.level);
    s.level = Math.min(MAX_LEVEL, s.level + 1);
    if (speedFor(s.difficulty, s.level) > before + 1e-9) events.push({ type: 'speedUp', level: s.level });
    s.lineStates = planLines(s, rand);
    s.guards = placeGuards(s, rand);
    for (const l of s.lineStates) {
      if (l.pattern !== 'sweep' && !s.seenPatterns.includes(l.pattern)) {
        s.seenPatterns.push(l.pattern);
        events.push({ type: 'pattern', pattern: l.pattern });
      }
    }
  }
}

/** Checks every guard against the player; ends the run on a touch. Returns true when out. */
function checkTouch(s: GameState, events: GameEvent[]): boolean {
  const py = playerY(s);
  for (const g of s.guards) {
    const c = clearance(g, py);
    if (c === null) continue;
    if (c < 0) {
      s.over = true;
      s.outAt = s.time;
      s.outBy = g.id;
      s.hop = null;
      s.buffered = false;
      events.push({ type: 'out', guard: g.id, line: g.line });
      events.push({ type: 'over' });
      return true;
    }
    if (s.hop) s.hop.closest = Math.min(s.hop.closest, c);
  }
  return false;
}

/** One fixed step. Mutates `s`; returns the events of this step. */
export function stepGame(s: GameState, inputs: readonly Input[] = []): GameEvent[] {
  const events: GameEvent[] = [];
  if (s.over) return events;
  const rand = randOf(s);
  for (const input of inputs) {
    if (input.type !== 'hop') continue;
    if (s.hop) s.buffered = true;
    else startHop(s, false, events);
  }
  for (const g of s.guards) {
    const r = stepGuard(g, patternOf(s, g), s.difficulty, STEP, rand);
    if (r.stamped) events.push({ type: 'stamp', guard: g.id });
  }
  if (s.hop) {
    s.hop.t += STEP;
    if (!checkTouch(s, events) && s.hop.t >= HOP_SECONDS - 1e-9) {
      land(s, rand, events);
      if (s.buffered) {
        s.buffered = false;
        startHop(s, true, events);
      }
    }
  } else {
    checkTouch(s, events);
    if (s.started && !s.over) s.semangat = Math.max(0, s.semangat - SEMANGAT.drainPerSecond * STEP);
  }
  s.time += STEP;
  return events;
}

/** A controller for the headless runner: inputs for the next step. */
export type Controller = (s: Readonly<GameState>) => Input[];

/** Runs until the run ends or `maxSeconds` (default 600) of game time. */
export function simulate(s: GameState, controller: Controller, maxSeconds = 600, onEvent?: (e: GameEvent, s: Readonly<GameState>) => void): GameState {
  while (!s.over && s.time < maxSeconds) {
    for (const e of stepGame(s, controller(s))) onEvent?.(e, s);
  }
  return s;
}
