import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AppNavbar } from '@/components/ui/AppNavbar';
import { DapurRasaGame } from '@/components/games/dapur-rasa/DapurRasaGame';
import { SITE_NAME } from '@/lib/brand';
import { GAME_TAGLINE } from '@/lib/games/dapur-rasa/texts';

const description = `${GAME_TAGLINE} Main di browser, tanpa masuk akun.`;

export const metadata: Metadata = {
  title: `Dapur Rasa · ${SITE_NAME}`,
  description,
  openGraph: { title: `Dapur Rasa · ${SITE_NAME}`, description, siteName: SITE_NAME, locale: 'id_ID', type: 'website' },
};

/** /main/dapur-rasa (Phase 39): public, static; the game runs entirely in the browser and records nothing. */
export default function DapurRasaPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppNavbar />
      <main>
        {/* useSearchParams (?provinsi=, ?from=, ?debug=1) needs a Suspense boundary on a static page. */}
        <Suspense fallback={<div className="h-[calc(100dvh-4rem-1px)]" aria-busy="true" />}>
          <DapurRasaGame />
        </Suspense>
      </main>
    </div>
  );
}
