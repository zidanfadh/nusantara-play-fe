/**
 * Jawa Tengah, after the design team's "Rumah Joglo" renders (docs/design/rumah-adat/jawa-tengah/joglo-isometrik.jpg
 * and the front view joglo-depan.jpg): a raised cream masonry plinth with pilasters and dark bands, a wide central
 * stair between curved cream balustrade walls, a front veranda with brown posts and railings, dark walls with
 * gold-framed arched windows and a double door, and the joglo roof: a high, steep, short central pyramid (brunjung)
 * over a wide low-pitched hip roof, orange with gold ridges and edges and a crown (mustaka) on top. Geometry:
 * lib/jelajah/three/rumah-adat/joglo.ts. Only `import type` (pure data).
 */
import type { HouseSize, RumahAdatSpec } from './types';

/**
 * Roof and body proportions: the low hip roof's eave is `eaveDrop` below the wall tops and `overhang` beyond the
 * footprint; it rises `lowerShare` of roofHeight to the foot of the brunjung, whose base is `brunjung` of the house's
 * width and depth; the front veranda is `veranda` deep (inside the footprint). Proportions measured on the front view
 * (joglo-depan.jpg): the brunjung's base is about 0.41 of the eave width, its ridge 0.15, the lower roof rises about
 * a quarter of the roof's height (about 20°).
 */
export const JOGLO_ROOF = { overhang: 1.05, eaveDrop: 0.25, lowerShare: 0.25, brunjung: 0.25, ridge: 0.095, veranda: 2.1, wallInset: 0.08 } as const;

export const JOGLO: RumahAdatSpec = {
  style: 'joglo',
  name: 'Joglo',
  reference: 'docs/design/rumah-adat/jawa-tengah/joglo-isometrik.jpg',
  palette: {
    roof: '#D95E1E',
    roofShade: '#C9521A',
    trim: '#F5B651',
    trimDeep: '#E39A3A',
    wood: '#7A3B18',
    woodDark: '#3E1809',
    wall: '#483025',
    base: '#F1DFC0',
    baseShade: '#E1CBA6',
    accent: '#301005',
    accent2: '#341308',
  },
  // The low hip roof reaches 1.1 m beyond the walls (with its gold edge).
  roofOverhang: 1.15,
  ridgeOrnament: 0.8,
  roofBottom: (h: HouseSize) => h.floorHeight + h.wallHeight - JOGLO_ROOF.eaveDrop - 0.14,
  stairs: {
    main: [{ side: 'front', at: 0, width: 3.4, run: 1.9, kind: 'masonry' }],
    small: [{ side: 'front', at: 0, width: 2.4, run: 1.5, kind: 'masonry' }],
  },
};
