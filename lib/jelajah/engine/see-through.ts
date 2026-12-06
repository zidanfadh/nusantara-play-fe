/**
 * See-through around the player (Phase 36, owner: the camera must never move by itself; instead the player stays
 * visible through walls, roofs and trees). Pure, no three.js: these numbers and `seeThroughFade` are the single
 * source of the rule; lib/jelajah/three/see-through.ts writes the same formula as GLSL into the shared village
 * material (tests/jelajah/see-through.test.ts keeps both equal).
 *
 * Every quantity is in VIEW space (camera at the origin, looking down -z, metres). A fragment of the village, the
 * houses, the decor, the trees or the boundary planting fades when ALL of these hold:
 * - it is in front of the player: closer to the camera than the player's chest by more than `front.from` (fully from
 *   `front.full`);
 * - the line of sight through it, carried on to the player's depth, passes inside a soft ellipse around the chest
 *   (`radius` wide, `tall` times as high; fully faded inside `inner` of it, a dithered ramp to the rim), so on screen it
 *   is a soft circle around the player whose size is fixed in metres at the player;
 * - that line of sight is still above the ground where the player stands (`ground`): the ground, paths and floors in
 *   front of the player never fade, only what really stands between the camera and the player.
 * Independently, anything closer to the camera than `nearCamera.none` fades (fully below `nearCamera.full`), so a
 * camera next to or inside a wall never shows cut faces. When the camera is inside a building's volume, `full` = 1
 * widens the ellipse to the whole view (the camera page sets it; no animation with reduced motion).
 *
 * Fading is dithered (screen-door: a fragment is discarded when its fade is above a 4x4 Bayer threshold), so the
 * village stays in the opaque pass: no sorting, no blending, no popping (the fade is continuous in space).
 */
import type { Vec3 } from './camera';

export const SEE_THROUGH = {
  /** Half-width of the ellipse at the player's depth (m), and its height as a multiple of the width. */
  radius: 2.4,
  tall: 1.3,
  /** Share of the ellipse that is faded the most; from there a soft ramp to the rim. */
  inner: 0.55,
  /**
   * Phase 37 (owner): what stays of a wall or roof inside the ellipse (opacity, dithered): faintly visible instead of
   * fully clear. Fully clear only when the camera is inside a building's volume (`full` = 1) and right in front of the
   * camera (`nearCamera`).
   */
  keep: 0.25,
  /** In front of the player's chest by this much (m along the view axis): no fade at `from`, full at `full`. */
  front: { from: 0.15, full: 0.5 },
  /** Height of the line of sight at the player's depth above the player's feet (m): no fade at `from`, full at `full`. */
  ground: { from: -0.05, full: 0.35 },
  /**
   * Inside a building (`full`): a fragment that itself stands this high above the player's ground also fades (a raised
   * floor, posts, stairs of the house the camera is in); the real ground does not.
   */
  insideFloor: { from: 0.1, full: 0.3 },
  /** Distance from the camera (m along the view axis): full fade below `full`, none from `none`. */
  nearCamera: { full: 0.6, none: 1.5 },
  /** Seconds the ellipse takes to widen to the whole view when the camera enters a building (0 with reduced motion). */
  insideTime: 0.18,
  /**
   * Seconds the see-through takes to fade in when something comes between the camera and the player, and out again
   * (instant with reduced motion). Only while it is on is the shader compiled in (lib/jelajah/three/see-through.ts).
   */
  rampTime: 0.12,
} as const;

/** GLSL's smoothstep. */
export function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * The see-through fade (0 = drawn, 1 = gone) of a fragment at view-space position `p`.
 * @param player the player's chest in view space
 * @param worldYRow the second row of the camera's world matrix (view space → world y = dot(row, [x, y, z, 1]))
 * @param groundY the world height of the player's feet
 * @param full 0 = the ellipse, 1 = the whole view (camera inside a building)
 * @param strength 0 = off, 1 = on
 */
export function seeThroughFade(p: Vec3, player: Vec3, worldYRow: readonly [number, number, number, number], groundY: number, full: number, strength = 1): number {
  const df = -p.z;
  const dp = -player.z;
  if (strength <= 0 || df <= 0) return 0;
  const front = 1 - smoothstep(dp - SEE_THROUGH.front.full, dp - SEE_THROUGH.front.from, df);
  const k = dp / df;
  const qx = p.x * k;
  const qy = p.y * k;
  const qz = p.z * k;
  const dx = qx - player.x;
  const dy = (qy - player.y) / SEE_THROUGH.tall;
  const d = Math.hypot(dx, dy);
  const circle = Math.max(1 - smoothstep(SEE_THROUGH.radius * SEE_THROUGH.inner, SEE_THROUGH.radius, d), full);
  const y = worldYRow[0] * qx + worldYRow[1] * qy + worldYRow[2] * qz + worldYRow[3];
  const own = worldYRow[0] * p.x + worldYRow[1] * p.y + worldYRow[2] * p.z + worldYRow[3];
  const above = Math.max(
    smoothstep(SEE_THROUGH.ground.from, SEE_THROUGH.ground.full, y - groundY),
    full * smoothstep(SEE_THROUGH.insideFloor.from, SEE_THROUGH.insideFloor.full, own - groundY),
  );
  const near = 1 - smoothstep(SEE_THROUGH.nearCamera.full, SEE_THROUGH.nearCamera.none, df);
  const most = 1 - SEE_THROUGH.keep * (1 - Math.min(1, full));
  return Math.max(front * circle * above * most, near) * Math.min(1, strength);
}
