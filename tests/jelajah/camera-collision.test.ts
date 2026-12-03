/**
 * Phase 34: camera collision (lib/jelajah/engine/camera-collision.ts). The camera never ends up inside a building or
 * any other solid, never below the ground and never so close that it clips the character's head, in every province,
 * from any player position, yaw, pitch and zoom; the default view at the spawn point is not changed by it.
 */
import { describe, expect, it } from 'vitest';
import { frameCamera, spawnFramePoints } from '@/lib/jelajah/engine/camera';
import {
  CAMERA_CLEARANCE,
  cameraAreaWalls,
  cameraSolids,
  clearDistance,
  houseSolids,
  insideSolid,
  MAX_LIFT_PITCH,
  MIN_CAMERA_DISTANCE,
  resolveCamera,
  type Solid,
} from '@/lib/jelajah/engine/camera-collision';
import { distanceToCollider, PLAYER_RADIUS, resolveMove, sceneColliders, type Collider } from '@/lib/jelajah/engine/collision';
import { CAMERA_TARGET_HEIGHT, orbitCameraPosition, orbitDistance, orbitRayDirection, ORBIT_LIMITS } from '@/lib/jelajah/engine/orbit';
import { SCENES } from '@/lib/jelajah/scenes';
import type { HouseDef } from '@/lib/jelajah/scenes/types';

const deg = (d: number) => (d * Math.PI) / 180;
const ASPECTS = { phone: 390 / 780, landscape: 844 / 326, desktop: 1440 / 836 } as const;

/**
 * True when the player can really stand at `feet`: clear of every collider. (Grid points inside a collider can stay
 * inside after `resolveMove` with no movement; such spots are skipped. Since Phase 35 a player who stands clear never
 * ends up inside a collider: tests/jelajah/bounds-clamp.test.ts.)
 */
function standable(feet: readonly [number, number], colliders: readonly Collider[]): boolean {
  return colliders.every((c) => distanceToCollider(c, feet[0], feet[1]) >= PLAYER_RADIUS - 1e-6);
}

function cameraAt(feet: readonly [number, number], yaw: number, pitch: number, distance: number, fov: number, solids: readonly Solid[]) {
  const r = resolveCamera(feet, pitch, distance, solids, (p) => orbitRayDirection(yaw, p, distance, fov));
  return { ...r, position: orbitCameraPosition(feet, yaw, r.pitch, r.distance, fov) };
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

  it.each(SCENES.map((s) => [s.slug, s] as const))('%s: every player collider has a solid; houses have two', (_slug, scene) => {
    const solids = cameraSolids(scene, true);
    const colliders = sceneColliders(scene, true);
    // Houses, stands, roofed pavilions and the sign: body + roof (or board); every other collider one solid (decor,
    // the boat, the arena, the egrang track); mountains and terraces add solids without colliders.
    // (The boat adds its rig and its bowsprit as two more solids.)
    const structures = scene.structures ?? [];
    const extra = structures.filter((s) => s.kind === 'mountain' || s.kind === 'terraces').length + 2 * structures.filter((s) => s.kind === 'boat').length;
    const roofed = [scene.centrepiece, scene.gamePavilion].filter((p) => p && p.style !== 'arena' && p.style !== 'egrang').length;
    // Phase 35: the gate adds its roof above the two pillar solids.
    const doubled = scene.houses.length + scene.stands.length + roofed + (scene.gameSoon ? 1 : 0) + (scene.gate ? 1 : 0);
    expect(solids.length).toBe(colliders.length + doubled + extra + cameraAreaWalls(scene).length);
    const lite = cameraSolids(scene, false);
    expect(lite.length).toBeLessThanOrEqual(solids.length);
  });
});

describe('clearDistance', () => {
  const wall: Solid = { kind: 'prism', shape: { kind: 'box', x: 0, z: -5, halfW: 3, halfD: 0.5, rotation: 0 }, yMin: 0, yMax: 4 };
  const origin = { x: 0, y: CAMERA_TARGET_HEIGHT, z: 0 };

  it('stops in front of a wall on the ray, with the clearance', () => {
    const d = clearDistance(origin, { x: 0, y: 0, z: -1 }, 20, [wall]);
    expect(d).toBeCloseTo(4.5 - CAMERA_CLEARANCE, 9);
  });

  it('passes over a wall the rising ray clears, and beside it', () => {
    const up = { x: 0, y: Math.sin(deg(60)), z: -Math.cos(deg(60)) };
    expect(clearDistance(origin, up, 20, [wall])).toBe(20);
    expect(clearDistance(origin, { x: 1, y: 0, z: 0 }, 20, [wall])).toBe(20);
  });

  it('a turned box is hit where its turned faces are', () => {
    const turned: Solid = { kind: 'prism', shape: { kind: 'box', x: 5, z: 0, halfW: 1, halfD: 1, rotation: Math.PI / 4 }, yMin: 0, yMax: 4 };
    expect(clearDistance(origin, { x: 1, y: 0, z: 0 }, 20, [turned], 0)).toBeCloseTo(5 - Math.SQRT2, 9);
  });

  it('a cone (distant mountain) is hit on its slope, not above it', () => {
    const cone: Solid = { kind: 'cone', x: 0, z: -30, radius: 10, y0: 0, y1: 10 };
    expect(clearDistance(origin, { x: 0, y: 0, z: -1 }, 40, [cone])).toBeLessThan(21);
    const steep = { x: 0, y: Math.sin(deg(45)), z: -Math.cos(deg(45)) };
    expect(clearDistance(origin, steep, 25, [cone])).toBe(25);
  });

  it('a solid around the target itself is ignored (nothing the camera can do about it)', () => {
    const around: Solid = { kind: 'prism', shape: { kind: 'circle', x: 0, z: 0, r: 2 }, yMin: 0, yMax: 4 };
    expect(clearDistance(origin, { x: 0, y: 0.5, z: 0.866 }, 10, [around])).toBe(10);
  });
});

