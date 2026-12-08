import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import '@/lib/character/flat/costumes/all';
import { lineLook } from '@/components/games/engklek/court-art';
import { createCast, friendLook, friendPose, playerPose, refreshCast, type PlayerAct } from '@/components/games/engklek/figures';
import { WOBBLE_COLOURS, playerAct, createEffects } from '@/components/games/engklek/render';
import { DEFAULT_CHOICE, SKIN_TONES } from '@/lib/character/types';
import { bendPose, footDownPose, gaspPose, hopPose, landPose, oneFootPose, throwPose } from '@/lib/character/flat';
import { boxCenter } from '@/lib/games/engklek/court';
import { createGame } from '@/lib/games/engklek/engine';
import { COURT_FROM, COURT_HALF, COURT_TO, FIGURE_UNITS, computeLayout, maxPull, screenToCourtVector, toCourt, toScreen } from '@/lib/games/engklek/layout';
import { PROVINCE_SURFACE } from '@/lib/games/engklek/rules';
import { BEST_KEY, loadSettings, parseProvinceParam, readBest, recordBest, saveSettings } from '@/lib/games/engklek/settings';
import { MUSIC_BEAT, engklekSoundList, eventSounds, musicBeat, runCueSheet } from '@/lib/games/engklek/sound';
import { ABOUT, ANNOUNCE, BUTTONS, CURATOR_NOTE, PROVINCES, TUTORIAL_STEPS, UI, rowName, rulesSections } from '@/lib/games/engklek/texts';
import type { GameEvent } from '@/lib/games/engklek/types';

function memoryStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

describe('Engklek layout (Phase 41)', () => {
  it('the court and the figures are on screen; a box is at least 44 px; landscape phones lie the court sideways', () => {
    for (const [w, h, orient] of [
      [374, 620, 'up'],
      [360, 560, 'up'],
      [844, 250, 'right'],
      [780, 300, 'right'],
      [1440, 700, 'up'],
      [1120, 660, 'up'],
    ] as const) {
      const L = computeLayout(w, h);
      expect(L.orient, `${w}x${h}`).toBe(orient);
      expect(L.scale, `${w}x${h}`).toBeGreaterThanOrEqual(44);
      // every corner of the court and the head's figure inside the canvas
      for (const [x, y] of [
        [-COURT_HALF, COURT_FROM],
        [COURT_HALF, COURT_FROM],
        [-COURT_HALF, COURT_TO],
        [COURT_HALF, COURT_TO],
      ]) {
        const [sx, sy] = toScreen(L, x, y);
        expect(sx).toBeGreaterThanOrEqual(-1);
        expect(sx).toBeLessThanOrEqual(w + 1);
        expect(sy).toBeGreaterThanOrEqual(-1);
        expect(sy).toBeLessThanOrEqual(h + 1);
      }
      const [, headY] = toScreen(L, 0, 6.42);
      if (orient === 'up') expect(headY - L.figH).toBeGreaterThanOrEqual(-2);
      for (const [fx, fy] of L.friends) {
        const [sx, sy] = toScreen(L, fx, fy);
        expect(sx - L.figH * 0.35).toBeGreaterThanOrEqual(-2);
        expect(sx + L.figH * 0.35).toBeLessThanOrEqual(w + 2);
        expect(sy - L.figH).toBeGreaterThanOrEqual(-2);
        expect(sy).toBeLessThanOrEqual(h + 2);
      }
      expect(L.figH).toBeCloseTo(FIGURE_UNITS * L.scale);
      // screen ⇄ court round trip; a pull away from the head throws towards it
      const [cx, cy] = toCourt(L, ...toScreen(L, 0.3, 2.2));
      expect(cx).toBeCloseTo(0.3);
      expect(cy).toBeCloseTo(2.2);
      const back = orient === 'up' ? [0, 50] : [-50, 0];
      const [vx, vy] = screenToCourtVector(L, -back[0], -back[1]);
      expect(vy).toBeGreaterThan(0);
      expect(Math.abs(vx)).toBeLessThan(1e-9);
      expect(maxPull(L)).toBeGreaterThanOrEqual(120);
    }
  });
});

