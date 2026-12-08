/**
 * Local settings of Lagu Daerah (Phase 42), all in localStorage with try/catch (games record nothing, Phase 17; nothing
 * is ever sent): `games.lagu-daerah.settings.v1` (province, song, difficulty, lyrics on/off, Mode dengar, this device's
 * calibration offset), `games.lagu-daerah.tutorialSeen.v1` and `games.lagu-daerah.best.v1` (the best score per song
 * and mode, shown on this device only).
 */
import { clampOffset } from './calibration';
import { DEFAULT_PROVINCE, isProvinceSlug } from './texts';
import type { Difficulty, PlayMode, ProvinceSlug } from './types';

export const SETTINGS_KEY = 'games.lagu-daerah.settings.v1';
export const TUTORIAL_KEY = 'games.lagu-daerah.tutorialSeen.v1';
export const BEST_KEY = 'games.lagu-daerah.best.v1';
/** Phase 43: the one-time calibration suggestion on touch devices was shown (answered or dismissed). */
export const TOUCH_CAL_KEY = 'games.lagu-daerah.touchCalSuggested.v1';

export interface LaguSettings {
  province: ProvinceSlug;
  song: string;
  difficulty: Difficulty;
  lyrics: boolean;
  /** "Mode dengar": one big button, tap on the strong beats. */
  listen: boolean;
  /** This device's calibration (ms), null = none (touch +30 ms, mouse and keyboard 0). */
  offsetMs: number | null;
}

export const DEFAULT_SONG = 'cublak-cublak-suweng';
export const DEFAULT_SETTINGS: LaguSettings = { province: DEFAULT_PROVINCE, song: DEFAULT_SONG, difficulty: 'sedang', lyrics: true, listen: false, offsetMs: null };

const DIFFICULTIES: readonly Difficulty[] = ['mudah', 'sedang', 'sulit'];

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export function browserLocalStorage(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

function readJson(storage: StorageLike | null, key: string): unknown {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(storage: StorageLike | null, key: string, value: unknown): void {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full or blocked: not remembered
  }
}

/** `?provinsi=<slug>`: one of the five provinces, else null. */
export function parseProvinceParam(value: string | null | undefined): ProvinceSlug | null {
  return isProvinceSlug(value) ? value : null;
}

export function parseSettings(data: unknown): LaguSettings {
  if (!data || typeof data !== 'object') return { ...DEFAULT_SETTINGS };
  const d = data as Record<string, unknown>;
  const off = d.offsetMs;
  return {
    province: isProvinceSlug(d.province) ? d.province : DEFAULT_SETTINGS.province,
    song: typeof d.song === 'string' && /^[a-z0-9-]{1,80}$/.test(d.song) ? d.song : DEFAULT_SETTINGS.song,
    difficulty: typeof d.difficulty === 'string' && (DIFFICULTIES as readonly string[]).includes(d.difficulty) ? (d.difficulty as Difficulty) : DEFAULT_SETTINGS.difficulty,
    lyrics: d.lyrics !== false,
    listen: d.listen === true,
    offsetMs: typeof off === 'number' && Number.isFinite(off) ? clampOffset(off) : null,
  };
}

export function loadSettings(storage: StorageLike | null = browserLocalStorage()): LaguSettings {
  return parseSettings(readJson(storage, SETTINGS_KEY));
}

export function saveSettings(s: LaguSettings, storage: StorageLike | null = browserLocalStorage()): void {
  writeJson(storage, SETTINGS_KEY, { province: s.province, song: s.song, difficulty: s.difficulty, lyrics: s.lyrics, listen: s.listen, offsetMs: s.offsetMs });
}

/** The mode a game is played in. */
export function playModeOf(s: Pick<LaguSettings, 'difficulty' | 'listen'>): PlayMode {
  return s.listen ? 'dengar' : s.difficulty;
}

let tutorialSeenInMemory = false;

export function tutorialSeen(storage: StorageLike | null = browserLocalStorage()): boolean {
  if (tutorialSeenInMemory) return true;
  if (!storage) return false;
  try {
    return storage.getItem(TUTORIAL_KEY) === '1';
  } catch {
    return false;
  }
}

export function markTutorialSeen(storage: StorageLike | null = browserLocalStorage()): void {
  tutorialSeenInMemory = true;
  if (!storage) return;
  try {
    storage.setItem(TUTORIAL_KEY, '1');
  } catch {
    // remembered for this page load only
  }
}

function readBestTable(storage: StorageLike | null): Record<string, number> {
  const data = readJson(storage, BEST_KEY);
  const out: Record<string, number> = {};
  if (!data || typeof data !== 'object') return out;
  for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e8) out[k] = Math.floor(v);
  }
  return out;
}

export function readBest(song: string, mode: PlayMode, storage: StorageLike | null = browserLocalStorage()): number | null {
  const v = readBestTable(storage)[`${song}/${mode}`];
  return typeof v === 'number' ? v : null;
}

/** Stores the score when it beats the stored best; returns { best, isNew }. */
export function recordBest(song: string, mode: PlayMode, score: number, storage: StorageLike | null = browserLocalStorage()): { best: number; isNew: boolean } {
  const table = readBestTable(storage);
  const key = `${song}/${mode}`;
  const old = table[key];
  if (typeof old === 'number' && old >= score) return { best: old, isNew: false };
  table[key] = Math.max(0, Math.floor(score));
  writeJson(storage, BEST_KEY, table);
  return { best: table[key], isNew: score > 0 };
}

/** Tests only. */
let touchCalInMemory = false;

/** Show the calibration suggestion: a touch device, nothing calibrated, never suggested before. */
export function shouldSuggestCalibration(touch: boolean, offsetMs: number | null, storage: StorageLike | null = browserLocalStorage()): boolean {
  if (!touch || offsetMs !== null || touchCalInMemory) return false;
  if (!storage) return true;
  try {
    return storage.getItem(TOUCH_CAL_KEY) !== '1';
  } catch {
    return true;
  }
}

export function markCalibrationSuggested(storage: StorageLike | null = browserLocalStorage()): void {
  touchCalInMemory = true;
  if (!storage) return;
  try {
    storage.setItem(TOUCH_CAL_KEY, '1');
  } catch {
    // remembered for this page load only
  }
}

export function resetTutorialMemoryForTests(): void {
  tutorialSeenInMemory = false;
  touchCalInMemory = false;
}
