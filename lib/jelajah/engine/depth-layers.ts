/**
 * Phase 44: depth and coplanar surfaces in the village (CLAUDE.md "Depth and coplanar surfaces (Phase 44)").
 *
 * Two surfaces facing the same way in the same plane z-fight at ANY depth precision: which one the depth test keeps
 * depends on the GPU's rounding (the Joglo floor showed white stripes on some PCs and not on others). The merged village
 * meshes are checked by tests/jelajah/coplanar-surfaces.test.ts; the separate transparent meshes use the numbers here.
 *
 * Depth precision with the village camera (24-bit depth on every backend measured, near CAMERA_NEAR): the smallest
 * depth step at distance z is about z² / (near · 2²⁴): 0.05 mm at 20 m, 0.24 mm at 45 m (the furthest first view), 0.76 mm
 * at 80 m (the fog's end). Every intentional layer is at least 4 mm above the one under it, 5× the step at the fog's end.
 */

/**
 * The camera's near plane (metres). Kept at 0.5: the camera may come as close as CAMERA_GROUND_CLEARANCE (0.5 m) above
 * the ground at the lowest pitch (12°), so a larger near plane would clip the ground in front of the lens; raising it
 * to that limit (≈ 0.75 m) would only scale the step above by 0.67 and cannot fix exactly coplanar faces anyway.
 */
export const CAMERA_NEAR = 0.5;

/**
 * Height of the blob shadows (transparent, no depth write) under houses, stands, the centrepiece, large decor and the
 * player. Every flat ground layer is at least 4 mm away from it (tested): the layers are 0 (ground), 0.012 (bank), 0.016
 * (paths), 0.02 (plaza rim), 0.024 (court earth), 0.03 (plaza, court chalk), 0.036 / 0.042 (gasing arena), 0.05 / 0.06
 * (egrang track border and surface). Phase 44: was 0.045 (3 mm over the arena's inner disc) and 0.05 for the player
 * (in the plane of the egrang track's border).
 */
export const BLOB_SHADOW_Y = 0.054;

/** The smallest offset between two intentional layers (decals) and between a blob shadow and a ground layer. */
export const MIN_LAYER_OFFSET = 0.004;