describe('Engklek look and cast', () => {
  it('chalk on earth, charcoal on sand; every province has a surface', () => {
    for (const p of PROVINCES) expect(lineLook(p, false).kind).toBe(PROVINCE_SURFACE[p] === 'pasir' ? 'arang' : 'kapur');
    expect(lineLook('jawa-barat', false).kind).toBe('kapur');
  });

  it('friends vary in gender and skin tone; everyone wears the province costume', () => {
    const looks = Array.from({ length: 5 }, (_, i) => friendLook(i, DEFAULT_CHOICE));
    expect(new Set(looks.map((l) => l.gender)).size).toBe(2);
    expect(new Set(looks.map((l) => l.skinTone))).toEqual(new Set(SKIN_TONES.map((t) => t.id)));
    const cast = createCast('sulawesi-selatan', DEFAULT_CHOICE, 3);
    expect(cast.friends).toHaveLength(3);
    for (const f of [cast.player, ...cast.friends]) {
      expect(f.ch.spec.province).toBe('sulawesi-selatan');
      expect(f.ch.placeholder).toBe(false);
    }
    expect(refreshCast(cast)).toBe(false);
  });

  it('poses: one foot lifts a knee with arms out, the wobble tips the figure; landing bends the knees; the throw winds up', () => {
    const one = oneFootPose('L', 0, 0);
    expect(one.angles!.upperArmL!).toBeLessThan(-1.2);
    expect(one.angles!.upperArmR!).toBeGreaterThan(1.2);
    expect(Math.abs(oneFootPose('L', 1, 0.2).rot ?? 0)).toBeGreaterThan(0.01);
    expect(oneFootPose('L', 1, 0.2).expression).toBe('surprised');
    // the lifted thigh turns away from straight down far more than the standing one
    expect(Math.abs(one.angles!.thighL!)).toBeGreaterThan(Math.abs(one.angles!.thighR!) + 0.3);
    expect(landPose(1).y!).toBeGreaterThan(landPose(0).y ?? 0);
    expect(hopPose(0.5, 2).expression).toBe('happy');
    expect(throwPose(1).angles!.upperArmR!).toBeGreaterThan(throwPose(0).angles!.upperArmR!);
    expect(bendPose(1, 'R', null).y!).toBeGreaterThan(5);
    expect(footDownPose(0.05).expression).toBe('surprised');
    expect(gaspPose(0).expression).toBe('surprised');
  });

  it('the player acts from the game state; every act has a pose and a small cache key', () => {
    const s = createGame({ difficulty: 'sedang', province: 'aceh', seed: 1 });
    const fx = createEffects(false);
    expect(playerAct(s, fx, { active: false, angle: 0, power: 0, guide: 0.3, pull: null }).kind).toBe('idle');
    expect(playerAct(s, fx, { active: true, angle: 0, power: 0.5, guide: 0.3, pull: null }).kind).toBe('aim');
    const acts: PlayerAct[] = [
      { kind: 'idle' },
      { kind: 'aim', power: 0.4 },
      { kind: 'release', t: 0.1 },
      { kind: 'oneFoot', wobble: 0.5, t: 0.3 },
      { kind: 'land', k: 1 },
      { kind: 'hop', u: 0.5, feet: 1 },
      { kind: 'turn', u: 0.7 },
      { kind: 'bend', k: 0.5, oneFoot: true },
      { kind: 'footDown', t: 0.2 },
      { kind: 'miss', t: 0.2 },
      { kind: 'cheer', t: 0.5 },
      { kind: 'sad', t: 0 },
    ];
    const keys = new Set(acts.map((a) => playerPose(a, 0).key));
    expect(keys.size).toBe(acts.length);
    expect(playerPose({ kind: 'turn', u: 0.7 }, 0).flip).toBe(true);
    // the one-foot sway is quantised to 10 frames a cycle: a long stance reuses them
    const sway = new Set(Array.from({ length: 200 }, (_, i) => playerPose({ kind: 'oneFoot', wobble: 0.5, t: i * 0.013 }, 0).key));
    expect(sway.size).toBeLessThanOrEqual(10);
    for (const st of ['idle', 'cheer', 'gasp'] as const) expect(friendPose(st, 0.3, 0, 0).key).toBeTruthy();
    expect(WOBBLE_COLOURS.steady).not.toBe(WOBBLE_COLOURS.falling);
  });
});

