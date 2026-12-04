/**
 * The player character (Phase 37): what the user chooses (gender and skin tone) and the five skin tones of the design
 * team ("Warna Kulit", docs/design/profil-karakter/contoh-tampilan-dashboard-profile.pdf page 7), kept in ONE place.
 * Pure: no React, no three.js. The costume follows the province being visited (lib/character/provinces.ts).
 */

export type Gender = 'laki-laki' | 'perempuan';

export const GENDERS: readonly { id: Gender; label: string }[] = [
  { id: 'laki-laki', label: 'Laki-laki' },
  { id: 'perempuan', label: 'Perempuan' },
];

export type SkinToneId = 1 | 2 | 3 | 4 | 5;

/** The design team's skin tones, lightest first. Change them ONLY here (the backend stores the id 1..5). */
export const SKIN_TONES: readonly { id: SkinToneId; hex: string; label: string }[] = [
  { id: 1, hex: '#FFDDC8', label: 'Warna kulit 1, paling terang' },
  { id: 2, hex: '#FFBD95', label: 'Warna kulit 2' },
  { id: 3, hex: '#EFAA80', label: 'Warna kulit 3' },
  { id: 4, hex: '#D18E66', label: 'Warna kulit 4' },
  { id: 5, hex: '#8B6046', label: 'Warna kulit 5, paling gelap' },
];

export interface CharacterChoice {
  gender: Gender;
  skinTone: SkinToneId;
}

/** Before the user chooses: the tone closest to the design renders' skin. */
export const DEFAULT_CHOICE: CharacterChoice = { gender: 'laki-laki', skinTone: 3 };

export function isGender(v: unknown): v is Gender {
  return v === 'laki-laki' || v === 'perempuan';
}

export function isSkinToneId(v: unknown): v is SkinToneId {
  return v === 1 || v === 2 || v === 3 || v === 4 || v === 5;
}

export function skinHex(id: SkinToneId): string {
  return SKIN_TONES.find((t) => t.id === id)?.hex ?? SKIN_TONES[2].hex;
}

/** A valid choice from untrusted data (storage, the API), or null. */
export function parseChoice(v: unknown): CharacterChoice | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  return isGender(o.gender) && isSkinToneId(o.skinTone) ? { gender: o.gender, skinTone: o.skinTone } : null;
}
