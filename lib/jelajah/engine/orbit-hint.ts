/**
 * The "Geser layar untuk melihat sekeliling" hint of the orbit camera (Phase 34) is shown once per browser, after the
 * controls hint (help-hint.ts). It counts as seen when it is dismissed or when the user turns the camera. Every
 * storage access is in try/catch; without storage the hint simply shows again.
 */
export const ORBIT_HINT_STORAGE_KEY = 'jelajah.orbitHintSeen.v1';

/** The hint's text (phones and desktop). */
export const ORBIT_HINT_TEXT = 'Geser layar untuk melihat sekeliling';
/** The second line: how, per input type. */
export const ORBIT_HINT_DETAIL = {
  touch: 'Satu jari memutar pandangan, dua jari untuk zoom.',
  desktop: 'Seret dengan mouse atau tekan Q / E untuk memutar, roda mouse untuk zoom, R untuk kembali.',
} as const;

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function hasSeenOrbitHint(storage: StorageLike | null = defaultStorage()): boolean {
  try {
    return storage?.getItem(ORBIT_HINT_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markOrbitHintSeen(storage: StorageLike | null = defaultStorage()): void {
  try {
    storage?.setItem(ORBIT_HINT_STORAGE_KEY, '1');
  } catch {
    // storage unavailable: the hint shows again next time
  }
}
