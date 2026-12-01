/**
 * Phase 22: the engine was generalised for more provinces, and the Sumatera Selatan pilot must stay exactly
 * as it was (it is also the scene of the concept film). These fingerprints were recorded on `main` BEFORE
 * the Phase 22 changes: the merged village mesh, the water (both tiers), the colliders, the camera framing
 * points and the scene data itself must produce the very same numbers.
 *
 * Phase 34 (intentional changes, listed): `village` = the roofs are closed from below (downward soffits under the
 * houses, stands and the pavilion, for the orbit camera); everything else in the mesh is unchanged, proved by
 * `villageWithoutPhase34` = the old `village`. `scene` = the new `surroundings` data (boundary planting, horizon hills;
 * nothing of it in the first view). Water, colliders and framing are unchanged.
 */
import { describe, expect, it } from 'vitest';
import { spawnFramePoints } from '@/lib/jelajah/engine/camera';
import { sceneColliders } from '@/lib/jelajah/engine/collision';
import { SUMATERA_SELATAN_SCENE as scene } from '@/lib/jelajah/scenes/sumatera-selatan';
import { buildVillageGeometry, buildWaterGeometry } from '@/lib/jelajah/three/village-geometry';
import { hashGeometry, hashJson, withoutSoffits } from './fingerprint-helpers';

/** Recorded on main (6df8fe7) before Phase 22. */
const BEFORE = {
  village: 'fad84d04cb1373ea',
  waterFull: 'ecbca695b3e606ed',
  waterLite: 'f3bfeb6b01f4562c',
  colliders: '90c0c7cb8d6ac4d1',
  framePoints: 'c549b095e848f274',
  scene: '32ac731e448e94a7',
};

/** Phase 34: only these changed, for the reasons above. */
const PHASE_34 = {
  village: '695e5da393ca18b0',
  scene: '1dffef696687a10d',
};

describe('Sumatera Selatan is unchanged by the Phase 22 engine changes', () => {
  const village = buildVillageGeometry(scene);
  const now = {
    village: hashGeometry(village),
    waterFull: hashGeometry(buildWaterGeometry(scene, true)!),
    waterLite: hashGeometry(buildWaterGeometry(scene, false)!),
    colliders: hashJson(sceneColliders(scene, true)),
    framePoints: hashJson(spawnFramePoints(scene)),
    scene: hashJson(scene),
  };

  it('same merged village mesh, water, colliders, camera framing and scene data', () => {
    expect(now).toEqual({ ...BEFORE, ...PHASE_34 });
  });

  it('Phase 34: without the roof undersides the village mesh is exactly the one before', () => {
    expect(hashGeometry(withoutSoffits(village, scene))).toBe(BEFORE.village);
  });
});
