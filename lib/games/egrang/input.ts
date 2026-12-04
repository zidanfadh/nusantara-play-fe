/**
 * Player input of the egrang race (Phase 23). Phone taps (left / right half of the play area) and the
 * keyboard (← / →, A / L) both become a foot and go through ONE function, `queueStep`, with the moment
 * they happened in simulation time. The page drains the queue per fixed step (`takeInputs`), so a step is
 * judged at the 1/120 s step in which it really happened, whatever the frame rate. Pure: no DOM.
 * tests/games/egrang-input.test.ts checks that taps and keys give identical races.
 *
 * Phase 36: (1) every queued step keeps its own moment and the engine judges it THERE (`StepInput.at`), not at the
 * end of the fixed step; (2) one physical tap never counts twice: an input within DUPLICATE_WINDOW of the previous
 * accepted one is dropped (two fingers at once, a touch and a key together; no real step is that fast: Batok beats
 * are 0.42 s apart, Bambu's ideal steps 0.5 s); (3) the simulation catches up after a stall of up to
 * MAX_LAG_SECONDS instead of dropping the time, so the beat grid never moves against real time and the sounds already
 * scheduled.
 */
import { DT } from './engine';
import type { Foot } from './types';

/** ← / A = left foot, → / L = right foot; anything else (and key repeat, handled by the page) = null. */
export function footFromKey(key: string): Foot | null {
  switch (key) {
    case 'ArrowLeft':
    case 'a':
    case 'A':
      return 'L';
    case 'ArrowRight':
    case 'l':
    case 'L':
      return 'R';
    default:
      return null;
  }
}

/** A tap or click at `clientX` in a play area starting at `left` with `width`: left half = left foot. */
export function footFromPointer(clientX: number, left: number, width: number): Foot {
  return clientX - left < width / 2 ? 'L' : 'R';
}

export interface QueuedStep {
  foot: Foot;
  /** Simulation time (world.t, s) when the step happened. */
  at: number;
}

export interface InputQueue {
  items: QueuedStep[];
  /** Moments of the accepted inputs (the duplicate check looks at the nearest). */
  accepted: number[];
}

/** Phase 36: two inputs closer than this (s) are one physical tap; the second is dropped. */
export const DUPLICATE_WINDOW = 0.08;

export function createInputQueue(): InputQueue {
  return { items: [], accepted: [] };
}

/**
 * THE input function: a step with `foot` at simulation time `at`. A step stamped before the step that is
 * about to run (`now`, the world's current time) counts at that next step; it is never lost. Returns false
 * (and queues nothing) for a duplicate: within DUPLICATE_WINDOW of an accepted input.
 */
export function queueStep(q: InputQueue, foot: Foot, at: number, now: number): boolean {
  const t = Math.max(at, now);
  if (q.accepted.some((a) => Math.abs(a - t) < DUPLICATE_WINDOW)) return false;
  q.accepted.push(t);
  if (q.accepted.length > 8) q.accepted.shift();
  // Keep the queue ordered by time (events can arrive out of order across sources).
  let i = q.items.length;
  while (i > 0 && q.items[i - 1].at > t) i -= 1;
  q.items.splice(i, 0, { foot, at: t });
  return true;
}

/** The steps that belong to the fixed step ending at world time `stepEnd`, with their own moments (removed). */
export function takeInputs(q: InputQueue, stepEnd: number): QueuedStep[] {
  const out: QueuedStep[] = [];
  while (q.items.length && q.items[0].at <= stepEnd + 1e-9) out.push(q.items.shift()!);
  return out;
}

export function clearInputs(q: InputQueue): void {
  q.items.length = 0;
  q.accepted.length = 0;
}

/**
 * Maps the page's clock (ms, performance.now / event.timeStamp) to simulation time, with pauses (hidden
 * tab, tutorial, dialogs) taken out. `simAt(ms)` is where the simulation should be at that moment.
 */
export interface SimClock {
  /** Real ms at simulation time 0, shifted forward by every pause. */
  origin: number;
  pausedAt: number | null;
}

export function createSimClock(nowMs: number): SimClock {
  return { origin: nowMs, pausedAt: null };
}

export function simAt(c: SimClock, ms: number): number {
  return ((c.pausedAt ?? ms) - c.origin) / 1000;
}

export function pauseClock(c: SimClock, nowMs: number): void {
  if (c.pausedAt === null) c.pausedAt = nowMs;
}

export function resumeClock(c: SimClock, nowMs: number): void {
  if (c.pausedAt === null) return;
  c.origin += nowMs - c.pausedAt;
  c.pausedAt = null;
}

/**
 * Simulation can fall at most this far behind real time; a longer stall is skipped, not replayed (like a pause).
 * Phase 36: 0.1 → 0.5 s, with up to MAX_STEPS_PER_FRAME fixed steps per frame, so ordinary stalls (garbage
 * collection, a slow frame on a phone) are caught up and the beat grid stays where the player hears it.
 */
export const MAX_LAG_SECONDS = 60 * DT;
/** Fixed steps the page may run in one frame (60 = 0.5 s: a whole MAX_LAG_SECONDS catch-up). */
export const MAX_STEPS_PER_FRAME = 60;
