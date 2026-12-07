/**
 * Flat 2D characters, the light entry for CANVAS games (Phase 41): building, posing (IK), the ready poses, the canvas
 * renderer and the costume store; no SVG renderer. See index.ts.
 */
export * from './types';
export { buildFlatCharacter, refreshFlatCharacter } from './build';
export { BONES, BONE_IDS, LIMB, solvePose, posePoint, reachArm, reachLeg, ik2, type Mat, type BoneMats } from './skeleton';
export { createFlatCanvasCache, drawFlatCharacter, placePoint, type FlatCanvasCache, type DrawOptions } from './render-canvas';
export { figureBox, bustBox } from './boxes';
export { standPose, referencePose, cheerPose, disappointedPose, walkPose } from './poses';
export {
  FLAT_COSTUME_SLUGS,
  costumeLoaded,
  costumePreset,
  flatCostume,
  flatCostumesVersion,
  loadFlatCostume,
  loadFlatCostumes,
  subscribeFlatCostumes,
} from './costumes';
