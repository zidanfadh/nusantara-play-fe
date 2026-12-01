/**
 * Kepulauan Riau, after the design team's "Rumah Belah Bubung" render
 * (docs/design/rumah-adat/kepulauan-riau/belah-bubung.jpg): two parallel gable roofs side by side (twin ridges along
 * the front) with gold-trimmed gables, crossed finials and upturned eave ends, scalloped eaves; light-blue walls with
 * yellow louvred shutters and carved panels above them; a recessed front veranda with a yellow balustrade; a stair with
 * red treads between curved cream walls; a raised base of dark wood with cream masonry piers and cream infill panels.
 * Geometry: lib/jelajah/three/rumah-adat/belah-bubung.ts. Only `import type` (pure data).
 */
import type { HouseSize, RumahAdatSpec } from './types';

/**
 * Roof and body proportions: two gable roofs side by side, each over half the depth (ridges along the front), the
 * slopes through the wall tops continued `side` metres beyond the front and back walls, the gables overhanging the side
 * walls by `end`; the front veranda is `veranda` deep and `verandaShare` of the width; scallops hang `scallop` below.
 */
export const BELAH_BUBUNG_ROOF = { side: 0.45, end: 0.45, veranda: 1.7, verandaShare: 0.62, wallInset: 0.06, scallop: 0.14 } as const;

export const BELAH_BUBUNG: RumahAdatSpec = {
  style: 'belah-bubung',
  name: 'Belah Bubung',
  reference: 'docs/design/rumah-adat/kepulauan-riau/belah-bubung.jpg',
  palette: {
    roof: '#D7662B',
    roofShade: '#C4521F',
    trim: '#F4AE52',
    trimDeep: '#E39A3A',
    wood: '#5C3E28',
    woodDark: '#2E1A0E',
    wall: '#93B4D6',
    base: '#EECFA1',
    baseShade: '#E5CDA8',
    accent: '#E2A64E',
    accent2: '#B5452E',
  },
  // Eaves 0.45 m beyond the walls (the ends 0.45 m beyond the gables), the upturned eave ends about 0.3 m more.
  roofOverhang: 0.85,
  ridgeOrnament: 1.0,
  roofBottom: (h: HouseSize) => {
    const half = h.depth / 4;
    return h.floorHeight + h.wallHeight - (BELAH_BUBUNG_ROOF.side * h.roofHeight) / half - BELAH_BUBUNG_ROOF.scallop - 0.16;
  },
  stairs: {
    main: [{ side: 'front', at: -0.14, width: 2.3, run: 2.2, kind: 'masonry' }],
    small: [{ side: 'front', at: -0.14, width: 1.9, run: 1.9, kind: 'masonry' }],
  },
};
