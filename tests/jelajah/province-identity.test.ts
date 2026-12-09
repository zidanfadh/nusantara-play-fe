/**
 * Phase 23: geometry fingerprints of the other enterable provinces (Sumatera Selatan has its own test,
 * sumatera-selatan-identity.test.ts). Kepulauan Riau and Aceh were recorded on the phase branch BEFORE the Phase 23
 * engine changes (separate game pavilion, egrang practice track) and must stay the same; Jawa Tengah and
 * Sulawesi Selatan were recorded AFTER the change (their sign became the egrang track), so any later change to
 * them is deliberate. Same hashes as the Sumatera Selatan test: merged village mesh, water (both tiers),
 * colliders, camera framing points and the scene data itself.
 *
 * Phase 34 (intentional changes, listed per province in PHASE_34 with the reason): `village` = the roofs are closed
 * from below (downward soffits under the houses, stands and pavilions; in Sulawesi Selatan also the inside of the
 * boat's bulwarks), for the orbit camera. Everything else in the mesh is unchanged: without those faces it hashes to
 * the Phase 23 value (second test). `scene` = the new `surroundings` data (boundary planting, horizon hills; nothing of
 * it in the first view), added per province.
 *
 * Phase 35 (intentional changes, per province in PHASE_35 with the reason): the houses of Aceh, Kepulauan Riau and
 * Jawa Tengah became rumah adat after the design team's references (`village`, `colliders`: the houses and their
 * stairs; `scene`: the house data and decor moved aside), and every village got a gate (`village`, `colliders`,
 * `scene`). For those provinces the Phase 34 soffit check no longer applies (the houses were replaced); instead the
 * village mesh and the colliders built WITHOUT the houses and the gate hash exactly to the values recorded on `main`
 * (8702be2) in WITHOUT_HOUSES, so nothing else in the village moved.
 */
import { describe, expect, it } from 'vitest';
import { spawnFramePoints } from '@/lib/jelajah/engine/camera';
import { sceneColliders } from '@/lib/jelajah/engine/collision';
import { findScene as findCurrentScene } from '@/lib/jelajah/scenes';

/** Phase 39: everything before the Warung Dapur Rasa (appended last) keeps its fingerprint. */
const findScene = (slug: string) => { const s = findCurrentScene(slug); return s ? withoutGameSpots(s) : undefined; };
import { buildVillageGeometry, buildWaterGeometry } from '@/lib/jelajah/three/village-geometry';
import { hashGeometry, hashJson, withoutGameSpots, withoutHouses, withoutSoffits, type Moved } from './fingerprint-helpers';

const FINGERPRINTS: Record<string, Record<string, string | null>> = {
  // Before Phase 23 (unchanged since Phase 22).
  'kepulauan-riau': { village: '5c27eeaf67edf5e9', waterFull: '7978bee38b16435d', waterLite: 'fae696a4f5de7595', colliders: '2ad40af0394e1000', framePoints: '88011e1e05aea363', scene: '4f76e172e95abb29' },
  aceh: { village: 'bca462488707845b', waterFull: null, waterLite: null, colliders: 'f4b5e698a845a382', framePoints: '2e14d356d6d86b4f', scene: 'ad746eb42b447b6d' },
  // After Phase 23 (egrang practice track instead of the "Game segera hadir" sign).
  'jawa-tengah': { village: '7ca8f50f5e1a61f2', waterFull: null, waterLite: null, colliders: 'f4f9bac4dde6254b', framePoints: '918a7dc6ed3fb884', scene: 'b930145a6b048f03' },
  'sulawesi-selatan': { village: 'cdb8a6700dba2f21', waterFull: 'dd627e48b4fccd00', waterLite: 'd5a34cceda81a0b4', colliders: '8b8ace11fa2626ad', framePoints: '30673069de02aa99', scene: '10a744a01106ab22' },
};

/** Phase 34: the fields that changed, per province (reasons in the header). */
const PHASE_34: Record<string, Record<string, string | null>> = {
  'kepulauan-riau': { village: '777b6b780784ac7e', scene: '18c1d1732ec0fce9' },
  aceh: { village: 'f6146993916d1eea', scene: '1fe9a5766a0f6d3e' },
  'jawa-tengah': { village: 'c4df681839cabe88', scene: 'b3a9274dfd025072' },
  'sulawesi-selatan': { village: '3fde5b976bce2f91', scene: '0ca1b434fb5a4cdb' },
};

