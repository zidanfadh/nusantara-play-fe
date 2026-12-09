/**
 * Phase 44: no two surfaces of a village may z-fight. The Joglo's floor showed dark and cream stripes on some GPUs
 * because the plinth's cream body and its dark top band both had a top face exactly at the floor height; which one
 * the depth test kept depended on the GPU's rounding. This test builds every village's meshes (merged village mesh on
 * both tiers, surroundings, water, the game spots' sign text planes) and scans them with `coplanarOverlaps`
 * (tests/jelajah/coplanar-helpers.ts): same-facing triangles of a different colour or material that overlap.
 *
 * Rules (CLAUDE.md "Depth and coplanar surfaces (Phase 44)"):
 * 1. Never coplanar: two overlapping surfaces facing the same way are at least COPLANAR_GAP (1.5 mm) apart, whatever
 *    they are. Exactly coplanar faces fight at ANY depth precision; nothing can allowlist them.
 * 2. Stacked flat surfaces (upward faces: floors on plinths, mats, courts, paths on the ground) and surfaces of
 *    different materials (sign text on its board, water) are at least MIN_GAP (2 cm) apart, unless the pair is an
 *    intentional decal listed in DECALS with its offset (at least DECAL_MIN_OFFSET, 4 mm).
 * Downward faces lower than CAMERA_GROUND_CLEARANCE are skipped (the camera never gets below them). Faces closer than
 * 2 cm that face sideways (trims proud of a wall) are fine: the village's depth resolution is ≤ 0.76 mm up to the fog's
 * end (near 0.5 m, 24-bit depth, 80 m).
 */
import { describe, expect, it } from 'vitest';
import { CAMERA_GROUND_CLEARANCE } from '@/lib/jelajah/engine/camera-volumes';
import { BLOB_SHADOW_Y, MIN_LAYER_OFFSET } from '@/lib/jelajah/engine/depth-layers';
import { spotSignFrame } from '@/lib/jelajah/engine/spot-sign';
import { SCENES } from '@/lib/jelajah/scenes';
import type { SceneDefinition } from '@/lib/jelajah/scenes/types';
import { spotSignGeometry } from '@/lib/jelajah/three/spot-sign';
import { buildSurroundingsGeometry } from '@/lib/jelajah/three/surroundings';
import { buildVillageGeometry, buildWaterGeometry } from '@/lib/jelajah/three/village-geometry';
import { coplanarOverlaps, type Overlap, type ScanMesh } from './coplanar-helpers';

const COPLANAR_GAP = 0.0015;
const MIN_GAP = 0.02;
const DECAL_MIN_OFFSET = MIN_LAYER_OFFSET;

/**
 * Intentional decals: a thin flat layer on top of another surface, `offset` metres above it (the measured gap, ±0.5 mm).
 * `lower` / `upper` match the scanner's labels ("<mesh>: <part>", parts from `Builder.part`, see village-geometry.ts).
 */
