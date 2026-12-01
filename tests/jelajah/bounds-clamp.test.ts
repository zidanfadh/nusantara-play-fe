/**
 * Phase 35, fix (a) from the Phase 34 report: at the edge of the walkable area the bounds clamp used to press the player
 * back into a collider touching the edge (river-bank palms in Sumatera Selatan and Jawa Tengah, the boat's stern and a
 * house in Sulawesi Selatan). A player who stands clear must never end up inside a collider, in every province.
 */
import { describe, expect, it } from 'vitest';
import { clampToBounds, isClear, PLAYER_RADIUS, pushOut, resolveMove, sceneColliders, type Collider } from '@/lib/jelajah/engine/collision';
import { SCENES } from '@/lib/jelajah/scenes';
import type { RectBounds, Vec2 } from '@/lib/jelajah/scenes/types';

/** The Phase 11 to 34 algorithm (push out, then clamp), to show the case the fix covers. */
function oldResolveMove(from: Vec2, delta: Vec2, colliders: readonly Collider[], bounds: RectBounds): Vec2 {
  let [x, z] = clampToBounds(from[0] + delta[0], from[1] + delta[1], bounds, PLAYER_RADIUS);
  for (let pass = 0; pass < 4; pass += 1) {
    let moved = false;
    for (const col of colliders) {
      const [nx, nz] = pushOut(col, x, z, PLAYER_RADIUS);
      if (nx !== x || nz !== z) {
        x = nx;
        z = nz;
        moved = true;
      }
    }
    [x, z] = clampToBounds(x, z, bounds, PLAYER_RADIUS);
    if (!moved) break;
  }
  return [x, z];
}

describe('the bounds clamp never presses the player into a collider', () => {
  const bounds = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
  // Found by a random search over the old algorithm (scratch script, Phase 35 report): a trunk near the north edge
  // (pushed out across the edge, clamped back in) and a pinch between two trunks (four passes not enough).
  const edge: Collider = { kind: 'circle', x: 0, z: -8.857, r: 0.789 };
  const pinch: Collider[] = [
    { kind: 'circle', x: 0, z: -9.936, r: 0.746 },
    { kind: 'circle', x: 0.59, z: -8.138, r: 0.521 },
  ];

  it('the old algorithm left the player inside a collider in both cases, the new one does not', () => {
    for (const [cols, from, delta] of [
      [[edge], [0.905, -9.633], [-0.149, 0.017]],
      [pinch, [0.057, -8.841], [0.15, 0.011]],
    ] as [Collider[], Vec2, Vec2][]) {
      expect(isClear(from[0], from[1], cols)).toBe(true);
      const before = oldResolveMove(from, delta, cols, bounds);
      expect(isClear(before[0], before[1], cols)).toBe(false);
      const after = resolveMove(from, delta, cols, bounds);
      expect(isClear(after[0], after[1], cols)).toBe(true);
    }
  });

  it('walking along the edge into a trunk stops beside it, and the player can walk away again', () => {
    let p: Vec2 = [-2, -9.62];
    for (let i = 0; i < 30; i += 1) {
      p = resolveMove(p, [0.12, -0.01], [edge], bounds);
      expect(isClear(p[0], p[1], [edge])).toBe(true);
    }
    const back = resolveMove(p, [-0.12, 0], [edge], bounds);
    expect(back[0]).toBeLessThan(p[0]);
  });
});

describe.each(SCENES.map((s) => [s.slug, s] as const))('%s', (_slug, scene) => {
  for (const tier of ['full', 'lite'] as const) {
    it(`${tier}: from every clear spot near the edge, steps in any direction stay clear of every collider`, () => {
      const colliders = sceneColliders(scene, tier === 'full');
      const { minX, maxX, minZ, maxZ } = scene.walkable;
      const starts: Vec2[] = [];
      const band = 1.6;
      for (let x = minX + PLAYER_RADIUS; x <= maxX - PLAYER_RADIUS; x += 0.3) {
        for (let z = minZ + PLAYER_RADIUS; z <= maxZ - PLAYER_RADIUS; z += 0.3) {
          const nearEdge = x - minX < band || maxX - x < band || z - minZ < band || maxZ - z < band;
          if (nearEdge && isClear(x, z, colliders)) starts.push([x, z]);
        }
      }
      expect(starts.length).toBeGreaterThan(200);
      let steps = 0;
      for (const start of starts) {
        for (let k = 0; k < 16; k += 1) {
          const a = (k / 16) * Math.PI * 2;
          let p = start;
          for (let i = 0; i < 6; i += 1) {
            p = resolveMove(p, [Math.cos(a) * 0.15, Math.sin(a) * 0.15], colliders, scene.walkable);
            if (!isClear(p[0], p[1], colliders)) {
              throw new Error(`inside a collider at (${p[0].toFixed(2)}, ${p[1].toFixed(2)}) from (${start[0].toFixed(2)}, ${start[1].toFixed(2)})`);
            }
            steps += 1;
          }
        }
      }
      expect(steps).toBeGreaterThan(10000);
    });
  }
});
