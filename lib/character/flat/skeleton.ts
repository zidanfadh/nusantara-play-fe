/**
 * Flat 2D characters (Phase 38): the 2D skeleton and the pose solver. Pure and deterministic (no DOM).
 *
 * Model space: units where the top of the skull is 100 above the ground (y = −100; +y points DOWN like the canvas),
 * x = 0 between the feet, the character facing the viewer (its left side at +x). Proportions follow the design
 * team's flat references (docs/design/karakter/<slug>/*-2d.jpg): the head is about 38 % of the height and wider than
 * the shoulders, short limbs, small hands.
 *
 * Every shape is authored in the REST pose in model coordinates; a bone's world matrix maps its rest joint to where
 * the pose puts it: world(bone) = world(parent) · T(joint − parentJoint) · R(angle) and shapes are drawn with
 * world(bone) · T(−joint). Angles are clockwise on screen (canvas `rotate`).
 */
import type { BoneId, FlatPose, Side } from './types';

export interface BoneDef {
  id: BoneId;
  parent: BoneId | null;
  /** The joint (pivot) in the rest pose, model units. */
  joint: readonly [number, number];
}

export const BONES: readonly BoneDef[] = [
  { id: 'pelvis', parent: null, joint: [0, -37] },
  { id: 'torso', parent: 'pelvis', joint: [0, -38] },
  { id: 'head', parent: 'torso', joint: [0, -60] },
  { id: 'upperArmL', parent: 'torso', joint: [11.5, -56.5] },
  { id: 'lowerArmL', parent: 'upperArmL', joint: [11.5, -48] },
  { id: 'handL', parent: 'lowerArmL', joint: [11.5, -40] },
  { id: 'upperArmR', parent: 'torso', joint: [-11.5, -56.5] },
  { id: 'lowerArmR', parent: 'upperArmR', joint: [-11.5, -48] },
  { id: 'handR', parent: 'lowerArmR', joint: [-11.5, -40] },
  { id: 'thighL', parent: 'pelvis', joint: [5.5, -35] },
  { id: 'shinL', parent: 'thighL', joint: [5.5, -21] },
  { id: 'footL', parent: 'shinL', joint: [5.5, -7] },
  { id: 'thighR', parent: 'pelvis', joint: [-5.5, -35] },
  { id: 'shinR', parent: 'thighR', joint: [-5.5, -21] },
  { id: 'footR', parent: 'shinR', joint: [-5.5, -7] },
];

export const BONE_IDS: readonly BoneId[] = BONES.map((b) => b.id);

const BY_ID = new Map(BONES.map((b) => [b.id, b]));

export function bone(id: BoneId): BoneDef {
  return BY_ID.get(id)!;
}

/** Segment lengths (rest joints): upper arm 8.5, lower arm 8 (wrist), thigh 14, shin 14 (ankle). */
export const LIMB = {
  upperArm: 8.5,
  lowerArm: 8,
  /** The hand's grip point below the wrist. */
  hand: 4,
  thigh: 14,
  shin: 14,
  /** The ankle above the sole. */
  ankle: 7,
} as const;

/** Canvas-style affine matrix [a, b, c, d, e, f]: x' = a·x + c·y + e, y' = b·x + d·y + f. */
export type Mat = [number, number, number, number, number, number];

export const IDENTITY: Mat = [1, 0, 0, 1, 0, 0];

export function mul(m: Mat, k: Mat): Mat {
  return [
    m[0] * k[0] + m[2] * k[1],
    m[1] * k[0] + m[3] * k[1],
    m[0] * k[2] + m[2] * k[3],
    m[1] * k[2] + m[3] * k[3],
    m[0] * k[4] + m[2] * k[5] + m[4],
    m[1] * k[4] + m[3] * k[5] + m[5],
  ];
}

export function translate(x: number, y: number): Mat {
  return [1, 0, 0, 1, x, y];
}

export function rotate(a: number): Mat {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c, s, -s, c, 0, 0];
}

export function scale(x: number, y = x): Mat {
  return [x, 0, 0, y, 0, 0];
}