describe('Engklek sound', () => {
  it('every event sound is in the list; the loop is a light 16-beat gamelan pattern', () => {
    const list = new Set(engklekSoundList().map((r) => JSON.stringify(r)));
    const events: GameEvent[] = [
      { type: 'throw', sawah: false, angle: 0, power: 0.5 },
      { type: 'gacukLand', x: 0, y: 1 },
      { type: 'gacukRest', result: 'ok', box: 1, target: 1, accuracy: 1, points: 50, sawah: false },
      { type: 'hop', from: 0, to: 1, feet: 1, skip: false },
      { type: 'land', row: 1, feet: 1, clean: true, points: 5, next: 1 },
      { type: 'land', row: 4, feet: 2, clean: true, points: 5, next: 1 },
      { type: 'early', wobble: 0.4 },
      { type: 'turn' },
      { type: 'ambil', auto: false },
      { type: 'meleset', cause: 'balance', count: 1, practice: false },
      { type: 'meleset', cause: 'wrong', count: 2, practice: false },
      { type: 'clear', box: 1, points: { box: 20, hops: 50, firstTry: 60, noRest: 40 }, total: 170 },
      { type: 'sawah', box: 5, points: 225 },
      { type: 'sawah', box: null, points: 0 },
    ];
    for (const surface of ['tanah', 'pasir'] as const) for (const e of events) for (const s of eventSounds(e, surface)) expect(list.has(JSON.stringify(s.ref)), JSON.stringify(s.ref)).toBe(true);
    for (let k = 0; k < 16; k += 1) for (const s of musicBeat(k)) expect(list.has(JSON.stringify(s.ref)), JSON.stringify(s.ref)).toBe(true);
    expect(musicBeat(0).map((s) => s.ref.id)).toContain('dang');
    expect(MUSIC_BEAT).toBeCloseTo(0.6);
    const cues = runCueSheet([{ t: 0.5, event: events[0] }, { t: 3, event: { type: 'over', complete: false } }], 'tanah', 1);
    expect(cues.length).toBeGreaterThan(3);
    expect(cues.every((c, i) => i === 0 || c.at >= cues[i - 1].at)).toBe(true);
  });
});

describe('Engklek texts and settings', () => {
  it("the boss's words; the rules come from rules.ts; every cultural line awaits the curator", () => {
    expect(BUTTONS).toEqual({ one: '1 KAKI', two: '2 KAKI', ambil: 'Ambil' });
    expect(UI.score).toBe('Skor');
    expect(UI.meleset).toBe('Meleset');
    expect(`${UI.meleset} ${UI.melesetCount(2, 4)}`).toBe('Meleset 2/4');
    expect(rulesSections('sedang').map((s) => s.title)).toEqual(['Tujuan', 'Melempar gacuk', 'Melompat', 'Poin', 'Bantuan waktu']);
    expect(rulesSections('sulit')[1].items.join(' ')).toMatch(/tidak ada garis bantu/);
    expect(CURATOR_NOTE).toMatch(/menunggu tinjauan kurator/);
    expect(ABOUT.curator).toMatch(/menunggu tinjauan kurator/);
    expect(ABOUT.otherNames.label).toMatch(/belum terverifikasi/);
    expect(TUTORIAL_STEPS.map((s) => s.title)).toEqual(['Lempar gacuk', '1 KAKI / 2 KAKI', 'Ambil gacuk']);
    expect(rowName(4, 4, false)).toBe('kotak 5 (gacuk di kotak 4)');
    expect(rowName(4, 4, true)).toBe('kotak 4 dan 5');
    expect(rowName(7, 1, false)).toMatch(/gunung/);
    expect(ANNOUNCE.land('kotak 2', '1 KAKI')).toBe('Di kotak 2. Berikutnya: 1 KAKI.');
    expect(ANNOUNCE.meleset('gacuk', 2, 5)).toMatch(/Meleset 2 dari 5/);
    expect(boxCenter(9)[1]).toBeGreaterThan(6);
  });

  it('settings and the best score live in this browser only; bad data falls back', () => {
    const st = memoryStorage();
    expect(loadSettings(st)).toEqual({ province: 'jawa-tengah', difficulty: 'sedang', assist: false });
    saveSettings({ province: 'kepulauan-riau', difficulty: 'mudah', assist: true }, st);
    expect(loadSettings(st)).toEqual({ province: 'kepulauan-riau', difficulty: 'mudah', assist: true });
    st.setItem('games.engklek.settings.v1', '{"province":"x","difficulty":"y"}');
    expect(loadSettings(st)).toEqual({ province: 'jawa-tengah', difficulty: 'sedang', assist: false });
    expect(parseProvinceParam('aceh')).toBe('aceh');
    expect(parseProvinceParam('../x')).toBeNull();
    expect(recordBest('aceh', 'sedang', 900, st)).toEqual({ best: 900, isNew: true });
    expect(readBest('aceh', 'sedang', st)).toBe(900);
    expect(BEST_KEY).toBe('games.engklek.best.v1');
  });

  it('the play component keeps the two big buttons at the bottom and the keys of the prompt', () => {
    const src = readFileSync(fileURLToPath(new URL('../../components/games/engklek/EngklekPlay.tsx', import.meta.url)), 'utf8');
    expect(src).toMatch(/aria-keyshortcuts="A 1"/);
    expect(src).toMatch(/aria-keyshortcuts="S 2"/);
    expect(src).toMatch(/data-testid="engklek-ambil"/);
    expect(src).toMatch(/visibilitychange/);
  });
});

