'use client';

/**
 * Phase 43: the back link of every game (`lib/games/game-back.ts`). Outside a round it is a plain link ("← Semua game",
 * or "← Kembali ke desa" / "← Kembali ke peta" from an allowlisted `from=`). While a round runs it is a button: it
 * opens the pause sheet (the game pauses through its `dialogOpen`, the parent passes `open` into it) with "Lanjut",
 * "Main ulang" and the exit. The browser's back button and the Android back gesture open the same sheet: while a round
 * runs ONE extra history entry (the guard) sits on top; going back takes it off, the sheet opens and the guard is put
 * back. The guard is removed when the round ends, so rounds never pile up history entries.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef } from 'react';
import { ArrowLeft } from 'lucide-react';
import { GAME_BACK_TEXT, GUARD_KEY, guardAction, isGuardState, type GameBackTarget } from '@/lib/games/game-back';

interface Props {
  target: GameBackTarget;
  /** A round is running (not the start screen, not the end screen). */
  active: boolean;
  /** The pause sheet is open (owned by the game, which pauses while it is). */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRestart: () => void;
  /** `start`: the start screen (label always shown); `bar`: the play toolbar (label from `sm`, an icon on phones). */
  variant?: 'start' | 'bar';
  testId: string;
}

const linkClass =
  'inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring';

/** Mounted links of a running round (the guard is shared: a restart remounts the link). */
let guardOwners = 0;

function pushGuard() {
  const state = window.history.state && typeof window.history.state === 'object' ? window.history.state : {};
  window.history.pushState({ ...state, [GUARD_KEY]: true }, '');
}

export function GameBackLink({ target, active, open, onOpenChange, onRestart, variant = 'bar', testId }: Props) {
  const router = useRouter();
  const exiting = useRef(false);
  const activeRef = useRef(active);
  const openChange = useRef(onOpenChange);
  useEffect(() => {
    activeRef.current = active;
    openChange.current = onOpenChange;
  });

  // a round that ends (or restarts from the start screen) never reopens an old sheet
  useEffect(() => {
    if (!active && open) onOpenChange(false);
  }, [active, open, onOpenChange]);

  // The history guard: only while a round runs.
  useEffect(() => {
    if (!active) return;
    exiting.current = false;
    if (guardAction('start', { active: true, guardOnTop: isGuardState(window.history.state), exiting: false }) === 'push') pushGuard();
    const onPop = () => {
      if (isGuardState(window.history.state)) return; // went forward onto a guard: nothing to do
      if (guardAction('pop', { active: activeRef.current, guardOnTop: false, exiting: exiting.current }) === 'push+open') {
        pushGuard();
        openChange.current(true);
      }
    };
    window.addEventListener('popstate', onPop);
    guardOwners += 1;
    return () => {
      window.removeEventListener('popstate', onPop);
      guardOwners -= 1;
      const leaving = exiting.current;
      // "Main ulang" remounts the game (and this link inside it) in the same commit: the guard belongs to the round,
      // not to one instance, so it is taken off only when no running instance is left after the commit
      window.setTimeout(() => {
        if (guardOwners > 0) return;
        if (guardAction('stop', { active: false, guardOnTop: isGuardState(window.history.state), exiting: leaving }) === 'back') window.history.back();
      }, 0);
    };
  }, [active]);

  const exit = () => {
    exiting.current = true; // the sheet stays open (the game stays paused) until the page is gone
    // replace the guard (or the game's own entry), so "back" from the next page returns to the game page once
    if (isGuardState(window.history.state)) router.replace(target.href);
    else router.push(target.href);
  };

  const label = variant === 'bar' ? <span className="max-sm:sr-only short:sr-only">{target.label}</span> : target.label;
  const content = (
    <>
      <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden /> {label}
    </>
  );

  return (
    <>
      {active ? (
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          className={linkClass}
          data-testid={testId}
          data-back-kind={target.kind}
          aria-haspopup="dialog"
          title={target.label}
        >
          {content}
        </button>
      ) : (
        <Link href={target.href} prefetch={false} className={linkClass} data-testid={testId} data-back-kind={target.kind} title={target.label}>
          {content}
        </Link>
      )}
      <PauseSheet
        open={open && active}
        exitLabel={target.exitLabel}
        onResume={() => onOpenChange(false)}
        onRestart={() => {
          onOpenChange(false);
          onRestart();
        }}
        onExit={exit}
        testId={`${testId}-sheet`}
      />
    </>
  );
}

function PauseSheet({ open, exitLabel, onResume, onRestart, onExit, testId }: { open: boolean; exitLabel: string; onResume: () => void; onRestart: () => void; onExit: () => void; testId: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const textId = useId();
  const resumeRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const onClose = useRef(onResume);
  useEffect(() => {
    onClose.current = onResume;
  });

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      d.showModal();
      resumeRef.current?.focus();
    } else if (!open && d.open) {
      d.close();
    }
  }, [open]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const onNativeClose = () => {
      const el = returnFocus.current;
      returnFocus.current = null;
      if (el?.isConnected) el.focus();
      onClose.current(); // Esc or the backdrop = "Lanjut"
    };
    d.addEventListener('close', onNativeClose);
    return () => d.removeEventListener('close', onNativeClose);
  }, []);

  const btn = 'min-h-[44px] w-full rounded-xl px-5 py-2.5 font-bold focus:outline-none focus-visible:ring-4 focus-visible:ring-ring';
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={textId}
      data-testid={testId}
      className="mb-0 mt-auto w-full max-w-none rounded-t-2xl border border-border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-black/50 sm:m-auto sm:w-[min(92vw,24rem)] sm:rounded-2xl"
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
    >
      {open && (
        <div className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 text-center">
          <h2 id={titleId} className="text-lg font-extrabold">
            {GAME_BACK_TEXT.sheetTitle}
          </h2>
          <p id={textId} className="mt-1 text-sm text-muted-foreground">
            {GAME_BACK_TEXT.sheetText}
          </p>
          <div className="mt-4 flex flex-col gap-2">
            <button ref={resumeRef} type="button" onClick={() => ref.current?.close()} className={`${btn} bg-primary text-primary-foreground hover:bg-primary/90`} data-testid={`${testId}-resume`}>
              {GAME_BACK_TEXT.resume}
            </button>
            <button type="button" onClick={onRestart} className={`${btn} border border-border font-semibold hover:bg-muted`} data-testid={`${testId}-restart`}>
              {GAME_BACK_TEXT.restart}
            </button>
            <button type="button" onClick={onExit} className={`${btn} font-semibold text-muted-foreground hover:bg-muted hover:text-foreground`} data-testid={`${testId}-exit`}>
              {exitLabel}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
