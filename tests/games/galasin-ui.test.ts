import { describe, expect, it } from 'vitest';
import { FALLBACK_GROUND, GROUND_LOOKS, groundLook } from '@/components/games/galasin/court-art';
import { WALK_FRAMES, createCast, guardLook, guardPose, guardStill, playerHop, teamPose } from '@/components/games/galasin/figures';
import { PROVINCE_LOOKS } from '@/components/games/shared/province-backdrop';
import { DEFAULT_CHOICE, SKIN_TONES } from '@/lib/character/types';
import { computeLayout, courtDepth, lineScreenY, toScreen } from '@/lib/games/galasin/layout';
import { LINES, ZONE_DEPTH } from '@/lib/games/galasin/rules';
import { BEST_KEY, loadSettings, parseProvinceParam, readBest, recordBest, saveSettings } from '@/lib/games/galasin/settings';
import { beatSeconds, eventSounds, galasinSoundList, musicBeat, runCueSheet } from '@/lib/games/galasin/sound';
import { ABOUT, CURATOR_NOTE, PROVINCES, TUTORIAL_STEPS, UI, rulesSections } from '@/lib/games/galasin/texts';

function memoryStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

describe('Galasin layout (Phase 40)', () => {
  it('the court is on screen and centred, a zone at least 34 px deep, room for the far figures', () => {
    for (const [w, h] of [
      [374, 690],
      [360, 600],
      [844, 320],
      [1440, 780],
      [1120, 731],
    ] as const) {
      for (const lines of Object.values(LINES)) {
        const L = computeLayout(w, h, lines);
        expect(L.court.x).toBeGreaterThanOrEqual(0);
        expect(L.court.x + L.court.w).toBeLessThanOrEqual(w);
        expect(L.court.y + L.court.h).toBeLessThanOrEqual(h);
        expect(Math.abs(L.court.x + L.court.w / 2 - w / 2)).toBeLessThanOrEqual(1);
        expect(ZONE_DEPTH * L.scale).toBeGreaterThanOrEqual(34);
        // the far zone's figure (feet at its middle) fits under the top
        const [, farY] = toScreen(L, 0, lines * ZONE_DEPTH);
        expect(farY - L.figH * 0.85).toBeGreaterThanOrEqual(-1);
        expect(L.court.h).toBeCloseTo(courtDepth(lines) * L.scale, 0);
        // lines in order, home at the bottom
        expect(lineScreenY(L, 1)).toBeGreaterThan(lineScreenY(L, lines));
      }
    }
  });
});

describe('Galasin look and cast', () => {
  it('a court look per province and a fallback; ground props differ by place', () => {
    for (const p of PROVINCES) {
      expect(GROUND_LOOKS[p]).toBeTruthy();
      expect(PROVINCE_LOOKS[p]).toBeTruthy();
    }
    expect(groundLook('jawa-barat')).toBe(FALLBACK_GROUND);
  });

  it('guards vary in gender and use every official skin tone; teammates and the player are built', () => {
    const looks = Array.from({ length: 10 }, (_, i) => guardLook(i, DEFAULT_CHOICE));
    expect(new Set(looks.map((l) => l.gender)).size).toBe(2);
    expect(new Set(looks.map((l) => l.skinTone))).toEqual(new Set(SKIN_TONES.map((t) => t.id)));
    const cast = createCast('aceh', DEFAULT_CHOICE, 10);
    expect(cast.guards).toHaveLength(10);
    expect(cast.team).toHaveLength(2);
    expect(cast.guards.every((g) => g.ch.spec.headwearTint === 'alt')).toBe(true);
    expect(cast.player.ch.spec).toMatchObject({ province: 'aceh', gender: DEFAULT_CHOICE.gender, skinTone: DEFAULT_CHOICE.skinTone });
  });

  it('poses: the guard holds its arms out; the side-step has WALK_FRAMES distinct frames; the stamp lifts a foot', () => {
    const p = guardStill('neutral', 0);
    expect(p.angles!.upperArmL!).toBeLessThan(-1.2);
    expect(p.angles!.upperArmR!).toBeGreaterThan(1.2);
    const frames = new Set(Array.from({ length: WALK_FRAMES }, (_, f) => JSON.stringify(guardPose(f, 1, 0, 'neutral', 0).angles)));
    expect(frames.size).toBe(WALK_FRAMES);
    expect(guardPose(0, 1, 0.5, 'neutral', 0).expression).toBe('surprised');
    expect(playerHop(0.5, 0).y!).toBeLessThan(0);
    expect(teamPose(null, 0).key).toBe('stand0');
    expect(teamPose(0.3, 0).key).toMatch(/^cheer/);
  });
});

