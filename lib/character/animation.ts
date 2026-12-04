/**
 * Procedural animation of the chibi character (Phase 37): no rig files, no clips. Pure numbers (tested): the pose is a
 * blend of idle, walk and run by the character's measured ground speed, plus a roll into turns. The three.js side
 * (lib/jelajah/three/character/animator.ts) turns a `Pose` into bone rotations.
 *
 * Angles in radians, "forward" positive (the animator maps them onto the bone axes); offsets in metres.
 */

export const GAIT = {
  /** Below this ground speed (m/s) the character stands. */
  still: 0.05,
  /** From this speed the walk is fully blended in. */
  moving: 0.6,
  /** Walk up to `walk`, run from `run` (m/s), blended in between. The village's top speed is 4.2 m/s. */
  walk: 2.2,
  run: 3.6,
  /** Stride (m per full cycle of two steps) of the walk and the run: the cadence is speed / stride. */
  stride: { walk: 1.0, run: 1.75 },
  walkPose: { thigh: 0.5, knee: 0.75, arm: 0.45, elbow: 0.3, bob: 0.03, lean: 0.06, twist: 0.08 },
  runPose: { thigh: 0.85, knee: 1.35, arm: 0.85, elbow: 1.3, bob: 0.065, lean: 0.3, twist: 0.12 },
  /** Roll into a turn: radians per (rad/s of turning × m/s of speed), capped. */
  turnLean: { gain: 0.035, max: 0.22 },
  idle: {
    /** Breathing (chest pitch and lift). */
    breathHz: 0.27,
    breathPitch: 0.025,
    breathLift: 0.006,
    /** Weight shift from foot to foot (hip side shift and roll). */
    shiftHz: 0.16,
    shift: 0.022,
    shiftRoll: 0.035,
    /** A slow look around. */
    headYaw: 0.18,
    headYawHz: 0.083,
    headPitch: 0.045,
    headPitchHz: 0.21,
    /** Arms hang slightly away from the body. */
    armOut: 0.14,
  },
} as const;

export interface GaitWeights {
  idle: number;
  walk: number;
  run: number;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};

/** Idle / walk / run weights (sum 1) for a ground speed in m/s. */
export function gaitWeights(speed: number): GaitWeights {
  const moving = smooth((speed - GAIT.still) / (GAIT.moving - GAIT.still));
  const run = smooth((speed - GAIT.walk) / (GAIT.run - GAIT.walk));
  return { idle: 1 - moving, walk: moving * (1 - run), run: moving * run };
}

/** Full gait cycles per second at a ground speed (the stride lengthens towards the run). */
export function cadence(speed: number): number {
  const w = gaitWeights(speed);
  const moving = w.walk + w.run;
  if (moving <= 0) return 0;
  const stride = (w.walk * GAIT.stride.walk + w.run * GAIT.stride.run) / moving;
  return Math.max(0, speed) / stride;
}

export interface LimbPose {
  /** Arm: swing forward; leg: thigh forward. */
  swing: number;
  /** Arm: away from the body (roll); leg: unused (0). */
  out: number;
  /** Elbow / knee bend (≥ 0). */
  bend: number;
}

export interface Pose {
  /** Hips offset (m): up, sideways (+x = the character's left). */
  hipsY: number;
  hipsX: number;
  hipsYaw: number;
  hipsRoll: number;
  /** Forward lean of the spine (whole upper body). */
  lean: number;
  /** Roll of the whole body into a turn (+ = towards the character's left). */
  turnRoll: number;
  chestPitch: number;
  chestYaw: number;
  chestLift: number;
  headPitch: number;
  headYaw: number;
  armL: LimbPose;
  armR: LimbPose;
  legL: LimbPose;
  legR: LimbPose;
}

export interface GaitInput {
  /** Gait cycle phase (radians), advanced by the caller with `cadence`. */
  phase: number;
  /** Ground speed (m/s). */
  speed: number;
  /** Turning rate (rad/s, + = turning left). */
  turnRate: number;
  /** Seconds since the start (drives the idle motion). */
  time: number;
  /** prefers-reduced-motion: no idle motion and no turn lean (walking, running and blinking stay). */
  reducedMotion: boolean;
}

const TAU = Math.PI * 2;

export function poseAt(g: GaitInput): Pose {
  const w = gaitWeights(g.speed);
  const s = Math.sin(g.phase);
  const c = Math.cos(g.phase);
  const W = GAIT.walkPose;
  const R = GAIT.runPose;
  const mix = (a: number, b: number) => w.walk * a + w.run * b;
  const moving = w.walk + w.run;

  // Gait: legs opposite, arms opposite to their legs; the knee bends while its leg swings forward (cos > 0) and a
  // little in support; the body is lowest when the legs are furthest apart (twice per cycle).
  const thigh = mix(W.thigh, R.thigh);
  const knee = mix(W.knee, R.knee);
  const arm = mix(W.arm, R.arm);
  const elbow = mix(W.elbow, R.elbow);
  const kneeL = knee * (0.15 + 0.85 * Math.max(0, c));
  const kneeR = knee * (0.15 + 0.85 * Math.max(0, -c));

  const idle = g.reducedMotion ? 0 : w.idle;
  const I = GAIT.idle;
  const t = g.time;
  const breath = Math.sin(TAU * I.breathHz * t);
  const shift = Math.sin(TAU * I.shiftHz * t);

  const turnRoll = g.reducedMotion
    ? 0
    : Math.max(-GAIT.turnLean.max, Math.min(GAIT.turnLean.max, g.turnRate * g.speed * GAIT.turnLean.gain));

  return {
    hipsY: -mix(W.bob, R.bob) * (0.5 - 0.5 * Math.cos(2 * g.phase)) + idle * I.breathLift * breath * 0.5,
    hipsX: idle * I.shift * shift,
    hipsYaw: mix(W.twist, R.twist) * s,
    hipsRoll: idle * I.shiftRoll * shift,
    lean: mix(W.lean, R.lean),
    turnRoll,
    chestPitch: -idle * I.breathPitch * breath,
    chestYaw: -mix(W.twist, R.twist) * s * 0.8,
    chestLift: idle * I.breathLift * breath,
    headPitch: idle * I.headPitch * Math.sin(TAU * I.headPitchHz * t) - mix(W.lean, R.lean) * 0.6,
    headYaw: idle * I.headYaw * Math.sin(TAU * I.headYawHz * t + 0.7),
    armL: { swing: -arm * s, out: I.armOut * (1 - 0.4 * moving), bend: 0.12 + elbow * moving },
    armR: { swing: arm * s, out: I.armOut * (1 - 0.4 * moving), bend: 0.12 + elbow * moving },
    legL: { swing: thigh * s, out: 0, bend: kneeL },
    legR: { swing: -thigh * s, out: 0, bend: kneeR },
  };
}
