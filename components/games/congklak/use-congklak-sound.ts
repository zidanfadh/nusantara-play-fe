'use client';

/**
 * Phase 45: Congklak's sound on the Phase 21 engine (on /main/congklak only): the shared game-sound hook
 * (components/games/shared/use-game-sound.ts: saved choice, unlock on the first tap, pause, hidden tab, phone rules)
 * around the player lib/games/congklak/sound-player.ts (the cue sheet: lib/games/congklak/sound.ts).
 * `?debug=1`: `window.__nlCongklakAudio` (`status`, `calls`, `renderWav()`).
 */
import { CONGKLAK_SOUND_GROUP, congklakSoundList } from '@/lib/games/congklak/sound';
import { createCongklakSoundPlayer, type CongklakSoundPlayer } from '@/lib/games/congklak/sound-player';
import { useGameSound, type GameSoundHook } from '@/components/games/shared/use-game-sound';

export function useCongklakSound(debug = false): GameSoundHook<CongklakSoundPlayer> {
  return useGameSound<CongklakSoundPlayer>({
    group: CONGKLAK_SOUND_GROUP,
    sounds: congklakSoundList,
    make: (engine) => createCongklakSoundPlayer(engine),
    stopAll: (p, at) => p.stopAll(at),
    music: 'music',
    debug,
    debugName: '__nlCongklakAudio',
  });
}
