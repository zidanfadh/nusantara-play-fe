'use client';

/**
 * "Karakter" under Profil (Phase 37), after the design (docs/design/profil-karakter/contoh-tampilan-dashboard-profile.pdf
 * pages 3 to 6): two round avatars "Laki-laki" / "Perempuan" (the chosen one in colour on a terracotta ring, the other
 * greyscale), the "Warna Kulit" card with five swatches, the live 3D preview on a soft cream glow between two
 * terracotta arrows that switch the province's costume, the province name in the logotype font in a muted brown.
 * Phones: the same elements stacked. Gender and tone are native radio groups; a polite live region announces the
 * province. On the 2d tier or with reduced data a still picture replaces the preview (three.js is never requested).
 */
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { ChevronLeft } from 'lucide-react';
import { FlatCharacter } from './FlatCharacter';
// Phase 38 (owner): the province name in plain Cinzel, as in the design PDF.
import { cinzel } from './cinzel';
import { CHARACTER_PAGE_COLORS, CHARACTER_TEXT } from '@/lib/character/page';
import { characterProvince, DEFAULT_PREVIEW_PROVINCE, stepProvince } from '@/lib/character/provinces';
import { CHARACTER_SYNC } from '@/lib/character/preference';
import { GENDERS, SKIN_TONES, type Gender, type SkinToneId } from '@/lib/character/types';
import { useCharacterChoice } from '@/lib/character/use-character-choice';
import { useDeviceTier } from '@/lib/jelajah/use-device-tier';
import { useReducedMotion } from '@/lib/jelajah/use-reduced-motion';
import { useThemeMode } from '@/lib/jelajah/use-theme-mode';

const CharacterPreview3D = dynamic(() => import('@/components/jelajah/three/CharacterPreview3D'), { ssr: false });

const REDUCED_DATA_QUERY = '(prefers-reduced-data: reduce)';

/** Save-Data or prefers-reduced-data: no 3D download (server snapshot: false). */
function useReducedData(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(REDUCED_DATA_QUERY);
      mq.addEventListener?.('change', cb);
      return () => mq.removeEventListener?.('change', cb);
    },
    () => {
      const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
      return Boolean(conn?.saveData) || window.matchMedia(REDUCED_DATA_QUERY).matches;
    },
    () => false,
  );
}

function Arrow({ dir, onClick }: { dir: 'prev' | 'next'; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={dir === 'prev' ? CHARACTER_TEXT.prev : CHARACTER_TEXT.next}
      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition hover:bg-primary-soft focus:outline-none focus-visible:ring-4 focus-visible:ring-focus-ring"
      data-testid={`character-${dir}`}
    >
      <svg viewBox="0 0 24 24" className="h-9 w-9" aria-hidden focusable="false">
        <path d={dir === 'prev' ? 'M19 3 L4 12 L19 21 Q15 12 19 3 Z' : 'M5 3 L20 12 L5 21 Q9 12 5 3 Z'} fill={CHARACTER_PAGE_COLORS.arrow} />
      </svg>
    </button>
  );
}

function GenderGroup({ value, skinTone, onChange }: { value: Gender; skinTone: SkinToneId; onChange: (g: Gender) => void }) {
  return (
    <fieldset className="flex justify-center gap-5 lg:justify-start">
      <legend className="sr-only">{CHARACTER_TEXT.genderLegend}</legend>
      {GENDERS.map((g) => {
        const checked = g.id === value;
        return (
          <label key={g.id} className="group flex cursor-pointer flex-col items-center gap-2">
            <input type="radio" name="character-gender" value={g.id} checked={checked} onChange={() => onChange(g.id)} className="peer sr-only" data-testid={`gender-${g.id}`} />
            <span
              className={`flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-4 transition peer-focus-visible:ring-4 peer-focus-visible:ring-focus-ring sm:h-24 sm:w-24 ${checked ? '' : 'grayscale'}`}
              style={checked ? { borderColor: CHARACTER_PAGE_COLORS.ring, backgroundColor: CHARACTER_PAGE_COLORS.ring } : { borderColor: '#7A7570', backgroundColor: '#8A8580' }}
            >
              {/* Phase 38: the flat 2D character in the plain white T-shirt (as the design's avatars). */}
              <FlatCharacter province="plain" gender={g.id} skinTone={skinTone} crop="bust" className="mt-2 h-full w-full" />
            </span>
            <span className={`text-sm font-medium ${checked ? 'text-primary-text' : 'text-text-muted'}`}>{g.label}</span>
          </label>
        );
      })}
    </fieldset>
  );
}

