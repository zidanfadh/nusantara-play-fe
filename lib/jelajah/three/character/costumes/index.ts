/**
 * The costume registry (Phase 37): province slug → costume. A province without an entry wears the base look. To add a
 * province's costume, see CLAUDE.md "Characters (Phase 37)".
 */
import { ACEH } from './aceh';
import { BASE_COSTUME } from './base';
import type { Costume } from './types';

export const COSTUMES: Record<string, Costume> = {
  aceh: ACEH,
};

export function costumeFor(slug: string | null): Costume {
  return (slug && COSTUMES[slug]) || BASE_COSTUME;
}
