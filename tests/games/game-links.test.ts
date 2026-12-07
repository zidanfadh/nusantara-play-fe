import { describe, expect, it } from 'vitest';
import {
  backLinkFor,
  GAME_LINK_PROVINCES,
  GAME_PATHS,
  GAME_TEXTS,
  gameHref,
  JELAJAH_GAMES,
  LINK_ONLY_PROVINCES,
  VILLAGE_PROVINCES,
  linkOnlyGames,
  villageProvince,
} from '@/lib/games/links';

describe('game links (Phase 22, multi-game pavilions)', () => {
  it('every game has a path, a play label and a description', () => {
    for (const g of JELAJAH_GAMES) {
      expect(GAME_PATHS[g]).toMatch(/^\/main\/[a-z-]+$/);
      expect(GAME_TEXTS[g].play).toMatch(/^Main /);
      expect(GAME_TEXTS[g].description.length).toBeGreaterThan(10);
    }
    expect(GAME_TEXTS.congklak.play).toBe('Main Congklak'); // unchanged since Phase 17
    expect(GAME_TEXTS.gasing.play).toBe('Main Gasing');
    expect(GAME_TEXTS.egrang.play).toBe('Main Egrang');
    expect(GAME_TEXTS['dapur-rasa'].play).toBe('Main Dapur Rasa'); // Phase 39
    expect(GAME_TEXTS['lagu-daerah'].play).toBe('Main Lagu Daerah'); // Phase 42
    expect(GAME_PATHS['lagu-daerah']).toBe('/main/lagu-daerah');
  });

  it('gameHref adds an encoded from parameter', () => {
    expect(gameHref('congklak')).toBe('/main/congklak');
    expect(gameHref('congklak', 'jelajah-sumatera-selatan')).toBe('/main/congklak?from=jelajah-sumatera-selatan');
    expect(gameHref('gasing', 'jelajah-kepulauan-riau')).toBe('/main/gasing?from=jelajah-kepulauan-riau');
    expect(gameHref('gasing', 'a b&c')).toBe('/main/gasing?from=a%20b%26c');
  });

  it('gameHref passes the egrang variant (Phase 23), and only for egrang', () => {
    expect(gameHref('egrang', 'jelajah-jawa-tengah', 'bambu')).toBe('/main/egrang?varian=bambu&from=jelajah-jawa-tengah');
    expect(gameHref('egrang', 'jelajah-sulawesi-selatan', 'batok')).toBe('/main/egrang?varian=batok&from=jelajah-sulawesi-selatan');
    expect(gameHref('egrang', undefined, 'batok')).toBe('/main/egrang?varian=batok');
    expect(gameHref('egrang')).toBe('/main/egrang');
    expect(gameHref('gasing', 'jelajah', 'bambu')).toBe('/main/gasing?from=jelajah');
  });

  it('gameHref passes the village province to Dapur Rasa (Phase 39), and only to it', () => {
    expect(gameHref('dapur-rasa', 'jelajah-aceh', undefined, 'aceh')).toBe('/main/dapur-rasa?provinsi=aceh&from=jelajah-aceh');
    expect(gameHref('dapur-rasa', 'jelajah')).toBe('/main/dapur-rasa?from=jelajah');
    expect(gameHref('congklak', 'jelajah-sumatera-selatan', undefined, 'sumatera-selatan')).toBe('/main/congklak?from=jelajah-sumatera-selatan');
    expect(gameHref('dapur-rasa', undefined, undefined, 'x&y=1')).toBe('/main/dapur-rasa');
    // Phase 40: Galasin is set in the village's province too
    expect(gameHref('galasin', 'jelajah-aceh', undefined, 'aceh')).toBe('/main/galasin?provinsi=aceh&from=jelajah-aceh');
    expect(gameHref('galasin', undefined, 'bambu', 'x&y=1')).toBe('/main/galasin');
    expect(gameHref('congklak', undefined, undefined, 'aceh')).toBe('/main/congklak');
    // Phase 41: Engklek too
    expect(gameHref('engklek', 'jelajah-jawa-tengah', undefined, 'jawa-tengah')).toBe('/main/engklek?provinsi=jawa-tengah&from=jelajah-jawa-tengah');
  });

  it('Phase 41: the village a game was opened from (the player costume): provinsi= or from=jelajah-<slug>, allowlisted', () => {
    expect(villageProvince('aceh', null)).toBe('aceh');
    expect(villageProvince(null, 'jelajah-sulawesi-selatan')).toBe('sulawesi-selatan');
    expect(villageProvince('jawa-tengah', 'jelajah-aceh')).toBe('jawa-tengah');
    for (const [p, f] of [[null, null], [null, 'jelajah'], ['jawa-barat', null], [null, 'jelajah-jawa-barat'], ['../x', 'https://evil.com'], [null, 'jelajah-ACEH']] as const) expect(villageProvince(p, f)).toBeNull();
    expect(VILLAGE_PROVINCES).toHaveLength(5);
  });

  it('a province is allowlisted only on the pages of the games its village opens', () => {
    expect(GAME_LINK_PROVINCES).toEqual({
      congklak: ['sumatera-selatan'],
      gasing: ['kepulauan-riau'],
      egrang: ['jawa-tengah', 'sulawesi-selatan'],
      // Phase 39: every village has a Warung Dapur Rasa
      'dapur-rasa': ['aceh', 'sumatera-selatan', 'kepulauan-riau', 'jawa-tengah', 'sulawesi-selatan'],
      // Phase 40: the villages with a validated Lapangan Galasin
      galasin: ['aceh', 'sumatera-selatan', 'kepulauan-riau', 'jawa-tengah', 'sulawesi-selatan'],
      // Phase 41: the villages with a validated Lapangan Engklek
      engklek: ['aceh', 'sumatera-selatan', 'kepulauan-riau', 'jawa-tengah', 'sulawesi-selatan'],
      // Phase 42: no village spot (only one song)
      'lagu-daerah': [],
    });
    const listed = (g: (typeof JELAJAH_GAMES)[number], slug: string) => GAME_LINK_PROVINCES[g].includes(slug) || !!LINK_ONLY_PROVINCES[g]?.includes(slug);
    for (const game of JELAJAH_GAMES) {
      for (const slug of GAME_LINK_PROVINCES[game]) {
        expect(backLinkFor(`jelajah-${slug}`, game)).toEqual({ href: `/jelajah/${slug}`, label: 'Kembali ke desa' });
        for (const other of JELAJAH_GAMES.filter((g) => g !== game && !listed(g, slug))) expect(backLinkFor(`jelajah-${slug}`, other)).toBeNull();
      }
    }
  });

  it('Phase 42: Lagu Daerah is a link-only entry of the Jawa Tengah village (no spot); its page takes provinsi= and the back link', () => {
    expect(LINK_ONLY_PROVINCES).toEqual({ 'lagu-daerah': ['jawa-tengah'] });
    expect(linkOnlyGames('jawa-tengah')).toEqual(['lagu-daerah']);
    expect(linkOnlyGames('aceh')).toEqual([]);
    expect(gameHref('lagu-daerah', 'jelajah-jawa-tengah', undefined, 'jawa-tengah')).toBe('/main/lagu-daerah?provinsi=jawa-tengah&from=jelajah-jawa-tengah');
    expect(backLinkFor('jelajah-jawa-tengah', 'lagu-daerah')).toEqual({ href: '/jelajah/jawa-tengah', label: 'Kembali ke desa' });
    expect(backLinkFor('jelajah-aceh', 'lagu-daerah')).toBeNull();
    expect(backLinkFor('jelajah', 'lagu-daerah')).toEqual({ href: '/jelajah', label: 'Kembali ke peta' });
    // the villages (costumes) are still the five with spots
    expect(VILLAGE_PROVINCES).toHaveLength(5);
  });

  it('provinces without a game and attack strings give no back link', () => {
    const listed = (g: (typeof JELAJAH_GAMES)[number], slug: string) => GAME_LINK_PROVINCES[g].includes(slug) || !!LINK_ONLY_PROVINCES[g]?.includes(slug);
    for (const game of JELAJAH_GAMES) {
      expect(backLinkFor('jelajah', game)).toEqual({ href: '/jelajah', label: 'Kembali ke peta' });
      for (const v of [...(listed(game, 'aceh') ? [] : ['jelajah-aceh']), 'jelajah-jawa-barat', '//evil.com',
        'https://evil.com', 'jelajah-../x', 'jelajah-KEPULAUAN-RIAU', '', null, undefined]) {
        expect(backLinkFor(v, game)).toBeNull();
      }
    }
  });
});
