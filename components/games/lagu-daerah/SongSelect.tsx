'use client';

/**
 * Song select of Lagu Daerah (Phase 42): the songs by province. Jawa Tengah has the one cleared song ("Cublak-Cublak
 * Suweng"); the other four enterable provinces show a "Lagu segera hadir" card (no title, no melody, not a control). Then
 * the difficulty, "Tampilkan lirik", "Mode dengar", the calibration, the local best, "Mulai main", "Cara bermain" and
 * "Tentang lagu". Native radios and checkboxes (keyboard and screen readers), 44 px targets.
 */
import { BookOpen, Gauge, Info, Music, Play, Trophy } from 'lucide-react';
import type { ReactNode } from 'react';
import { provinceLook } from '@/components/games/shared/province-backdrop';
import type { LaguSettings } from '@/lib/games/lagu-daerah/settings';
import { songsOf } from '@/lib/games/lagu-daerah/songs';
import { CURATOR_NOTE, DIFFICULTY_TEXTS, GAME_TAGLINE, GAME_TITLE, MODE_LABELS, NO_DATA_NOTE, PROVINCES, PROVINCE_NAMES, SETTINGS_NOTE, SOON, UI } from '@/lib/games/lagu-daerah/texts';
import type { ProvinceSlug } from '@/lib/games/lagu-daerah/types';

interface Props {
  settings: LaguSettings;
  onSettings: (s: LaguSettings) => void;
  onStart: () => void;
  onRules: () => void;
  onAbout: () => void;
  onCalibrate: () => void;
  best: number | null;
  /** `?provinsi=` named a province without a song yet. */
  requestedSoon: ProvinceSlug | null;
  backLink?: ReactNode;
  player?: ReactNode;
  /** Phase 43: a touch device that never calibrated: suggest it once. */
  suggestCalibration?: boolean;
  onDismissSuggestion?: () => void;
}

const optionClass = (on: boolean) =>
  `cursor-pointer rounded-xl border transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${
    on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-card-foreground hover:bg-muted'
  }`;

/** A tiny pendopo swatch in the province's sky and ground colours (decorative). */
function Swatch({ province }: { province: string }) {
  const look = provinceLook(province);
  return (
    <svg viewBox="0 0 40 28" className="h-7 w-10 shrink-0 rounded" aria-hidden>
      <rect width="40" height="18" fill={look.sky} />
      <rect y="18" width="40" height="10" fill={look.mid} />
      <path d="M8 15h24l-5-6H13z" fill="#4E3424" />
      <path d="M13 9h14l-4-4h-6z" fill="#3A2618" />
      <rect x="11" y="15" width="2" height="7" fill="#6E3F22" />
      <rect x="27" y="15" width="2" height="7" fill="#6E3F22" />
      <rect x="8" y="22" width="24" height="2" fill="#C9B38C" />
    </svg>
  );
}

