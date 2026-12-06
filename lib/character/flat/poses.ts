/**
 * Flat 2D characters (Phase 38): ready-made poses. Games may build their own (`FlatPose` is plain data, see
 * skeleton.ts for the angle convention: clockwise on screen, the character's left arm at +x, so lifting it outwards is
 * a NEGATIVE angle and the right arm's a positive one). Pure functions of their inputs (deterministic).
 */
import type { FaceFrame } from '../blink';
import { reachLeg } from './skeleton';
import type { Expression, FlatPose } from './types';

/** Standing, arms relaxed a little away from the body. */
export function standPose(expression: Expression = 'neutral', blink: FaceFrame = 0): FlatPose {
  return {
    angles: { upperArmL: -0.2, lowerArmL: 0.08, upperArmR: 0.2, lowerArmR: -0.08, thighL: -0.03, thighR: 0.03 },
    expression,
    blink,
  };
}

/** The design references' pose: arms held out and down (about 60° from the body), feet apart. */
export function referencePose(expression: Expression = 'neutral', blink: FaceFrame = 0): FlatPose {
  return {
    angles: {
      upperArmL: -1.02,
      lowerArmL: -0.16,
      handL: -0.12,
      upperArmR: 1.02,
      lowerArmR: 0.16,
      handR: 0.12,
      thighL: -0.06,
      shinL: 0.04,
      thighR: 0.06,
      shinR: -0.04,
    },
    expression,
    blink,
  };
}

/** Arms up in a cheer; `t` seconds drives a small bounce and wave (deterministic). */
export function cheerPose(t: number, blink: FaceFrame = 0): FlatPose {
  const wave = Math.sin(t * 9) * 0.18;
  const bounce = Math.abs(Math.sin(t * 6)) * 3.2;
  return {
    y: -bounce,
    angles: {
      // A V: the upper arms out and up, the forearms turned up beside the head (raised arms behind the big head
      // would not show).
      upperArmL: -2.15 + wave,
      lowerArmL: -0.72,
      handL: -0.1,
      upperArmR: 2.15 - wave,
      lowerArmR: 0.72,
      handR: 0.1,
      head: Math.sin(t * 4) * 0.06,
      thighL: -0.05,
      thighR: 0.05,
    },
    expression: 'happy',
    blink,
  };
}

/** Head down, arms hanging (losing). */
export function disappointedPose(t: number, blink: FaceFrame = 0): FlatPose {
  return {
    angles: {
      torso: 0.06,
      head: 0.18 + Math.sin(t * 1.4) * 0.03,
      upperArmL: -0.06,
      lowerArmL: 0.02,
      upperArmR: 0.06,
      lowerArmR: -0.02,
    },
    expression: 'tired',
    blink,
  };
}

/**
 * A walk cycle for a figure that faces the viewer (games glide it along): `phase` 0 … 1 is one stride, the left foot
 * lifts in the first half and the right one in the second (knee up, the foot a little ahead in the facing direction
 * −x), the arms swing against the legs and the body bobs. Placed with leg IK (reachLeg), so the feet stay level.
 */
export function walkPose(phase: number, expression: Expression = 'neutral', blink: FaceFrame = 0, stride = 1): FlatPose {
  const p = ((phase % 1) + 1) % 1;
  const liftL = p < 0.5 ? Math.sin(p * 2 * Math.PI) : 0;
  const liftR = p >= 0.5 ? Math.sin((p - 0.5) * 2 * Math.PI) : 0;
  const swing = Math.sin(p * 2 * Math.PI);
  const pose: FlatPose = {
    // The body dips a little while a knee is up (the standing leg bends).
    y: Math.abs(Math.sin(p * 2 * Math.PI)) * 0.9 * stride,
    angles: {
      upperArmL: -0.18 + swing * 0.3 * stride,
      lowerArmL: -0.12,
      upperArmR: 0.18 + swing * 0.3 * stride,
      lowerArmR: 0.12,
      torso: -0.03 * stride,
    },
    expression,
    blink,
  };
  const ground = -7;
  reachLeg(pose, 'L', [5.5 - liftL * 3 * stride, ground - liftL * 6.5 * stride], -1);
  reachLeg(pose, 'R', [-5.5 - liftR * 3 * stride, ground - liftR * 6.5 * stride], -1);
  return pose;
}
