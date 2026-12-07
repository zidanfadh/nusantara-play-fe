/**
 * Flat 2D characters (Phase 38): ready-made poses. Games may build their own (`FlatPose` is plain data, see
 * skeleton.ts for the angle convention: clockwise on screen, the character's left arm at +x, so lifting it outwards is
 * a NEGATIVE angle and the right arm's a positive one). Pure functions of their inputs (deterministic).
 */
import type { FaceFrame } from '../blink';
import { reachArm, reachLeg } from './skeleton';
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

// ---- Phase 41 (engklek): hopping on one or two feet, the throw, the bend, the wobble, a fall; a gasp ----------------

/**
 * Standing on ONE foot (engklek): the standing leg under the body, the other knee lifted forward, arms held out for
 * balance. `wobble` 0 … 1 (how unsteady) sways the arms and tips the figure by up to `0.14` rad, `t` (s) drives the
 * sway; `lift` = the lifted leg ('L' = the character's left). The ankle targets are model space (the ground at −7).
 */
export function oneFootPose(lift: 'L' | 'R', wobble: number, t: number, expression: Expression = 'neutral', blink: FaceFrame = 0): FlatPose {
  const w = Math.max(0, Math.min(1, wobble));
  const sway = Math.sin(t * (5 + 7 * w)) * w;
  const stand = lift === 'L' ? 'R' : 'L';
  const sx = stand === 'L' ? 1 : -1;
  const pose: FlatPose = {
    rot: sway * 0.14,
    angles: {
      upperArmL: -1.35 - sway * 0.35,
      lowerArmL: -0.25 - sway * 0.2,
      handL: -0.1,
      upperArmR: 1.35 - sway * 0.35,
      lowerArmR: 0.25 - sway * 0.2,
      handR: 0.1,
      torso: -sway * 0.05,
    },
    expression: w > 0.75 ? 'surprised' : expression,
    blink,
  };
  reachLeg(pose, stand, [sx * 2, -7], -1);
  // the lifted leg: the knee out to the side and up, the foot raised beside the standing calf (front view: it must
  // show beside a sarong or a skirt)
  reachLeg(pose, lift, [-sx * 14.5, -7 - 18], sx > 0 ? -1 : 1);
  return pose;
}

/** Landing on both feet with a knee bend: `k` 0 … 1 (1 = the deepest bend, just after touching down). */
export function landPose(k: number, expression: Expression = 'neutral', blink: FaceFrame = 0): FlatPose {
  const d = Math.max(0, Math.min(1, k));
  const pose: FlatPose = {
    y: d * 4,
    angles: { upperArmL: -0.5 - d * 0.5, lowerArmL: -0.3, upperArmR: 0.5 + d * 0.5, lowerArmR: 0.3, torso: 0 },
    expression,
    blink,
  };
  reachLeg(pose, 'L', [6.5, -7], -1);
  reachLeg(pose, 'R', [-6.5, -7], -1);
  return pose;
}

/**
 * In the air: `u` 0 … 1 of the hop. Two-foot hops tuck both knees; one-foot hops keep one leg up (`lift`). The arc
 * itself (the height) is the caller's offset; the arms swing up at the top.
 */
export function hopPose(u: number, feet: 1 | 2, lift: 'L' | 'R' = 'L', blink: FaceFrame = 0): FlatPose {
  const arc = Math.sin(Math.PI * Math.max(0, Math.min(1, u)));
  const pose: FlatPose = {
    angles: { upperArmL: -0.9 - arc * 0.7, lowerArmL: -0.4, upperArmR: 0.9 + arc * 0.7, lowerArmR: 0.4 },
    expression: 'happy',
    blink,
  };
  if (feet === 2) {
    reachLeg(pose, 'L', [5.5, -7 - arc * 7], -1);
    reachLeg(pose, 'R', [-5.5, -7 - arc * 7], -1);
  } else {
    const stand = lift === 'L' ? 'R' : 'L';
    const sx = stand === 'L' ? 1 : -1;
    reachLeg(pose, stand, [sx * 2, -7 - arc * 5], -1);
    reachLeg(pose, lift, [-sx * 14.5, -7 - 18], sx > 0 ? -1 : 1);
  }
  return pose;
}

