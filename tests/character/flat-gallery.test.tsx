/**
 * Phase 38: the dev gallery of the flat 2D characters (/dev/karakter-2d) and its development-only reference route.
 */
// Phase 41: the province costumes load on demand; register them all for the drawing checks.
import '@/lib/character/flat/costumes/all';
import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FlatCharacterGallery } from '@/components/character/FlatCharacterGallery';
import { FlatCharacter } from '@/components/character/FlatCharacter';
import { GET } from '@/app/dev/karakter-2d/referensi/[slug]/[file]/route';
import { CHARACTER_PROVINCES } from '@/lib/character/provinces';

const call = (slug: string, file: string) => GET(new Request('http://localhost/x'), { params: Promise.resolve({ slug, file }) });

describe('flat 2D character gallery (Phase 38)', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('shows a card per province and gender, with the reference only when it is served', () => {
    const html = renderToString(<FlatCharacterGallery referencesServed />);
    for (const p of CHARACTER_PROVINCES) for (const g of ['laki-laki', 'perempuan']) expect(html).toContain(`data-gallery-card="${p.slug}-${g}"`);
    expect(html).toContain('/dev/karakter-2d/referensi/jawa-tengah/perempuan-2d.jpg');
    // Kepulauan Riau has no reference.
    expect(html).not.toContain('referensi/kepulauan-riau');
    const prod = renderToString(<FlatCharacterGallery referencesServed={false} />);
    expect(prod).not.toContain('/dev/karakter-2d/referensi/');
    expect(prod).toContain('Referensi tidak disajikan di build produksi');
  });

  it('the reference route serves the 2D references in development only, and only known files', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    const ok = await call('aceh', 'laki-laki-2d.jpg');
    expect(ok.status).toBe(200);
    expect(ok.headers.get('Content-Type')).toBe('image/jpeg');
    expect((await call('aceh', 'laki-laki-3d.jpg')).status).toBe(404);
    expect((await call('..', 'laki-laki-2d.jpg')).status).toBe(404);
    expect((await call('kepulauan-riau', 'laki-laki-2d.jpg')).status).toBe(404);
    vi.stubEnv('NODE_ENV', 'production');
    expect((await call('aceh', 'laki-laki-2d.jpg')).status).toBe(404);
  });

  it('the gallery page is hidden in production without ?debug=1 and the references are excluded from the bundle', () => {
    const page = readFileSync('app/dev/karakter-2d/page.tsx', 'utf8');
    expect(page).toMatch(/!dev && sp\.debug !== '1'\) notFound\(\)/);
    const config = readFileSync('next.config.ts', 'utf8');
    expect(config).toMatch(/'\/dev\/karakter-2d\/referensi\/\[slug\]\/\[file\]': \['\.\/docs\/\*\*\/\*'\]/);
  });

  it('the SVG component labels and mirrors as asked; unique pattern ids per instance', () => {
    const html = renderToString(
      <>
        <FlatCharacter province="jawa-tengah" gender="laki-laki" skinTone={2} label="Karaktermu" flip />
        <FlatCharacter province="jawa-tengah" gender="laki-laki" skinTone={2} />
      </>,
    );
    expect(html).toContain('aria-label="Karaktermu"');
    expect(html).toContain('scale(-1 1)');
    const ids = [...html.matchAll(/<pattern id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThan(1);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
