'use client';

/**
 * Start screen of Galasin (Phase 40): the province of the court (five cards; Jawa Tengah preselected the first time),
 * the difficulty, "Bantuan waktu" (a native checkbox), the local best for the selection, "Mulai main", "Cara bermain"
 * and "Tentang permainan". Native radios and checkbox (keyboard and screen readers), 44 px targets.
 */
import { BookOpen, Info, Play, Trophy } from 'lucide-react';
import type { ReactNode } from 'react';
import { provinceLook } from '@/components/games/shared/province-backdrop';
import type { GalasinSettings } from '@/lib/games/galasin/settings';
import { CURATOR_NOTE, DIFFICULTY_TEXTS, GAME_TAGLINE, GAME_TITLE, NO_DATA_NOTE, PROVINCES, PROVINCE_NAMES, SETTINGS_NOTE, UI } from '@/lib/games/galasin/texts';
import { groundLook } from './court-art';

interface Props {
  settings: GalasinSettings;
  onSettings: (s: GalasinSettings) => void;
  onStart: () => void;
  onRules: () => void;
  onAbout: () => void;
  /** The local best for the selected province and difficulty, or null. */
  best: number | null;
  backLink?: ReactNode;
  player?: ReactNode;
}

const optionClass = (on: boolean) =>
  `cursor-pointer rounded-xl border transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${
    on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-card-foreground hover:bg-muted'
  }`;

/** A tiny court swatch in the province's ground colours (decorative). */
function Swatch({ province }: { province: string }) {
  const g = groundLook(province);
  const look = provinceLook(province);
  return (
    <svg viewBox="0 0 40 28" className="h-7 w-10 shrink-0 rounded" aria-hidden>
      <rect width="40" height="8" fill={look.sky} />
      <rect y="8" width="40" height="20" fill={g.ground} />
      <rect x="10" y="9" width="20" height="18" fill={g.earth} />
      {[13, 18, 23].map((y) => (
        <rect key={y} x="10" y={y} width="20" height="1.2" fill="#FFFDF6" />
      ))}
      <rect x="19.4" y="9" width="1.2" height="18" fill="#FFFDF6" />
    </svg>
  );
}

export function StartScreen({ settings, onSettings, onStart, onRules, onAbout, best, backLink, player }: Props) {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-3 sm:py-6" data-testid="galasin-start">
      {backLink}
      <div className="rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-6">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-2xl font-bold text-primary-text sm:text-3xl">{GAME_TITLE}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{GAME_TAGLINE}</p>
          </div>
          {player}
        </div>

        <fieldset className="mt-3">
          <legend className="mb-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">{UI.province}</legend>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {PROVINCES.map((p) => {
              const on = settings.province === p;
              return (
                <label key={p} className={`${optionClass(on)} flex min-h-[44px] items-center gap-2 px-3 py-2`} data-testid={`galasin-province-${p}`}>
                  <input type="radio" name="galasin-province" value={p} checked={on} onChange={() => onSettings({ ...settings, province: p })} className="sr-only" />
                  <Swatch province={p} />
                  <span className="text-sm font-bold">{PROVINCE_NAMES[p]}</span>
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
                <input type="radio" name="galasin-difficulty" value={d.value} checked={settings.difficulty === d.value} onChange={() => onSettings({ ...settings, difficulty: d.value })} className="sr-only" />
                {d.label}
              </label>
            ))}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{DIFFICULTY_TEXTS.find((d) => d.value === settings.difficulty)?.explain}</p>
        </fieldset>

        <label className="mt-3 flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl border border-border px-3 py-2 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring" data-testid="galasin-assist">
          <input type="checkbox" checked={settings.assist} onChange={(e) => onSettings({ ...settings, assist: e.target.checked })} className="mt-1 h-5 w-5 shrink-0 accent-primary" />
          <span>
            <span className="block text-sm font-bold">{UI.assist}</span>
            <span className="block text-xs text-muted-foreground">{UI.assistExplain}</span>
          </span>
        </label>

        <p className="mt-3 flex items-center gap-1.5 text-sm" data-testid="galasin-start-best">
          <Trophy className="h-4 w-4 text-primary-text" aria-hidden />
          {best !== null ? (
            <span>
              {UI.best} ({PROVINCE_NAMES[settings.province]}, {DIFFICULTY_TEXTS.find((d) => d.value === settings.difficulty)?.label}): <strong>{best.toLocaleString('id-ID')}</strong>
            </span>
          ) : (
            <span className="text-muted-foreground">{UI.bestNone}</span>
          )}
        </p>

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={onStart}
            data-testid="galasin-mulai"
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
            onClick={onAbout}
            data-testid="galasin-about-open"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-border px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Info className="h-4 w-4" aria-hidden /> {UI.about}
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
