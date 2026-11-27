/**
 * Phase 30: Krakatau as its own small decorative islet in the Sunda Strait (GVP position), with a smoking cone, on the
 * full and lite tiers; not a province, not pickable, not in any list. Karangetang, Gamalama and Banda Api stay out.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { HEIGHT_MUTED } from '@/components/jelajah/Map3D';
import { hitTest, MAP_CENTER, parseProvinceGeo, pointInPolygon, ringArea } from '@/lib/jelajah/geo';
import {
  ambientMode,
  ISLET_RADIUS,
  KRAKATAU,
  krakatauIslet,
  NATURE_FULL,
  NATURE_LITE,
  placeNature,
  VOLCANOES,
} from '@/lib/jelajah/map-nature';
import { islandScales, lowPolyShapes, slabScale } from '@/lib/jelajah/paper-map';
import { KNOWN_PROVINCES } from '@/lib/jelajah/provinces';
import { buildMapGeometry, KIND, PAPER_SLAB } from '@/lib/jelajah/three/map-geometry';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (p: string) => readFileSync(`${root}${p}`, 'utf8');
const shapes = lowPolyShapes(
  parseProvinceGeo(JSON.parse(read('public/jelajah/geo/indonesia-provinces.json')), KNOWN_PROVINCES).shapes,
);
const islet = krakatauIslet();
const toLonLat = ([x, y]: readonly [number, number]) => [x + MAP_CENTER.lon, y + MAP_CENTER.lat];

describe('Krakatau islet (Phase 30)', () => {
  it('sits at the GVP summit position (6.102° S, 105.423° E) within 0.01°', () => {
    expect(KRAKATAU.name).toBe('Krakatau');
    expect(KRAKATAU.lat).toBeCloseTo(-6.102, 2);
    expect(KRAKATAU.lon).toBeCloseTo(105.423, 2);
    const [lon, lat] = toLonLat([islet.cone.x, islet.cone.y]);
    expect(Math.abs(lon - 105.423)).toBeLessThan(0.01);
    expect(Math.abs(lat - -6.102)).toBeLessThan(0.01);
    // The islet's own centre (vertex mean) is within its radius of the summit.
    const cx = islet.ring.reduce((s, p) => s + p[0], 0) / islet.ring.length;
    const cy = islet.ring.reduce((s, p) => s + p[1], 0) / islet.ring.length;
    expect(Math.hypot(cx - islet.cone.x, cy - islet.cone.y)).toBeLessThan(ISLET_RADIUS * 0.3);
  });

  it('is its own islet: not attached to Sumatra or Java (no province under or near it)', () => {
    expect(hitTest(shapes, [islet.cone.x, islet.cone.y])).toBe(-1);
    for (const p of islet.ring) expect(hitTest(shapes, p)).toBe(-1);
    // Every province vertex keeps clear water to the islet (the Sunda Strait coasts are > 0.15° away).
    let nearest = Infinity;
    for (const s of shapes)
      for (const poly of s.polygons)
        for (const ring of poly)
          for (const v of ring) {
            nearest = Math.min(nearest, Math.hypot(v[0] - islet.cone.x, v[1] - islet.cone.y));
            expect(pointInPolygon(v, [islet.ring])).toBe(false);
          }
    expect(nearest).toBeGreaterThan(ISLET_RADIUS * 1.3 + 0.05);
    expect(ringArea(islet.ring)).toBeGreaterThan(0); // counter-clockwise
  });

  it('has a smoking volcano cone that fits on it', () => {
    expect(islet.cone.volcano).toEqual({ name: 'Krakatau', smoke: true });
    expect(islet.cone.radius).toBeLessThan(ISLET_RADIUS * 0.82);
  });

  it('no province carries a Krakatau cone; only Krakatau has its own islet (Karangetang, Gamalama, Banda Api stay out)', () => {
    for (const options of [NATURE_FULL, NATURE_LITE]) {
      const names = placeNature(shapes, options).flatMap((p) => p.mountains.map((m) => m.volcano?.name));
      expect(names).not.toContain('Krakatau');
    }
    expect(VOLCANOES.filter((v) => v.ownIslet).map((v) => v.name)).toEqual(['Krakatau']);
  });

  it('is in the 3D mesh after the provinces, with a vent, on full and lite; smoke shows on lite and with reduced motion', () => {
    for (const options of [NATURE_FULL, NATURE_LITE]) {
      const decor = [{ name: islet.name, kode: null, polygons: [[islet.ring]], bbox: shapes[0].bbox, anchor: [islet.cone.x, islet.cone.y] as const }];
      const nature = [...placeNature(shapes, options), { mountains: [islet.cone], rivers: [], lakes: [] }];
      const scales = [...islandScales(shapes), [slabScale(Math.abs(ringArea(islet.ring)))]];
      const heights = [...shapes.map(() => HEIGHT_MUTED), HEIGHT_MUTED];
      const g = buildMapGeometry([...shapes, ...decor], heights, PAPER_SLAB, nature, scales);
      expect(g.ranges).toHaveLength(shapes.length + 1);
      const range = g.ranges[shapes.length];
      const kinds = [...g.kinds.slice(range.start, range.start + range.count)];
      expect(kinds).toContain(KIND.top);
      expect(kinds).toContain(KIND.crater);
      expect(g.vents.some((v) => v.shape === shapes.length)).toBe(true);
    }
    expect(ambientMode('lite', false).smoke).toBe('still');
    expect(ambientMode('full', true).smoke).toBe('still');
    expect(ambientMode('full', false).smoke).toBe('rising');
  });

  it('is decoration only: picking, markers, lists and the debug hook know the provinces, never the islet', () => {
    const src = read('components/jelajah/Map3D.tsx');
    expect(src).toContain('const islet = useMemo(() => krakatauIslet(), []);');
    // The picker, markers and rims are given `shapes` (provinces only); the islet lives in `decor`.
    expect(src).toMatch(/<Picker\s+shapes=\{shapes\}/);
    expect(src).not.toMatch(/<Picker\s+shapes=\{\[/);
    expect(src).toMatch(/<DebugHook shapes=\{shapes\}/);
    expect(KNOWN_PROVINCES.some((p) => /krakatau/i.test(p.nama))).toBe(false);
    // The canvas itself is one image for assistive technology; the islet adds no DOM node.
    expect(src).not.toMatch(/krakatau[^\n]*<button/i);
  });
});
