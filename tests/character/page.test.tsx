/**
 * Phase 37, step 5: the character page (components/character/CharacterPage.tsx), its storage
 * (lib/character/preference.ts, lib/api/character.ts) and its links. Rendered with react-dom/server like the other
 * component tests; the browser behaviour (radios, arrows, 3D, axe) is checked in the phase's browser run.
 */
import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/contexts/AuthContext', () => ({ useAuthContext: () => ({ signedIn: true, isLoading: false }) }));
const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }));
vi.mock('@/lib/api/client', () => ({ apiClient: api }));

import { CharacterPage } from '@/components/character/CharacterPage';
import { FlatCharacter } from '@/components/character/FlatCharacter';
import { CHARACTER_PAGE_COLORS, CHARACTER_TEXT } from '@/lib/character/page';
import { CHARACTER_STORAGE_KEY, CHARACTER_SYNC, readLocalChoice, resolveChoice, writeLocalChoice } from '@/lib/character/preference';
import { getAccountCharacter, putAccountCharacter } from '@/lib/api/character';
import { CHARACTER_PROVINCES, stepProvince } from '@/lib/character/provinces';
import { DEFAULT_CHOICE, SKIN_TONES } from '@/lib/character/types';
import { contrastRatio } from '@/lib/theme/tokens';

describe('the character page', () => {
  const html = renderToString(<CharacterPage />);

  it('has the two radio groups (gender, skin tone) with Indonesian labels', () => {
    expect(html.match(/<input type="radio"[^>]*name="character-gender"/g)).toHaveLength(2);
    expect(html.match(/<input type="radio"[^>]*name="character-skin"/g)).toHaveLength(5);
    expect(html).toContain('<legend class="sr-only">Jenis kelamin</legend>');
    expect(html).toContain('<legend class="sr-only">Warna Kulit</legend>');
    expect(html).toContain('Laki-laki');
    expect(html).toContain('Perempuan');
    for (const t of SKIN_TONES) expect(html).toContain(t.label);
  });

  it('has the arrows with their labels, the province name and a polite live region', () => {
    expect(html).toContain('aria-label="Provinsi sebelumnya"');
    expect(html).toContain('aria-label="Provinsi berikutnya"');
    expect(html).toMatch(/data-testid="character-province"[^>]*>Jawa Tengah</);
    expect(html).toMatch(/aria-live="polite"[^>]*data-testid="character-live"/);
    expect(html).toContain('<h1');
  });

  it('renders no 3D and no still picture before the tier is known (three.js is not requested on the server)', () => {
    expect(html).not.toContain('character-preview-3d');
    expect(html).not.toContain('data-testid="character-still"');
  });

  it('the arrows cycle through every province with a costume, both ways', () => {
    let s = CHARACTER_PROVINCES[0].slug;
    const seen = new Set<string>();
    for (let i = 0; i < CHARACTER_PROVINCES.length; i += 1) {
      seen.add(s);
      s = stepProvince(s, 1);
    }
    expect(seen.size).toBe(CHARACTER_PROVINCES.length);
    expect(stepProvince(CHARACTER_PROVINCES[0].slug, -1)).toBe(CHARACTER_PROVINCES[CHARACTER_PROVINCES.length - 1].slug);
    expect(CHARACTER_TEXT.announce('Kepulauan Riau', true)).toBe('Pakaian Kepulauan Riau, sementara');
  });

  it('meets contrast: the province name (large text) and the terracotta marks', () => {
    expect(contrastRatio(CHARACTER_PAGE_COLORS.nameLight, '#FEF3E2')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(CHARACTER_PAGE_COLORS.nameDark, '#2A1A0E')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(CHARACTER_PAGE_COLORS.arrow, '#FEF3E2')).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(CHARACTER_PAGE_COLORS.arrow, '#2A1A0E')).toBeGreaterThanOrEqual(3);
    expect(CHARACTER_PAGE_COLORS.nameLight).toBe('#8B6045');
  });

  it('the flat 2D badge (Phase 38, replaces CharacterBadge) is decorative unless labelled', () => {
    expect(renderToString(<FlatCharacter province="plain" gender="perempuan" skinTone={2} crop="bust" />)).toContain('aria-hidden="true"');
    expect(renderToString(<FlatCharacter province="aceh" gender="perempuan" skinTone={2} crop="bust" label="Karaktermu" />)).toContain('role="img" aria-label="Karaktermu"');
  });
});

