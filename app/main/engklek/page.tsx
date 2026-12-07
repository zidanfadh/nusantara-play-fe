import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AppNavbar } from '@/components/ui/AppNavbar';
import { EngklekGame } from '@/components/games/engklek/EngklekGame';
import { SITE_NAME } from '@/lib/brand';
import { GAME_TAGLINE } from '@/lib/games/engklek/texts';

const description = `${GAME_TAGLINE} Main di browser, tanpa masuk akun.`;

export const metadata: Metadata = {
  title: `Engklek · ${SITE_NAME}`,
  description,
  openGraph: { title: `Engklek · ${SITE_NAME}`, description, siteName: SITE_NAME, locale: 'id_ID', type: 'website' },
};

/** /main/engklek (Phase 41): public, static; the game runs entirely in the browser and records nothing. */
export default function EngklekPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppNavbar />
      <main>
        {/* useSearchParams (?provinsi=, ?from=, ?debug=1) needs a Suspense boundary on a static page. */}
        <Suspense fallback={<div className="h-[calc(100dvh-4rem-1px)]" aria-busy="true" />}>
          <EngklekGame />
        </Suspense>
      </main>
    </div>
  );
}
