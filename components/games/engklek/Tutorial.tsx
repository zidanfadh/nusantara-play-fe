'use client';

/**
 * First-time tutorial of Engklek (Phase 41): 3 short steps (Lempar gacuk, 1 KAKI / 2 KAKI, Ambil gacuk), skippable at any time
 * ("Lewati", Esc). Shown once per browser (settings.ts, try/catch storage). The game waits while it is open.
 */
import { Footprints, Hand, Target } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { TUTORIAL_STEPS, TUTORIAL_UI } from '@/lib/games/engklek/texts';

const ICONS = [Target, Footprints, Hand] as const;

export function Tutorial({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0);
  const nextRef = useRef<HTMLButtonElement>(null);
  const step = TUTORIAL_STEPS[i];
  const Icon = ICONS[i] ?? Target;
  const last = i === TUTORIAL_STEPS.length - 1;

  useEffect(() => {
    nextRef.current?.focus({ preventScroll: true });
  }, [i]);

  return (
    <div
      className="absolute inset-0 z-20 flex items-end justify-center bg-black/45 p-3 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="engklek-tutorial-title"
      onKeyDown={(e) => {
        // keys belong to the dialog here, not to the game
        e.stopPropagation();
        if (e.key === 'Escape') onClose();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      data-testid="engklek-tutorial"
    >
      <section className="w-full max-w-sm rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-2xl">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground">{TUTORIAL_UI.step(i + 1, TUTORIAL_STEPS.length)}</span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-lg px-3 text-sm font-semibold text-muted-foreground hover:bg-muted hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            data-testid="engklek-tutorial-skip"
          >
            {TUTORIAL_UI.skip}
          </button>
        </div>
        <div className="mt-1 flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary-text">
            <Icon className="h-6 w-6" aria-hidden />
          </span>
          <div>
            <h2 id="engklek-tutorial-title" className="text-lg font-extrabold text-primary-text">
              {i + 1}. {step.title}
            </h2>
            <p className="mt-0.5 text-sm leading-relaxed">{step.text}</p>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <div className="flex flex-1 gap-1.5" aria-hidden>
            {TUTORIAL_STEPS.map((s, k) => (
              <span key={s.title} className={`h-1.5 flex-1 rounded-full ${k <= i ? 'bg-primary' : 'bg-muted'}`} />
            ))}
          </div>
          <button
            ref={nextRef}
            type="button"
            onClick={() => (last ? onClose() : setI(i + 1))}
            className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus:outline-none focus-visible:ring-4 focus-visible:ring-ring"
            data-testid="engklek-tutorial-next"
          >
            {last ? TUTORIAL_UI.done : TUTORIAL_UI.next}
          </button>
        </div>
      </section>
    </div>
  );
}
