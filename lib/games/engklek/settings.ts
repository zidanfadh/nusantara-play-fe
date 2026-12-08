/**
 * Local settings of Engklek (Phase 41), all in localStorage with try/catch (games record nothing, Phase 17; nothing
 * is ever sent): the last province, difficulty and the "Bantuan waktu" assist (`games.engklek.settings.v1`), "tutorial seen"
 * (`games.engklek.tutorialSeen.v1`) and the best score per province and difficulty (`games.engklek.best.v1`,
 * shown on the start and end screens only, never leaves the browser; runs with the assist are never stored).
 */
import { DEFAULT_PROVINCE, isProvinceSlug } from './texts';
import type { Difficulty, ProvinceSlug } from './types';

export const SETTINGS_KEY = 'games.engklek.settings.v1';
export const TUTORIAL_KEY = 'games.engklek.tutorialSeen.v1';
export const BEST_KEY = 'games.engklek.best.v1';

export interface EngklekSettings {
  province: ProvinceSlug;
  difficulty: Difficulty;
  /** "Bantuan waktu": slower guards, excluded from the best score. */
  assist: boolean;
}

export const DEFAULT_SETTINGS: EngklekSettings = { province: DEFAULT_PROVINCE, difficulty: 'sedang', assist: false };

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

/** `?provinsi=<slug>` (preselects the court's province); anything else = null. */
export function parseProvinceParam(value: string | null | undefined): ProvinceSlug | null {
  return isProvinceSlug(value) ? value : null;
}

export function parseSettings(data: unknown): EngklekSettings {
  if (!data || typeof data !== 'object') return { ...DEFAULT_SETTINGS };
  const d = data as Record<string, unknown>;
  return {
    province: isProvinceSlug(d.province) ? d.province : DEFAULT_SETTINGS.province,
    difficulty: typeof d.difficulty === 'string' && (DIFFICULTIES as readonly string[]).includes(d.difficulty) ? (d.difficulty as Difficulty) : DEFAULT_SETTINGS.difficulty,
    assist: d.assist === true,
  };
}

export function loadSettings(storage: StorageLike | null = browserLocalStorage()): EngklekSettings {
  return parseSettings(readJson(storage, SETTINGS_KEY));
}

export function saveSettings(s: EngklekSettings, storage: StorageLike | null = browserLocalStorage()): void {
  writeJson(storage, SETTINGS_KEY, { province: s.province, difficulty: s.difficulty, assist: s.assist });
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

/** Phase 43: the guided first turn was played (or skipped); "Main dengan panduan" in "Cara bermain" replays it. */
export const GUIDED_KEY = 'games.engklek.guidedSeen.v1';
let guidedSeenInMemory = false;

export function guidedSeen(storage: StorageLike | null = browserLocalStorage()): boolean {
  if (guidedSeenInMemory) return true;
  if (!storage) return false;
  try {
    return storage.getItem(GUIDED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markGuidedSeen(storage: StorageLike | null = browserLocalStorage()): void {
  guidedSeenInMemory = true;
  if (!storage) return;
  try {
    storage.setItem(GUIDED_KEY, '1');
  } catch {
    // remembered for this page load only
  }
}

function bestKey(province: ProvinceSlug, difficulty: Difficulty): string {
  return `${province}/${difficulty}`;
}

function readBestTable(storage: StorageLike | null): Record<string, number> {
  const data = readJson(storage, BEST_KEY);
  const out: Record<string, number> = {};
  if (!data || typeof data !== 'object') return out;
  for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e7) out[k] = Math.floor(v);
  }
  return out;
}

export function readBest(province: ProvinceSlug, difficulty: Difficulty, storage: StorageLike | null = browserLocalStorage()): number | null {
  const v = readBestTable(storage)[bestKey(province, difficulty)];
  return typeof v === 'number' ? v : null;
}

/** Stores the score when it beats the stored best; returns { best, isNew }. */
export function recordBest(province: ProvinceSlug, difficulty: Difficulty, score: number, storage: StorageLike | null = browserLocalStorage()): { best: number; isNew: boolean } {
  const table = readBestTable(storage);
  const key = bestKey(province, difficulty);
  const old = table[key];
  if (typeof old === 'number' && old >= score) return { best: old, isNew: false };
  table[key] = Math.max(0, Math.floor(score));
  writeJson(storage, BEST_KEY, table);
  return { best: table[key], isNew: score > 0 };
}

/** Tests only. */
export function resetTutorialMemoryForTests(): void {
  tutorialSeenInMemory = false;
  guidedSeenInMemory = false;
}
