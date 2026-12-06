/**
 * Where the user's character choice is kept (Phase 37).
 *
 * - Today: `localStorage['np_character_v1']` per browser (`{ gender, skinTone }`; every access in try/catch).
 * - Prepared for the account: `GET / PUT /api/users/me/character` (backend Phase 37, pending deployment), used only
 *   when the build-time flag `NEXT_PUBLIC_CHARACTER_SYNC=true` AND the user is logged in. Then the account value wins
 *   and localStorage is the fallback (offline, an error, or no account value yet).
 *
 * Pure except the storage helpers; the React side is `use-character-choice.ts`.
 */
import { parseFlag } from '@/lib/prot/backend-features';
import { DEFAULT_CHOICE, parseChoice, type CharacterChoice } from './types';

export const CHARACTER_STORAGE_KEY = 'np_character_v1';

/**
 * `NEXT_PUBLIC_CHARACTER_SYNC=true` only after the backend deploy (shared CLAUDE.md "Pending deployment"): the old
 * backend has no `/users/me/character` (404). Read as the literal `process.env.…` so Next inlines it.
 */
export const CHARACTER_SYNC = parseFlag(process.env.NEXT_PUBLIC_CHARACTER_SYNC);

type Store = Pick<Storage, 'getItem' | 'setItem'>;

function local(): Store | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readLocalChoice(store: Store | null = local()): CharacterChoice | null {
  try {
    const raw = store?.getItem(CHARACTER_STORAGE_KEY);
    return raw ? parseChoice(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function writeLocalChoice(choice: CharacterChoice, store: Store | null = local()): void {
  try {
    store?.setItem(CHARACTER_STORAGE_KEY, JSON.stringify({ gender: choice.gender, skinTone: choice.skinTone }));
  } catch {
    // storage full or blocked: the choice lasts for this page only
  }
}

/** The choice to use: the account's (when synced and set), else the browser's, else the default. */
export function resolveChoice(account: CharacterChoice | null, browser: CharacterChoice | null): CharacterChoice {
  return account ?? browser ?? DEFAULT_CHOICE;
}