export function SongSelect({ settings, onSettings, onStart, onRules, onAbout, onCalibrate, best, requestedSoon, backLink, player, suggestCalibration = false, onDismissSuggestion }: Props) {
  const songs = songsOf(settings.province);
  const mode = settings.listen ? 'dengar' : settings.difficulty;
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-3 sm:py-6" data-testid="lagu-start">
      {backLink}
      <div className="rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-6">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-2xl font-bold text-primary-text sm:text-3xl">{GAME_TITLE}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{GAME_TAGLINE}</p>
          </div>
          {player}
        </div>

        {requestedSoon && (
          <p className="mt-3 rounded-xl border border-dashed border-border bg-muted/60 px-3 py-2 text-sm" data-testid="lagu-requested-soon">
            Lagu dari {PROVINCE_NAMES[requestedSoon]} segera hadir. Sementara itu, coba lagu dari {PROVINCE_NAMES[settings.province]}.
          </p>
        )}

        <fieldset className="mt-3">
          <legend className="mb-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">{UI.chooseProvince}</legend>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {PROVINCES.map((p) => {
              const has = songsOf(p).length > 0;
              const on = settings.province === p;
              if (!has) {
                // not a control: no title, no melody, nothing to play yet
                return (
                  <div key={p} className="flex min-h-[44px] items-center gap-2 rounded-xl border border-dashed border-border bg-muted/40 px-3 py-2 text-muted-foreground" data-testid={`lagu-soon-${p}`} data-soon="1">
                    <Swatch province={p} />
                    <span className="text-sm font-bold text-foreground">{PROVINCE_NAMES[p]}</span>
                    <span className="ml-auto text-xs font-semibold">{SOON.title}</span>
                  </div>
                );
              }
              return (
                <label key={p} className={`${optionClass(on)} flex min-h-[44px] items-center gap-2 px-3 py-2`} data-testid={`lagu-province-${p}`}>
                  <input type="radio" name="lagu-province" value={p} checked={on} onChange={() => onSettings({ ...settings, province: p, song: songsOf(p)[0].slug })} className="sr-only" />
                  <Swatch province={p} />
                  <span className="text-sm font-bold">{PROVINCE_NAMES[p]}</span>
                  <span className="ml-auto text-xs font-semibold">{songsOf(p).length} lagu</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="mt-3">
          <legend className="mb-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">{UI.chooseSong}</legend>
          {songs.length ? (
            <div className="grid gap-1.5">
              {songs.map((s) => {
                const on = settings.song === s.slug;
                return (
                  <label key={s.slug} className={`${optionClass(on)} flex min-h-[44px] items-center gap-3 px-3 py-2`} data-testid={`lagu-song-${s.slug}`}>
                    <input type="radio" name="lagu-song" value={s.slug} checked={on} onChange={() => onSettings({ ...settings, song: s.slug })} className="sr-only" />
                    <Music className="h-5 w-5 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold">{s.title}</span>
                      <span className="block text-xs">Pencipta: Tradisional (NN) · {UI.curatorBadge}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-border px-3 py-2 text-sm text-muted-foreground">{SOON.text}</p>
          )}
        </fieldset>

        <fieldset className="mt-3" disabled={settings.listen}>
          <legend className="mb-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">{UI.chooseLevel}</legend>
          <div className="flex flex-wrap gap-1.5">
            {DIFFICULTY_TEXTS.map((d) => (
              <label key={d.value} className={`${optionClass(!settings.listen && settings.difficulty === d.value)} flex min-h-[44px] items-center px-3 py-1.5 text-sm font-semibold`} title={d.explain}>
                <input type="radio" name="lagu-difficulty" value={d.value} checked={settings.difficulty === d.value} onChange={() => onSettings({ ...settings, difficulty: d.value })} className="sr-only" />
                {d.label}
              </label>
            ))}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{settings.listen ? UI.listenModeHint : DIFFICULTY_TEXTS.find((d) => d.value === settings.difficulty)?.explain}</p>
        </fieldset>

        <fieldset className="mt-3 grid gap-1.5 sm:grid-cols-2">
          <legend className="mb-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">{UI.options}</legend>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-border px-3 py-2 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring" data-testid="lagu-lyrics-toggle">
            <input type="checkbox" checked={settings.lyrics} onChange={(e) => onSettings({ ...settings, lyrics: e.target.checked })} className="h-5 w-5 shrink-0 accent-primary" />
            <span className="text-sm font-bold">{UI.lyrics}</span>
          </label>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-border px-3 py-2 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring" data-testid="lagu-listen-toggle">
            <input type="checkbox" checked={settings.listen} onChange={(e) => onSettings({ ...settings, listen: e.target.checked })} className="h-5 w-5 shrink-0 accent-primary" />
            <span className="text-sm font-bold">{UI.listenMode}</span>
          </label>
        </fieldset>

        {suggestCalibration && (
          <section className="mt-3 rounded-xl border border-primary/40 bg-primary/5 p-3" aria-labelledby="lagu-cal-suggest-title" data-testid="lagu-cal-suggest">
            <h3 id="lagu-cal-suggest-title" className="text-sm font-bold">
              {UI.calSuggestTitle}
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">{UI.calSuggestText}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={onCalibrate} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-3 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus:outline-none focus-visible:ring-4 focus-visible:ring-ring" data-testid="lagu-cal-suggest-go">
                <Gauge className="h-4 w-4" aria-hidden /> {UI.calSuggestGo}
              </button>
              <button type="button" onClick={onDismissSuggestion} className="inline-flex min-h-[44px] items-center rounded-xl border border-border px-3 text-sm font-semibold hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring" data-testid="lagu-cal-suggest-later">
                {UI.calSuggestLater}
              </button>
            </div>
          </section>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-xs text-muted-foreground" data-testid="lagu-calibration-status">
            {settings.offsetMs === null ? UI.notCalibrated : UI.calibrated(settings.offsetMs)}
          </p>
          <button type="button" onClick={onCalibrate} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring" data-testid="lagu-calibrate">
            <Gauge className="h-4 w-4" aria-hidden /> {UI.calibrate}
          </button>
        </div>

        <p className="mt-3 flex items-center gap-1.5 text-sm" data-testid="lagu-start-best">
          <Trophy className="h-4 w-4 text-primary-text" aria-hidden />
          {best !== null ? (
            <span>
              {UI.best} ({MODE_LABELS[mode]}): <strong>{best.toLocaleString('id-ID')}</strong>
            </span>
          ) : (
            <span className="text-muted-foreground">{UI.bestNone}</span>
          )}
        </p>

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={onStart}
            disabled={!songs.length}
            data-testid="lagu-mulai"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-primary px-5 py-2.5 text-base font-bold text-primary-foreground shadow transition-colors hover:bg-primary/90 focus:outline-none focus-visible:ring-4 focus-visible:ring-ring disabled:opacity-50 sm:col-span-2"
          >
            <Play className="h-5 w-5" aria-hidden /> {UI.start}
          </button>
          <button type="button" onClick={onRules} className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-border px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <BookOpen className="h-4 w-4" aria-hidden /> {UI.rules}
          </button>
          <button type="button" onClick={onAbout} disabled={!songs.length} data-testid="lagu-about-open" className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-border px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50">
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
