import { describe, expect, it } from 'vitest';
import { CHARACTER_PROVINCES } from '@/lib/character/provinces';
import { stationKey } from '@/lib/games/dapur-rasa/layout';
import { DIFFICULTY, PLATE_MAX, multiplierFor, starsFor } from '@/lib/games/dapur-rasa/rules';
import {
  ANNOUNCE,
  CURATOR_NOTE,
  DEFAULT_PROVINCE,
  DIFFICULTY_TEXTS,
  MENUS,
  PROVINCES,
  TUTORIAL_STEPS,
  componentName,
  dishName,
  formatClock,
  isProvinceSlug,
  recipeText,
  UI,
  rulesSections,
} from '@/lib/games/dapur-rasa/texts';
import {
  BEST_KEY,
  DEFAULT_SETTINGS,
  SETTINGS_KEY,
  TUTORIAL_KEY,
  loadSettings,
  markTutorialSeen,
  parseProvinceParam,
  readBest,
  recordBest,
  resetTutorialMemoryForTests,
  saveSettings,
  tutorialSeen,
} from '@/lib/games/dapur-rasa/settings';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

const throwing = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
};

describe('Dapur Rasa menus (Phase 39)', () => {
  it('has one menu per enterable village, west to east like the character page', () => {
    expect(PROVINCES).toEqual(CHARACTER_PROVINCES.map((p) => p.slug));
    expect(Object.keys(MENUS).sort()).toEqual([...PROVINCES].sort());
    expect(DEFAULT_PROVINCE).toBe('jawa-tengah');
  });

  it.each(PROVINCES)('%s: at most 7 trays and 2 stations, exactly 4 dishes of 2 to 4 components', (slug) => {
    const m = MENUS[slug];
    expect(m.province).toBe(slug);
    expect(m.trays.length).toBeGreaterThan(0);
    expect(m.trays.length).toBeLessThanOrEqual(7);
    expect(m.stations.length).toBeGreaterThanOrEqual(1);
    expect(m.stations.length).toBeLessThanOrEqual(2);
    expect(m.trays.length + m.stations.length).toBeLessThanOrEqual(9); // keys 1..9
    expect(m.dishes).toHaveLength(4);
    for (const d of m.dishes) {
      expect(d.components.length, d.id).toBeGreaterThanOrEqual(2);
      expect(d.components.length, d.id).toBeLessThanOrEqual(Math.min(4, PLATE_MAX));
    }
  });

  it.each(PROVINCES)('%s: every dish can be built from its own trays and stations', (slug) => {
    const m = MENUS[slug];
    const ids = new Set(m.components.map((c) => c.id));
    expect(ids.size).toBe(m.components.length);
    const fromTray = new Map(m.trays.map((t) => [t.component, t]));
    for (const t of m.trays) {
      expect(ids.has(t.component), t.label).toBe(true);
      if (t.cook) {
        expect(m.stations, `${t.label} needs a ${t.cook} station`).toContain(t.cook);
        expect(t.rawArt, t.label).toBeTruthy();
      }
    }
    for (const d of m.dishes) {
      for (const c of d.components) expect(fromTray.has(c), `${d.id}: ${c}`).toBe(true);
      // at most one base, and never twice
      const bases = d.components.filter((c) => m.components.find((x) => x.id === c)?.role === 'base');
      expect(bases.length, d.id).toBeLessThanOrEqual(1);
    }
    // every component and tray is used by some dish; every station is needed
    const used = new Set(m.dishes.flatMap((d) => d.components));
    for (const c of m.components) expect(used.has(c.id), c.id).toBe(true);
    for (const s of new Set(m.stations)) expect(m.trays.some((t) => t.cook === s), s).toBe(true);
    // dish ids and names unique, recipes distinct
    expect(new Set(m.dishes.map((d) => d.id)).size).toBe(4);
    expect(new Set(m.dishes.map((d) => d.name)).size).toBe(4);
    expect(new Set(m.dishes.map((d) => [...d.components].sort().join('+'))).size).toBe(4);
  });

  it.each(PROVINCES)('%s: short factual lines, names in Indonesian, no claims of "asli" / "pertama"', (slug) => {
    for (const d of MENUS[slug].dishes) {
      expect(d.fact.length, d.id).toBeGreaterThan(20);
      expect(d.fact.length, d.id).toBeLessThanOrEqual(140);
      expect(d.fact, d.id).not.toMatch(/\b(asli|pertama|satu-satunya|terbaik|paling enak)\b/i);
    }
    expect(MENUS[slug].warungName).toMatch(/^Warung /);
  });

  it('recipe and name helpers', () => {
    expect(recipeText('aceh', 'timphan')).toBe('Timphan ×2');
    expect(recipeText('aceh', 'ayam-tangkap')).toBe('Nasi, Ayam tangkap');
    expect(recipeText('sumatera-selatan', 'pempek')).toBe('Pempek ×2, Cuko');
    expect(componentName('jawa-tengah', 'gimbal')).toBe('Gimbal');
    expect(dishName('sulawesi-selatan', 'coto-makassar')).toBe('Coto Makassar');
    expect(isProvinceSlug('aceh')).toBe(true);
    expect(isProvinceSlug('jawa-barat')).toBe(false);
  });
});

