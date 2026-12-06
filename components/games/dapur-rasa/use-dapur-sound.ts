'use client';

/**
 * Sound of Dapur Rasa (Phase 39). Step 4 stub: the interface the kitchen calls; the Phase 21 engine is wired in step 5.
 */
import { useRef, type MutableRefObject } from 'react';
import type { SoundStatus } from '@/lib/audio/session';
import type { GameEvent, GameState } from '@/lib/games/dapur-rasa/types';

export interface DapurSoundApi {
  /** One engine event (sizzle, clink, bell and coins, buzz, puff ...). */
  event(e: GameEvent, s: Readonly<GameState>): void;
  /** Every frame while the round runs: the music loop and the ambience are scheduled ahead from the game clock. */
  tick(s: Readonly<GameState>): void;
  pause(paused: boolean): void;
  /** A user gesture: starts sound when the browser blocked it (and the visitor did not mute it). */
  unlock(): void;
}

export interface DapurSound {
  status: SoundStatus;
  toggle(): void;
  enable(): void;
  api: MutableRefObject<DapurSoundApi | null>;
}

export function useDapurSound(): DapurSound {
  const api = useRef<DapurSoundApi | null>(null);
  return { status: 'unsupported', toggle: () => {}, enable: () => {}, api };
}
