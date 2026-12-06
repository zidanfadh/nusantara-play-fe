/**
 * Flat 2D characters (Phase 38): the costume registry. One costume per province with a character
 * (lib/character/provinces.ts), after the design team's flat references; `plain` = the white T-shirt of the avatars.
 */
import { ACEH } from './aceh';
import { JAWA_TENGAH } from './jawa-tengah';
import { PLAIN } from './plain';
import { SULAWESI_SELATAN } from './sulawesi-selatan';
import { SUMATERA_SELATAN } from './sumatera-selatan';
import type { FlatCostume } from './kit';

export const FLAT_COSTUMES: Readonly<Record<string, FlatCostume>> = {
  plain: PLAIN,
  aceh: ACEH,
  'sumatera-selatan': SUMATERA_SELATAN,
  'jawa-tengah': JAWA_TENGAH,
  'sulawesi-selatan': SULAWESI_SELATAN,
};

export function flatCostume(province: string): FlatCostume {
  return FLAT_COSTUMES[province] ?? PLAIN;
}
