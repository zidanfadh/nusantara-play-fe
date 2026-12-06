/**
 * Phase 35: the village gates (gapura). Every village has one, in the style of its houses (Sulawesi Selatan: its Phase
 * 22 house style), where the entrance path leaves the village through the southern boundary: it straddles the path,
 * stands on the boundary's hedge line outside the walkable area and the camera area, never shows in the first view
 * (any viewport shape), keeps the boundary planting clear, and its geometry stays inside its colliders and solids.
 */
import { describe, expect, it } from 'vitest';
import { gateSolids } from '@/lib/jelajah/engine/camera-volumes';
import { distanceToCollider, sceneColliders } from '@/lib/jelajah/engine/collision';
import { BOUNDARY_ROWS, boundaryDecor, cameraArea, firstViewFrames, GATE_KEEP_CLEAR, inFirstView } from '@/lib/jelajah/engine/surroundings';
import { gateFootprint, gatePillarX, GATE_CLEAR_HEIGHT, GATE_HEIGHT, GATE_OPENING, isRumahAdat } from '@/lib/jelajah/rumah-adat';
import { SCENES } from '@/lib/jelajah/scenes';
import { Builder } from '@/lib/jelajah/three/mesh-builder';
import { addGate } from '@/lib/jelajah/three/rumah-adat/gate';

function gateGeometry(slug: string, lite = false) {
  const scene = SCENES.find((s) => s.slug === slug)!;
  const b = new Builder();
  addGate(b, scene.gate!, scene, lite);
  return b.positions;
}

describe.each(SCENES.map((s) => [s.slug, s] as const))('%s', (slug, scene) => {
  const g = scene.gate!;

  it('has a gate in the style of its houses', () => {
    expect(g).toBeDefined();
    const style = scene.houses[0].style;
    expect(g.style).toBe(isRumahAdat(style) ? style : 'bugis');
    expect(g.rotation).toBeCloseTo(Math.PI, 9); // facing into the village (north)
  });

  it('straddles the entrance path on the southern hedge line, outside the walkable area and the camera area', () => {
    const entrance = scene.paths[0];
    expect(entrance.from[0]).toBe(g.x);
    expect(entrance.to[0]).toBe(g.x);
    expect(g.z).toBeGreaterThan(Math.min(entrance.from[1], entrance.to[1]));
    expect(g.z).toBeLessThan(Math.max(entrance.from[1], entrance.to[1]));
    expect((g.opening ?? GATE_OPENING) - entrance.width).toBeGreaterThan(0.6);
    expect(Math.abs(g.z - (cameraArea(scene).maxZ + BOUNDARY_ROWS.hedge))).toBeLessThan(1);
    expect(g.z).toBeGreaterThan(cameraArea(scene).maxZ);
    expect(g.z).toBeGreaterThan(scene.walkable.maxZ);
  });

  it('never shows in the first view (every vertex, every first-view shape)', () => {
    const frames = firstViewFrames(scene);
    const p = gateGeometry(slug);
    for (let i = 0; i < p.length; i += 3) expect(inFirstView(scene, frames, { x: p[i], y: p[i + 1], z: p[i + 2] })).toBe(false);
  });

  it('its pillars block and the geometry stays inside the gate solids (pillars below the lintel, the roof above)', () => {
    const pillars = gateFootprint(g);
    const cols = sceneColliders(scene, true);
    // the pillars are the last colliders before the Phase 39 game spots (appended after them)
    const spots = scene.gameSpots?.length ?? 0;
    expect(cols.slice(cols.length - 2 - spots, cols.length - spots)).toEqual(pillars);
    const [, , roof] = gateSolids(g);
    const p = gateGeometry(slug);
    for (let i = 0; i < p.length; i += 3) {
      const [x, y, z] = [p[i], p[i + 1], p[i + 2]];
      expect(y).toBeGreaterThanOrEqual(-1e-6);
      expect(y).toBeLessThanOrEqual(GATE_HEIGHT[g.style] + 0.3);
      if (y < GATE_CLEAR_HEIGHT - 0.2) expect(pillars.some((c) => distanceToCollider(c, x, z) <= 0.06)).toBe(true);
      else expect(distanceToCollider(roof.shape, x, z)).toBeLessThanOrEqual(0.06);
    }
    // The opening between the pillars is clear up to the lintel.
    expect(pillars.every((c) => distanceToCollider(c, g.x, g.z) >= gatePillarX(g) - 0.35 - 1e-9)).toBe(true);
  });

  it('the boundary planting keeps clear of the gate', () => {
    for (const d of boundaryDecor(scene)) expect(Math.hypot(d.x - g.x, d.z - g.z)).toBeGreaterThanOrEqual(GATE_KEEP_CLEAR);
  });

  it('the lite tier has fewer pieces (same silhouette)', () => {
    if (g.style === 'bugis') return; // the Phase 22 gable has no lite variant
    expect(gateGeometry(slug, true).length).toBeLessThan(gateGeometry(slug).length);
  });
});
