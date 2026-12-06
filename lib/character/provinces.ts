/**
 * The provinces with a costume (Phase 37): the enterable villages, west to east (the order of the arrows on the
 * character page). Kepulauan Riau has no design yet: its outfit is PROVISIONAL (a neutral everyday shirt and sarong).
 * A test keeps this list equal to `ENTERABLE_PROVINCES`.
 */
export interface CharacterProvince {
  slug: string;
  nama: string;
  /** True while the design team has not delivered this province's costume. */
  provisional?: boolean;
}

export const CHARACTER_PROVINCES: readonly CharacterProvince[] = [
  { slug: 'aceh', nama: 'Aceh' },
  { slug: 'sumatera-selatan', nama: 'Sumatera Selatan' },
  { slug: 'kepulauan-riau', nama: 'Kepulauan Riau', provisional: true },
  { slug: 'jawa-tengah', nama: 'Jawa Tengah' },
  { slug: 'sulawesi-selatan', nama: 'Sulawesi Selatan' },
];

/** The province the character page opens with (the design's first example). */
export const DEFAULT_PREVIEW_PROVINCE = 'jawa-tengah';

export function characterProvince(slug: string): CharacterProvince {
  return CHARACTER_PROVINCES.find((p) => p.slug === slug) ?? CHARACTER_PROVINCES[0];
}

/** The province `step` places from `slug` in the list, wrapping around (the page's arrows). */
export function stepProvince(slug: string, step: number): string {
  const n = CHARACTER_PROVINCES.length;
  const i = Math.max(0, CHARACTER_PROVINCES.findIndex((p) => p.slug === slug));
  return CHARACTER_PROVINCES[(((i + step) % n) + n) % n].slug;
}