function SkinGroup({ value, onChange }: { value: SkinToneId; onChange: (t: SkinToneId) => void }) {
  return (
    <fieldset className="flex flex-col items-center gap-2">
      <legend className="sr-only">{CHARACTER_TEXT.skinLegend}</legend>
      <div className="flex gap-2 rounded-2xl bg-surface-raised p-3 shadow-[6px_8px_16px_rgba(60,40,20,0.18)] sm:gap-3 sm:p-4">
        {SKIN_TONES.map((t) => {
          const checked = t.id === value;
          return (
            <label key={t.id} className="cursor-pointer">
              <input type="radio" name="character-skin" value={t.id} checked={checked} onChange={() => onChange(t.id)} className="peer sr-only" data-testid={`skin-${t.id}`} />
              <span className="sr-only">{t.label}</span>
              <span
                aria-hidden
                className={`block h-11 w-11 rounded-full transition peer-focus-visible:ring-4 peer-focus-visible:ring-focus-ring sm:h-12 sm:w-12 ${checked ? 'ring-4 ring-offset-2 ring-offset-surface-raised' : 'ring-1 ring-black/10'}`}
                style={{ backgroundColor: t.hex, ...(checked ? { ['--tw-ring-color' as string]: CHARACTER_PAGE_COLORS.ring } : {}) }}
              />
            </label>
          );
        })}
      </div>
      <span aria-hidden className="text-sm font-medium text-primary-text">
        {CHARACTER_TEXT.skinLegend}
      </span>
    </fieldset>
  );
}

export function CharacterPage() {
  const { choice, loaded, choose, saveError } = useCharacterChoice();
  const { tier } = useDeviceTier();
  const reducedMotion = useReducedMotion();
  const reducedData = useReducedData();
  const dark = useThemeMode() === 'dark';
  const [province, setProvince] = useState(DEFAULT_PREVIEW_PROVINCE);
  const [announce, setAnnounce] = useState('');
  const current = characterProvince(province);
  const show3D = tier !== null && tier !== '2d' && !reducedData;
  const still = tier === '2d' || reducedData;

  const step = (n: number) => {
    const next = stepProvince(province, n);
    setProvince(next);
    const p = characterProvince(next);
    setAnnounce(CHARACTER_TEXT.announce(p.nama, Boolean(p.provisional)));
  };

  // Left / right arrow keys on the preview switch the province too.
  const [focusPreview, setFocusPreview] = useState(false);
  useEffect(() => {
    if (!focusPreview) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'ArrowRight') step(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="relative" data-testid="character-page" data-loaded={loaded ? '1' : '0'}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/profile" className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium text-primary-text hover:underline focus:outline-none focus-visible:ring-4 focus-visible:ring-focus-ring">
          <ChevronLeft className="h-4 w-4" aria-hidden />
          {CHARACTER_TEXT.back}
        </Link>
        <h1 className="text-2xl font-bold text-foreground">{CHARACTER_TEXT.title}</h1>
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_minmax(320px,1.4fr)_1fr] lg:items-start">
        <div className="order-1 flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-center lg:contents">
          <div className="lg:order-1 lg:pt-4">
            <GenderGroup value={choice.gender} skinTone={choice.skinTone} onChange={(gender) => choose({ ...choice, gender })} />
          </div>
          <div className="lg:order-3 lg:pt-4">
            <SkinGroup value={choice.skinTone} onChange={(skinTone) => choose({ ...choice, skinTone })} />
          </div>
        </div>
        <section className="order-2 flex flex-col items-center lg:order-2" aria-label={CHARACTER_TEXT.previewLabel}>
          <div className="flex w-full items-center justify-center gap-1 sm:gap-4">
            <Arrow dir="prev" onClick={() => step(-1)} />
            <div
              className="relative aspect-[3/4] w-full max-w-[300px] rounded-[40%] sm:max-w-[360px]"
              style={{ background: `radial-gradient(closest-side, ${dark ? CHARACTER_PAGE_COLORS.glowDark : CHARACTER_PAGE_COLORS.glowInner}, transparent)` }}
              tabIndex={0}
              role="group"
              aria-roledescription={CHARACTER_TEXT.previewRole}
              aria-label={CHARACTER_TEXT.previewAria(current.nama, choice.gender)}
              onFocus={() => setFocusPreview(true)}
              onBlur={() => setFocusPreview(false)}
              data-testid="character-preview"
            >
              {show3D && (
                <CharacterPreview3D province={province} gender={choice.gender} skinTone={choice.skinTone} lite={tier === 'lite'} reducedMotion={reducedMotion} />
              )}
              {still && (
                <div className="absolute inset-0 flex items-center justify-center" data-testid="character-still">
                  {/* Phase 38: the flat 2D character (whole figure) instead of the Phase 37 head badge. */}
                  <FlatCharacter province={province} gender={choice.gender} skinTone={choice.skinTone} pose="reference" className="h-[90%] w-auto" />
                </div>
              )}
            </div>
            <Arrow dir="next" onClick={() => step(1)} />
          </div>
          <p className={`mt-2 text-center ${cinzel.className} text-3xl font-bold uppercase tracking-wide sm:text-5xl`} style={{ color: dark ? CHARACTER_PAGE_COLORS.nameDark : CHARACTER_PAGE_COLORS.nameLight }} data-testid="character-province">
            {current.nama}
          </p>
          {current.provisional && <p className="mt-1 text-center text-sm text-text-muted">{CHARACTER_TEXT.provisional}</p>}
          <p className="sr-only" aria-live="polite" data-testid="character-live">
            {announce}
          </p>
          {!show3D && !still && <p className="mt-2 text-sm text-text-muted">{CHARACTER_TEXT.loading}</p>}
        </section>
      </div>
      <p className="mt-6 text-center text-xs text-text-muted" data-testid="character-save-note">
        {saveError ? CHARACTER_TEXT.saveError : CHARACTER_SYNC ? CHARACTER_TEXT.savedAccount : CHARACTER_TEXT.savedLocal}
      </p>
    </div>
  );
}
