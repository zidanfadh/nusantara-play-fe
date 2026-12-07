/**
 * Flat 2D characters for the mini games (Phase 38). See CLAUDE.md "2D characters (Phase 38)".
 *
 * - `buildFlatCharacter({ province, gender, skinTone, headwearTint })` → a character (parts on a 2D skeleton).
 * - Poses are plain data (`FlatPose`: bone angles, expression, blink frame); `poses.ts` has ready ones, `reachArm` /
 *   `reachLeg` place a hand or a foot (two-bone IK).
 * - Draw it on a canvas at any size (`drawFlatCharacter`, render-canvas.ts) or as a static SVG (`flatCharacterSvg`).
 * - Phase 41: the province costumes load on demand (`loadFlatCostumes`, costumes/index.ts); `plain` is always there.
 *   Pages and games import a light entry instead of this full index: `./canvas` (canvas games) or `./svg`
 *   (`FlatCharacter`), so a game's bundle carries only the renderer it draws with; the Engklek poses are `./hop-poses`.
 */
export * from './types';
export { buildFlatCharacter, refreshFlatCharacter } from './build';
export { BONES, BONE_IDS, LIMB, solvePose, posePoint, reachArm, reachLeg, ik2, type Mat, type BoneMats } from './skeleton';
export { drawList, legPoints, type DrawItem } from './scene';
export { flatCharacterSvg, flatSvgModel, figureBox, bustBox, type SvgOptions, type SvgModel } from './render-svg';
export { createFlatCanvasCache, drawFlatCharacter, placePoint, type FlatCanvasCache, type DrawOptions } from './render-canvas';
export { standPose, referencePose, cheerPose, disappointedPose, walkPose } from './poses';
export { oneFootPose, landPose, hopPose, bendPose, throwPose, footDownPose, gaspPose } from './hop-poses';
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