const DECALS: { lower: RegExp; upper: RegExp; offset: number; why: string }[] = [
  // The ground layers (village-geometry.ts addGround / addPlazaAndPaths): ground 0, bank 0.012, paths 0.016, plaza rim 0.02, plaza 0.03.
  { lower: /^village: ground$/, upper: /^village: bank$/, offset: 0.012, why: 'sand bank on the grass' },
  { lower: /^village: ground$/, upper: /^village: paths$/, offset: 0.016, why: 'paths on the grass' },
  { lower: /^village: bank$/, upper: /^village: paths$/, offset: 0.004, why: 'paths over the bank' },
  { lower: /^village: bank$/, upper: /^village: plaza rim$/, offset: 0.008, why: 'plaza rim over the bank' },
  { lower: /^village: bank$/, upper: /^village: plaza$/, offset: 0.018, why: 'plaza over the bank' },
  { lower: /^village: plaza rim$/, upper: /^village: plaza$/, offset: 0.01, why: 'plaza disc on its rim' },
  { lower: /^village: paths$/, upper: /^village: plaza$/, offset: 0.014, why: 'plaza over the paths' },
  { lower: /^surroundings$/, upper: /^surroundings$/, offset: 0.012, why: 'the outer ground repeats the bank band' },
  // Courts (engine/court.ts, engine/engklek-court.ts): earth patch, chalk lines above it.
  { lower: /^village: game spot\[\d+\] (lapangan|engklek)$/, upper: /^village: game spot\[\d+\] (lapangan|engklek)$/, offset: 0.006, why: 'chalk lines (0.03) on the court earth (0.024)' },
  { lower: /^village: plaza rim$/, upper: /^village: game spot\[\d+\] (lapangan|engklek)$/, offset: 0.004, why: 'court earth over the plaza rim (Sulawesi Selatan)' },
  { lower: /^village: plaza rim$/, upper: /^village: game spot\[\d+\] (lapangan|engklek)$/, offset: 0.01, why: 'court chalk over the plaza rim (Sulawesi Selatan)' },
  // The gasing arena (village-geometry.ts addArena): two packed-earth discs over the plaza.
  { lower: /^village: plaza$/, upper: /^village: centrepiece arena$/, offset: 0.006, why: 'arena outer disc over the plaza' },
  { lower: /^village: plaza$/, upper: /^village: centrepiece arena$/, offset: 0.012, why: 'arena inner disc over the plaza' },
  { lower: /^village: plaza rim$/, upper: /^village: centrepiece arena$/, offset: 0.016, why: 'arena outer disc over the plaza rim' },
  { lower: /^village: centrepiece arena$/, upper: /^village: centrepiece arena$/, offset: 0.006, why: 'arena inner disc on the outer one' },
  // The egrang practice track (addEgrangTrack): bed, surface, start line and finish checks.
  { lower: /^village: game pavilion egrang$/, upper: /^village: game pavilion egrang$/, offset: 0.01, why: 'track surface on its bed' },
  { lower: /^village: game pavilion egrang$/, upper: /^village: game pavilion egrang$/, offset: 0.012, why: 'start / finish lines on the surface' },
  // Rice terraces (structures.ts addTerraces): the water in each paddy and the bunds' mud.
  { lower: /^village: structure\[\d+\] terraces$/, upper: /^village: structure\[\d+\] terraces$/, offset: 0.008, why: 'paddy water' },
  { lower: /^village: structure\[\d+\] terraces$/, upper: /^village: structure\[\d+\] terraces$/, offset: 0.012, why: 'paddy surface on the terrace step' },
  // The jetty's planks on their stringers (structures.ts addJetty).
  { lower: /^village: structure\[\d+\] jetty$/, upper: /^village: structure\[\d+\] jetty$/, offset: 0.0075, why: 'planks on the stringers' },
  // Water streaks (buildWaterGeometry): lighter strips 1 cm over the water surface.
  { lower: /^water$/, upper: /^water$/, offset: 0.01, why: 'water streaks' },
  // Sign text planes (lib/jelajah/engine/spot-sign.ts) in front of / behind their boards.
  { lower: /^village: game spot\[\d+\] (lapangan|engklek)$/, upper: /^sign (lapangan|engklek)$/, offset: 0.004, why: 'court sign text on its board (both sides)' },
  { lower: /^village: game spot\[\d+\] warung$/, upper: /^sign warung$/, offset: 0.01, why: 'warung name text 1 cm in front of / behind its board' },
  { lower: /^village: game spot\[\d+\] warung$/, upper: /^sign warung$/, offset: 0.005, why: 'warung name text 5 mm in front of / behind the amber stripe' },
];

function meshesOf(scene: SceneDefinition, lite: boolean): ScanMesh[] {
  const meshes: ScanMesh[] = [
    { name: 'village', geometry: buildVillageGeometry(scene, { lite }), material: 'village' },
    { name: 'surroundings', geometry: buildSurroundingsGeometry(scene), material: 'village' },
  ];
  const water = buildWaterGeometry(scene, !lite);
  if (water) meshes.push({ name: 'water', geometry: water, material: 'water' });
  for (const p of [scene.centrepiece, scene.gamePavilion, ...(scene.gameSpots ?? [])]) {
    const f = p && spotSignFrame(p);
    if (p && f) meshes.push({ name: `sign ${p.style}`, geometry: spotSignGeometry(p, f), material: `sign ${p.style}` });
  }
  return meshes;
}

