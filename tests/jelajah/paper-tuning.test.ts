/**
 * Phase 30: the paper map tuned closer to the design reference: 1.5x thicker slabs (thinner on small islands), 1.3x
 * mountains and volcano cones, fainter province seams; the 2D map, the bumper and the film follow the thickness.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { HEIGHT_ACTIVE, HEIGHT_MUTED } from '@/components/jelajah/Map3D';
import { ISLAND_EDGE } from '@/components/jelajah/concept/art/MapArt';
import { parseProvinceGeo, pointInPolygon, ringArea } from '@/lib/jelajah/geo';
import { LIFT } from '@/lib/jelajah/map-model';
import { MOUNTAIN_SCALE, NATURE_FULL, placeNature } from '@/lib/jelajah/map-nature';
import { MAP_TOP } from '@/lib/jelajah/paper-camera';
import { ISLAND_SCALE, islandScales, lowPolyShapes, polygonAt, slabScale } from '@/lib/jelajah/paper-map';
import { KNOWN_PROVINCES } from '@/lib/jelajah/provinces';
import { buildMapGeometry, KIND, PAPER_SLAB } from '@/lib/jelajah/three/map-geometry';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (p: string) => readFileSync(`${root}${p}`, 'utf8');
const shapes = lowPolyShapes(
  parseProvinceGeo(JSON.parse(read('public/jelajah/geo/indonesia-provinces.json')), KNOWN_PROVINCES).shapes,
);
const scales = islandScales(shapes);
const byKode = (kode: string) => shapes.findIndex((s) => s.kode === kode);
const largest = (i: number) => polygonAt(shapes[i], shapes[i].anchor);

describe('slab thickness (Phase 30)', () => {
  it('slabs are 1.5x the Phase 28 heights, and the lifts grew with them', () => {
    expect(HEIGHT_ACTIVE).toBeCloseTo(0.42 * 1.5);
    expect(HEIGHT_MUTED).toBeCloseTo(0.26 * 1.5);
    expect(LIFT.hover).toBeCloseTo(0.1 * 1.5);
    expect(LIFT.selected).toBeCloseTo(0.18 * 1.5);
    // The framing keeps room for the tallest thing: active slab + noise + the 1.3x Puncak Jaya + selected lift.
    expect(MAP_TOP).toBeGreaterThanOrEqual(HEIGHT_ACTIVE + PAPER_SLAB.noise + 0.7 * 1.45 * MOUNTAIN_SCALE + LIFT.selected);
  });

  it('slabScale: full from FULL_AREA deg², square-root below, never under MIN', () => {
    expect(slabScale(ISLAND_SCALE.FULL_AREA)).toBe(1);
    expect(slabScale(40)).toBe(1);
    expect(slabScale(ISLAND_SCALE.FULL_AREA / 4)).toBeCloseTo(0.5);
    expect(slabScale(0.001)).toBe(ISLAND_SCALE.MIN);
    expect(slabScale(0)).toBe(ISLAND_SCALE.MIN);
  });

  it('provinces sharing an island share its thickness (Java, Borneo, Sumatra, Papua at full height)', () => {
    for (const kode of ['31', '32', '33', '34', '35', '36', '61', '62', '63', '64', '11', '16', '91']) {
      const i = byKode(kode);
      expect(scales[i][largest(i)], kode).toBe(1);
    }
    // DKI Jakarta is tiny, but part of Java: same height as its neighbours (no hole in the island).
    const jakarta = byKode('31');
    expect(Math.abs(ringArea(shapes[jakarta].polygons[largest(jakarta)][0]))).toBeLessThan(0.1);
  });

  it('small islands are thinner, but never below MIN (readable, not pillars, not flat)', () => {
    const all = scales.flat();
    expect(Math.min(...all)).toBeGreaterThanOrEqual(ISLAND_SCALE.MIN);
    expect(all.filter((s) => s < 1).length).toBeGreaterThan(20);
    // Bali is one island of about 0.5 deg²: thinner than Java, thicker than an islet.
    const bali = byKode('51');
    expect(scales[bali][largest(bali)]).toBeGreaterThan(0.6);
    expect(scales[bali][largest(bali)]).toBeLessThan(1);
  });

  it('the 3D geometry puts every polygon top at height × its island scale', () => {
    const heights = shapes.map((_, i) => (i % 2 ? HEIGHT_ACTIVE : HEIGHT_MUTED));
    const g = buildMapGeometry(shapes, heights, PAPER_SLAB, null, scales);
    const pos = g.basePositions;
    shapes.forEach((shape, i) => {
      const { start, count } = g.ranges[i];
      for (let v = start; v < start + count; v += 3) {
        if (g.kinds[v] !== KIND.top) continue;
        const cx = (pos[v * 3] + pos[v * 3 + 3] + pos[v * 3 + 6]) / 3;
        const cz = (pos[v * 3 + 2] + pos[v * 3 + 5] + pos[v * 3 + 8]) / 3;
        const p = shape.polygons.findIndex((poly) => pointInPolygon([cx, -cz], poly));
        if (p < 0) continue;
        const want = heights[i] * scales[i][p];
        expect(pos[v * 3 + 1]).toBeGreaterThanOrEqual(want - 1e-6);
        expect(pos[v * 3 + 1]).toBeLessThanOrEqual(want + PAPER_SLAB.noise + 1e-6);
      }
    });
  });

  it('the 2D map, the bumper and the film use 1.5x edges and fainter seams', () => {
    const map2d = read('components/jelajah/Map2D.tsx');
    expect(map2d).toContain('const EDGE_RAISED = 0.42;');
    expect(map2d).toContain('const EDGE_MUTED = 0.255;');
    expect(map2d).toContain('islandScales');
    expect(map2d).toMatch(/const SEAM_OPACITY = 0\.2\d?;/);
    expect(read('components/jelajah/Map3D.tsx')).toMatch(/const SEAM_OPACITY = 0\.2\d?;/);
    const bumper = read('components/jelajah/bumper/MapScene.tsx');
    expect(bumper).toContain('const EDGE = 0.39;');
    expect(bumper).toContain('strokeOpacity={0.25}');
    expect(ISLAND_EDGE).toBe(9);
  });
});

describe('mountains and volcanoes 1.3x (Phase 30)', () => {
  const placed = placeNature(shapes, NATURE_FULL).flatMap((p) => p.mountains);
  const volcano = (name: string) => placed.find((m) => m.volcano?.name === name)!;

  it('a volcano with room gets the full 1.3x cone (Kerinci, Merapi, Sinabung; narrow islands keep smaller ones)', () => {
    for (const name of ['Kerinci', 'Merapi', 'Sinabung']) expect(volcano(name).radius, name).toBeCloseTo(0.42 * MOUNTAIN_SCALE);
  });

  it('range mountains reach 1.3x the Phase 28 sizes', () => {
    const range = placed.filter((m) => !m.volcano);
    expect(Math.max(...range.map((m) => m.radius))).toBeGreaterThan(0.48 * 1.15);
    expect(Math.max(...range.map((m) => m.height))).toBeGreaterThan(0.48 * 1.15 * 1.1);
  });
});
