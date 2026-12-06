/**
 * Flat 2D characters (Phase 38): the costume registry. One costume per province with a character
 * (lib/character/provinces.ts), after the design team's flat references; `plain` = the white T-shirt of the avatars.
 */
import { PLAIN } from './plain';
import type { FlatCostume } from './kit';

export const FLAT_COSTUMES: Readonly<Record<string, FlatCostume>> = {
  plain: PLAIN,
};

export function flatCostume(province: string): FlatCostume {
  return FLAT_COSTUMES[province] ?? PLAIN;
}
