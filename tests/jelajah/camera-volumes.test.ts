/**
 * Phase 34 → Phase 36: the camera volumes (lib/jelajah/engine/camera-volumes.ts). Since Phase 36 the camera never
 * moves by itself: from any player position, yaw, pitch and zoom it stands exactly where the orbit puts it, only
 * clamped above the ground and the terrain. The volumes still detect a camera inside a building (the see-through then
 * covers the view) and keep the Phase 34 chest rule (the player's chest is never inside a volume).
 */
import { describe, expect, it } from 'vitest';
import { frameCamera, spawnFramePoints } from '@/lib/jelajah/engine/camera';
import {
  CAMERA_GROUND_CLEARANCE,
  cameraFloor,
  cameraSolids,
  clampCameraHeight,
  houseSolids,
  insideSolid,
  occluderSolids,
  segmentBlocked,
  terrainSolids,
  type Solid,
} from '@/lib/jelajah/engine/camera-volumes';
import { distanceToCollider, PLAYER_RADIUS, resolveMove, sceneColliders, type Collider } from '@/lib/jelajah/engine/collision';
import { CAMERA_TARGET_HEIGHT, orbitCameraPosition, orbitDistance, ORBIT_LIMITS } from '@/lib/jelajah/engine/orbit';
import { SCENES } from '@/lib/jelajah/scenes';
import { boundaryDecor } from '@/lib/jelajah/engine/surroundings';
import type { HouseDef } from '@/lib/jelajah/scenes/types';
import * as volumes from '@/lib/jelajah/engine/camera-volumes';

const deg = (d: number) => (d * Math.PI) / 180;
const ASPECTS = { phone: 390 / 780, landscape: 844 / 326, desktop: 1440 / 836 } as const;

/** True when the player can really stand at `feet`: clear of every collider. */
function standable(feet: readonly [number, number], colliders: readonly Collider[]): boolean {
  return colliders.every((c) => distanceToCollider(c, feet[0], feet[1]) >= PLAYER_RADIUS - 1e-6);
}

describe('solids', () => {
  const house: HouseDef = { x: 0, z: 0, rotation: 0, width: 6, depth: 5, floorHeight: 1.7, wallHeight: 2.3, roofHeight: 3.4 };

  it('a house is its body up to the eaves and its roof with the overhang up to the ridge', () => {
    const [body, roof] = houseSolids(house);
    expect(body.yMax).toBe(4);
    expect(roof.yMin).toBeLessThan(4);
    expect(roof.yMax).toBeGreaterThanOrEqual(4 + 3.4);
    expect(roof.shape.kind === 'box' && roof.shape.halfW).toBeGreaterThan(3.5);
  });

  it.each(SCENES.map((s) => [s.slug, s] as const))('%s: every player collider has a solid; no camera-area walls any more', (_slug, scene) => {
    const solids = cameraSolids(scene, true);
    const colliders = sceneColliders(scene, true);
    const structures = scene.structures ?? [];
    const extra = structures.filter((s) => s.kind === 'mountain' || s.kind === 'terraces').length + 2 * structures.filter((s) => s.kind === 'boat').length;
    // Phase 39: a warung is roofed too (the stall, then its wider awning above the chest). Phase 40: a court is flat
    // (one solid: its sign, the same footprint as its collider); Phase 41: the engklek court too.
    const roofed = [scene.centrepiece, scene.gamePavilion, ...(scene.gameSpots ?? [])].filter((p) => p && p.style !== 'arena' && p.style !== 'egrang' && p.style !== 'lapangan' && p.style !== 'engklek').length;
    const doubled = scene.houses.length + scene.stands.length + roofed + (scene.gameSoon ? 1 : 0) + (scene.gate ? 1 : 0);
    expect(solids.length).toBe(colliders.length + doubled + extra);
    expect(cameraSolids(scene, false).length).toBeLessThanOrEqual(solids.length);
  });

  it('the Phase 34 collision is gone: no ray clearance, lift or camera-area walls are exported', () => {
    for (const name of ['resolveCamera', 'clearDistance', 'cameraAreaWalls', 'MIN_CAMERA_DISTANCE', 'LIFT_STEP', 'MAX_LIFT_PITCH', 'CAMERA_CLEARANCE']) {
      expect(name in volumes).toBe(false);
    }
  });
});

