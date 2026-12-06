import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { FlatCharacterGallery } from '@/components/character/FlatCharacterGallery';
import { SITE_NAME } from '@/lib/brand';

export const metadata: Metadata = {
  title: `Galeri karakter 2D (pengembangan) · ${SITE_NAME}`,
  robots: { index: false, follow: false },
};

/**
 * /dev/karakter-2d (Phase 38): every flat 2D character next to the design team's 2D reference, for the phase report's
 * screenshots and the design team's review. Only in development, or with `?debug=1` (in production the reference
 * images are not served: they are never shipped; the page then shows the characters alone).
 */
export default async function FlatGalleryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const dev = process.env.NODE_ENV === 'development';
  if (!dev && sp.debug !== '1') notFound();
  return <FlatCharacterGallery referencesServed={dev} />;
}
