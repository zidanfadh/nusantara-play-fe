/**
 * Phase 35, step 1: the shared building parts of the rumah adat houses (lib/jelajah/three/rumah-adat/parts.ts) and the
 * pure registry rules (lib/jelajah/rumah-adat/index.ts). Every part must stay inside the box it is meant to fill (the
 * colliders and camera solids are built from those boxes), have the expected number of pieces, and face outward.
 */
import { Color, Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  gateFootprint,
  gatePillarX,
  GATE_OPENING,
  GATE_PILLAR,
  houseDetail,
  houseStairs,
  rumahAdatFootprint,
  RUMAH_ADAT,
  RUMAH_ADAT_STYLES,
  stairLocalBox,
} from '@/lib/jelajah/rumah-adat';
import type { HouseDef } from '@/lib/jelajah/scenes/types';
import { Builder, v } from '@/lib/jelajah/three/mesh-builder';
import {
  archWindow,
  balustrade,
  beam,
  bud,
  crossedFinial,
  curledHorn,
  gableOrnament,
  louvredShutter,
  plinth,
  roofFrustum,
  scallopCount,
  scallops,
  stair,
  stairFrame,
  stiltGrid,
} from '@/lib/jelajah/three/rumah-adat/parts';

const I = new Matrix4();
const C = new Color('#ff8800');

function bounds(b: Builder) {
  const p = b.positions;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3) {
    for (let k = 0; k < 3; k += 1) {
      min[k] = Math.min(min[k], p[i + k]);
      max[k] = Math.max(max[k], p[i + k]);
    }
  }
  return { min, max };
}
const tris = (b: Builder) => b.positions.length / 9;

describe('beam', () => {
  it('runs exactly from a to c with the given cross section', () => {
    const b = new Builder();
    beam(b, I, v(0, 0, 0), v(0, 0, 2), 0.1, 0.2, C);
    const { min, max } = bounds(b);
    expect(min[0]).toBeCloseTo(-0.05, 6);
    expect(max[0]).toBeCloseTo(0.05, 6);
    expect(min[1]).toBeCloseTo(-0.1, 6);
    expect(max[1]).toBeCloseTo(0.1, 6);
    expect(min[2]).toBeCloseTo(0, 6);
    expect(max[2]).toBeCloseTo(2, 6);
    expect(tris(b)).toBe(12);
  });

  it('a vertical beam works too (no degenerate basis) and a zero-length beam adds nothing', () => {
    const b = new Builder();
    beam(b, I, v(1, 0, 1), v(1, 3, 1), 0.2, 0.2, C);
    const { min, max } = bounds(b);
    expect(min[1]).toBeCloseTo(0, 6);
    expect(max[1]).toBeCloseTo(3, 6);
    expect(max[0] - min[0]).toBeCloseTo(0.2, 6);
    const empty = new Builder();
    beam(empty, I, v(1, 1, 1), v(1, 1, 1), 0.2, 0.2, C);
    expect(tris(empty)).toBe(0);
  });
});

describe('stilts and plinth', () => {
  it('a stilt grid has cols × rows stilts from the bottom (in the water) to the top, inside the floor', () => {
    const b = new Builder();
    stiltGrid(b, I, { w: 6, d: 10, cols: 4, rows: 7, top: 2.4, bottom: -1.2, size: 0.26 }, C);
    expect(tris(b)).toBe(4 * 7 * 12);
    const { min, max } = bounds(b);
    expect(min[1]).toBeCloseTo(-1.2, 6);
    expect(max[1]).toBeCloseTo(2.4, 6);
    expect(min[0]).toBeGreaterThanOrEqual(-3 - 1e-6);
    expect(max[2]).toBeLessThanOrEqual(5 + 1e-6);
  });

  it('the plinth with its pilasters and bands never reaches beyond its footprint', () => {
    const b = new Builder();
    plinth(b, I, { w: 9.6, d: 8.4, h: 1, every: 2.4, band: 0.12 }, { body: C, band: C, pilaster: C });
    const { min, max } = bounds(b);
    expect(max[0]).toBeLessThanOrEqual(4.8 + 1e-6);
    expect(min[2]).toBeGreaterThanOrEqual(-4.2 - 1e-6);
    expect(max[1]).toBeCloseTo(1, 6);
  });
});