describe('height clamp', () => {
  const cone: Solid = { kind: 'cone', x: 0, z: -60, radius: 20, y0: 0, y1: 30 };
  const terrace: Solid = { kind: 'prism', shape: { kind: 'box', x: 10, z: 0, halfW: 5, halfD: 5, rotation: 0 }, yMin: 0, yMax: 2.4 };

  it('the floor is the ground, a terrace top or a mountain slope, plus the clearance', () => {
    expect(cameraFloor([], 3, 4)).toBe(CAMERA_GROUND_CLEARANCE);
    expect(cameraFloor([terrace], 10, 1)).toBeCloseTo(2.4 + CAMERA_GROUND_CLEARANCE, 9);
    expect(cameraFloor([cone], 0, -60)).toBeCloseTo(30 + CAMERA_GROUND_CLEARANCE, 9);
    expect(cameraFloor([cone], 0, -50)).toBeCloseTo(15 + CAMERA_GROUND_CLEARANCE, 9);
    expect(cameraFloor([cone], 0, -30)).toBe(CAMERA_GROUND_CLEARANCE);
  });

  it('only a camera below the floor moves, and only straight up', () => {
    expect(clampCameraHeight({ x: 0, y: 5, z: -50 }, [cone])).toEqual({ x: 0, y: 15 + CAMERA_GROUND_CLEARANCE, z: -50 });
    const free = { x: 0, y: 20, z: -50 };
    expect(clampCameraHeight(free, [cone])).toBe(free);
  });
});

