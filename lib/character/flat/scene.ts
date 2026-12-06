/**
 * Flat 2D characters (Phase 38): a posed character as an ordered draw list (back to front), shared by the SVG and the
 * canvas renderers. Pure and deterministic: the same character and pose give the same list (tests).
 */
import { BONES, apply, invert, solvePose, type BoneMats, type Mat } from './skeleton';
import { LAYERS, type BoneId, type FlatCharacter, type FlatPose, type LegPoints, type Shape, type Side } from './types';

export interface DrawItem {
  id: string;
  bone: BoneId;
  /** Model-space matrix of the item (the pose applied). */
  mat: Mat;
  shapes: Shape[];
  /** True for shapes rebuilt every pose (the skirt's hem): renderers must not cache them by identity forever. */
  dynamic: boolean;
}

const ARM_SIDE: Partial<Record<BoneId, Side>> = { upperArmL: 'L', lowerArmL: 'L', handL: 'L', upperArmR: 'R', lowerArmR: 'R', handR: 'R' };
const LAYER_INDEX = new Map(LAYERS.map((l, i) => [l, i]));
const ARM_BACK = LAYER_INDEX.get('armBack')!;

const joint = (id: BoneId) => BONES.find((b) => b.id === id)!.joint;

/** Knee and ankle of both legs in the rest-model space of `boneId` (for parts whose shape follows the legs). */
export function legPoints(mats: BoneMats, boneId: BoneId): LegPoints {
  const inv = invert(mats[boneId]);
  const at = (b: BoneId): [number, number] => {
    const [x, y] = joint(b);
    const [wx, wy] = apply(mats[b], x, y);
    return apply(inv, wx, wy);
  };
  return { kneeL: at('shinL'), kneeR: at('shinR'), ankleL: at('footL'), ankleR: at('footR'), elbowL: at('lowerArmL'), elbowR: at('lowerArmR'), wristL: at('handL'), wristR: at('handR') };
}

/** The posed character's draw list. */
export function drawList(ch: FlatCharacter, pose: FlatPose, mats: BoneMats = solvePose(pose)): DrawItem[] {
  const keyed: { key: number; item: DrawItem }[] = [];
  let order = 0;
  const add = (id: string, bone: BoneId, layer: (typeof LAYERS)[number], shapes: Shape[], dynamic: boolean) => {
    const li = LAYER_INDEX.get(layer)!;
    const side = ARM_SIDE[bone];
    const behind = side !== undefined && pose.behind?.[side] === true;
    // Behind arms keep their own order (sleeve, trim, hand) inside the armBack layer.
    const key = (behind ? ARM_BACK : li) * 1e6 + (behind ? li * 1e4 : 0) + order;
    order += 1;
    keyed.push({ key, item: { id, bone, mat: mats[bone], shapes, dynamic } });
  };
  for (const p of ch.parts) add(p.id, p.bone, p.layer, p.shapes, false);
  for (const d of ch.dynamic) add(d.id, d.bone, d.layer, d.shapes(legPoints(mats, d.bone)), true);
  add('face', 'head', 'face', ch.face(pose.expression ?? 'neutral', pose.blink ?? 0), false);
  keyed.sort((a, b) => a.key - b.key);
  return keyed.map((k) => k.item);
}