/**
 * Phase 35: recorded on `main` (8702be2) with `houses: []` (and no gate): the village mesh, the colliders and the
 * blocking decor. (Seeded grass and flower details never block and keep their distance from the houses, so they moved
 * with the houses.)
 */
const WITHOUT_HOUSES: Record<string, { village: string; colliders: string; blockingDecor: string }> = {
  'kepulauan-riau': { village: '7a50db4dea627490', colliders: 'aac9a95bb1e9c97b', blockingDecor: '019aaada85ced0b2' },
  aceh: { village: '847f171fe34f8dc8', colliders: 'd27b6b88f0be152d', blockingDecor: '49f7e3c501c4d2bb' },
  'jawa-tengah': { village: '10785a36763ab074', colliders: '8a88156d7cc2868c', blockingDecor: 'c467313a83a23e34' },
  'sulawesi-selatan': { village: 'f07e0e61ec91086f', colliders: 'cb5eade4d33dc39c', blockingDecor: 'a036a605f2f48eac' },
};

/** Phase 35: blocking decor moved aside for a larger house, per province: [model, old x, old z, new x, new z]. */
const MOVED: Record<string, readonly Moved[]> = {
  'kepulauan-riau': [
    ['plant_bushLarge', 18.4, 11.5, 18.4, 13.6],
    ['pot_large', 11.4, 3.4, 11.2, 1],
  ],
  'jawa-tengah': [
    ['crops_bambooStageA', -18.6, -11, -13.2, -11.4],
    ['pot_large', -10.6, -2.6, -11, 0.3],
  ],
};

/** Phase 35: the fields that changed, per province (reasons in the header and the comments). */
const PHASE_35: Record<string, Record<string, string | null>> = {
  // Krong Bade houses (rumah utama + 2 variants) with their ladders; detail decor kept out of the longer houses.
  aceh: { village: 'a7d6f28e11963137', colliders: '6f86f8e700ca2be8', scene: 'ac91426a0e8deb37' },
  // Joglo houses (rumah utama + 2 variants) with their stairs; a bamboo grove and a pot moved aside (MOVED below).
  'jawa-tengah': { village: '46d6c3e4f55a12dd', colliders: '3e9dd9f0c26c8dde', scene: 'e85808af0c4d6252' },
  // Belah Bubung houses (rumah utama on land + 4 variants, three of them on stilts in the sea) with their stairs; a
  // bush and a pot moved aside (MOVED below). Every entry here also includes the village gate.
  'kepulauan-riau': { village: 'f60ed4012c532995', colliders: '4cd0194e3c24f33f', scene: '478d50b2a0659a1f' },
  // Only the village gate (its houses keep the Phase 22 style: no reference image yet).
  'sulawesi-selatan': { village: 'eee85ff420527cf5', colliders: '39043e6d9ef0fa3e', scene: '2b7c66a0d5278710' },
};

/**
 * Phase 37: the house and gate colours are converted for the neutral village lights (`albedo()` with the display
 * model), so the full village mesh's colours changed where there are rumah adat; the shape equals main
 * (tests/jelajah/village-light-identity.test.ts) and the WITHOUT_HOUSES fingerprints still hold. Sulawesi Selatan's
 * gate keeps its Phase 22 bugis colours (its builder does not use `albedo()`).
 */
const PHASE_37: Record<string, Record<string, string>> = {
  aceh: { village: '6d963f34e0c01b0d' },
  'jawa-tengah': { village: '2b5184caa9badefb' },
  'kepulauan-riau': { village: '4250e52f98862dde' },
};

/**
 * Phase 38: `assets.player` (the unused player.glb, Phase 37 cleanup item) was removed from the scene data; only the
 * scene data hash changes (the test below puts the field back and gets the previous hash).
 */
const PHASE_38: Record<string, Record<string, string>> = {
  'kepulauan-riau': { scene: '0447c645d4fe5989' },
  aceh: { scene: '02415128da974650' },
  'jawa-tengah': { scene: 'd2f7ab5f36cce087' },
  'sulawesi-selatan': { scene: 'f6bc2fd311588b58' },
};

