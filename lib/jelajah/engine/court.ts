/**
 * The "Lapangan Galasin" game spot of the villages (Phase 40): a gobak sodor court drawn in chalk on a patch of packed
 * earth, flat on the ground (no collider: the player walks over it), and a small sign on a post in front of the home line
 * (the sign, post and board, is the spot's only collider: the board is at chest height, so the player must not walk
 * through it). Its numbers live here, so the geometry
 * (lib/jelajah/three/village-geometry.ts `addCourt`), the colliders, the camera solids and the sign's text plane read
 * the same ones. Pure, no three.js. Local frame: x across the court (`width`), z along it; the home line is at local +z
 * (rotation 0 = the home line on the south side).
 */
import type { BoxCollider } from './collision';
import type { PavilionDef } from '@/lib/jelajah/scenes/types';

export const VILLAGE_COURT = {
  /** Metres across (local x) and along (local z) the chalk frame. */
  width: 2.6,
  depth: 4.0,
  /** Guard lines across the court (the game's Sedang has 5). */
  lines: 5,
  /** Earth patch margin beyond the frame, the chalk width (metres) and heights above the ground (paths are at 0.016). */
  margin: 0.15,
  chalk: 0.06,
  // Phase 44: 0.024, not 0.02: the plaza rim lies at 0.02 and Sulawesi Selatan's court overlaps it (coplanar = z-fighting)
  earthY: 0.024,
  chalkY: 0.03,
  /** The sign: post position (local: centred in front of the home line, clear of the earth patch), the board. */
  signAt: { x: 0, z: 2.45 },
  sign: { width: 0.95, height: 0.42, centerY: 1.15, tilt: -0.3 },
} as const;

/** The court's packed earth per village (the same as the game's 2D court, components/games/galasin/court-art.ts). */
export const COURT_EARTH: Readonly<Record<string, string>> = {
  aceh: '#C9A875',
  'sumatera-selatan': '#BE9466',
  'kepulauan-riau': '#D8BD8A',
  'jawa-tengah': '#B98D5C',
  'sulawesi-selatan': '#D2AE78',
};
export const COURT_FALLBACK_EARTH = '#C4A070';

/** A local point of the court frame in world x, z. */
export function courtPoint(p: Pick<PavilionDef, 'x' | 'z' | 'rotation'>, lx: number, lz: number): [number, number] {
  const c = Math.cos(p.rotation);
  const s = Math.sin(p.rotation);
  // three.js rotation about +y: x' = x cos + z sin, z' = −x sin + z cos
  return [p.x + lx * c + lz * s, p.z - lx * s + lz * c];
}

/** The court's area (the interaction target and the "no decor under it" area; NOT a collider). */
export function courtArea(p: PavilionDef): BoxCollider {
  return { kind: 'box', x: p.x, z: p.z, halfW: VILLAGE_COURT.width / 2, halfD: VILLAGE_COURT.depth / 2, rotation: p.rotation };
}

/**
 * The sign's footprint (the post and the leaning board, a little wider): the court spot's only collider, and the
 * footprint of its camera solid.
 */
export function courtSignCollider(p: PavilionDef): BoxCollider {
  const [x, z] = courtPoint(p, VILLAGE_COURT.signAt.x, VILLAGE_COURT.signAt.z);
  return { kind: 'box', x, z, halfW: VILLAGE_COURT.sign.width / 2 + 0.05, halfD: 0.22, rotation: p.rotation };
}