describe('Dapur Rasa texts and rules (Phase 39)', () => {
  it('awaits curator review and has a 3-step tutorial', () => {
    expect(CURATOR_NOTE).toBe('Aturan dasar, menunggu tinjauan kurator.');
    expect(TUTORIAL_STEPS.map((s) => s.title)).toEqual(['Ambil bahan', 'Masak', 'Sajikan']);
  });

  it('the rules sheet is generated from rules.ts', () => {
    for (const d of DIFFICULTY_TEXTS) {
      const text = rulesSections(d.value).flatMap((s) => s.items).join(' ');
      expect(text).toContain('3 menit');
      expect(text).toContain('3 nyawa');
      expect(text).toContain(String(DIFFICULTY[d.value].stars[1]));
      expect(text).toContain(`${DIFFICULTY[d.value].cookSeconds} detik`);
    }
  });

  it('clock, multiplier and stars', () => {
    expect(formatClock(180)).toBe('3:00');
    expect(formatClock(59.2)).toBe('1:00');
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(-3)).toBe('0:00');
    expect([1, 2, 3, 4, 5, 7, 8, 20].map(multiplierFor)).toEqual([1, 1, 1.5, 1.5, 2, 2, 3, 3]);
    expect(starsFor(9999, 'sedang', 0)).toBe(0);
    expect(starsFor(10, 'sedang', 1)).toBe(1);
    expect(starsFor(DIFFICULTY.sedang.stars[0], 'sedang', 5)).toBe(2);
    expect(starsFor(DIFFICULTY.sedang.stars[1], 'sedang', 5)).toBe(3);
  });

  it('every difficulty is harder than the one before', () => {
    const [m, s, h] = (['mudah', 'sedang', 'sulit'] as const).map((d) => DIFFICULTY[d]);
    expect(m.patienceBase).toBeGreaterThan(s.patienceBase);
    expect(s.patienceBase).toBeGreaterThan(h.patienceBase);
    expect(m.arrivalStart).toBeGreaterThan(s.arrivalStart);
    expect(s.arrivalStart).toBeGreaterThan(h.arrivalStart);
    expect(m.readyWindow).toBeGreaterThan(h.readyWindow);
  });

  it('announcements read like sentences', () => {
    expect(ANNOUNCE.arrive(1, 'Soto Kudus', 'Nasi, Kuah soto', true, false)).toBe('Pelanggan baru di kursi 2, Pelanggan Istimewa: Soto Kudus (Nasi, Kuah soto).');
    expect(ANNOUNCE.serveWrong('Konro', 2)).toContain('Nyawa tinggal 2');
  });
});

