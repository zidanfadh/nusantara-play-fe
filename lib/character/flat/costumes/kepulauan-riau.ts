/**
 * Flat 2D costume, Kepulauan Riau (Phase 38): PROVISIONAL, like the 3D one (Phase 37). The design team has no costume
 * for this province yet, so the character wears the same neutral everyday outfit in the site palette: a plain cream
 * shirt with short sleeves, dark trousers and a terracotta-check sarong to the knee (Laki-laki), or a long amber top
 * over a terracotta-check sarong (Perempuan); brown slippers; no headwear. Replace it when the design arrives.
 */
import { part, shape, topPath } from '../body';
import { path } from '../path';
import { check } from '../patterns';
import { skirt, sleeves, trousers, type FlatCostume } from './kit';

/** Same colours as the 3D provisional outfit (lib/jelajah/three/character/costumes/kepulauan-riau.ts). */
const C = { cream: '#F3E1C2', creamShade: '#E3CDA8', amber: '#F0A94E', brown: '#6B4430', trousers: '#3A3A44', check: '#C4572B', checkLine: '#F1D6B0' } as const;

export const KEPULAUAN_RIAU: FlatCostume = {
  provisional: true,
  build: (c) => {
    const sarong = check('kepri-sarong', C.check, C.checkLine);
    if (c.gender === 'laki-laki') {
      return {
        patterns: [sarong],
        hair: 'spiky',
        feet: { style: 'slipper', colour: C.brown },
        headwearTop: 0,
        dynamic: [skirt({ id: 'sarong', fill: { pattern: sarong.id }, waistY: -40, hemY: -21, margin: 4.4, fold: { pattern: sarong.id } })],
        parts: [
          part('top', 'torso', 'torso', shape(topPath({ hemY: -35.5, hem: 12.6 }), C.cream), shape(path().M(-4.4, -60.2).L(0, -55.4).L(4.4, -60.2).Q(0, -58.6, -4.4, -60.2).Z(), C.creamShade)),
          ...sleeves(C.cream).filter((p) => p.id.startsWith('sleeveUpper')),
          ...trousers(C.trousers, -8.8, 8),
        ],
      };
    }
    return {
      patterns: [sarong],
      hair: 'bun',
      feet: { style: 'slipper', colour: C.brown },
      headwearTop: 0,
      dynamic: [skirt({ id: 'sarong', fill: { pattern: sarong.id }, waistY: -40, hemY: -11, margin: 5 })],
      parts: [part('top', 'torso', 'torso', shape(topPath({ hemY: -30, hem: 14.2, waist: 12.4 }), C.amber), shape(path().rect(-14.2, -31.2, 28.4, 1.2), C.cream)), ...sleeves(C.amber)],
    };
  },
};