describe('Galasin sound', () => {
  it('every event sound is in the list; the kendang speeds up with the guards (92 to 150 bpm)', () => {
    const list = new Set(galasinSoundList().map((r) => JSON.stringify(r)));
    const events = [
      { type: 'hop', from: 0, to: 1, buffered: false },
      { type: 'land', zone: 1 },
      { type: 'nearMiss', line: 1, points: 25, streak: 1 },
      { type: 'stamp', guard: 0 },
      { type: 'turn' },
      { type: 'lap', laps: 1, points: 100 },
      { type: 'speedUp', level: 1 },
      { type: 'out', guard: 0, line: 1 },
    ] as const;
    for (const e of events) for (const s of eventSounds(e)) expect(list.has(JSON.stringify(s.ref)), JSON.stringify(s.ref)).toBe(true);
    expect(beatSeconds(0.2)).toBeCloseTo(60 / 92);
    expect(beatSeconds(3)).toBeCloseTo(60 / 150);
    expect(beatSeconds(1)).toBeLessThan(beatSeconds(0.5));
    expect(musicBeat(0, 0.5).map((s) => s.ref.id)).toEqual(['dang']);
    const cues = runCueSheet([{ t: 0.5, event: { type: 'hop', from: 0, to: 1, buffered: false } }, { t: 3, event: { type: 'over' } }], 'sedang', false, 1);
    expect(cues.length).toBeGreaterThan(3);
    expect(cues.every((c, i) => i === 0 || c.at >= cues[i - 1].at)).toBe(true);
  });
});

describe('Galasin texts and settings', () => {
  it('the rules come from rules.ts; every cultural line awaits the curator; the other names are marked unverified', () => {
    expect(rulesSections('sedang').map((s) => s.title)).toEqual(['Tujuan', 'Cara bergerak', 'Penjaga', 'Poin', 'Bantuan waktu']);
    expect(CURATOR_NOTE).toMatch(/menunggu tinjauan kurator/);
    expect(ABOUT.curator).toMatch(/menunggu tinjauan kurator/);
    expect(ABOUT.otherNames.label).toMatch(/belum terverifikasi/);
    expect(TUTORIAL_STEPS.map((s) => s.title)).toEqual(['Lompat', 'Tunggu celah', 'Pulang']);
    expect(UI.assistExplain).toMatch(/40%/);
    expect(UI.court(0, 5, 1)).toMatch(/Tekan untuk melompat/);
  });

  it('settings and the best score live in this browser only; the assist is remembered; bad data falls back', () => {
    const st = memoryStorage();
    expect(loadSettings(st)).toEqual({ province: 'jawa-tengah', difficulty: 'sedang', assist: false });
    saveSettings({ province: 'aceh', difficulty: 'sulit', assist: true }, st);
    expect(loadSettings(st)).toEqual({ province: 'aceh', difficulty: 'sulit', assist: true });
    st.setItem('games.galasin.settings.v1', '{"province":"x","difficulty":"y","assist":"yes"}');
    expect(loadSettings(st)).toEqual({ province: 'jawa-tengah', difficulty: 'sedang', assist: false });
    expect(parseProvinceParam('aceh')).toBe('aceh');
    expect(parseProvinceParam('../x')).toBeNull();
    expect(readBest('aceh', 'sedang', st)).toBeNull();
    expect(recordBest('aceh', 'sedang', 500, st)).toEqual({ best: 500, isNew: true });
    expect(recordBest('aceh', 'sedang', 300, st)).toEqual({ best: 500, isNew: false });
    expect(readBest('aceh', 'sedang', st)).toBe(500);
    expect(BEST_KEY).toBe('games.galasin.best.v1');
  });
});
