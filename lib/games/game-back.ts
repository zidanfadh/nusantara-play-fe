/**
 * Phase 43: the back link every game shows (boss's playtest: "no way back from a game"). Pure, no React / DOM.
 *
 * `backLinkFor()` (per game, allowlisted `from=`) still decides "Kembali ke desa" / "Kembali ke peta"; without a valid
 * `from` the link now goes to the games list (`/main`, "Semua game") instead of not existing. While a round is running
 * the link pauses the game and opens a sheet ("Lanjut", "Main ulang", the exit); the browser's back button and the
 * Android back gesture open the same sheet through ONE history entry that exists only while a round runs
 * (`guardAction`).
 */
import type { BackLink } from './links';

export type GameBackKind = 'list' | 'village' | 'map';

export interface GameBackTarget extends BackLink {
  kind: GameBackKind;
  /** The exit button's text in the pause sheet. */
  exitLabel: string;
}

export const GAMES_LIST_HREF = '/main';

export const GAME_BACK_TEXT = {
  list: 'Semua game',
  sheetTitle: 'Permainan dijeda',
  sheetText: 'Mau keluar dari permainan? Skor ronde ini tidak disimpan.',
  resume: 'Lanjut',
  restart: 'Main ulang',
  exitList: 'Keluar ke daftar game',
} as const;

/** The link a game page shows: the allowlisted village / map link, else the games list. */
export function resolveGameBack(back: BackLink | null | undefined): GameBackTarget {
  if (back && back.href.startsWith('/jelajah/')) return { href: back.href, label: back.label, kind: 'village', exitLabel: back.label };
  if (back && back.href === '/jelajah') return { href: back.href, label: back.label, kind: 'map', exitLabel: back.label };
  return { href: GAMES_LIST_HREF, label: GAME_BACK_TEXT.list, kind: 'list', exitLabel: GAME_BACK_TEXT.exitList };
}

/** The marker on the history entry that stands for "a round is running" (`history.state`). */
export const GUARD_KEY = 'nlGameGuard';

export function isGuardState(state: unknown): boolean {
  return !!state && typeof state === 'object' && (state as Record<string, unknown>)[GUARD_KEY] === true;
}

/**
 * What the page does with the history guard. `start`: a round started (push the guard unless it is already on top);
 * `pop`: the browser went back off the guard (while a round runs: put the guard back and open the sheet; else nothing);
 * `stop`: the round ended or the page unmounts (take the guard off again, unless the page is leaving through the
 * sheet's exit, which replaces it).
 */
export type GuardAction = 'push' | 'push+open' | 'back' | 'none';

export function guardAction(event: 'start' | 'pop' | 'stop', s: { active: boolean; guardOnTop: boolean; exiting: boolean }): GuardAction {
  if (event === 'start') return s.active && !s.guardOnTop ? 'push' : 'none';
  if (event === 'pop') return s.active && !s.exiting ? 'push+open' : 'none';
  return s.guardOnTop && !s.exiting ? 'back' : 'none';
}