describe.each(SCENES.map((s) => [s.slug, s] as const))('%s', (_slug, scene) => {
  for (const tier of ['full', 'lite'] as const) {
    const solids = cameraSolids(scene, tier === 'full');
    const colliders = sceneColliders(scene, tier === 'full');

    it(`${tier}: wherever the player can stand, the orbit target (the chest) is outside every solid`, () => {
      const { minX, maxX, minZ, maxZ } = scene.walkable;
      for (let x = minX; x <= maxX; x += 0.5) {
        for (let z = minZ; z <= maxZ; z += 0.5) {
          const feet = resolveMove([x, z], [0, 0], colliders, scene.walkable);
          if (!standable(feet, colliders)) continue;
          expect(insideSolid({ x: feet[0], y: CAMERA_TARGET_HEIGHT, z: feet[1] }, solids, 0)).toBe(false);
        }
      }
    });

    it(`${tier}: the default view at the spawn point is not changed by the collision (every viewport)`, () => {
      for (const aspect of Object.values(ASPECTS)) {
        const frame = frameCamera(aspect, spawnFramePoints(scene));
        const r = resolveCamera([scene.spawn.x, scene.spawn.z], frame.pitch, frame.distance, solids, (p) =>
          orbitRayDirection(0, p, frame.distance, frame.fov),
        );
        expect(r).toEqual({ pitch: frame.pitch, distance: frame.distance });
      }
    });

    it(`${tier}: from any walkable position, yaw, pitch and zoom the camera is outside every solid, above the ground and clear of the head`, () => {
      const frame = frameCamera(ASPECTS.phone, spawnFramePoints(scene));
      const { minX, maxX, minZ, maxZ } = scene.walkable;
      let checked = 0;
      for (let x = minX + 0.4; x <= maxX; x += 2) {
        for (let z = minZ + 0.4; z <= maxZ; z += 2) {
          // Where the player can really stand (pushed out of colliders like when walking).
          const feet = resolveMove([x, z], [0, 0], colliders, scene.walkable);
          if (!standable(feet, colliders)) continue;
          for (let yawDeg = 0; yawDeg < 360; yawDeg += 45) {
            for (const pitch of [ORBIT_LIMITS.minPitch, ORBIT_LIMITS.defaultPitch, ORBIT_LIMITS.maxPitch]) {
              for (const zoom of [0.01, 1, 100]) {
                const distance = orbitDistance(frame.distance, zoom);
                const cam = cameraAt(feet, deg(yawDeg), pitch, distance, frame.fov, solids);
                expect(insideSolid(cam.position, solids, 0)).toBe(false);
                expect(cam.position.y).toBeGreaterThan(CAMERA_TARGET_HEIGHT);
                expect(cam.distance).toBeGreaterThanOrEqual(MIN_CAMERA_DISTANCE - 1e-9);
                expect(cam.distance).toBeLessThanOrEqual(ORBIT_LIMITS.maxDistance + 10);
                expect(cam.pitch).toBeGreaterThanOrEqual(pitch);
                expect(cam.pitch).toBeLessThanOrEqual(Math.max(pitch, MAX_LIFT_PITCH) + 1e-9);
                checked += 1;
              }
            }
          }
        }
      }
      expect(checked).toBeGreaterThan(1000);
    });
  }

  it('standing with the back to a house wall, the camera moves in front of the wall or rises over the roof', () => {
    const solids = cameraSolids(scene, true);
    const colliders = sceneColliders(scene, true);
    const frame = frameCamera(ASPECTS.desktop, spawnFramePoints(scene));
    let tested = 0;
    for (const h of scene.houses) {
      // Just outside the back wall (local -z), the camera looking at the wall's back = towards the house. Only houses
      // whose back the player can reach (not the stilt houses in the sea).
      const back = h.depth / 2 + 0.36;
      const wanted = [h.x - Math.sin(h.rotation) * back, h.z - Math.cos(h.rotation) * back] as const;
      const feet = resolveMove(wanted, [0, 0], colliders, scene.walkable);
      if (Math.hypot(feet[0] - wanted[0], feet[1] - wanted[1]) > 0.3) continue;
      tested += 1;
      const yaw = h.rotation; // the camera offset points along (sin yaw, cos yaw): towards the house
      const cam = cameraAt(feet, yaw, deg(25), frame.distance, frame.fov, solids);
      expect(insideSolid(cam.position, solids, 0)).toBe(false);
      expect(cam.pitch > deg(25) || cam.distance < frame.distance).toBe(true);
    }
    if (scene.slug !== 'kepulauan-riau') expect(tested).toBeGreaterThan(0);
  });
});
