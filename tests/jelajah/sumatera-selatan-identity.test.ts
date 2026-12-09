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
 *
 * Phase 35 (intentional changes, listed in PHASE_35): the houses became Rumah Limas after the design team's reference
 * (`village`, `colliders`: the houses and their stairs; `scene`: the house data), and four decor items moved aside for
 * the larger rumah utama (MOVED); the village gate (`village`, `colliders`, `scene`). The Phase 34 soffit check no longer applies
 * (the houses were replaced); instead, without the houses and the gate, the village mesh equals the one on `main`
 * (8702be2), and with the moved decor put back, so do the colliders and the decor list.
 */
import { describe, expect, it } from 'vitest';
import { spawnFramePoints } from '@/lib/jelajah/engine/camera';
import { sceneColliders } from '@/lib/jelajah/engine/collision';
import { SUMATERA_SELATAN_SCENE } from '@/lib/jelajah/scenes/sumatera-selatan';
import { buildVillageGeometry, buildWaterGeometry } from '@/lib/jelajah/three/village-geometry';
import { hashGeometry, hashJson, withoutGameSpots, withoutHouses, type Moved } from './fingerprint-helpers';

/** Phase 39: everything before the Warung Dapur Rasa (appended last) keeps its fingerprint. */
const scene = withoutGameSpots(SUMATERA_SELATAN_SCENE);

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

/** Phase 35: the full fingerprints after the change (reasons above). */
const PHASE_35 = {
  village: 'c5b54ecf2b934d0c',
  colliders: 'b06f729e66be9088',
  scene: '658bfc25005aacab',
};

/**
 * Phase 35: recorded on main (8702be2) with `houses: []`: the village mesh, the colliders and the blocking decor. (The
 * seeded grass and flower details, which never block, keep their distance from the houses, so they moved with them.)
 */
/**
 * Phase 37: the house and gate colours are converted for the neutral village lights (`albedo()`), so the full
 * village mesh's colours changed; its shape equals main (tests/jelajah/village-light-identity.test.ts), and
 * MAIN_WITHOUT_HOUSES still holds.
 */
const PHASE_37 = { village: '0c712fd42bd28544' };

/**
 * Phase 44 (coplanar surfaces, tests/jelajah/coplanar-surfaces.test.ts): only the village mesh changed, in the Rumah
 * Limas houses (wooden-stair newel posts 0.11 wide, balustrade panels 1 cm short of the rail ends, turned balusters
 * 0.09, side balustrades start in front of the wall posts, doors 1 cm above the posts' feet) and the limas gate
 * (pillar caps 3 cm under the pillar tops). Everything without the houses and the gate is unchanged (test below).
 */
const PHASE_44 = { village: '927c5ef8335c155a' };

const MAIN_WITHOUT_HOUSES = { village: 'cd5ba273e02da732', colliders: '58f4b2e92573aad5', blockingDecor: 'e6c6e44fcb93d122' };

/**
 * Phase 38: `assets.player` (the unused player.glb, Phase 37 cleanup item) was removed from the scene data; only the
 * scene data hash changes (the test below puts the field back and gets the Phase 37 hash).
 */
const PHASE_38 = { scene: 'fd0bbca51421ec41' };
const PHASE_37_SCENE = '658bfc25005aacab';

/** Phase 35: decor moved aside for the rumah utama: [model, old x, old z, new x, new z]. */
const MOVED: Moved[] = [
  ['crops_bambooStageA', -18.2, -0.5, -18.6, 2],
  ['plant_bushLarge', -18, -9, -13.6, -11.2],
  ['pot_large', -11.2, -1.6, -12.4, 3.2],
  ['pot_small', -11.6, -0.6, -11.7, 4.1],
];


describe('Sumatera Selatan is unchanged by the Phase 22 engine changes', () => {
  const now = {
    village: hashGeometry(buildVillageGeometry(scene)),
    waterFull: hashGeometry(buildWaterGeometry(scene, true)!),
    waterLite: hashGeometry(buildWaterGeometry(scene, false)!),
    colliders: hashJson(sceneColliders(scene, true)),
    framePoints: hashJson(spawnFramePoints(scene)),
    scene: hashJson(scene),
  };

  it('same merged village mesh, water, colliders, camera framing and scene data', () => {
    expect(now).toEqual({ ...BEFORE, ...PHASE_34, ...PHASE_35, ...PHASE_37, ...PHASE_38, ...PHASE_44 });
  });

  it('Phase 38: the scene data differs from Phase 37 only by the removed assets.player', () => {
    expect(hashJson({ ...scene, assets: { ...scene.assets, player: '/jelajah/assets/v1/player.glb' } })).toBe(PHASE_37_SCENE);
  });

  it('Phase 35: without the houses and the gate, and with the moved decor put back, everything else is as on main', () => {
    const old = withoutHouses(scene, MOVED);
    expect({ village: hashGeometry(buildVillageGeometry(old)), colliders: hashJson(sceneColliders(old, true)), blockingDecor: hashJson(old.decor.filter((d) => d.collide !== undefined)) }).toEqual(
      MAIN_WITHOUT_HOUSES,
    );
  });
});
