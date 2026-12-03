/**
 * Aceh, after the design team's "Rumah Adat Aceh (Krong Bade)" render (docs/design/rumah-adat/aceh/krong-bade.jpg):
 * a long house on a grid of square dark stilts, ONE long steep gable roof whose ridge runs from the front to the back
 * (the entrance is under the front gable), dark wall panels with gold bands and a strip of turned balusters, a carved
 * gold front gable, a door with gold panels and a steep ladder at the front right. Geometry:
 * lib/jelajah/three/rumah-adat/krong-bade.ts. Only `import type` (pure data).
 */
import type { HouseSize, RumahAdatSpec } from './types';

/** Roof overhang beyond the side walls and beyond the gables (metres); the walls stand WALL_INSET inside the footprint. */
export const KRONG_BADE_ROOF = { side: 0.9, end: 1.0, wallInset: 0.06 } as const;

export const KRONG_BADE: RumahAdatSpec = {
  style: 'krong-bade',
  name: 'Krong Bade',
  reference: 'docs/design/rumah-adat/aceh/krong-bade.jpg',
  palette: {
    roof: '#D4621C',
    roofShade: '#C24E1E',
    trim: '#F4AE52',
    trimDeep: '#E08A2E',
    wood: '#4A2A16',
    woodDark: '#2E1709',
    wall: '#331A0D',
    base: '#F1DDBB',
    baseShade: '#E3CFAE',
    accent: '#F3E6CF',
    accent2: '#E8A034',
  },
  // Side eaves 0.9 m beyond the walls, the front and back gables 1.0 m (with the fascia).
  roofOverhang: 1.05,
  ridgeOrnament: 0.2,
  // The slope through the wall tops continued `side` metres beyond the walls, minus the fascia board.
  roofBottom: (h: HouseSize) => {
    const half = h.width / 2 - KRONG_BADE_ROOF.wallInset;
    return h.floorHeight + h.wallHeight - (KRONG_BADE_ROOF.side * h.roofHeight) / half - 0.14;
  },
  stairs: {
    main: [{ side: 'front', at: 0.3, width: 0.9, run: 1.6, kind: 'ladder' }],
    small: [{ side: 'front', at: 0.28, width: 0.85, run: 1.5, kind: 'ladder' }],
  },
};
