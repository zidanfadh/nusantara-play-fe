'use client';

/**
 * "Cara bermain" (generated from rules.ts) and "Tentang lagu" of Lagu Daerah (Phase 42), on the shared native-<dialog>
 * DemoDialog. "Tentang lagu" shows the song file's own texts: origin, meaning, pencipta, the attribution as an
 * attribution (never as a fact), the melody's source and the curator mark.
 */
import { DemoDialog } from '@/components/jelajah/DemoDialog';
import { RULES_NAME } from '@/lib/games/lagu-daerah/rules';
import { CURATOR_NOTE, MODE_LABELS, PROVINCE_NAMES, SIMPLIFICATIONS, UI, aboutLines, curatorLine, rulesSections } from '@/lib/games/lagu-daerah/texts';
import type { PlayMode, Song } from '@/lib/games/lagu-daerah/types';

export function RulesSheet({ open, onClose, mode }: { open: boolean; onClose: () => void; mode: PlayMode }) {
  return (
    <DemoDialog open={open} onClose={onClose} title={UI.rules} subtitle={`${RULES_NAME} · ${MODE_LABELS[mode]}`}>
      <div className="space-y-3 text-sm leading-relaxed" data-testid="lagu-rules">
        {rulesSections(mode).map((s) => (
          <section key={s.title}>
            <h3 className="font-semibold">{s.title}</h3>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {s.items.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{mode === 'dengar' ? UI.keysHintListen : UI.keysHint}</p>
      <div className="mt-3 space-y-1 rounded-xl bg-muted px-3 py-2 text-xs leading-relaxed text-muted-foreground">
        <p>{SIMPLIFICATIONS}</p>
        <p className="font-semibold">{CURATOR_NOTE}</p>
      </div>
    </DemoDialog>
  );
}

/** The "Tentang lagu" content (also on the end screen). */
export function AboutSongContent({ song, compact = false }: { song: Song; compact?: boolean }) {
  const meta = song.source.meta;
  return (
    <div className={`space-y-2 leading-relaxed ${compact ? 'text-xs' : 'text-sm'}`} data-testid="lagu-about-content">
      {!compact && (
        <p className="font-semibold">
          {song.source.title} · {PROVINCE_NAMES[song.source.province]}
        </p>
      )}
      <dl className="space-y-1.5">
        {aboutLines(meta).map((l) => (
          <div key={l.label}>
            <dt className="inline font-semibold">{l.label}: </dt>
            <dd className="inline">{l.text}</dd>
          </div>
        ))}
      </dl>
      <p className="rounded-xl bg-muted px-3 py-2 text-xs font-semibold text-muted-foreground" data-testid="lagu-curator">
        {curatorLine(meta)}
      </p>
    </div>
  );
}

export function AboutSongSheet({ open, onClose, song }: { open: boolean; onClose: () => void; song: Song }) {
  return (
    <DemoDialog open={open} onClose={onClose} title={UI.about} subtitle={song.source.title}>
      <AboutSongContent song={song} />
    </DemoDialog>
  );
}
