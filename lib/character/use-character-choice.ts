'use client';

/**
 * The user's character choice for React (Phase 37): the character page and the villages. Starts with the default
 * (server render and the first client render agree), then reads the browser's choice after mount; with
 * `NEXT_PUBLIC_CHARACTER_SYNC` and a login also the account's, which wins. `choose()` stores locally at once and, when
 * synced, on the account (a failed save keeps the local one and reports `saveError`).
 */
import { useCallback, useEffect, useState } from 'react';
import { useAuthContext } from '@/contexts/AuthContext';
import { getAccountCharacter, putAccountCharacter } from '@/lib/api/character';
import { CHARACTER_SYNC, readLocalChoice, resolveChoice, writeLocalChoice } from './preference';
import { DEFAULT_CHOICE, type CharacterChoice } from './types';

export function useCharacterChoice(): {
  choice: CharacterChoice;
  /** True once the stored choice (browser, and the account when synced) has been read. */
  loaded: boolean;
  choose: (next: CharacterChoice) => void;
  saveError: boolean;
} {
  const { signedIn, isLoading } = useAuthContext();
  const [choice, setChoice] = useState<CharacterChoice>(DEFAULT_CHOICE);
  const [loaded, setLoaded] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const sync = CHARACTER_SYNC && signedIn;

  useEffect(() => {
    if (isLoading) return;
    let alive = true;
    const browser = readLocalChoice();
    // Reading localStorage is only possible after mount; one extra render is intended here.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChoice(resolveChoice(null, browser));
    if (!sync) {
      setLoaded(true);
      return;
    }
    getAccountCharacter()
      .then((account) => {
        if (!alive) return;
        if (account) {
          setChoice(account);
          writeLocalChoice(account);
        }
      })
      .catch(() => {
        // offline or an error: the browser's choice stays
      })
      .finally(() => {
        if (alive) setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, [sync, isLoading]);

  const choose = useCallback(
    (next: CharacterChoice) => {
      setChoice(next);
      writeLocalChoice(next);
      setSaveError(false);
      if (!sync) return;
      putAccountCharacter(next).catch(() => setSaveError(true));
    },
    [sync],
  );

  return { choice, loaded, choose, saveError };
}
