/**
 * Sumatera Selatan, after the design team's "Rumah Limas" render (docs/design/rumah-adat/sumatera-selatan/rumah-limas.jpg):
 * a dark-wood stilt house, a tall steep upper roof (trapezoid front and back slopes, inclined dark gables, wide gold
 * fascia) crowned by a ridge ornament (two curled horns, five buds), a wide lower hipped skirt roof whose corners curl
 * up, scalloped gold eaves, a small canopy over the main stair, front balconies with gold balustrades and three
 * stairs with gold railings. Geometry: lib/jelajah/three/rumah-adat/rumah-limas.ts. Only `import type` (pure data).
 */
import type { HouseSize, RumahAdatSpec } from './types';

/**
 * Roof and body proportions (metres): the skirt roof reaches `skirt` beyond the footprint and starts `skirtDrop` below
 * the wall tops, rising `skirtRise` to the foot of the upper roof, which stands `upperOut` beyond the walls; the front
 * balcony is `balcony` deep (inside the footprint); scallops hang `scallop` below the eaves.
 */
export const RUMAH_LIMAS_ROOF = { skirt: 1.3, skirtDrop: 0.15, skirtRise: 0.75, upperOut: 0.2, balcony: 1.5, wallInset: 0.06, scallop: 0.15 } as const;

export const RUMAH_LIMAS: RumahAdatSpec = {
  style: 'rumah-limas',
  name: 'Rumah Limas',
  reference: 'docs/design/rumah-adat/sumatera-selatan/rumah-limas.jpg',
  palette: {
    roof: '#DA6C25',
    roofShade: '#C65A1F',
    trim: '#F0B866',
    trimDeep: '#D9963F',
    wood: '#4A2E1C',
    woodDark: '#2C1A0B',
    wall: '#3A2210',
    base: '#F3E3C8',
    baseShade: '#E3CFAE',
    accent: '#F4AE52',
    accent2: '#5B3A1F',
  },
  // The skirt roof reaches 1.3 m beyond the walls; its curled corners 0.3 m more.
  roofOverhang: 1.6,
  ridgeOrnament: 1.4,
  roofBottom: (h: HouseSize) => h.floorHeight + h.wallHeight - RUMAH_LIMAS_ROOF.skirtDrop - RUMAH_LIMAS_ROOF.scallop - 0.08,
  stairs: {
    main: [
      { side: 'left', at: 0.32, width: 1.0, run: 2.0, kind: 'wood' },
      { side: 'front', at: -0.22, width: 1.3, run: 2.2, kind: 'wood' },
      { side: 'front', at: 0.3, width: 1.1, run: 2.0, kind: 'wood' },
    ],
    small: [{ side: 'front', at: -0.2, width: 1.2, run: 2.0, kind: 'wood' }],
  },
};