/**
 * Bending down to pick something up (the gacuk): the body lowers, the head tips forward, the `hand` arm reaches to the
 * ground in front. On one foot (`lift` set) the lifted leg stays up behind. `k` 0 … 1 (1 = the hand on the ground).
 */
export function bendPose(k: number, hand: 'L' | 'R', lift: 'L' | 'R' | null, blink: FaceFrame = 0): FlatPose {
  const d = Math.max(0, Math.min(1, k));
  const hx = hand === 'L' ? 1 : -1;
  // chibi arms are short: the body crouches low and tips towards the reaching hand, which goes down beside the knee
  const pose: FlatPose = { y: d * 13, rot: hx * d * 0.16, angles: { head: d * 0.25, torso: hx * d * 0.1 }, expression: 'neutral', blink };
  if (lift) {
    const stand = lift === 'L' ? 'R' : 'L';
    const sx = stand === 'L' ? 1 : -1;
    reachLeg(pose, stand, [sx * 2, -7], -1);
    reachLeg(pose, lift, [-sx * 12, -7 - 11], sx > 0 ? -1 : 1);
  } else {
    reachLeg(pose, 'L', [8, -7], -1);
    reachLeg(pose, 'R', [-8, -7], -1);
  }
  const other = hand === 'L' ? 'R' : 'L';
  pose.angles = { ...pose.angles, [other === 'L' ? 'upperArmL' : 'upperArmR']: (other === 'L' ? -1 : 1) * (0.9 + d * 0.3), [other === 'L' ? 'lowerArmL' : 'lowerArmR']: (other === 'L' ? -1 : 1) * 0.3 };
  return reachArm(pose, hand, [hx * (16 + d * 4), -40 + d * 18]);
}

/**
 * Throwing (the right hand, the character's right = the viewer's left): `phase` 0 … 1 is the wind-up (the arm swings
 * back and up, the body leans), then 1 … 2 the release (the arm swings forward and down across, the body follows).
 */
export function throwPose(phase: number, blink: FaceFrame = 0): FlatPose {
  const p = Math.max(0, Math.min(2, phase));
  const wind = p <= 1 ? p : 2 - p;
  const rel = p > 1 ? p - 1 : 0;
  const pose: FlatPose = {
    rot: -0.05 * wind + 0.06 * rel,
    angles: {
      upperArmR: 0.4 + wind * 1.9 - rel * 0.6,
      lowerArmR: 0.3 + wind * 0.9,
      handR: 0.2,
      upperArmL: -0.7 - wind * 0.3,
      lowerArmL: -0.4,
      torso: -0.05 * wind + 0.05 * rel,
    },
    expression: rel > 0 ? 'happy' : 'neutral',
    blink,
  };
  reachLeg(pose, 'L', [7, -7], -1);
  reachLeg(pose, 'R', [-5 - rel * 2, -7 - rel * 3], -1);
  return pose;
}

/** Losing balance: the lifted foot comes down hard, arms flailing, surprised then tired (`t` s since the fall). */
export function footDownPose(t: number, blink: FaceFrame = 0): FlatPose {
  const k = Math.min(1, t / 0.3);
  const flail = Math.sin(t * 16) * (1 - k) * 0.5;
  const pose: FlatPose = {
    rot: 0.12 * (1 - k) * Math.sign(Math.sin(t * 7) + 0.001),
    y: k * 3,
    angles: { upperArmL: -1.7 + flail, lowerArmL: -0.6, upperArmR: 1.7 + flail, lowerArmR: 0.6, head: 0.1 * k },
    expression: k < 1 ? 'surprised' : 'tired',
    blink,
  };
  reachLeg(pose, 'L', [8, -7], -1);
  reachLeg(pose, 'R', [-8, -7], -1);
  return pose;
}

/**
 * A gasp (a friend watching a miss): hands up to the cheeks beside the face (chibi hands drawn under the head cannot
 * cover the mouth, so they frame the face), surprised.
 */
export function gaspPose(t: number, blink: FaceFrame = 0): FlatPose {
  const bob = Math.sin(t * 8) * 0.6;
  const pose: FlatPose = { y: -bob, angles: { head: Math.sin(t * 3) * 0.04 }, expression: 'surprised', blink };
  reachArm(pose, 'L', [21, -63]);
  reachArm(pose, 'R', [-21, -63]);
  return pose;
}
