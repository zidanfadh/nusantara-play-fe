/**
 * The costume registry (Phase 37): province slug → costume. A province without an entry wears the base look. To add a
 * province's costume, see CLAUDE.md "Characters (Phase 37)".
 */
import { ACEH } from './aceh';
import { BASE_COSTUME } from './base';
import { JAWA_TENGAH } from './jawa-tengah';
import { KEPULAUAN_RIAU } from './kepulauan-riau';
import { SULAWESI_SELATAN } from './sulawesi-selatan';
import { SUMATERA_SELATAN } from './sumatera-selatan';
import type { Costume } from './types';

export const COSTUMES: Record<string, Costume> = {
  aceh: ACEH,
  'sumatera-selatan': SUMATERA_SELATAN,
  'kepulauan-riau': KEPULAUAN_RIAU,
  'jawa-tengah': JAWA_TENGAH,
  'sulawesi-selatan': SULAWESI_SELATAN,
};

export function costumeFor(slug: string | null): Costume {
  return (slug && COSTUMES[slug]) || BASE_COSTUME;
}