describe('stairs', () => {
  const house = { width: 8, depth: 6 };
  for (const kind of ['ladder', 'wood', 'masonry'] as const) {
    it(`${kind}: every piece stays inside the stair's box (width × run, ground to the floor plus the railing)`, () => {
      for (const side of ['front', 'left', 'right'] as const) {
        const b = new Builder();
        const s = { side, at: 0.2, width: 1.6, run: 2.2, kind };
        stair(b, stairFrame(I, house, s), kind, { width: s.width, run: s.run, height: 1.9 }, { tread: C, side: C, rail: C, baluster: 0.2, treadTop: C });
        const box = stairLocalBox(house, s);
        const { min, max } = bounds(b);
        const tol = 0.05;
        expect(min[0]).toBeGreaterThanOrEqual(box.cx - box.halfX - tol);
        expect(max[0]).toBeLessThanOrEqual(box.cx + box.halfX + tol);
        expect(min[2]).toBeGreaterThanOrEqual(box.cz - box.halfZ - tol);
        expect(max[2]).toBeLessThanOrEqual(box.cz + box.halfZ + tol);
        expect(min[1]).toBeGreaterThanOrEqual(-1e-6);
        expect(max[1]).toBeLessThan(1.9 + 1.0);
      }
    });
  }

  it('railings with spacing 0 are plain panels (fewer pieces)', () => {
    const a = new Builder();
    const p = new Builder();
    const f = stairFrame(I, house, { side: 'front', at: 0 });
    stair(a, f, 'wood', { width: 1.2, run: 2, height: 1.9 }, { tread: C, side: C, rail: C, baluster: 0.2 });
    stair(p, f, 'wood', { width: 1.2, run: 2, height: 1.9 }, { tread: C, side: C, rail: C, baluster: 0 });
    expect(tris(p)).toBeLessThan(tris(a));
  });
});

describe('balustrade', () => {
  it('two rails and one baluster per spacing; turned balusters have a thicker middle; spacing 0 = one panel', () => {
    const count = (spacing: number, turned = false) => {
      const b = new Builder();
      balustrade(b, I, { a: [0, 0], c: [4, 0], y0: 2, height: 0.9, spacing, turned }, { rail: C, baluster: C });
      return tris(b);
    };
    expect(count(0.25)).toBe(24 + 16 * 12);
    expect(count(0.25, true)).toBe(24 + 16 * 24);
    expect(count(0)).toBe(36);
  });
});

describe('scallops', () => {
  it('one rounded tab per spacing, visible from both sides, hanging below the edge', () => {
    const b = new Builder();
    const a = v(0, 3, 0);
    const c = v(3, 3, 0);
    scallops(b, I, a, c, { spacing: 0.3, depth: 0.16, out: v(0, 0, 1) }, C);
    expect(scallopCount(3, 0.3)).toBe(10);
    expect(tris(b)).toBe(10 * 8);
    const { min, max } = bounds(b);
    expect(max[1]).toBeCloseTo(3, 6);
    expect(min[1]).toBeCloseTo(3 - 0.16, 6);
    // Half of the triangles face +z, half -z (two-sided).
    const n = b.normals;
    let front = 0;
    for (let i = 0; i < n.length; i += 9) if (n[i + 2] > 0.5) front += 1;
    expect(front).toBe(tris(b) / 2);
  });

  it('spacing 0 = a plain strip', () => {
    const b = new Builder();
    scallops(b, I, v(0, 3, 0), v(3, 3, 0), { spacing: 0, depth: 0.16, out: v(0, 0, 1) }, C);
    expect(scallopCount(3, 0)).toBe(0);
    expect(tris(b)).toBe(12);
  });
});

describe('ornaments', () => {
  it('a carved gable ornament has more pieces when carved fully; it stays on its gable', () => {
    const count = (carving: 'full' | 'simple' | 'none') => {
      const b = new Builder();
      gableOrnament(b, I, { base: v(0, 4, 5), halfWidth: 2, height: 2.5, out: v(0, 0, 1), carving }, { gold: C, deep: C, dark: C });
      return { n: tris(b), box: bounds(b) };
    };
    const full = count('full');
    expect(full.n).toBeGreaterThan(count('simple').n);
    expect(count('simple').n).toBeGreaterThan(count('none').n);
    expect(full.box.min[0]).toBeGreaterThanOrEqual(-2 - 1e-6);
    expect(full.box.max[1]).toBeLessThanOrEqual(4 + 2.5 + 1e-6);
    expect(full.box.min[2]).toBeGreaterThan(5 - 0.05);
  });

  it('a curled horn rises and curls; a crossed finial rises above its apex; a bud stands on its point', () => {
    const h = new Builder();
    curledHorn(h, I, { base: v(0, 5, 0), out: v(1, 0, 0), size: 1, thickness: 0.12 }, C);
    expect(bounds(h).max[1]).toBeGreaterThan(5.8);
    expect(bounds(h).max[0]).toBeLessThan(0.85);
    const f = new Builder();
    crossedFinial(f, I, { apex: v(0, 6, 0), along: v(1, 0, 0), length: 1, spread: 0.4, curl: true }, C);
    expect(bounds(f).max[1]).toBeGreaterThan(6.6);
    expect(tris(f)).toBe(4 * 12);
    const d = new Builder();
    bud(d, I, v(0, 7, 0), 0.4, C);
    expect(bounds(d).min[1]).toBeCloseTo(7, 6);
    expect(tris(d)).toBe(8);
  });

  it('an arched window and a louvred shutter stay within their outline on the wall', () => {
    const w = new Builder();
    archWindow(w, I, { base: v(0, 2, 3), out: v(0, 0, 1), w: 0.8, h: 1 }, { frame: C, fill: C });
    const bw = bounds(w);
    expect(bw.max[1]).toBeLessThanOrEqual(2 + 1 + 0.4 + 0.05);
    expect(Math.max(-bw.min[0], bw.max[0])).toBeLessThanOrEqual(0.4 + 0.05);
    expect(bw.min[2]).toBeGreaterThanOrEqual(3);
    const s = new Builder();
    louvredShutter(s, I, { base: v(0, 2, 3), out: v(0, 0, 1), w: 0.5, h: 1.2, slats: 6 }, { panel: C, slat: C });
    expect(bounds(s).max[1]).toBeLessThanOrEqual(3.2 + 0.04);
  });

  it('a roof frustum closes to a ridge when the upper rectangle has no width', () => {
    const b = new Builder();
    const corners = roofFrustum(b, I, { hw: 4, hd: 3, y: 4 }, { hw: 1, hd: 0, y: 7 }, { ns: C, ew: C });
    expect(corners).toHaveLength(8);
    // Front and back are trapezoids (2 triangles each), the sides close to a point (1 each).
    expect(tris(b)).toBe(2 + 1 + 2 + 1);
  });
});

