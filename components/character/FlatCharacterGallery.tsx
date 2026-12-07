'use client';

/**
 * The dev gallery of the flat 2D characters (Phase 38, /dev/karakter-2d): per province and gender the design
 * reference, the character in the reference pose in two skin tones, the four expressions, a walk and a cheer frame,
 * and the "alt" headwear the games give the computer. Reference images are served only in development.
 */
import { useState } from 'react';
// Phase 41: the gallery compares every province side by side, so it registers all costumes at once (dev only).
import '@/lib/character/flat/costumes/all';
import { FlatCharacter } from '@/components/character/FlatCharacter';
import { cheerPose, EXPRESSIONS, standPose, walkPose } from '@/lib/character/flat';
import { CHARACTER_PROVINCES } from '@/lib/character/provinces';
import { GENDERS, SKIN_TONES, type SkinToneId } from '@/lib/character/types';

const EXPRESSION_LABEL: Record<(typeof EXPRESSIONS)[number], string> = { neutral: 'Percaya diri', happy: 'Senang', surprised: 'Terkejut', tired: 'Lelah' };

export function FlatCharacterGallery({ referencesServed }: { referencesServed: boolean }) {
  const [tones, setTones] = useState<[SkinToneId, SkinToneId]>([2, 5]);
  return (
    <main className="mx-auto max-w-7xl px-4 py-6 text-foreground">
      <h1 className="text-2xl font-bold">Galeri karakter 2D</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Pengembangan saja. Kiri: referensi desain ({referencesServed ? 'docs/design/karakter' : 'tidak disajikan di build produksi'}); kanan: karakter yang digambar kode.
      </p>
      <fieldset className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <legend className="sr-only">Warna kulit yang dibandingkan</legend>
        {[0, 1].map((slot) => (
          <label key={slot} className="flex items-center gap-1">
            Warna kulit {slot + 1}
            <select
              className="rounded border border-input bg-background px-2 py-1"
              value={tones[slot]}
              onChange={(e) => setTones((t) => (slot === 0 ? [Number(e.target.value) as SkinToneId, t[1]] : [t[0], Number(e.target.value) as SkinToneId]))}
            >
              {SKIN_TONES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.id} ({t.hex})
                </option>
              ))}
            </select>
          </label>
        ))}
      </fieldset>
      {CHARACTER_PROVINCES.map((p) =>
        GENDERS.map((g) => (
          <section key={`${p.slug}-${g.id}`} className="mt-6 rounded-xl border border-border bg-white p-3 text-[#2A1A0E]" data-gallery-card={`${p.slug}-${g.id}`}>
            <h2 className="text-lg font-semibold">
              {p.nama} · {g.label}
              {p.provisional ? ' (sementara, belum ada desain)' : ''}
            </h2>
            <div className="mt-2 flex flex-wrap items-end gap-3">
              {!p.provisional && (
                <figure className="w-56">
                  {referencesServed ? (
                    // eslint-disable-next-line @next/next/no-img-element -- dev-only reference served by the dev route
                    <img src={`/dev/karakter-2d/referensi/${p.slug}/${g.id}-2d.jpg`} alt={`Referensi desain ${p.nama} ${g.label}`} className="h-80 w-56 object-contain" />
                  ) : (
                    <div className="flex h-80 w-56 items-center justify-center rounded bg-muted text-center text-xs" data-reference-slot={`${p.slug}/${g.id}-2d.jpg`}>
                      Referensi tidak disajikan di build produksi
                    </div>
                  )}
                  <figcaption className="text-xs">Referensi</figcaption>
                </figure>
              )}
              {tones.map((t, i) => (
                <figure key={i} className="w-56">
                  <FlatCharacter province={p.slug} gender={g.id} skinTone={t} pose="reference" className="h-80 w-56" label={`${p.nama} ${g.label}, warna kulit ${t}`} />
                  <figcaption className="text-xs">Kode · kulit {t}</figcaption>
                </figure>
              ))}
              <div className="flex flex-wrap gap-2">
                {EXPRESSIONS.map((e) => (
                  <figure key={e} className="w-24">
                    <FlatCharacter province={p.slug} gender={g.id} skinTone={3} pose={standPose(e)} crop="bust" className="h-24 w-24" />
                    <figcaption className="text-xs">{EXPRESSION_LABEL[e]}</figcaption>
                  </figure>
                ))}
                <figure className="w-24">
                  <FlatCharacter province={p.slug} gender={g.id} skinTone={3} pose={walkPose(0.25)} flip className="h-32 w-24" />
                  <figcaption className="text-xs">Jalan</figcaption>
                </figure>
                <figure className="w-24">
                  <FlatCharacter province={p.slug} gender={g.id} skinTone={3} pose={cheerPose(0.3)} className="h-32 w-24" />
                  <figcaption className="text-xs">Bersorak</figcaption>
                </figure>
                <figure className="w-24">
                  <FlatCharacter province={p.slug} gender={g.id} skinTone={4} pose={standPose()} headwearTint="alt" className="h-32 w-24" />
                  <figcaption className="text-xs">Tutup kepala lain</figcaption>
                </figure>
              </div>
            </div>
          </section>
        )),
      )}
    </main>
  );
}
