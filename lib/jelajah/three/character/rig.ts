/**
 * The character's skeleton (Phase 37): 13 bones, built in code, the same for both genders and every costume. Metres,
 * the character stands on y = 0 and faces +z (its left is +x). Chibi proportions after the design renders: the head
 * (about 0.84 m wide, 0.80 m high) is about 43 % of the 1.84 m height.
 */
import { Bone, Skeleton, Vector3 } from 'three';

export type BoneName =
  | 'hips'
  | 'spine'
  | 'chest'
  | 'head'
  | 'upperArmL'
  | 'foreArmL'
  | 'upperArmR'
  | 'foreArmR'
  | 'thighL'
  | 'shinL'
  | 'thighR'
  | 'shinR';

/** The joints in the bind pose (model space) and each bone's parent. */
export const JOINTS: Record<BoneName, { at: readonly [number, number, number]; parent: BoneName | null }> = {
  hips: { at: [0, 0.6, 0], parent: null },
  spine: { at: [0, 0.7, 0], parent: 'hips' },
  chest: { at: [0, 0.86, 0], parent: 'spine' },
  head: { at: [0, 1.04, 0], parent: 'chest' },
  upperArmL: { at: [0.232, 0.965, 0], parent: 'chest' },
  foreArmL: { at: [0.242, 0.8, 0], parent: 'upperArmL' },
  upperArmR: { at: [-0.232, 0.965, 0], parent: 'chest' },
  foreArmR: { at: [-0.242, 0.8, 0], parent: 'upperArmR' },
  thighL: { at: [0.1, 0.56, 0], parent: 'hips' },
  shinL: { at: [0.1, 0.31, 0], parent: 'thighL' },
  thighR: { at: [-0.1, 0.56, 0], parent: 'hips' },
  shinR: { at: [-0.1, 0.31, 0], parent: 'thighR' },
};

export const BONE_NAMES = Object.keys(JOINTS) as BoneName[];

/** Body measurements the parts are built from (metres). */
export const BODY = {
  head: { centre: [0, 1.43, 0.015] as const, radius: [0.42, 0.4, 0.38] as const },
  neck: { radius: 0.075, from: 0.98, to: 1.1 },
  torso: { bottom: 0.56, top: 1.02, depthScale: 0.74 },
  /** Upper arm, forearm (sleeve) and hand radii. */
  arm: { upper: 0.066, fore: 0.06, hand: 0.072, handEnd: 0.6 },
  leg: { thigh: 0.088, shin: 0.075, ankle: 0.1 },
  foot: { length: 0.27, width: 0.15, height: 0.11, forward: 0.045 },
} as const;

/** The height of the top of the head (without headwear). */
export const HEAD_TOP = BODY.head.centre[1] + BODY.head.radius[1];

export interface Rig {
  root: Bone;
  bones: Record<BoneName, Bone>;
  skeleton: Skeleton;
}

/** New bones in the bind pose (one rig per character instance). */
export function createRig(): Rig {
  const bones = {} as Record<BoneName, Bone>;
  for (const name of BONE_NAMES) {
    const b = new Bone();
    b.name = name;
    bones[name] = b;
  }
  for (const name of BONE_NAMES) {
    const j = JOINTS[name];
    const at = new Vector3(...j.at);
    if (j.parent) {
      at.sub(new Vector3(...JOINTS[j.parent].at));
      bones[j.parent].add(bones[name]);
    }
    bones[name].position.copy(at);
  }
  const root = bones.hips;
  root.updateMatrixWorld(true);
  return { root, bones, skeleton: new Skeleton(BONE_NAMES.map((n) => bones[n])) };
}
