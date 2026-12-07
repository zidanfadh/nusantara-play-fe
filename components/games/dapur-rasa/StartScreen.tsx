'use client';

/**
 * Start screen of Dapur Rasa (Phase 39): the warung (one card per province, with its four dishes), the difficulty,
 * "Mulai main", "Cara bermain" and "Tentang hidangan". Native radios (keyboard and screen readers), 44 px targets.
 * Phase 40: the local best score of the selected warung and difficulty (this browser only).
 */
import { BookOpen, Play, Soup, Trophy } from 'lucide-react';
import type { ReactNode } from 'react';
import type { DapurSettings } from '@/lib/games/dapur-rasa/settings';
import { CURATOR_NOTE, DIFFICULTY_TEXTS, END_TEXT, GAME_TAGLINE, GAME_TITLE, MENUS, NO_DATA_NOTE, PROVINCES, SETTINGS_NOTE, UI } from '@/lib/games/dapur-rasa/texts';

interface Props {
  settings: DapurSettings;
  onSettings: (s: DapurSettings) => void;
  onStart: () => void;
  onRules: () => void;
  onMenu: () => void;
  backLink?: ReactNode;
  cook?: ReactNode;
  /** Phase 40: the local best for the selected warung and difficulty, or null. */
  best?: number | null;
}

const optionClass = (on: boolean) =>
  `cursor-pointer rounded-xl border transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${
    on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-card-foreground hover:bg-muted'
  }`;

export function StartScreen({ settings, onSettings, onStart, onRules, onMenu, backLink, cook, best = null }: Props) {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-3 sm:py-6" data-testid="dapur-start">
      {backLink}
      <div className="rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-6">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-2xl font-bold text-primary-text sm:text-3xl">{GAME_TITLE}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{GAME_TAGLINE}</p>
          </div>
          {cook}
        </div>

        <fieldset className="mt-3">
          <legend className="mb-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">{UI.province}</legend>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {PROVINCES.map((p) => {
              const m = MENUS[p];
              const on = settings.province === p;
              return (
                <label key={p} className={`${optionClass(on)} flex min-h-[44px] flex-col px-3 py-2`} data-testid={`dapur-province-${p}`}>
                  <input type="radio" name="dapur-province" value={p} checked={on} onChange={() => onSettings({ ...settings, province: p })} className="sr-only" />
                  <span className="text-sm font-bold">{m.provinceName}</span>
                  <span className={`text-[11px] font-semibold uppercase tracking-wide ${on ? 'text-primary-foreground' : 'text-muted-foreground'}`}>{m.warungName}</span>
                  <span className={`mt-0.5 text-xs leading-snug ${on ? 'text-primary-foreground' : 'text-muted-foreground'}`}>{m.dishes.map((d) => d.name).join(' · ')}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="mt-3">
          <legend className="mb-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">{UI.difficulty}</legend>
          <div className="flex flex-wrap gap-1.5">
            {DIFFICULTY_TEXTS.map((d) => (
              <label key={d.value} className={`${optionClass(settings.difficulty === d.value)} flex min-h-[44px] items-center px-3 py-1.5 text-sm font-semibold`} title={d.explain}>
                <input type="radio" name="dapur-difficulty" value={d.value} checked={settings.difficulty === d.value} onChange={() => onSettings({ ...settings, difficulty: d.value })} className="sr-only" />
                {d.label}
              </label>
            ))}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{DIFFICULTY_TEXTS.find((d) => d.value === settings.difficulty)?.explain}</p>
        </fieldset>

        <p className="mt-3 flex items-center gap-1.5 text-sm" data-testid="dapur-start-best">
          <Trophy className="h-4 w-4 shrink-0 text-primary-text" aria-hidden />
          {best !== null ? (
            <span>
              {END_TEXT.best} ({MENUS[settings.province].warungName}, {DIFFICULTY_TEXTS.find((d) => d.value === settings.difficulty)?.label}): <strong>{best.toLocaleString('id-ID')}</strong>
            </span>
          ) : (
            <span className="text-muted-foreground">{END_TEXT.bestNone}</span>
          )}
        </p>

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={onStart}
            data-testid="dapur-mulai"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-primary px-5 py-2.5 text-base font-bold text-primary-foreground shadow transition-colors hover:bg-primary/90 focus:outline-none focus-visible:ring-4 focus-visible:ring-ring sm:col-span-2"
          >
            <Play className="h-5 w-5" aria-hidden /> {UI.start}
          </button>
          <button
            type="button"
            onClick={onRules}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-border px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <BookOpen className="h-4 w-4" aria-hidden /> {UI.rules}
          </button>
          <button
            type="button"
            onClick={onMenu}
            data-testid="dapur-menu-open"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-border px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Soup className="h-4 w-4" aria-hidden /> {UI.menu}
          </button>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">{CURATOR_NOTE}</p>
      </div>
      <p className="mt-3 text-center text-xs text-muted-foreground">
        {NO_DATA_NOTE} {SETTINGS_NOTE}
      </p>
    </div>
  );
}
