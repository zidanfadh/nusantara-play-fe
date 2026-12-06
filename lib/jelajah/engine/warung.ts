/**
 * The "Warung Dapur Rasa" game spot of the villages (Phase 39): a small food stall with a striped awning, procedural
 * (lib/jelajah/three/village-geometry.ts `addWarung`). Its numbers live here, so the geometry, the player collider and
 * the camera solids read the same ones. Pure, no three.js. `PavilionDef.size` is the stall's width (local x); the
 * counter faces local +z (rotation 0 = facing south, towards the first-view camera).
 */
export const WARUNG_STALL = {
  /** Front to back (local z), metres. */
  depth: 2.1,
  counterHeight: 1.0,
  /** Height of the awning's front (lowest) edge and its back edge. */
  eaveFront: 2.2,
  eaveBack: 2.55,
  /** The awning reaches this far beyond the posts at the front and at the back. */
  overhangFront: 0.55,
  overhangBack: 0.2,
  stripes: 7,
} as const;

/** The awning's two colours per village (the same as the game's 2D warung, lib/games/dapur-rasa). */
export const WARUNG_AWNINGS: Readonly<Record<string, readonly [string, string]>> = {
  aceh: ['#2E7D4F', '#F3E6C8'],
  'sumatera-selatan': ['#A6302A', '#F2D27A'],
  'kepulauan-riau': ['#2F6FA3', '#F2EEE4'],
  'jawa-tengah': ['#7A4A26', '#E8D3A8'],
  'sulawesi-selatan': ['#C7652A', '#F2E2C4'],
};

export const WARUNG_FALLBACK_AWNING: readonly [string, string] = ['#B4500F', '#FEF3E2'];