describe('storage', () => {
  beforeEach(() => {
    api.get.mockReset();
    api.put.mockReset();
  });

  it('keeps the choice per browser, validated, every access guarded', () => {
    const mem = new Map<string, string>();
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    expect(readLocalChoice(store)).toBeNull();
    writeLocalChoice({ gender: 'perempuan', skinTone: 4 }, store);
    expect(JSON.parse(mem.get(CHARACTER_STORAGE_KEY)!)).toEqual({ gender: 'perempuan', skinTone: 4 });
    expect(readLocalChoice(store)).toEqual({ gender: 'perempuan', skinTone: 4 });
    mem.set(CHARACTER_STORAGE_KEY, '{"gender":"x"}');
    expect(readLocalChoice(store)).toBeNull();
    mem.set(CHARACTER_STORAGE_KEY, 'not json');
    expect(readLocalChoice(store)).toBeNull();
    const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(readLocalChoice(broken)).toBeNull();
    expect(() => writeLocalChoice(DEFAULT_CHOICE, broken)).not.toThrow();
  });

  it('the account wins, the browser is the fallback, then the default', () => {
    const a = { gender: 'perempuan', skinTone: 5 } as const;
    const b = { gender: 'laki-laki', skinTone: 2 } as const;
    expect(resolveChoice(a, b)).toEqual(a);
    expect(resolveChoice(null, b)).toEqual(b);
    expect(resolveChoice(null, null)).toEqual(DEFAULT_CHOICE);
  });

  it('the account sync is off unless the build sets NEXT_PUBLIC_CHARACTER_SYNC=true', () => {
    expect(CHARACTER_SYNC).toBe(false);
    expect(readFileSync('lib/character/preference.ts', 'utf8')).toContain('process.env.NEXT_PUBLIC_CHARACTER_SYNC');
  });

  it('talks to /users/me/character and ignores invalid answers', async () => {
    api.get.mockResolvedValueOnce({ gender: 'perempuan', skinTone: 3 });
    await expect(getAccountCharacter()).resolves.toEqual({ gender: 'perempuan', skinTone: 3 });
    expect(api.get).toHaveBeenCalledWith('/users/me/character');
    api.get.mockResolvedValueOnce({ gender: null, skinTone: null });
    await expect(getAccountCharacter()).resolves.toBeNull();
    api.put.mockResolvedValueOnce({ gender: 'laki-laki', skinTone: 1 });
    await expect(putAccountCharacter({ gender: 'laki-laki', skinTone: 1 })).resolves.toEqual({ gender: 'laki-laki', skinTone: 1 });
    expect(api.put).toHaveBeenCalledWith('/users/me/character', { gender: 'laki-laki', skinTone: 1 });
  });
});

describe('links and isolation', () => {
  it('the profile page and the account menu link to the character page', () => {
    expect(readFileSync('app/(protected)/profile/page.tsx', 'utf8')).toContain('href="/profile/karakter"');
    expect(readFileSync('components/ui/UserNav.tsx', 'utf8')).toContain('href="/profile/karakter"');
  });

  it('the page loads the 3D preview only through next/dynamic with ssr: false; nothing else on the page imports three', () => {
    const page = readFileSync('components/character/CharacterPage.tsx', 'utf8');
    expect(page).toMatch(/dynamic\(\(\) => import\('@\/components\/jelajah\/three\/CharacterPreview3D'\), \{ ssr: false \}\)/);
    for (const f of ['components/character/CharacterPage.tsx', 'components/character/FlatCharacter.tsx', 'app/(protected)/profile/karakter/page.tsx']) {
      expect(readFileSync(f, 'utf8')).not.toMatch(/from ['"](three|@react-three\/[^'"]+)['"]/);
    }
  });
});