export function apply(m: Mat, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

export function invert(m: Mat): Mat {
  const det = m[0] * m[3] - m[1] * m[2] || 1e-12;
  const a = m[3] / det;
  const b = -m[1] / det;
  const c = -m[2] / det;
  const d = m[0] / det;
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
}

export type BoneMats = Record<BoneId, Mat>;

/**
 * The drawing matrix of every bone for a pose, in model space (the whole-figure offset and rotation included):
 * shapes of a bone are drawn with `mats[bone]` (it already contains T(−joint)). Same pose → same numbers.
 */
export function solvePose(pose: FlatPose, out?: BoneMats): BoneMats {
  const res = (out ?? {}) as BoneMats;
  const joints = {} as Record<BoneId, Mat>;
  const rootM = mul(translate(pose.x ?? 0, pose.y ?? 0), rotate(pose.rot ?? 0));
  for (const b of BONES) {
    const angle = pose.angles?.[b.id] ?? 0;
    const base = b.parent ? joints[b.parent] : rootM;
    const pj = b.parent ? bone(b.parent).joint : ([0, 0] as const);
    const jm = mul(mul(base, translate(b.joint[0] - pj[0], b.joint[1] - pj[1])), rotate(angle));
    joints[b.id] = jm;
    res[b.id] = mul(jm, translate(-b.joint[0], -b.joint[1]));
  }
  return res;
}

/** Where a rest-pose model point of `boneId` ends up in the pose. */
export function posePoint(mats: BoneMats, boneId: BoneId, x: number, y: number): [number, number] {
  return apply(mats[boneId], x, y);
}

/** The world angle (rad) of a bone in the pose (its rest direction rotated). */
export function worldAngle(mats: BoneMats, boneId: BoneId): number {
  const m = mats[boneId];
  return Math.atan2(m[1], m[0]);
}

/**
 * Two-bone inverse kinematics: the angles (in world terms, rad, 0 = pointing straight down) of the upper and lower
 * segment so that a chain from `root` with lengths l1, l2 reaches `target` (or points at it when out of reach).
 * `bend` +1 / −1 chooses on which side the middle joint (elbow, knee) bends.
 */
export function ik2(root: readonly [number, number], target: readonly [number, number], l1: number, l2: number, bend: 1 | -1): [number, number] {
  const dx = target[0] - root[0];
  const dy = target[1] - root[1];
  const dist = Math.max(1e-6, Math.min(l1 + l2 - 1e-6, Math.hypot(dx, dy)));
  // Direction to the target as an angle from "straight down" (clockwise on screen = towards −x for a downward bone).
  const toTarget = Math.atan2(-dx, dy);
  const cosA = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist);
  const a = Math.acos(Math.max(-1, Math.min(1, cosA)));
  const cosB = (l1 * l1 + l2 * l2 - dist * dist) / (2 * l1 * l2);
  const b = Math.acos(Math.max(-1, Math.min(1, cosB)));
  const upper = toTarget - bend * a;
  const lower = upper + bend * (Math.PI - b);
  return [upper, lower];
}

const ARM: Record<Side, [BoneId, BoneId, BoneId]> = { L: ['upperArmL', 'lowerArmL', 'handL'], R: ['upperArmR', 'lowerArmR', 'handR'] };
const LEG: Record<Side, [BoneId, BoneId, BoneId]> = { L: ['thighL', 'shinL', 'footL'], R: ['thighR', 'shinR', 'footR'] };

/**
 * Sets the arm's angles in `pose` so the hand's grip point reaches `target` (model space, the pose's whole-figure
 * offset and rotation included). The elbow bends outwards. Returns the pose (mutated).
 */
export function reachArm(pose: FlatPose, side: Side, target: readonly [number, number]): FlatPose {
  const [upper, lower, hand] = ARM[side];
  pose.angles = { ...(pose.angles ?? {}), [upper]: 0, [lower]: 0 };
  const mats = solvePose(pose);
  const sj = bone(upper).joint;
  const shoulder = apply(mats[upper], sj[0], sj[1]);
  const parentAngle = worldAngle(mats, upper);
  const [wu, wl] = ik2(shoulder, target, LIMB.upperArm, LIMB.lowerArm + LIMB.hand, side === 'L' ? 1 : -1);
  pose.angles[upper] = wu - parentAngle;
  pose.angles[lower] = wl - wu;
  pose.angles[hand] = pose.angles[hand] ?? 0;
  return pose;
}

/**
 * Sets the leg's angles so the ankle reaches `target` (model space). The knee bends forward (+x for a figure that
 * walks to the right when mirrored, so towards −x in model space by default; `bend` overrides). The foot stays level.
 */
export function reachLeg(pose: FlatPose, side: Side, target: readonly [number, number], bend: 1 | -1 = 1): FlatPose {
  const [thigh, shin, foot] = LEG[side];
  pose.angles = { ...(pose.angles ?? {}), [thigh]: 0, [shin]: 0, [foot]: 0 };
  const mats = solvePose(pose);
  const hj = bone(thigh).joint;
  const hip = apply(mats[thigh], hj[0], hj[1]);
  const parentAngle = worldAngle(mats, thigh);
  const [wu, wl] = ik2(hip, target, LIMB.thigh, LIMB.shin, bend);
  pose.angles[thigh] = wu - parentAngle;
  pose.angles[shin] = wl - wu;
  // Keep the sole level with the figure (a falling figure's feet tip with it).
  pose.angles[foot] = (pose.rot ?? 0) - wl;
  return pose;
}
