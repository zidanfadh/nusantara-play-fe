'use client';

/**
 * Phase 45: the React side of a game's sound (Congklak, Gasing): creates the framework-free controller
 * (`lib/games/game-sound.ts`), loads the shared audio runtime with a dynamic import (never in the page's first JS),
 * exposes the status for `SoundControls`, and with `?debug=1` a `window[debugName]` hook (`status`, `calls`,
 * `renderWav()` = the game so far as a base64 16-bit 48 kHz WAV with its peak, RMS, clipped samples and voices).
 */
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { SoundRef } from '@/lib/audio/core';
import type { Engine } from '@/lib/audio/engine';
import type { SoundStatus } from '@/lib/audio/session';
import { createGameSound, type GameSoundController } from '@/lib/games/game-sound';

export interface GameSoundConfig<P extends object> {
  group: string;
  sounds: () => SoundRef[];
  make: (engine: Engine) => P;
  stopAll: (player: P, at: number) => void;
  music: GameSoundControllerMusic<P>;
  debug: boolean;
  debugName: string;
}
type GameSoundControllerMusic<P extends object> = Parameters<typeof createGameSound<P>>[0]['music'];

export interface GameSoundHook<P extends object> {
  status: SoundStatus;
  toggle(): void;
  enable(): void;
  sound: MutableRefObject<GameSoundController<P> | null>;
}

export function useGameSound<P extends object>(config: GameSoundConfig<P>): GameSoundHook<P> {
  const [status, setStatus] = useState<SoundStatus>('starting');
  const sound = useRef<GameSoundController<P> | null>(null);
  const cfg = useRef(config);
  const { debug, debugName } = config;

  useEffect(() => {
    let cancelled = false;
    const c = cfg.current;
    const controller = createGameSound<P>({ make: c.make, stopAll: c.stopAll, music: c.music, record: debug });
    sound.current = controller;
    const off = controller.subscribe(setStatus);
    void import('@/lib/audio/runtime').then((rt) => {
      if (cancelled) return;
      controller.attach(rt.createSoundSession({ group: c.group, sounds: c.sounds, ...controller.sessionHandlers }));
    });
    const w = window as unknown as Record<string, unknown>;
    if (debug) {
      w[debugName] = {
        status: () => controller.status,
        calls: () => controller.calls,
        async renderWav() {
          const { renderReplay } = await import('@/lib/audio/replay');
          const r = await renderReplay({ calls: controller.calls, sounds: c.sounds(), make: c.make });
          let bin = '';
          for (let i = 0; i < r.wav.length; i += 1) bin += String.fromCharCode(r.wav[i]);
          return { ...r, wav: btoa(bin) };
        },
      };
    }
    return () => {
      cancelled = true;
      off();
      controller.dispose(200);
      sound.current = null;
      if (debug) delete w[debugName];
    };
  }, [debug, debugName]);

  const toggle = useCallback(() => sound.current?.toggle(), []);
  const enable = useCallback(() => sound.current?.enable(), []);
  return { status, toggle, enable, sound };
}
