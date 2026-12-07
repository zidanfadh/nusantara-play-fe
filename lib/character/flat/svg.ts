/**
 * Flat 2D characters, the light entry for the static SVG (`FlatCharacter`, Phase 41): building, the SVG model, the
 * boxes, the ready poses and the costume store; no canvas renderer. See index.ts.
 */
export * from './types';
export { buildFlatCharacter, refreshFlatCharacter } from './build';
export { flatSvgModel, flatCharacterSvg, type SvgOptions, type SvgModel } from './render-svg';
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
