'use client';

/**
 * The one-time banner of a province without published PROT yet (Phase 12; own component since Phase 35). On short
 * viewports (at most 500 px high: landscape phones) it is one compact line: the message is truncated visually (the
 * whole sentence stays in the DOM for screen readers and in `title`), "Kembali ke peta" and the close button sit on
 * the same line, so the banner covers little of the village. Everywhere else it is the Phase 12 card.
 */
import Link from 'next/link';
import { Map as MapIcon, X } from 'lucide-react';

/** Tailwind variant for short viewports (landscape phones). */
const SHORT = '[@media(max-height:500px)]';

export function emptyProvinceMessage(nama: string): string {
  return `PROT ${nama} sedang dalam proses kurasi. Sementara itu, jelajahi PROT dari provinsi lain di peta.`;
}

export function EmptyProvinceBanner({ nama, onClose }: { nama: string; onClose: () => void }) {
  const message = emptyProvinceMessage(nama);
  return (
    <div
      role="status"
      data-empty-banner
      className={`pointer-events-auto flex w-full flex-wrap items-start gap-x-2 gap-y-2 rounded-xl border border-border bg-card/95 px-4 py-3 text-sm text-card-foreground shadow-lg ${SHORT}:flex-nowrap ${SHORT}:items-center ${SHORT}:px-3 ${SHORT}:py-1.5`}
    >
      <p title={message} className={`min-w-0 flex-1 leading-relaxed ${SHORT}:truncate ${SHORT}:text-xs ${SHORT}:leading-snug`}>
        {message}
      </p>
      <div className={`order-3 w-full ${SHORT}:order-2 ${SHORT}:w-auto ${SHORT}:shrink-0`}>
        <Link
          href="/jelajah"
          className={`inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${SHORT}:py-1`}
        >
          <MapIcon className="h-3.5 w-3.5" aria-hidden /> Kembali ke peta
        </Link>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Tutup pemberitahuan"
        className={`order-2 -mr-1 -mt-1 shrink-0 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${SHORT}:order-3 ${SHORT}:mt-0`}
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
