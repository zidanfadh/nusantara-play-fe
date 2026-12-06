/**
 * Kepulauan Riau (Phase 37): PROVISIONAL. The design team has no costume for this province yet, so the character wears
 * a neutral everyday outfit in the site palette: a plain cream shirt (Laki-laki) or a long amber top (Perempuan) and a
 * sarong in a simple terracotta check. Replace it when the design arrives (CLAUDE.md "Characters (Phase 37)").
 */
import { ring, skirt } from './kit';
import type { Costume } from './types';

export const KEPRI_COLORS = { cream: '#F3E1C2', amber: '#F0A94E', brown: '#6B4430', trousers: '#3A3A44' } as const;

const C = KEPRI_COLORS;

export const KEPULAUAN_RIAU: Costume = {
  'laki-laki': {
    body: {
      torso: { hex: C.cream },
      sleeve: { hex: C.cream },
      sleeveLength: 'short',
      trousers: { hex: C.trousers },
      trouserHem: 0.13,
      feet: { kind: 'slipper', hex: C.brown },
      hair: 'boy',
    },
    add(b) {
      skirt(b, { top: 0.63, hem: 0.36, r0: 0.218, r1: 0.25, paint: { tile: 'kepriSarong' } });
    },
  },
  perempuan: {
    body: {
      torso: { hex: C.amber },
      sleeve: { hex: C.amber },
      trousers: 'skin',
      feet: { kind: 'slipper', hex: C.brown },
      hair: 'bun',
    },
    add(b) {
      skirt(b, { top: 0.66, hem: 0.5, r0: 0.216, r1: 0.245, paint: { hex: C.amber } });
      skirt(b, { top: 0.6, hem: 0.2, r0: 0.22, r1: 0.255, paint: { tile: 'kepriSarong' } });
      ring(b, 0.202, 0.255, 0.006, C.cream);
    },
  },
};
