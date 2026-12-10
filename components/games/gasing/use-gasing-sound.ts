'use client';

/**
 * Phase 45: Gasing's sound on the Phase 21 engine (on /main/gasing only): the shared game-sound hook
 * (components/games/shared/use-game-sound.ts) around the player lib/games/gasing/sound-player.ts (the cue sheet:
 * lib/games/gasing/sound.ts). Stereo (the hums and hits panned by x) on desktop, mono on touch screens.
 * `?debug=1`: `window.__nlGasingAudio` (`status`, `calls`, `renderWav()`).
 */
import { GASING_SOUND_GROUP, gasingSoundList } from '@/lib/games/gasing/sound';
import { createGasingSoundPlayer, type GasingSoundPlayer } from '@/lib/games/gasing/sound-player';
import { useGameSound, type GameSoundHook } from '@/components/games/shared/use-game-sound';

export type GasingSound = GameSoundHook<GasingSoundPlayer>;

function stereoDevice(): boolean {
  try {
    return !(typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);
  } catch {
    return true;
  }
}

export function useGasingSound(debug = false): GasingSound {
  return useGameSound<GasingSoundPlayer>({
    group: GASING_SOUND_GROUP,
    sounds: gasingSoundList,
    make: (engine) => createGasingSoundPlayer(engine, { stereo: stereoDevice() }),
    stopAll: (p, at) => p.stopAll(at),
    music: 'music',
    debug,
    debugName: '__nlGasingAudio',
  });
}
