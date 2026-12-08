import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import '@/lib/character/flat/costumes/all';
import { createCast, audiencePose, playerPose } from '@/components/games/lagu-daerah/figures';
import { AboutSongContent, RulesSheet } from '@/components/games/lagu-daerah/InfoSheets';
import { LANE_KEYS, laneForKey, lyricBand } from '@/components/games/lagu-daerah/LaguPlay';
import { castScales, createEffects, SPARK_POOL, onJudge, stageFrame } from '@/components/games/lagu-daerah/render';
import { SongSelect } from '@/components/games/lagu-daerah/SongSelect';
import { pendopoFrame } from '@/components/games/lagu-daerah/stage-art';
import { KEY_POWER_STEP } from '@/components/games/engklek/EngklekPlay';
import { DEFAULT_CHOICE } from '@/lib/character/types';
import { buildChart } from '@/lib/games/lagu-daerah/chart';
import { createGame } from '@/lib/games/lagu-daerah/engine';
import { MIN_LANE, NOTE_LEAD, computeLayout, laneAt, noteY } from '@/lib/games/lagu-daerah/layout';
import { MODES } from '@/lib/games/lagu-daerah/rules';
import { BEST_KEY, DEFAULT_SETTINGS, SETTINGS_KEY, loadSettings, parseProvinceParam, parseSettings, playModeOf, readBest, recordBest, saveSettings } from '@/lib/games/lagu-daerah/settings';
import { LANE_INSTRUMENTS } from '@/lib/games/lagu-daerah/sound';
import { songBySlug } from '@/lib/games/lagu-daerah/songs';
import { ANNOUNCE, PROVINCES, SOON, TUTORIAL_STEPS, rulesSections } from '@/lib/games/lagu-daerah/texts';
import type { PlayMode, Song } from '@/lib/games/lagu-daerah/types';

const root = fileURLToPath(new URL('../../', import.meta.url));
const song = songBySlug('cublak-cublak-suweng') as Song;

function memoryStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

const MODES_ALL: PlayMode[] = ['mudah', 'sedang', 'sulit', 'dengar'];