describe.each(SCENES.map((s) => [s.slug, s] as const))('%s', (_slug, scene) => {
  const terrain = terrainSolids(scene);

  for (const tier of ['full', 'lite'] as const) {
    const solids = cameraSolids(scene, tier === 'full');
    const colliders = sceneColliders(scene, tier === 'full');

    it(`${tier}: wherever the player can stand, the player's chest is outside every solid`, () => {
      const { minX, maxX, minZ, maxZ } = scene.walkable;
      for (let x = minX; x <= maxX; x += 0.5) {
        for (let z = minZ; z <= maxZ; z += 0.5) {
          const feet = resolveMove([x, z], [0, 0], colliders, scene.walkable);
          if (!standable(feet, colliders)) continue;
          expect(insideSolid({ x: feet[0], y: CAMERA_TARGET_HEIGHT, z: feet[1] }, solids, 0)).toBe(false);
        }
      }
    });
  }

  it('the default view at the spawn point is exactly the framed Phase 12 view (every viewport)', () => {
    for (const aspect of Object.values(ASPECTS)) {
      const frame = frameCamera(aspect, spawnFramePoints(scene));
      const p = clampCameraHeight(orbitCameraPosition([scene.spawn.x, scene.spawn.z], 0, frame.pitch, frame.distance, frame.fov), terrain);
      expect(p.x).toBeCloseTo(scene.spawn.x + frame.offset.x, 9);
      expect(p.y).toBeCloseTo(frame.offset.y, 9);
      expect(p.z).toBeCloseTo(scene.spawn.z + frame.offset.z, 9);
    }
  });

  it('the camera never moves by itself: from any walkable position, yaw, pitch and zoom it is the orbit pose, above the floor', () => {
    const frame = frameCamera(ASPECTS.phone, spawnFramePoints(scene));
    const { minX, maxX, minZ, maxZ } = scene.walkable;
    let checked = 0;
    let lifted = 0;
    for (let x = minX + 0.4; x <= maxX; x += 3) {
      for (let z = minZ + 0.4; z <= maxZ; z += 3) {
        for (let yawDeg = 0; yawDeg < 360; yawDeg += 45) {
          for (const pitch of [ORBIT_LIMITS.minPitch, ORBIT_LIMITS.defaultPitch, ORBIT_LIMITS.maxPitch]) {
            for (const zoom of [0.01, 1, 100]) {
              const distance = orbitDistance(frame.distance, zoom);
              const want = orbitCameraPosition([x, z], deg(yawDeg), pitch, distance, frame.fov);
              const got = clampCameraHeight(want, terrain);
              const floor = cameraFloor(terrain, want.x, want.z);
              expect(got.x).toBe(want.x);
              expect(got.z).toBe(want.z);
              expect(got.y).toBe(Math.max(want.y, floor));
              expect(got.y).toBeGreaterThanOrEqual(CAMERA_GROUND_CLEARANCE);
              if (got.y !== want.y) lifted += 1;
              checked += 1;
            }
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
    // Only provinces with terraces or a mountain ever lift the camera, and only over that terrain.
    if (terrain.length === 0) expect(lifted).toBe(0);
  });

  it('a camera inside a house (body or roof) is detected; the first-view cameras are not inside anything', () => {
    const solids = cameraSolids(scene, true);
    for (const h of scene.houses) {
      expect(insideSolid({ x: h.x, y: h.floorHeight + h.wallHeight / 2, z: h.z }, solids)).toBe(true);
      expect(insideSolid({ x: h.x, y: h.floorHeight + h.wallHeight + h.roofHeight * 0.3, z: h.z }, solids)).toBe(true);
    }
    for (const aspect of Object.values(ASPECTS)) {
      const frame = frameCamera(aspect, spawnFramePoints(scene));
      const cam = { x: scene.spawn.x + frame.offset.x, y: frame.offset.y, z: scene.spawn.z + frame.offset.z };
      expect(insideSolid(cam, solids)).toBe(false);
    }
  });
});

describe('Phase 36: is anything between the camera and the player?', () => {
  const wall: Solid = { kind: 'prism', shape: { kind: 'box', x: 0, z: -5, halfW: 3, halfD: 0.5, rotation: 0 }, yMin: 0, yMax: 4 };

  it('a segment through a solid is blocked, one beside or above it is not; the margin starts earlier', () => {
    expect(segmentBlocked({ x: 0, y: 1, z: 0 }, { x: 0, y: 1, z: -10 }, [wall], 0)).toBe(true);
    expect(segmentBlocked({ x: 5, y: 1, z: 0 }, { x: 5, y: 1, z: -10 }, [wall], 0)).toBe(false);
    expect(segmentBlocked({ x: 0, y: 6, z: 0 }, { x: 0, y: 6, z: -10 }, [wall], 0)).toBe(false);
    expect(segmentBlocked({ x: 3.3, y: 1, z: 0 }, { x: 3.3, y: 1, z: -10 }, [wall], 0)).toBe(false);
    expect(segmentBlocked({ x: 3.3, y: 1, z: 0 }, { x: 3.3, y: 1, z: -10 }, [wall], 0.5)).toBe(true);
    // Short of the wall: not blocked.
    expect(segmentBlocked({ x: 0, y: 1, z: 0 }, { x: 0, y: 1, z: -3 }, [wall], 0)).toBe(false);
  });

  it.each(SCENES.map((s) => [s.slug, s] as const))('%s: tree canopies are occluders; the first view needs no see-through', (_slug, scene) => {
    const occ = occluderSolids(scene, true, boundaryDecor(scene));
    expect(occ.length).toBeGreaterThan(cameraSolids(scene, true).length);
    for (const aspect of Object.values(ASPECTS)) {
      const frame = frameCamera(aspect, spawnFramePoints(scene));
      const cam = { x: scene.spawn.x + frame.offset.x, y: frame.offset.y, z: scene.spawn.z + frame.offset.z };
      for (const y of [0.3, 1.1, 1.9]) expect(segmentBlocked(cam, { x: scene.spawn.x, y, z: scene.spawn.z }, occ)).toBe(false);
    }
  });

  it.each(SCENES.filter((s) => s.slug !== 'kepulauan-riau').map((s) => [s.slug, s] as const))('%s: standing in front of a house with the camera behind it is detected', (_slug, scene) => {
    const occ = occluderSolids(scene, true, boundaryDecor(scene));
    const frame = frameCamera(ASPECTS.phone, spawnFramePoints(scene));
    let found = 0;
    for (const h of scene.houses) {
      const d = h.depth / 2 + 2.2;
      const feet = [h.x + Math.sin(h.rotation) * d, h.z + Math.cos(h.rotation) * d] as const;
      const cam = orbitCameraPosition(feet, h.rotation + Math.PI, deg(25), frame.distance, frame.fov);
      if (segmentBlocked(cam, { x: feet[0], y: 1.1, z: feet[1] }, occ)) found += 1;
    }
    expect(found).toBeGreaterThan(0);
  });
});