describe('Dapur Rasa Sulit texts and keys (Phase 43)', () => {
  it('the stoves are keys 8, 9 and 0 after seven trays', () => {
    expect([0, 1, 2].map((j) => stationKey(7, j))).toEqual(['8', '9', '0']);
    for (const slug of PROVINCES) expect(MENUS[slug].trays).toHaveLength(7);
  });

  it('the Sulit rules describe two plates, three stoves and the heart that comes back; the others do not', () => {
    const text = (d: 'mudah' | 'sedang' | 'sulit') => rulesSections(d).flatMap((x) => x.items).join(' ');
    expect(text('sulit')).toContain('Piring 1 dan Piring 2');
    expect(text('sulit')).toContain(`${DIFFICULTY.sulit.stoves} kompor`);
    expect(text('sulit')).toContain(`${DIFFICULTY.sulit.lifeBack} sajian benar berturut-turut`);
    expect(text('sulit')).toContain(`2 bintang dari ${DIFFICULTY.sulit.stars[0]} poin`);
    for (const d of ['mudah', 'sedang'] as const) {
      expect(text(d)).not.toContain('Piring 1');
      expect(text(d)).not.toContain('nyawa yang hilang');
    }
    expect(UI.keysHintSulit).toContain('Q atau Tab');
    expect(UI.keysHintSulit).toContain('8, 9 dan 0');
    expect(UI.timeUp).toBe('Waktu habis!');
    expect(ANNOUNCE.add('Nasi', 1, 1)).toBe('Nasi di Piring 2 (1).');
    expect(ANNOUNCE.add('Nasi', 1)).toBe('Nasi di piring (1).');
    expect(ANNOUNCE.plate(0, '')).toBe('Piring 1 dipilih: kosong.');
  });
});

describe('Dapur Rasa local settings (Phase 39)', () => {
  it('remembers province and difficulty, validates what it reads', () => {
    const s = memoryStorage();
    expect(loadSettings(s)).toEqual(DEFAULT_SETTINGS);
    saveSettings({ province: 'aceh', difficulty: 'sulit' }, s);
    expect(JSON.parse(s.data.get(SETTINGS_KEY)!)).toEqual({ province: 'aceh', difficulty: 'sulit' });
    expect(loadSettings(s)).toEqual({ province: 'aceh', difficulty: 'sulit' });
    expect(loadSettings(memoryStorage({ [SETTINGS_KEY]: '{"province":"bali","difficulty":"expert"}' }))).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(memoryStorage({ [SETTINGS_KEY]: 'not json' }))).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(throwing)).toEqual(DEFAULT_SETTINGS);
    expect(() => saveSettings(DEFAULT_SETTINGS, throwing)).not.toThrow();
    expect(parseProvinceParam('kepulauan-riau')).toBe('kepulauan-riau');
    expect(parseProvinceParam('../x')).toBeNull();
  });

  it('tutorial seen, with a memory fallback', () => {
    resetTutorialMemoryForTests();
    const s = memoryStorage();
    expect(tutorialSeen(s)).toBe(false);
    markTutorialSeen(s);
    expect(s.data.get(TUTORIAL_KEY)).toBe('1');
    resetTutorialMemoryForTests();
    expect(tutorialSeen(throwing)).toBe(false);
    markTutorialSeen(throwing);
    expect(tutorialSeen(throwing)).toBe(true);
    resetTutorialMemoryForTests();
  });

  it('keeps the best score per province and difficulty', () => {
    const s = memoryStorage();
    expect(readBest('aceh', 'mudah', s)).toBeNull();
    expect(recordBest('aceh', 'mudah', 1200, s)).toEqual({ best: 1200, isNew: true });
    expect(recordBest('aceh', 'mudah', 900, s)).toEqual({ best: 1200, isNew: false });
    expect(recordBest('aceh', 'sulit', 300, s)).toEqual({ best: 300, isNew: true });
    expect(readBest('aceh', 'mudah', s)).toBe(1200);
    expect(JSON.parse(s.data.get(BEST_KEY)!)).toEqual({ 'aceh/mudah': 1200, 'aceh/sulit': 300 });
    expect(readBest('aceh', 'mudah', memoryStorage({ [BEST_KEY]: '{"aceh/mudah":"lots"}' }))).toBeNull();
    expect(recordBest('aceh', 'mudah', 5, throwing)).toEqual({ best: 5, isNew: true });
  });
});
