/**
 * Rumah adat (Phase 35): the data model of a house style built after the design team's reference renders
 * (docs/design/rumah-adat/). Pure data, no three.js: the player colliders, the camera solids and the 2d tier read the
 * same numbers as the geometry builders in lib/jelajah/three/rumah-adat/.
 *
 * A house is a `HouseDef` (scene data) whose `style` is one of RUMAH_ADAT_STYLES; `main: true` marks the village's
 * rumah utama (every ornament), the other houses are smaller, simpler variants of the same style.
 */

/** The house styles built after a reference image (one module per style in this folder). */
export type RumahAdatStyle = 'krong-bade' | 'rumah-limas' | 'joglo' | 'belah-bubung';

/** Which side of the house a stair descends from (local frame: front = +z, right = +x). */
export type StairSide = 'front' | 'left' | 'right';

/** How a stair is built: an open wooden ladder, a wooden stair with railings, or a masonry stair between curved walls. */
export type StairKind = 'ladder' | 'wood' | 'masonry';

/**
 * A stair of a house style. `at` = where it stands along its side, as a share of that side's length from the side's
 * centre (-0.5 .. 0.5; along local x for the front, along local z for the sides); `width` = across the stair (side walls
 * or railings included), `run` = how far it reaches out from the wall (metres). The foot stands on the ground, the top
 * at the floor (HouseDef.floorHeight).
 */
export interface StairSpec {
  side: StairSide;
  at: number;
  width: number;
  run: number;
  kind: StairKind;
}

/** Ornament level of one house: the rumah utama (`main`) or a smaller variant (`small`), on the full or the lite tier. */
export interface HouseDetail {
  level: 'main' | 'small';
  lite: boolean;
  /** Spacing of balusters (metres); 0 = a plain panel instead of balusters. */
  baluster: number;
  /** Spacing of the scallops along eaves (metres); 0 = a plain trim strip. */
  scallop: number;
  /** Carved ornaments (gables, ridge, crowns): every piece, a simpler form, or none. */
  carving: 'full' | 'simple' | 'none';
}

/** Colours of a style, sampled from its reference image (sRGB hex). */
export interface RumahAdatPalette {
  roof: string;
  roofShade: string;
  trim: string;
  trimDeep: string;
  wood: string;
  woodDark: string;
  wall: string;
  base: string;
  baseShade: string;
  /** Style-specific accents (shutters, treads, posts …). */
  accent: string;
  accent2: string;
}

/** The size fields of a house the roof rules need (a structural subset of HouseDef). */
export interface HouseSize {
  width: number;
  depth: number;
  floorHeight: number;
  wallHeight: number;
  roofHeight: number;
  main?: boolean;
}

export interface RumahAdatSpec {
  style: RumahAdatStyle;
  /** Internal name for code and docs only; the UI never names a house. */
  name: string;
  /** Reference image (repo path). */
  reference: string;
  palette: RumahAdatPalette;
  /**
   * How far the roof (with its ornaments: curled corners, upturned eave ends) reaches beyond the walls on every side,
   * metres. Used for the roof's camera solid (it starts above the player's chest).
   */
  roofOverhang: number;
  /** Ornament height above the ridge (crowns, finials, horns), metres; part of the roof's camera solid. */
  ridgeOrnament: number;
  /**
   * Height of the lowest edge of the roof (the eaves with their trim), metres above the ground; where the roof's camera
   * solid starts. Always well above the player's chest.
   */
  roofBottom: (h: HouseSize) => number;
  /** Stairs of the rumah utama and of the smaller variants (a variant may have fewer). */
  stairs: { main: readonly StairSpec[]; small: readonly StairSpec[] };
}
