/**
 * Village gates (gapura), Phase 35: one where the entrance path leaves each village through the southern boundary, in
 * the style of the village's houses. Local frame: x across the path (the pillars at ±gatePillarX), +z facing into the
 * village. Two pillars, a lintel and a small roof or crown:
 * - krong-bade: dark posts on cream footings, a steep gable roof with carved gold gables facing the path;
 * - rumah-limas: dark posts, a hipped skirt with curled corners and scalloped eaves, a steep upper roof with horns and buds;
 * - joglo: cream masonry piers with dark bands, a low hip roof and a brunjung with gold lines and a crown;
 * - belah-bubung: cream piers on a dark base, a light-blue lintel, two parallel gables with crossed finials;
 * - bugis (Sulawesi Selatan, no reference yet): wooden posts and the Phase 22 tiered front gable with crossed timbers,
 *   in the scene's house colours.
 * Merged into the village mesh (no extra draw call). Only imported by lib/jelajah/three/* (three.js isolation).
 */
import { Color, Matrix4 } from 'three';
import { gatePillarX, GATE_CLEAR_HEIGHT, GATE_HEIGHT, GATE_PILLAR, houseDetail, RUMAH_ADAT } from '@/lib/jelajah/rumah-adat';
import type { GateDef, SceneDefinition } from '@/lib/jelajah/scenes/types';
import { addGableRoof, GABLE_STYLES } from '../house-roofs';
import type { Builder } from '../mesh-builder';
import { placement, v } from '../mesh-builder';
import { villageLights } from '@/lib/jelajah/engine/village-light';
import { albedo, gableRoof, gableWall, rakeBoards, soffit } from './common';
import { beam, bud, crossedFinial, curledHorn, frustumTrims, gableOrnament, plinth, roofFrustum, scallops } from './parts';