describe('Engklek onboarding and hints (Phase 43)', () => {
  it('the guided turn is remembered in this browser; the hint line always names the next need', async () => {
    const { GUIDED_KEY, guidedSeen, markGuidedSeen, resetTutorialMemoryForTests } = await import('@/lib/games/engklek/settings');
    const { END_TEXT, GUIDE, HINT } = await import('@/lib/games/engklek/texts');
    resetTutorialMemoryForTests();
    const st = memoryStorage();
    expect(guidedSeen(st)).toBe(false);
    markGuidedSeen(st);
    expect(st.getItem(GUIDED_KEY)).toBe('1');
    resetTutorialMemoryForTests();
    expect(guidedSeen(st)).toBe(true);
    resetTutorialMemoryForTests();
    expect(GUIDE.throwTitle).toBe('Tarik ke belakang, lalu lepas');
    expect(HINT.aim(3)).toMatch(/Tarik ke belakang, lalu lepas: lempar ke kotak 3/);
    expect(HINT.next(1, 'kotak 2')).toBe('Berikutnya: 1 KAKI ke kotak 2.');
    expect(HINT.next(2, null)).toBe('Berikutnya: 2 KAKI.');
    expect(HINT.next('ambil', null)).toMatch(/Ambil gacuk/);
    expect([3, 4, 5].map((n) => END_TEXT.titleOut(n))).toEqual(['Tiga kali meleset', 'Empat kali meleset', 'Lima kali meleset']);
    expect(ANNOUNCE.practiceMeleset('wrong')).toMatch(/tidak dihitung/);
  });

  it('the rules sheet states the Meleset limit, the aim guide, Ambil and the hints per difficulty', () => {
    const all = (d: 'mudah' | 'sedang' | 'sulit') => rulesSections(d).flatMap((s) => s.items).join(' ');
    expect(all('mudah')).toMatch(/setelah 5 kali meleset/);
    expect(all('sedang')).toMatch(/setelah 4 kali meleset/);
    expect(all('sulit')).toMatch(/setelah 3 kali meleset/);
    expect(all('mudah')).toMatch(/tampil penuh/);
    expect(all('sedang')).toMatch(/sebagian/);
    expect(all('mudah')).toMatch(/diambil otomatis/);
    expect(all('sedang')).toMatch(/tekan Ambil/);
    expect(all('mudah')).toMatch(/selalu menyala/);
    expect(all('sedang')).toMatch(/menyala setelah 2 detik/);
    expect(all('sulit')).toMatch(/tidak menyala/);
  });

  it('the play view has the hint line, the glow on the needed button and the coach with a 44 px skip', () => {
    const src = readFileSync(fileURLToPath(new URL('../../components/games/engklek/EngklekPlay.tsx', import.meta.url)), 'utf8');
    expect(src).toContain('data-testid="engklek-hint"');
    for (const id of ['engklek-one', 'engklek-two', 'engklek-ambil']) expect(src).toMatch(new RegExp(`data-testid="${id}" data-glow=`));
    expect(src).toContain('data-testid="engklek-coach"');
    expect(src).toMatch(/min-h-\[44px\][^"]*" data-testid="engklek-coach-skip"/);
    expect(src).toContain('guided });');
  });
});
