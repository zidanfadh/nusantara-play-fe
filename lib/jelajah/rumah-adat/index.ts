/**
 * Rumah adat registry (Phase 35): one spec per house style, and the pure rules every consumer shares: which stairs a
 * house has, its footprint (player colliders and the camera's body solids), how far its roof reaches (the roof's camera
 * solid) and its ornament level. No three.js (the 2d tier and the engine use it too).
 *
 * To add a style (e.g. Riau's Selaso Jatuh Kembar): a spec file next to these, an entry in RUMAH_ADAT, a builder in
 * lib/jelajah/three/rumah-adat/ registered in its index, and a roof drawing for the 2d illustration.
 */
import type { BoxCollider } from '@/lib/jelajah/engine/collision';
import type { GateDef, HouseDef, HouseStyle } from '@/lib/jelajah/scenes/types';
import { BELAH_BUBUNG } from './belah-bubung';
import { JOGLO } from './joglo';
import { KRONG_BADE } from './krong-bade';
import { RUMAH_LIMAS } from './rumah-limas';
import type { HouseDetail, RumahAdatSpec, RumahAdatStyle, StairSpec } from './types';

export type { HouseDetail, RumahAdatSpec, RumahAdatStyle, StairSpec } from './types';

export const RUMAH_ADAT: Readonly<Record<RumahAdatStyle, RumahAdatSpec>> = {
  'krong-bade': KRONG_BADE,
  'rumah-limas': RUMAH_LIMAS,
  joglo: JOGLO,
  'belah-bubung': BELAH_BUBUNG,
};

export const RUMAH_ADAT_STYLES = Object.keys(RUMAH_ADAT) as RumahAdatStyle[];

export function isRumahAdat(style: HouseStyle | undefined): style is RumahAdatStyle {
  return style !== undefined && style in RUMAH_ADAT;
}

/** The spec of a rumah adat house (throws for the older procedural styles). */
export function rumahAdatSpec(h: Pick<HouseDef, 'style'>): RumahAdatSpec {
  if (!isRumahAdat(h.style)) throw new Error(`not a rumah adat style: ${h.style}`);
  return RUMAH_ADAT[h.style];
}

/** The stairs of a house: none when `stairs: false` (houses standing in the water), otherwise by level. */
export function houseStairs(h: HouseDef): readonly StairSpec[] {
  if (h.stairs === false) return [];
  const spec = rumahAdatSpec(h);
  return h.main ? spec.stairs.main : spec.stairs.small;
}

/**
 * A stair's footprint in the house's local frame: centre and half extents (local x = across the front, z = depth).
 * The foot of a front stair is `run` metres in front of the front wall; a side stair reaches `run` beyond its wall.
 */
export function stairLocalBox(h: Pick<HouseDef, 'width' | 'depth'>, s: StairSpec) {
  const { width: w, depth: d } = h;
  if (s.side === 'front') return { cx: s.at * w, cz: d / 2 + s.run / 2, halfX: s.width / 2, halfZ: s.run / 2 };
  const sign = s.side === 'left' ? -1 : 1;
  return { cx: sign * (w / 2 + s.run / 2), cz: s.at * d, halfX: s.run / 2, halfZ: s.width / 2 };
}

/** Local offset → world point for a house turned by `rotation` (the meshes' rotation.y; same as collision.ts). */
function toWorld(h: Pick<HouseDef, 'x' | 'z' | 'rotation'>, lx: number, lz: number): [number, number] {
  const c = Math.cos(h.rotation);
  const s = Math.sin(h.rotation);
  return [h.x + lx * c + lz * s, h.z - lx * s + lz * c];
}

/**
 * Footprint of a rumah adat house: the body (walls, verandas, balconies, plinth: exactly the house's width × depth)
 * and one box per stair. These are the player colliders and, up to the eaves, the camera's body solids (the chest-width
 * rule: nothing below the eaves is wider than these boxes; tested against the geometry).
 */
export function rumahAdatFootprint(h: HouseDef): BoxCollider[] {
  const out: BoxCollider[] = [{ kind: 'box', x: h.x, z: h.z, halfW: h.width / 2, halfD: h.depth / 2, rotation: h.rotation }];
  for (const s of houseStairs(h)) {
    const b = stairLocalBox(h, s);
    const [x, z] = toWorld(h, b.cx, b.cz);
    out.push({ kind: 'box', x, z, halfW: b.halfX, halfD: b.halfZ, rotation: h.rotation });
  }
  return out;
}

/**
 * The roof's extent for the camera solid: from the lowest eave edge (`bottom`) to above the ridge ornament (`top`),
 * reaching `reach` metres beyond the footprint's body on every side.
 */
export function houseRoofSpan(h: HouseDef): { bottom: number; top: number; reach: number } {
  const spec = rumahAdatSpec(h);
  return {
    bottom: spec.roofBottom(h),
    top: h.floorHeight + h.wallHeight + h.roofHeight + spec.ridgeOrnament + 0.25,
    reach: spec.roofOverhang,
  };
}

/** Ornament level: the rumah utama or a variant, reduced on the lite tier (same silhouettes, fewer pieces). */
export function houseDetail(h: Pick<HouseDef, 'main'>, lite: boolean): HouseDetail {
  if (h.main) {
    return lite
      ? { level: 'main', lite, baluster: 0.44, scallop: 0.7, carving: 'simple' }
      : { level: 'main', lite, baluster: 0.22, scallop: 0.34, carving: 'full' };
  }
  return lite
    ? { level: 'small', lite, baluster: 0, scallop: 0, carving: 'none' }
    : { level: 'small', lite, baluster: 0.44, scallop: 0.6, carving: 'simple' };
}

// ---------------------------------------------------------------------------------------------------------------
// Village gates (gapura), Phase 35: one at the entrance of every village, in the style of its houses.

/** Side of a gate pillar's square footprint (metres). */
export const GATE_PILLAR = 0.7;
/** Default clear opening between the pillars (the entrance path is 2.6 m wide). */
export const GATE_OPENING = 3.6;
/** Underside of the lintel or roof above the opening (metres): well above the player's head. */
export const GATE_CLEAR_HEIGHT = 3.0;
/** Total height of a gate including its roof or crown (metres), per style. */
export const GATE_HEIGHT: Readonly<Record<GateDef['style'], number>> = {
  'krong-bade': 5.0,
  'rumah-limas': 5.4,
  joglo: 5.6,
  'belah-bubung': 5.0,
  bugis: 5.2,
};
/** How far a gate's roof or lintel reaches beyond the pillars along the gate (metres). */
export const GATE_ROOF_REACH = 0.8;

/** Centre x of the two pillars in the gate's local frame. */
export function gatePillarX(g: Pick<GateDef, 'opening'>): number {
  return (g.opening ?? GATE_OPENING) / 2 + GATE_PILLAR / 2;
}

/** The two pillar boxes of a gate (player colliders; the camera's solids up to the lintel). */
export function gateFootprint(g: GateDef): BoxCollider[] {
  const px = gatePillarX(g);
  return [-px, px].map((lx) => {
    const [x, z] = toWorld({ x: g.x, z: g.z, rotation: g.rotation }, lx, 0);
    return { kind: 'box' as const, x, z, halfW: GATE_PILLAR / 2, halfD: GATE_PILLAR / 2, rotation: g.rotation };
  });
}
