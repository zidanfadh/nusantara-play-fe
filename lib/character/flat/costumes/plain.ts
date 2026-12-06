/**
 * Flat 2D characters (Phase 38): the plain outfit, a white T-shirt as on the character page's gender avatars
 * (docs/design/profil-karakter/, the avatars wear "a plain white T-shirt, no costume"), with dark trousers (boy) or
 * a plain dark skirt (girl). Also the fallback for a province without a costume.
 */
import { part, shape, topPath } from '../body';
import { path } from '../path';
import { skirt, sleeves, trousers, type FlatCostume } from './kit';

const SHIRT = '#F4F1EC';
const SHIRT_SHADE = '#E2DCD2';
const DARK = '#3A3632';

export const PLAIN: FlatCostume = {
  build: (c) => {
    const girl = c.gender === 'perempuan';
    const parts = [
      part('top', 'torso', 'torso', shape(topPath({ hemY: -35.5, hem: 12, neckY: -60.4 }), SHIRT), shape(path().M(-4.4, -60.4).Q(0, -56.6, 4.4, -60.4).Q(0, -58.8, -4.4, -60.4).Z(), SHIRT_SHADE)),
      // Short sleeves: only the upper arms are covered.
      ...sleeves(SHIRT).filter((p) => p.id.startsWith('sleeveUpper')),
      ...(girl ? [] : trousers(DARK, -9)),
    ];
    return {
      parts,
      dynamic: girl ? [skirt({ id: 'skirt', fill: DARK, hemY: -14 })] : [],
      hair: girl ? 'bob' : 'spiky',
      feet: { style: 'slipper', colour: '#2B2A27' },
      thighs: false,
      headwearTop: 0,
    };
  },
};
