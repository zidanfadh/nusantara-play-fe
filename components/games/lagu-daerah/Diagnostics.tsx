'use client';

/**
 * The `?debug=1` diagnostics panel of Lagu Daerah (Phase 43): context state, sample rate, latencies, active voices, long
 * tasks, tap → sound, the last 20 audio and clock events, and "Salin info" (copies it all as text, for a tester on a
 * real phone). Polls twice a second; only mounted with ?debug=1.
 */
import { useEffect, useRef, useState } from 'react';
import { diagnosticsLines, diagnosticsText, type DiagnosticsSnapshot } from '@/lib/games/lagu-daerah/diagnostics';
import { UI } from '@/lib/games/lagu-daerah/texts';

export function Diagnostics({ read }: { read: () => DiagnosticsSnapshot | null }) {
  const [snap, setSnap] = useState<DiagnosticsSnapshot | null>(null);
  const [open, setOpen] = useState(true);
  const [copied, setCopied] = useState<'' | 'ok' | 'fail'>('');
  const [manual, setManual] = useState<string | null>(null);
  const manualRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const tick = () => setSnap(read());
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [read]);

  const copy = async () => {
    const d = read();
    if (!d) return;
    const text = diagnosticsText(d);
    try {
      await navigator.clipboard.writeText(text);
      setCopied('ok');
    } catch {
      // older phones / no permission: show the whole text selected, to copy by hand
      setManual(text);
      window.setTimeout(() => manualRef.current?.select(), 0);
      setCopied('fail');
    }
    window.setTimeout(() => setCopied(''), 2500);
  };

  if (!snap) return null;
  return (
    <section className="pointer-events-auto absolute left-2 top-2 z-20 max-h-[70%] w-[min(22rem,calc(100%-1rem))] overflow-y-auto rounded-lg bg-black/80 p-2 font-mono text-[11px] leading-4 text-white" aria-label={UI.diagTitle} data-testid="lagu-diagnostics">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 font-bold">{UI.diagTitle}</h2>
        <button type="button" onClick={() => void copy()} className="min-h-[44px] rounded-md bg-white/15 px-3 font-sans text-xs font-bold hover:bg-white/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-white" data-testid="lagu-diag-copy">
          {UI.diagCopy}
        </button>
        <button type="button" onClick={() => setOpen((o) => !o)} className="min-h-[44px] min-w-[44px] rounded-md bg-white/15 font-sans text-xs font-bold hover:bg-white/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-white" aria-expanded={open} aria-label="Info suara">
          {open ? '−' : '+'}
        </button>
      </div>
      {copied && (
        <p role="status" className="mt-1 font-sans font-semibold text-[#F7D36A]">
          {copied === 'ok' ? UI.diagCopied : UI.diagCopyFailed}
        </p>
      )}
      {open && (
        <>
          {diagnosticsLines(snap).map((l) => (
            <p key={l.slice(0, 8)}>{l}</p>
          ))}
          <pre className="mt-1 whitespace-pre-wrap break-words text-white/80" data-testid="lagu-diag-events">
            {snap.events.join('\n')}
          </pre>
        </>
      )}
      {manual !== null && <textarea ref={manualRef} readOnly value={manual} rows={8} onFocus={(e) => e.currentTarget.select()} className="mt-1 w-full rounded border border-input bg-white p-1 text-[11px] text-black" aria-label={UI.diagCopy} />}
    </section>
  );
}
