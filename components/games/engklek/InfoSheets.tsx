'use client';

/**
 * "Cara bermain" (generated from rules.ts) and "Tentang permainan" of Engklek (Phase 41), on the shared native-<dialog>
 * DemoDialog. "Tentang permainan" has no archive source (Phase 41 report): every line is marked for the curator.
 */
import { DemoDialog } from '@/components/jelajah/DemoDialog';
import { RULES_NAME } from '@/lib/games/engklek/rules';
import { ABOUT, CURATOR_NOTE, DIFFICULTY_TEXTS, GUIDE, SIMPLIFICATIONS, UI, rulesSections } from '@/lib/games/engklek/texts';
import type { Difficulty } from '@/lib/games/engklek/types';

export function RulesSheet({ open, onClose, difficulty, onGuided }: { open: boolean; onClose: () => void; difficulty: Difficulty; onGuided?: () => void }) {
  return (
    <DemoDialog open={open} onClose={onClose} title={UI.rules} subtitle={`${RULES_NAME} · ${DIFFICULTY_TEXTS.find((d) => d.value === difficulty)?.label ?? ''}`}>
      {onGuided && (
        // Phase 43: replay the guided first turn
        <div className="mb-3 rounded-xl border border-border p-3">
          <p className="text-xs leading-relaxed text-muted-foreground">{GUIDE.replayText}</p>
          <button
            type="button"
            onClick={onGuided}
            className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus:outline-none focus-visible:ring-4 focus-visible:ring-ring"
            data-testid="engklek-guided-replay"
          >
            {GUIDE.replay}
          </button>
        </div>
      )}
      <div className="space-y-3 text-sm leading-relaxed" data-testid="engklek-rules">
        {rulesSections(difficulty).map((s) => (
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
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{UI.keysHint}</p>
      <div className="mt-3 space-y-1 rounded-xl bg-muted px-3 py-2 text-xs leading-relaxed text-muted-foreground">
        <p>{SIMPLIFICATIONS}</p>
        <p className="font-semibold">{CURATOR_NOTE}</p>
      </div>
    </DemoDialog>
  );
}

/** The "Tentang permainan" card's content (also on the end screen). */
export function AboutContent({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`space-y-2 leading-relaxed ${compact ? 'text-xs' : 'text-sm'}`} data-testid="engklek-about">
      {ABOUT.paragraphs.map((p) => (
        <p key={p}>{p}</p>
      ))}
      <p>
        <span className="font-semibold">{ABOUT.otherNames.label}</span> {ABOUT.otherNames.names.join(', ')}.
      </p>
      <p className="rounded-xl bg-muted px-3 py-2 text-xs font-semibold text-muted-foreground">{ABOUT.curator}</p>
    </div>
  );
}

export function AboutSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <DemoDialog open={open} onClose={onClose} title={ABOUT.title} subtitle={RULES_NAME}>
      <AboutContent />
    </DemoDialog>
  );
}