describe('Lagu Daerah: song select (Phase 42)', () => {
  const html = renderToStaticMarkup(
    <SongSelect settings={DEFAULT_SETTINGS} onSettings={() => {}} onStart={() => {}} onRules={() => {}} onAbout={() => {}} onCalibrate={() => {}} best={null} requestedSoon={null} />,
  );

  it('Jawa Tengah is playable with its one song; the other four provinces are "Lagu segera hadir" cards, not controls, no title, no melody', () => {
    expect(PROVINCES[0]).toBe('jawa-tengah');
    expect(html).toContain('data-testid="lagu-province-jawa-tengah"');
    expect(html).toContain('Cublak-Cublak Suweng');
    for (const p of ['aceh', 'sumatera-selatan', 'kepulauan-riau', 'sulawesi-selatan']) {
      const m = new RegExp(`<div[^>]*data-testid="lagu-soon-${p}"[^>]*>(.*?)</div>`).exec(html);
      expect(m, p).not.toBeNull();
      expect(m![0]).toContain(SOON.title);
      expect(m![0]).not.toMatch(/<input|<button|<a /);
    }
    // exactly one song in the whole screen
    expect(html.match(/data-testid="lagu-song-/g)).toHaveLength(1);
    expect(html).toContain('Menunggu tinjauan kurator');
    expect(html).toContain('Tradisional (NN)');
  });

  it('a province without a song named in ?provinsi= gets a note; nothing becomes playable', () => {
    const h = renderToStaticMarkup(
      <SongSelect settings={DEFAULT_SETTINGS} onSettings={() => {}} onStart={() => {}} onRules={() => {}} onAbout={() => {}} onCalibrate={() => {}} best={1234} requestedSoon="aceh" />,
    );
    expect(h).toContain('Lagu dari Aceh segera hadir.');
    expect(h).toContain('1.234');
    expect(h.match(/data-testid="lagu-song-/g)).toHaveLength(1);
  });

  it('options: lyrics, Mode dengar, calibration status (touch +30 ms until calibrated)', () => {
    expect(html).toContain('Tampilkan lirik');
    expect(html).toContain('Mode dengar');
    expect(html).toContain('Belum dikalibrasi (sentuhan +30 ms otomatis)');
    const cal = renderToStaticMarkup(
      <SongSelect settings={{ ...DEFAULT_SETTINGS, offsetMs: 42 }} onSettings={() => {}} onStart={() => {}} onRules={() => {}} onAbout={() => {}} onCalibrate={() => {}} best={null} requestedSoon={null} />,
    );
    expect(cal).toContain('Kalibrasi tersimpan: +42 ms');
  });
});

describe('Lagu Daerah: sheets and texts (Phase 42)', () => {
  it('"Tentang lagu": origin, meaning, Tradisional (NN), the attribution as uncertain, the melody source and the curator mark', () => {
    const h = renderToStaticMarkup(<AboutSongContent song={song} />);
    expect(h).toContain('Lagu dolanan');
    expect(h).toContain('Tradisional (NN)');
    expect(h).toContain('Sering dikaitkan dengan Sunan Giri; hal ini belum dapat dipastikan.');
    expect(h).toContain('Not angka pianika yang dimuat Tribun Jateng');
    expect(h).toContain('Menunggu tinjauan kurator. Melodi perlu dicek oleh pemusik/kurator.');
    expect(h).not.toMatch(/diciptakan oleh Sunan Giri|karya Sunan Giri/i);
  });

  it('"Cara bermain" is generated from the rules (windows, lanes, meter, stars) for every mode', () => {
    for (const m of MODES_ALL) {
      const items = rulesSections(m).flatMap((s) => s.items).join(' ');
      expect(items).toContain('50 ms');
      expect(items).toContain('100 ms');
      expect(items).toContain(`${MODES[m].stars[2]} %`);
    }
    expect(rulesSections('sedang').flatMap((s) => s.items).join(' ')).toContain('Bila habis, lagu berhenti');
    expect(rulesSections('mudah').flatMap((s) => s.items).join(' ')).toContain('lagu selalu selesai');
    expect(renderToStaticMarkup(<RulesSheet open onClose={() => {}} mode="sulit" />)).toContain('gambang, bonang, saron dan siter');
  });

  it('the tutorial has three steps: Lihat jalur, Ketuk saat pas, Kalibrasi', () => {
    expect(TUTORIAL_STEPS.map((s) => s.title)).toEqual(['Lihat jalur', 'Ketuk saat pas', 'Kalibrasi']);
    expect(ANNOUNCE.section('Ulang 1')).toBe('Bagian: Ulang 1.');
    expect(ANNOUNCE.combo(25)).toBe('Kombo 25!');
  });
});

describe('Lagu Daerah: settings, keys, layout (Phase 42)', () => {
  it('settings are parsed defensively and stored locally only; the best per song and mode', () => {
    const st = memoryStorage();
    expect(loadSettings(st)).toEqual(DEFAULT_SETTINGS);
    saveSettings({ ...DEFAULT_SETTINGS, difficulty: 'sulit', lyrics: false, listen: true, offsetMs: 33 }, st);
    expect(JSON.parse(st.m.get(SETTINGS_KEY)!)).toEqual({ province: 'jawa-tengah', song: 'cublak-cublak-suweng', difficulty: 'sulit', lyrics: false, listen: true, offsetMs: 33 });
    expect(playModeOf(loadSettings(st))).toBe('dengar');
    expect(parseSettings({ province: 'x', difficulty: 'gila', offsetMs: 900, song: '../x' })).toEqual({ ...DEFAULT_SETTINGS, offsetMs: 250 });
    expect(parseProvinceParam('aceh')).toBe('aceh');
    expect(parseProvinceParam('jawa-barat')).toBeNull();
    expect(recordBest('cublak-cublak-suweng', 'sedang', 900, st)).toEqual({ best: 900, isNew: true });
    expect(recordBest('cublak-cublak-suweng', 'sedang', 800, st)).toEqual({ best: 900, isNew: false });
    expect(readBest('cublak-cublak-suweng', 'sedang', st)).toBe(900);
    expect(readBest('cublak-cublak-suweng', 'sulit', st)).toBeNull();
    expect(JSON.parse(st.m.get(BEST_KEY)!)).toEqual({ 'cublak-cublak-suweng/sedang': 900 });
  });

  it('keys: D F J K and 1–4, per lane count', () => {
    expect(LANE_KEYS[4].map((k) => k[0])).toEqual(['d', 'f', 'j', 'k']);
    expect([laneForKey('D', 4), laneForKey('f', 4), laneForKey('J', 4), laneForKey('k', 4), laneForKey('3', 4)]).toEqual([0, 1, 2, 3, 2]);
    expect([laneForKey('d', 3), laneForKey('f', 3), laneForKey('j', 3), laneForKey('k', 3)]).toEqual([0, 1, 1, 2]);
    expect([laneForKey('f', 2), laneForKey('j', 2), laneForKey('2', 2)]).toEqual([0, 1, 1]);
    expect([laneForKey('k', 1), laneForKey('1', 1)]).toEqual([0, 0]);
    expect(laneForKey(' ', 4)).toBe(-1);
    expect(laneForKey('p', 4)).toBe(-1);
  });

  it('pads are at least 44 px wide and tall and on screen in 390x844, 844x390 and 1440x900 (the fields), every mode', () => {
    // the field sizes measured on the page (the viewport minus the navbar and the HUD)
    for (const [w, h] of [
      [374, 640],
      [812, 273],
      [1120, 731],
      [360, 560],
    ]) {
      for (const m of MODES_ALL) {
        const L = computeLayout(w, h, MODES[m].lanes, m);
        expect(L.laneW, `${w}x${h} ${m}`).toBeGreaterThanOrEqual(Math.max(44, MIN_LANE));
        expect(L.padH).toBeGreaterThanOrEqual(44);
        expect(L.highway.x).toBeGreaterThanOrEqual(0);
        expect(L.highway.x + L.highway.w).toBeLessThanOrEqual(w);
        expect(L.hitY + L.padH).toBeLessThanOrEqual(h + 1e-9);
        expect(L.lead).toBe(NOTE_LEAD[m]);
        // the note at "now" is on the hit line; one lead earlier at the top
        expect(noteY(L, 5, 5)).toBeCloseTo(L.hitY, 9);
        expect(noteY(L, 5 + L.lead, 5)).toBeCloseTo(L.topY, 9);
        expect(laneAt(L, L.laneX[0] + 1)).toBe(0);
        expect(laneAt(L, L.highway.x - 1)).toBe(-1);
        // the player stands under the roof; the pendopo is inside the stage
        const p = pendopoFrame(L);
        expect(p.roofY).toBeGreaterThanOrEqual(L.stage.y);
        expect(castScales(L).player * 100).toBeLessThanOrEqual((p.floorY - p.roofY) * 0.55);
      }
    }
    // the karaoke band is at least 360 px wide where the screen allows (narrow highways), inside the field
    for (const [w, h] of [[374, 640], [812, 273], [1120, 731]]) for (const m of MODES_ALL) {
      const L = computeLayout(w, h, MODES[m].lanes, m);
      const b = lyricBand(L);
      expect(b.width).toBeGreaterThanOrEqual(Math.min(358, L.highway.w));
      expect(b.left).toBeGreaterThanOrEqual(8 - 1e-9);
      expect(b.left + b.width).toBeLessThanOrEqual(w - 8 + 1e-9);
    }
    expect(computeLayout(374, 640, 3, 'sedang').orient).toBe('portrait');
    expect(computeLayout(812, 273, 3, 'sedang').orient).toBe('landscape');
    expect(computeLayout(1120, 731, 3, 'sedang').orient).toBe('wide');
  });
});

describe('Lagu Daerah: stage and juice (Phase 42)', () => {
  it('the cast: the player in the province costume, four audience members; poses are cached by key; the stage only redraws on change', () => {
    const cast = createCast('jawa-tengah', DEFAULT_CHOICE, 4);
    expect(cast.audience).toHaveLength(4);
    expect(cast.player.ch.spec.province).toBe('jawa-tengah');
    expect(playerPose({ kind: 'sing', beat: 0, happy: false }, 0).key).toBe(playerPose({ kind: 'sing', beat: 0.01, happy: false }, 0).key);
    expect(audiencePose('clap', 0, 0, 0, 0).key).not.toBe(audiencePose('clap', 0.5, 0, 0, 0).key);
    expect(audiencePose('still', 0.5, 0, 0, 0).key).toBe(audiencePose('still', 0.1, 0, 0, 0).key);
    const L = computeLayout(374, 640, 3, 'sedang');
    const s = createGame(buildChart(song, 'sedang'));
    const fx = createEffects(3, false);
    const view = { song, chart: s.chart, now: 1, instruments: LANE_INSTRUMENTS[3], beat: 0.1, playing: true, failed: null };
    const a = stageFrame(s, L, cast, fx, view);
    expect(stageFrame(s, L, cast, fx, { ...view, beat: 0.12 }).sig).toBe(a.sig);
    expect(stageFrame(s, L, cast, fx, { ...view, beat: 0.6 }).sig).not.toBe(a.sig);
  });

  it('reduced motion: fewer sparkles, no clapping cycle', () => {
    const L = computeLayout(374, 640, 3, 'sedang');
    const full = createEffects(3, false);
    const reduced = createEffects(3, true);
    onJudge(full, L, 1, 'pas', LANE_INSTRUMENTS[3]);
    onJudge(reduced, L, 1, 'pas', LANE_INSTRUMENTS[3]);
    const alive = (fx: typeof full) => fx.sparks.filter((sp) => sp.life > 0).length;
    expect(alive(reduced)).toBeLessThan(alive(full) / 2);
    // pooled (Phase 43): the pool never grows
    for (let i = 0; i < 30; i += 1) onJudge(full, L, 1, 'pas', LANE_INSTRUMENTS[3]);
    expect(full.sparks.length).toBe(SPARK_POOL);
    const cast = createCast('jawa-tengah', DEFAULT_CHOICE, 4);
    const s = createGame(buildChart(song, 'sedang'));
    const view = { song, chart: s.chart, now: 1, instruments: LANE_INSTRUMENTS[3], beat: 0.1, playing: true, failed: null };
    expect(stageFrame(s, L, cast, reduced, view).sig).toBe(stageFrame(s, L, cast, reduced, { ...view, beat: 0.6 }).sig);
  });

  it('the canvases are decorative; the live region, the meter and the pads carry the information', () => {
    const src = readFileSync(`${root}components/games/lagu-daerah/LaguPlay.tsx`, 'utf8');
    expect(src.match(/<canvas[^>]*aria-hidden/g)).toHaveLength(3);
    expect(src).toContain('aria-live="polite"');
    expect(src).toContain('role="meter"');
    expect(src).toMatch(/aria-keyshortcuts="Space P Escape"/);
  });

  it('Engklek (Phase 42 follow-up): the keyboard power also steps with ArrowUp / ArrowDown, Enter throws; the Space cycle stays', () => {
    expect(KEY_POWER_STEP).toBe(0.05);
    const src = readFileSync(`${root}components/games/engklek/EngklekPlay.tsx`, 'utf8');
    expect(src).toContain("e.key === 'ArrowUp' || e.key === 'ArrowDown'");
    expect(src).toContain('aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Enter Space"');
    expect(src).toContain('POWER_PERIOD = 2.4');
  });
});