describe('registry (pure)', () => {
  const house = (style: HouseDef['style'], main: boolean, rotation = 0): HouseDef => ({
    x: 10,
    z: -4,
    rotation,
    width: 8,
    depth: 6,
    floorHeight: 2,
    wallHeight: 2.4,
    roofHeight: 3.5,
    style,
    main,
  });

  it('every style has a palette of valid colours, stairs inside their side and a roof reach', () => {
    for (const style of RUMAH_ADAT_STYLES) {
      const spec = RUMAH_ADAT[style];
      expect(spec.style).toBe(style);
      for (const hex of Object.values(spec.palette)) expect(hex).toMatch(/^#[0-9A-F]{6}$/);
      expect(spec.roofOverhang).toBeGreaterThan(0.5);
      for (const s of [...spec.stairs.main, ...spec.stairs.small]) {
        expect(Math.abs(s.at)).toBeLessThan(0.5);
        expect(s.run).toBeGreaterThan(1);
      }
      expect(spec.stairs.small.length).toBeLessThanOrEqual(spec.stairs.main.length);
    }
  });

  it('the footprint is the body plus one box per stair, turned with the house; no stairs in the water', () => {
    for (const style of RUMAH_ADAT_STYLES) {
      const h = house(style, true, 0.7);
      const fp = rumahAdatFootprint(h);
      expect(fp).toHaveLength(1 + houseStairs(h).length);
      expect(fp[0]).toEqual({ kind: 'box', x: 10, z: -4, halfW: 4, halfD: 3, rotation: 0.7 });
      for (const box of fp) expect(box.rotation).toBe(0.7);
      expect(rumahAdatFootprint({ ...h, stairs: false })).toHaveLength(1);
    }
    // A front stair of an unturned house stands right in front of the front wall.
    const krong = rumahAdatFootprint(house('krong-bade', true));
    const s = RUMAH_ADAT['krong-bade'].stairs.main[0];
    expect(krong[1].z - krong[1].halfD).toBeCloseTo(-4 + 3, 9);
    expect(krong[1].x).toBeCloseTo(10 + s.at * 8, 9);
  });

  it('detail levels: the rumah utama has the most ornament; the lite tier has fewer pieces', () => {
    const order = [houseDetail({ main: true }, false), houseDetail({ main: true }, true), houseDetail({ main: false }, false), houseDetail({ main: false }, true)];
    expect(order.map((d) => d.carving)).toEqual(['full', 'simple', 'simple', 'none']);
    expect(order[0].baluster).toBeLessThan(order[1].baluster);
    // On the lite tier the scallops become a plain trim strip (spacing 0), also on the rumah utama.
    expect(order[0].scallop).toBeGreaterThan(0);
    expect(order[1].scallop).toBe(0);
    expect(order[3]).toMatchObject({ baluster: 0, scallop: 0 });
  });

  it('a gate has two pillars either side of the opening, turned with the gate', () => {
    const fp = gateFootprint({ x: 0, z: 36, rotation: Math.PI, style: 'joglo' });
    expect(fp).toHaveLength(2);
    expect(gatePillarX({})).toBeCloseTo(GATE_OPENING / 2 + GATE_PILLAR / 2, 9);
    expect(Math.abs(fp[0].x - fp[1].x)).toBeCloseTo(2 * gatePillarX({}), 9);
    expect(fp[0].z).toBeCloseTo(36, 9);
  });
});