/**
 * Phase 44 (white stripes on the Joglo floor: coplanar surfaces, tests/jelajah/coplanar-surfaces.test.ts): only the
 * `village` mesh changed, and only in the parts that had two surfaces in one plane (a main-vs-branch triangle diff per
 * village is in the Phase 44 report). Water, colliders, camera framing and scene data are unchanged.
 * - aceh: the Krong Bade houses (door 5 mm proud of the bands, the posts in front of the door frame start above it,
 *   gable walls 1 cm behind the wall plane, balustrade panels 1 cm short of the rail ends, turned balusters 0.09) and
 *   the krong-bade gate (lite scallop strip 2 cm short of the band).
 * - jawa-tengah: the Joglo houses (the plinth's top band is a frame round the body, not a slab over it: THE stripes;
 *   corner posts 2 cm beyond the wall box; the stair scroll 0.9 high) and the joglo gate (its pillar caps are plinths).
 * - kepulauan-riau: the Belah Bubung houses (piers stop under the floor slab, veranda posts stand on it, corner posts
 *   2 cm beyond the walls, gable walls from the wall top, the door on the wall face, ridge beams past the finials, the
 *   stair scroll), the belah-bubung gate (top beam 2 cm past the lintel) and the gasing arena (alternate rim logs 2 cm
 *   taller).
 * - sulawesi-selatan: the bugis stairs' steps 1.24 wide (between the stringers).
 */
const PHASE_44: Record<string, Record<string, string>> = {
  aceh: { village: 'ea513192a907cd6f' },
  'jawa-tengah': { village: '5cdf660c23c21f11' },
  'kepulauan-riau': { village: '7ecd61a3884cd898' },
  'sulawesi-selatan': { village: 'a0781b91866350bd' },
};

/** Phase 44: the mesh without houses and gate changed only where the arena's rim logs changed (Kepulauan Riau). */
const PHASE_44_WITHOUT_HOUSES: Record<string, { village: string }> = {
  'kepulauan-riau': { village: '5da17be9da1a639c' },
};

/** Phase 44: Sulawesi Selatan's mesh without soffits and gate differs from Phase 23 only by the bugis steps (1.3 → 1.24 wide). */
const PHASE_44_WITHOUT_SOFFITS: Record<string, string> = { 'sulawesi-selatan': '9545928d33100a2a' };

/** Phase 35: provinces whose houses became rumah adat (Sulawesi Selatan only got its gate). */
const HOUSES_CHANGED = ['aceh', 'jawa-tengah', 'kepulauan-riau'];

describe.each(Object.keys(FINGERPRINTS))('%s fingerprints (Phase 23)', (slug) => {
  it('Phase 35: without the houses and the gate (moved decor put back), the village mesh, colliders and blocking decor are those on main', () => {
    const scene = withoutHouses(findScene(slug)!, MOVED[slug]);
    expect({
      village: hashGeometry(buildVillageGeometry(scene)),
      colliders: hashJson(sceneColliders(scene, true)),
      blockingDecor: hashJson(scene.decor.filter((d) => d.collide !== undefined)),
    }).toEqual({ ...WITHOUT_HOUSES[slug], ...PHASE_44_WITHOUT_HOUSES[slug] });
  });
  if (!HOUSES_CHANGED.includes(slug)) {
    it('Phase 34: without the roof undersides (and the bulwarks) and the Phase 35 gate, the village mesh is exactly the Phase 23 one', () => {
      const scene = { ...findScene(slug)!, gate: undefined };
      expect(hashGeometry(withoutSoffits(buildVillageGeometry(scene), scene))).toBe(PHASE_44_WITHOUT_SOFFITS[slug] ?? FINGERPRINTS[slug].village);
    });
  }

  it('same merged village mesh, water, colliders, camera framing and scene data', () => {
    const scene = findScene(slug)!;
    expect({
      village: hashGeometry(buildVillageGeometry(scene)),
      waterFull: hashGeometry(buildWaterGeometry(scene, true)),
      waterLite: hashGeometry(buildWaterGeometry(scene, false)),
      colliders: hashJson(sceneColliders(scene, true)),
      framePoints: hashJson(spawnFramePoints(scene)),
      scene: hashJson(scene),
    }).toEqual({ ...FINGERPRINTS[slug], ...PHASE_34[slug], ...PHASE_35[slug], ...PHASE_37[slug], ...PHASE_38[slug], ...PHASE_44[slug] });
  });

  it('Phase 38: the scene data differs from Phase 37 only by the removed assets.player', () => {
    const scene = findScene(slug)!;
    const before = { ...FINGERPRINTS[slug], ...PHASE_34[slug], ...PHASE_35[slug], ...PHASE_37[slug] }.scene;
    expect(hashJson({ ...scene, assets: { ...scene.assets, player: '/jelajah/assets/v1/player.glb' } })).toBe(before);
  });
});
