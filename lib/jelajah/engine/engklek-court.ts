/**
 * The "Lapangan Engklek" game spot of the villages (Phase 41): an engklek court drawn in chalk on a patch of packed
 * earth, flat on the ground (no collider: the player walks over it), and a small sign on a post in front of the base
 * line, the same technique as the Galasin court (court.ts): the sign is the spot's only collider and camera solid. Its
 * numbers live here, so the geometry (lib/jelajah/three/village-geometry.ts `addEngklekCourt`), the colliders, the camera
 * solids and the sign's text plane read the same ones. Pure, no three.js.
 *
 * Local frame: x across the court, z along it; the base line is at local +z (rotation 0 = the base on the south side),
 * the head (the half circle, box 9) at local −z. The layout is the game's (lib/games/engklek/court.ts): rows 1 to 6
 * (single, single, single, double, single, double), then the head, each box `box` metres.
 */
import type { BoxCollider } from './collision';
import { courtPoint, VILLAGE_COURT } from './court';
import type { PavilionDef } from '@/lib/jelajah/scenes/types';

export const VILLAGE_ENGKLEK = {
  /** One box (metres): a single box is box × box, a double row 2 box wide. */
  box: 0.55,
  /** Rows below the head. */
  rows: 6,
  /** Earth patch margin beyond the lines, the chalk width and the heights (as the Galasin court). */
  margin: 0.15,
  chalk: 0.05,
  // Phase 44: 0.024, not 0.02: the plaza rim lies at 0.02 and Sulawesi Selatan's court overlaps it (coplanar = z-fighting)
  earthY: 0.024,
  chalkY: 0.03,
  /** The sign: the same board as the Galasin court's, centred in front of the base line. */
  signGap: 0.45,
  sign: VILLAGE_COURT.sign,
} as const;

/** The court's length (base line to the top of the head) and width (the double rows), metres. */
export const ENGKLEK_LENGTH = (VILLAGE_ENGKLEK.rows + 1) * VILLAGE_ENGKLEK.box;
export const ENGKLEK_WIDTH = 2 * VILLAGE_ENGKLEK.box;

/** Local z of the base line (+z) and of a court row's lower edge (row 1 starts at the base line). */
export function engklekRowZ(rowEdge: number): number {
  return ENGKLEK_LENGTH / 2 - rowEdge * VILLAGE_ENGKLEK.box;
}

/** Where the sign's post stands (local). */
export const ENGKLEK_SIGN_AT = { x: 0, z: ENGKLEK_LENGTH / 2 + VILLAGE_ENGKLEK.signGap } as const;

/** The court's area (the interaction target and the "no decor under it" area; NOT a collider). */
export function engklekArea(p: PavilionDef): BoxCollider {
  return { kind: 'box', x: p.x, z: p.z, halfW: ENGKLEK_WIDTH / 2, halfD: ENGKLEK_LENGTH / 2, rotation: p.rotation };
}

/** The sign's footprint: the spot's only collider and the footprint of its camera solid. */
export function engklekSignCollider(p: PavilionDef): BoxCollider {
  const [x, z] = courtPoint(p, ENGKLEK_SIGN_AT.x, ENGKLEK_SIGN_AT.z);
  return { kind: 'box', x, z, halfW: VILLAGE_ENGKLEK.sign.width / 2 + 0.05, halfD: 0.22, rotation: p.rotation };
}
