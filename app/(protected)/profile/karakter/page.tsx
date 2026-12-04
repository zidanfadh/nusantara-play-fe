import type { Metadata } from 'next';
import { CharacterPage } from '@/components/character/CharacterPage';
import { SITE_NAME } from '@/lib/brand';

export const metadata: Metadata = { title: `Karakter · ${SITE_NAME}` };

/** Phase 37: the user's character (gender, skin tone) and a preview of each province's costume. */
export default function KarakterPage() {
  return <CharacterPage />;
}
