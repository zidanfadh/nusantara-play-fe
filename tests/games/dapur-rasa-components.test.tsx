import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DapurRasaPlay } from '@/components/games/dapur-rasa/DapurRasaPlay';
import { MenuSheet, RulesSheet } from '@/components/games/dapur-rasa/InfoSheets';
import { StartScreen } from '@/components/games/dapur-rasa/StartScreen';
import { Tutorial } from '@/components/games/dapur-rasa/Tutorial';
import { backLinkFor } from '@/lib/games/dapur-rasa/from-link';
import { CURATOR_NOTE, MENUS, PROVINCES, TUTORIAL_STEPS } from '@/lib/games/dapur-rasa/texts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const noop = () => {};

describe('Dapur Rasa start screen (Phase 39)', () => {
  it('offers the five warungs with their dishes, three difficulties, start, rules and the menu', () => {
    const html = renderToStaticMarkup(<StartScreen settings={{ province: 'aceh', difficulty: 'sulit' }} onSettings={noop} onStart={noop} onRules={noop} onMenu={noop} />);
    for (const p of PROVINCES) {
      expect(html).toContain(MENUS[p].provinceName);
      expect(html).toContain(MENUS[p].warungName);
      for (const d of MENUS[p].dishes) expect(html).toContain(d.name);
    }
    for (const l of ['Mudah', 'Sedang', 'Sulit', 'Mulai main', 'Cara bermain', 'Tentang hidangan', CURATOR_NOTE]) expect(html).toContain(l);
    expect(html).toContain('Skor terbaik hanya disimpan di perangkat ini.');
    const checked = [...html.matchAll(/<input[^>]*>/g)].map((m) => m[0]).filter((i) => / checked=""/.test(i));
    expect(checked.map((i) => /value="([a-z-]+)"/.exec(i)?.[1]).sort()).toEqual(['aceh', 'sulit']);
  });
});

describe('Dapur Rasa sheets and tutorial (Phase 39)', () => {
  it('the rules sheet names the ruleset, its sections and the curator note', () => {
    const html = renderToStaticMarkup(<RulesSheet open onClose={noop} difficulty="sedang" />);
    for (const t of ['Aturan dasar', 'Tujuan', 'Membuat hidangan', 'Pelanggan', 'Skor', CURATOR_NOTE, 'Backspace']) expect(html).toContain(t);
  });

  it.each(PROVINCES)('%s: the menu sheet lists the four dishes with recipe and "Tahukah kamu?"', (p) => {
    const html = renderToStaticMarkup(<MenuSheet open onClose={noop} province={p} />);
    for (const d of MENUS[p].dishes) {
      expect(html).toContain(d.name);
      expect(html).toContain(d.fact.replace(/"/g, '&quot;'));
    }
    expect(html).toContain('Tahukah kamu?');
    expect((html.match(/data-dish=/g) ?? []).length).toBe(4);
  });

  it('the tutorial shows step 1 of 3 and can be skipped', () => {
    const html = renderToStaticMarkup(<Tutorial onClose={noop} />);
    expect(html).toContain(TUTORIAL_STEPS[0].title);
    expect(html).toContain('Langkah 1 dari 3');
    expect(html).toContain('Lewati');
    expect(html).toContain('role="dialog"');
  });
});

describe('Dapur Rasa kitchen (Phase 39)', () => {
  const props = {
    settings: { province: 'jawa-tengah' as const, difficulty: 'sedang' as const },
    seed: 1,
    character: { gender: 'perempuan' as const, skinTone: 2 as const },
    reducedMotion: false,
    debug: false,
    dialogOpen: false,
    showTutorial: false,
    onTutorialDone: noop,
    sound: { current: null },
    onRestart: noop,
    onChangeProvince: noop,
  };

  it('the HUD says "Skor: 0", 3:00 and 3 of 3 lives, has a labelled pause button and a live region', () => {
    const html = renderToStaticMarkup(<DapurRasaPlay {...props} />);
    expect(html).toMatch(/Skor(<!-- -->)?: (<!-- -->)?0</);
    expect(html).toContain('3:00');
    expect(html).toContain('aria-label="3 dari 3 nyawa"');
    expect(html).toContain('aria-label="Jeda"');
    expect(html).toContain('aria-keyshortcuts="Space"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('data-flat-character="jawa-tengah:perempuan:2"');
    expect((html.match(/<canvas/g) ?? []).length).toBe(2);
  });

  it('opens with the tutorial on the first visit', () => {
    expect(renderToStaticMarkup(<DapurRasaPlay {...props} showTutorial />)).toContain('data-testid="dapur-tutorial"');
  });

  it('the controls are real buttons over the canvas with labels and key shortcuts', () => {
    const src = readFileSync(`${root}components/games/dapur-rasa/DapurRasaPlay.tsx`, 'utf8');
    for (const id of ['dapur-seat-', 'dapur-station-', 'dapur-plate', 'dapur-trash', 'dapur-tray-']) expect(src).toContain(id);
    expect(src).toMatch(/aria-keyshortcuts=\{String\(i \+ 1\)\}/);
    expect(src).toMatch(/visibilitychange/);
    // never `desynchronized` (gasing's lesson) and no backdrop blur over the canvas (egrang's)
    expect(src).not.toMatch(/desynchronized|backdrop-blur/);
  });

  it('the back link is the shared allowlist (never an open redirect)', () => {
    expect(backLinkFor('jelajah')).toEqual({ href: '/jelajah', label: 'Kembali ke peta' });
    expect(backLinkFor('https://evil.example')).toBeNull();
    expect(backLinkFor('jelajah-../../x')).toBeNull();
  });
});