export function addGate(b: Builder, g: GateDef, scene: SceneDefinition, lite: boolean) {
  const m = placement(g.x, g.z, g.rotation);
  const px = gatePillarX(g);
  const SX = px + GATE_PILLAR / 2; // outer edge of the pillars
  const CH = GATE_CLEAR_HEIGHT;
  const H = GATE_HEIGHT[g.style];
  const D = houseDetail({ main: true }, lite);

  if (g.style === 'bugis') {
    const c = scene.colors;
    for (const s of [-1, 1]) {
      b.box(m, GATE_PILLAR, 0.3, GATE_PILLAR, s * px, 0.15, 0, new Color(c.housePost).multiplyScalar(0.8));
      b.box(m, 0.42, CH, 0.42, s * px, CH / 2, 0, new Color(c.housePost));
    }
    b.box(m, 2 * SX, 0.26, 0.5, 0, CH + 0.13, 0, new Color(c.houseFloor));
    addGableRoof(b, m, { x: g.x, z: g.z, rotation: g.rotation, width: 2 * SX - 0.3, depth: 0.7, floorHeight: 0, wallHeight: CH + 0.26, roofHeight: H - CH - 0.6 }, c, {
      ...GABLE_STYLES.bugis,
      overhang: 0.4,
      endOverhang: 0.35,
      crossedEnds: 1.1,
    });
    return;
  }

  const p = RUMAH_ADAT[g.style].palette;
  const lights = villageLights(scene.colors);
  const c = Object.fromEntries(Object.entries(p).map(([k, hex]) => [k, albedo(hex, lights)])) as Record<keyof typeof p, Color>;
  const under = albedo(p.roof, lights).multiplyScalar(0.62);

  switch (g.style) {
    case 'krong-bade': {
      for (const s of [-1, 1]) {
        b.box(m, GATE_PILLAR, 0.3, GATE_PILLAR, s * px, 0.15, 0, c.base);
        b.box(m, 0.42, CH, 0.42, s * px, CH / 2, 0, c.woodDark);
        b.box(m, 0.48, 0.14, 0.48, s * px, CH - 0.5, 0, c.trimDeep);
      }
      b.box(m, 2 * SX, 0.3, 0.5, 0, CH + 0.15, 0, c.wood);
      b.box(m, 2 * SX - 0.8, 0.12, 0.54, 0, CH - 0.02, 0, c.trimDeep);
      // (The scallops hang no lower than 2.8 m: the opening stays clear for the camera too.)
      // (Phase 44: 2 cm short of the band's ends: the plain strip of the lite tier shared their end faces.)
      for (const s of [-1, 1]) scallops(b, m, v(-SX + 0.42, CH + 0.02, s * 0.28), v(SX - 0.42, CH + 0.02, s * 0.28), { spacing: D.scallop, depth: 0.12, out: v(0, 0, s) }, c.trim);
      const y0 = CH + 0.3;
      const roof = gableRoof(b, m, { axis: 'z', halfAlong: 0.3, wallHalf: SX - 0.1, wallY: y0, top: H - 0.15, overhang: 0.45, endOverhang: 0.35, upperShare: 0.5 }, { roof: c.roof, roofUpper: c.roofShade, under });
      for (const a of [0.3, -0.3]) gableWall(b, m, roof.P, { a, halfWidth: SX - 0.1, y0: y0 - 0.1, top: H - 0.25 }, c.wall);
      for (const a of [roof.AE, -roof.AE]) rakeBoards(b, m, roof.rake(a), { width: 0.12, height: 0.14 }, c.trim);
      for (const s of [-1, 1]) gableOrnament(b, m, { base: v(0, y0 + 0.05, s * 0.3), halfWidth: (SX - 0.1) * 0.85, height: (H - 0.15 - y0) * 0.82, out: v(0, 0, s), carving: D.carving }, { gold: c.trim, deep: c.trimDeep, dark: c.wall });
      return;
    }
    case 'rumah-limas': {
      for (const s of [-1, 1]) {
        b.box(m, GATE_PILLAR, 0.24, GATE_PILLAR, s * px, 0.12, 0, c.woodDark);
        b.box(m, 0.4, CH, 0.4, s * px, CH / 2, 0, c.wood);
        b.box(m, 0.5, 0.16, 0.5, s * px, CH - 0.11, 0, c.trim); // (Phase 44: 3 cm under the pillar's top, which met it in one plane)
      }
      b.box(m, 2 * SX, 0.28, 0.5, 0, CH + 0.14, 0, c.wood);
      const lower = { hw: SX + 0.5, hd: 0.85, y: CH + 0.28 };
      const mid = { hw: SX - 0.45, hd: 0.4, y: CH + 0.68 };
      const skirt = roofFrustum(b, m, lower, mid, { ns: c.roof, ew: c.roofShade });
      frustumTrims(b, m, skirt, { hips: false, eaves: true, size: 0.1 }, c.trim);
      soffit(b, m, lower.hw, lower.hd, lower.y - 0.02, under);
      for (const s of [-1, 1]) scallops(b, m, v(-lower.hw, lower.y - 0.05, s * (lower.hd + 0.05)), v(lower.hw, lower.y - 0.05, s * (lower.hd + 0.05)), { spacing: D.scallop, depth: 0.12, out: v(0, 0, s) }, c.trim);
      for (const q of skirt.slice(0, 4)) curledHorn(b, m, { base: q.clone(), out: v(Math.sign(q.x), 0, Math.sign(q.z)).normalize(), size: 0.45, thickness: 0.1 }, c.trim);
      const top = H - 0.75;
      const ridge = mid.hw * 0.55;
      const upper = roofFrustum(b, m, mid, { hw: ridge, hd: 0, y: top }, { ns: c.roof, ew: c.woodDark });
      frustumTrims(b, m, upper, { hips: true, eaves: true, size: 0.1 }, c.trim);
      for (const s of [-1, 1]) curledHorn(b, m, { base: v(s * ridge, top + 0.05, 0), out: v(s, 0, 0), size: 0.7, thickness: 0.12 }, c.trim);
      if (D.carving !== 'none') for (const [x, size] of [[-0.5, 0.3], [0, 0.4], [0.5, 0.3]] as const) bud(b, m, v(x * ridge, top + 0.06, 0), size, c.trim);
      return;
    }
    case 'joglo': {
      for (const s of [-1, 1]) {
        const pm = m.clone().multiply(new Matrix4().makeTranslation(s * px, 0, 0));
        plinth(b, pm, { w: GATE_PILLAR, d: GATE_PILLAR, h: CH, every: 10, band: 0.14 }, { body: c.base, band: c.accent, pilaster: c.baseShade });
      }
      b.box(m, 2 * SX, 0.36, GATE_PILLAR, 0, CH + 0.18, 0, c.base);
      b.box(m, 2 * SX + 0.04, 0.1, GATE_PILLAR + 0.04, 0, CH + 0.03, 0, c.accent);
      const eave = { hw: SX + 0.45, hd: 0.9, y: CH + 0.36 };
      const base = { hw: SX * 0.42, hd: 0.42, y: CH + 0.72 };
      const top = H - 0.55;
      const lower = roofFrustum(b, m, eave, base, { ns: c.roof, ew: c.roofShade });
      frustumTrims(b, m, lower, { hips: true, eaves: true, size: 0.1 }, c.trim);
      const upper = roofFrustum(b, m, base, { hw: SX * 0.12, hd: 0, y: top }, { ns: c.roof, ew: c.roofShade });
      frustumTrims(b, m, upper, { hips: true, eaves: true, size: 0.1 }, c.trim);
      soffit(b, m, eave.hw, eave.hd, eave.y - 0.02, under);
      b.box(m, 0.5, 0.18, 0.3, 0, top + 0.09, 0, c.trim);
      if (D.carving === 'full') for (const s of [-1, 1]) curledHorn(b, m, { base: v(s * 0.2, top + 0.16, 0), out: v(s, 0, 0), size: 0.3, thickness: 0.08 }, c.trim);
      bud(b, m, v(0, top + 0.16, 0), 0.3, c.trimDeep);
      return;
    }
    case 'belah-bubung': {
      for (const s of [-1, 1]) {
        b.box(m, GATE_PILLAR, 0.5, GATE_PILLAR, s * px, 0.25, 0, c.woodDark);
        b.box(m, GATE_PILLAR - 0.1, CH - 0.5, GATE_PILLAR - 0.1, s * px, 0.5 + (CH - 0.5) / 2, 0, c.baseShade);
      }
      b.box(m, 2 * SX, 0.34, 0.5, 0, CH + 0.17, 0, c.wall);
      b.box(m, 2 * SX - 1.6, 0.22, 0.54, 0, CH - 0.05, 0, c.accent);
      const y0 = CH + 0.34;
      const rh = H - 0.6 - y0;
      for (const side of [1, -1]) {
        const mr = m.clone().multiply(new Matrix4().makeTranslation(0, 0, side * 0.4));
        const roof = gableRoof(b, mr, { axis: 'x', halfAlong: SX - 0.2, wallHalf: 0.4, wallY: y0, top: y0 + rh, overhang: 0.12, endOverhang: 0.3 }, { roof: c.roof, roofUpper: c.roofShade, under });
        for (const a of [SX - 0.2, -(SX - 0.2)]) gableWall(b, mr, roof.P, { a, halfWidth: 0.4, y0: y0 - 0.05, top: y0 + rh - 0.1 }, c.accent2.clone().multiplyScalar(0.55));
        for (const a of [roof.AE, -roof.AE]) {
          const rake = roof.rake(a);
          rakeBoards(b, mr, rake, { width: 0.1, height: 0.12 }, c.trim);
          crossedFinial(b, mr, { apex: rake[1].clone(), along: v(Math.sign(a), 0, 0), length: 0.7, spread: 0.42, curl: D.carving === 'full' }, c.trim);
          const corner = rake[side > 0 ? 2 : 0];
          curledHorn(b, mr, { base: corner.clone(), out: v(Math.sign(a) * 0.55, 0, side * 0.83).normalize(), size: 0.32, thickness: 0.08 }, c.trim);
        }
        scallops(b, mr, v(-roof.AE, roof.eaveY - 0.06, side * (roof.CE + 0.04)), v(roof.AE, roof.eaveY - 0.06, side * (roof.CE + 0.04)), { spacing: D.scallop, depth: 0.11, out: v(0, 0, side) }, c.trim);
      }
      beam(b, m, v(-SX - 0.02, CH + 0.36, 0), v(SX + 0.02, CH + 0.36, 0), 0.1, 0.06, c.trim); // (Phase 44: 2 cm beyond the lintel's ends)
      return;
    }
  }
}