const describeOverlap = (o: Overlap) =>
  `${o.lower} (${o.lowerColor}) under ${o.upper} (${o.upperColor}): gap ${(o.gap * 1000).toFixed(1)} mm, normal ${o.normal.join(',')}, ${o.area.toFixed(3)} m² near ${o.at.join(', ')}`;

const usedDecals = new Set<(typeof DECALS)[number]>();

/** The overlaps that break the rules (empty = the village is clean). */
function coplanarViolations(scene: SceneDefinition, lite: boolean): string[] {
  const found = coplanarOverlaps(meshesOf(scene, lite), { maxGap: MIN_GAP - 0.0005 }); // a 2 cm layer counts as 2 cm
  const bad: string[] = [];
  for (const o of found) {
    if (o.normal[1] < -0.99 && o.at[1] < CAMERA_GROUND_CLEARANCE) continue; // never seen from above the ground
    if (o.gap < COPLANAR_GAP) {
      bad.push(`COPLANAR: ${describeOverlap(o)}`);
      continue;
    }
    const flatStack = o.normal[1] > 0.999;
    const crossMaterial = o.lower.split(':')[0] !== o.upper.split(':')[0] && !(o.lower.startsWith('village') && o.upper.startsWith('surroundings'));
    if (!flatStack && !crossMaterial) continue;
    const decal = DECALS.find((d) => d.lower.test(o.lower) && d.upper.test(o.upper) && Math.abs(d.offset - o.gap) <= 0.0005);
    if (decal) usedDecals.add(decal);
    if (!decal) bad.push(`TOO CLOSE (< ${MIN_GAP * 100} cm, not an allowlisted decal): ${describeOverlap(o)}`);
  }
  return bad;
}

describe('coplanar surfaces (Phase 44)', () => {
  it('every allowlisted decal keeps at least the minimum decal offset', () => {
    for (const d of DECALS) expect(d.offset, d.why).toBeGreaterThanOrEqual(DECAL_MIN_OFFSET);
  });

  describe.each(SCENES.map((s) => [s.slug, s] as const))('%s', (_slug, scene) => {
    it.each([['full', false] as const, ['lite', true] as const])('%s tier: no z-fighting surfaces', (_tier, lite) => {
      expect(coplanarViolations(scene, lite)).toEqual([]);
    });
  });

  it('every allowlisted decal still exists in some village (no stale entries)', () => {
    for (const scene of SCENES) for (const lite of [false, true]) coplanarViolations(scene, lite);
    expect(DECALS.filter((d) => !usedDecals.has(d)).map((d) => d.why)).toEqual([]);
  });

  it('the blob shadows (transparent, no depth write) keep at least 4 mm from every flat surface near the ground', () => {
    const near: number[] = [];
    for (const scene of SCENES) for (const lite of [false, true]) for (const mesh of meshesOf(scene, lite)) {
      if (mesh.name.startsWith('sign')) continue;
      const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i += 3) {
        const ys = [p.getY(i), p.getY(i + 1), p.getY(i + 2)];
        if (Math.max(...ys) - Math.min(...ys) > 1e-5) continue; // only flat triangles
        if (Math.abs(ys[0] - BLOB_SHADOW_Y) < MIN_LAYER_OFFSET - 1e-6) near.push(Math.round(ys[0] * 1e4) / 1e4);
      }
    }
    expect([...new Set(near)]).toEqual([]);
  });

  it('the scanner finds the Phase 44 bug: a slab band over the plinth body (the main-branch Joglo plinth)', async () => {
    const { Builder } = await import('@/lib/jelajah/three/mesh-builder');
    const { Color, Matrix4 } = await import('three');
    const b = new Builder();
    b.part('plinth');
    b.box(new Matrix4(), 9.06, 1.2, 7.66, 0, 0.6, 0, new Color('#f1dfc0'));
    b.box(new Matrix4(), 9.2, 0.12, 7.8, 0, 1.14, 0, new Color('#301005'));
    const found = coplanarOverlaps([{ name: 'house', geometry: b.build(), material: 'village' }], { maxGap: MIN_GAP - 0.0005 }).filter((o) => o.normal[1] > 0.99);
    expect(found).toHaveLength(1);
    expect(found[0].gap).toBe(0);
    expect(found[0].area).toBeCloseTo(9.06 * 7.66, 3);
    expect(found[0].lower).toBe('house: plinth');
  });
});
