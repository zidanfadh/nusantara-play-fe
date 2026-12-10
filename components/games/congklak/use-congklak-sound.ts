'use client';

/**
 * Phase 45: Congklak's sound on the Phase 21 engine (the shared runtime chunk through a dynamic import, on /main/congklak
 * only). A thin wrapper of the framework-free controller `lib/games/game-sound.ts` (saved choice, unlock on the first
 * tap, pause, hidden tab, phone rules) around the player `lib/games/congklak/sound-player.ts` (the cue sheet:
 * lib/games/congklak/sound.ts). With `?debug=1`: `window.__nlCongklakAudio` (`status`, `calls`, `renderWav()`).
 */
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { SoundStatus } from '@/lib/audio/session';
import { CONGKLAK_SOUND_GROUP, congklakSoundList } from '@/lib/games/congklak/sound';
import { createCongklakSoundPlayer, type CongklakSoundPlayer } from '@/lib/games/congklak/sound-player';
import { createGameSound, type GameSoundController } from '@/lib/games/game-sound';

export type CongklakSoundController = GameSoundController<CongklakSoundPlayer>;

export interface CongklakSound {
  status: SoundStatus;
  toggle(): void;
  enable(): void;
  sound: MutableRefObject<CongklakSoundController | null>;
}

export function useCongklakSound(debug = false): CongklakSound {
  const [status, setStatus] = useState<SoundStatus>('starting');
  const sound = useRef<CongklakSoundController | null>(null);

  useEffect(() => {
    let cancelled = false;
    const controller = createGameSound<CongklakSoundPlayer>({
      make: (engine) => createCongklakSoundPlayer(engine),
      stopAll: (p, at) => p.stopAll(at),
      music: 'music',
      record: debug,
    });
    sound.current = controller;
    const off = controller.subscribe(setStatus);
    void import('@/lib/audio/runtime').then((rt) => {
      if (cancelled) return;
      controller.attach(rt.createSoundSession({ group: CONGKLAK_SOUND_GROUP, sounds: () => congklakSoundList(), ...controller.sessionHandlers }));
    });
    if (debug) {
      (window as unknown as Record<string, unknown>).__nlCongklakAudio = {
        status: () => controller.status,
        calls: () => controller.calls,
        async renderWav() {
          const { renderReplay } = await import('@/lib/audio/replay');
          const r = await renderReplay({ calls: controller.calls, sounds: congklakSoundList(), make: (e) => createCongklakSoundPlayer(e) });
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
      if (debug) delete (window as unknown as Record<string, unknown>).__nlCongklakAudio;
    };
  }, [debug]);

  const toggle = useCallback(() => sound.current?.toggle(), []);
  const enable = useCallback(() => sound.current?.enable(), []);
  return { status, toggle, enable, sound };
}
