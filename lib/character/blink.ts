/**
 * Blinking (Phase 37): a quick close-open every 2 to 6 s (random), sometimes twice in a row. Pure and seeded (tests);
 * the 3D face shows frame 0 (open), 1 (half) or 2 (closed) of its face texture.
 */
export const BLINK = {
  /** Seconds between blinks (uniform random). */
  minGap: 2,
  maxGap: 6,
  /** Seconds to close, stay closed and open again. */
  close: 0.06,
  hold: 0.04,
  open: 0.08,
  /** Chance that a blink is followed by a second one after `doubleGap` s. */
  doubleChance: 0.2,
  doubleGap: 0.14,
} as const;

export type FaceFrame = 0 | 1 | 2;

export interface BlinkState {
  /** Seconds until the next blink starts. */
  wait: number;
  /** Seconds into the current blink, or -1 when the eyes are open. */
  t: number;
  /** A second blink follows this one. */
  double: boolean;
  /** The next blink is the second of a pair (it never starts a third). */
  second: boolean;
  seed: number;
}

/** mulberry32 step: returns [0, 1) and the next seed. */
function next(seed: number): [number, number] {
  let t = (seed + 0x6d2b79f5) >>> 0;
  const s = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, s];
}

function gap(state: BlinkState): number {
  const [r, s] = next(state.seed);
  state.seed = s;
  return BLINK.minGap + r * (BLINK.maxGap - BLINK.minGap);
}

export function createBlink(seed = 1): BlinkState {
  const state: BlinkState = { wait: 0, t: -1, double: false, second: false, seed: seed >>> 0 };
  state.wait = gap(state);
  return state;
}

const LENGTH = BLINK.close + BLINK.hold + BLINK.open;

/** How closed the eyes are (0 open … 1 closed) `t` seconds into a blink. */
export function closedness(t: number): number {
  if (t < 0 || t >= LENGTH) return 0;
  if (t < BLINK.close) return t / BLINK.close;
  if (t < BLINK.close + BLINK.hold) return 1;
  return 1 - (t - BLINK.close - BLINK.hold) / BLINK.open;
}

export function frameOf(c: number): FaceFrame {
  return c < 0.3 ? 0 : c < 0.8 ? 1 : 2;
}

/** Advances by `dt` seconds and returns the face frame to show. */
export function stepBlink(state: BlinkState, dt: number): FaceFrame {
  if (state.t >= 0) {
    state.t += dt;
    if (state.t >= LENGTH) {
      state.t = -1;
      if (state.double) {
        state.double = false;
        state.second = true;
        state.wait = BLINK.doubleGap;
      } else state.wait = gap(state);
    }
  } else {
    state.wait -= dt;
    if (state.wait <= 0) {
      state.t = Math.min(-state.wait, LENGTH - 1e-6);
      state.wait = 0;
      if (!state.second) {
        const [r, s] = next(state.seed);
        state.seed = s;
        state.double = r < BLINK.doubleChance;
      }
      state.second = false;
    }
  }
  return frameOf(closedness(state.t));
}
