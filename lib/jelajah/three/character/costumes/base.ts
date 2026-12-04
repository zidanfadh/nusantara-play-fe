/**
 * The plain look of the profile page's avatars (a white T-shirt; Phase 37 design PDF): the base every costume starts
 * from, and the look used where no province costume applies.
 */
import type { Costume } from './types';

export const BASE_COSTUME: Costume = {
  'laki-laki': {
    body: {
      torso: { hex: '#F4F1EC' },
      sleeve: { hex: '#F4F1EC' },
      sleeveLength: 'short',
      trousers: { hex: '#3A3A44' },
      trouserHem: 0.14,
      feet: { kind: 'slipper', hex: '#262220' },
      hair: 'boy',
    },
  },
  perempuan: {
    body: {
      torso: { hex: '#F4F1EC' },
      sleeve: { hex: '#F4F1EC' },
      sleeveLength: 'short',
      trousers: { hex: '#3A3A44' },
      trouserHem: 0.14,
      feet: { kind: 'slipper', hex: '#262220' },
      hair: 'bob',
    },
  },
};
