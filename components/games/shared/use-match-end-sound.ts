'use client';

/**
 * Phase 43: the end-of-match sound of Gasing and Congklak (the gong and the end phrase, lib/games/end-sound.ts) on the
 * Phase 21 engine, like the other games: the shared runtime chunk through a dynamic import, the shared mute choice
 * (`localStorage['np_sound_muted_v1']`: muted = no AudioContext, nothing plays) and the same autoplay rule. These two
 * games have no sound button (no visual change): every tap or key on the page wakes the session (a user gesture lets
 * the browser start the audio) unless the visitor muted sound in another game; `end(result)` plays the phrase.
 */
import { useCallback, useEffect, useRef } from 'react';
import type { Engine } from '@/lib/audio/engine';
import type { SoundSession } from '@/lib/audio/session';
import { matchEndSoundList, matchEndSounds, type MatchResult } from '@/lib/games/end-sound';

export interface MatchEndSound {
  /** Plays the gong and the phrase now (silent while muted, blocked or before the first tap). */
  end(result: MatchResult): void;
}

export function useMatchEndSound(group: string): MatchEndSound {
  const sessionRef = useRef<SoundSession | null>(null);
  const engineRef = useRef<Engine | null>(null);

  useEffect(() => {
    let cancelled = false;
    void import('@/lib/audio/runtime').then((rt) => {
      if (cancelled) return;
      const session = rt.createSoundSession({
        group,
        sounds: () => matchEndSoundList(),
        onStatus: () => {},
        onLive: (engine) => {
          engineRef.current = engine;
        },
        onSilent: () => {
          engineRef.current = null;
        },
      });
      sessionRef.current = session;
      session.start();
      if (document.hidden) session.setHidden(true);
    });
    const onVisibility = () => sessionRef.current?.setHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    // Every tap or key on the page is a user gesture that may start the audio (no sound button in these games).
    const onGesture = () => sessionRef.current?.wake();
    document.addEventListener('pointerdown', onGesture, true);
    document.addEventListener('keydown', onGesture, true);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('pointerdown', onGesture, true);
      document.removeEventListener('keydown', onGesture, true);
      engineRef.current?.fadeGroup(group, 200);
      sessionRef.current?.close(300);
      sessionRef.current = null;
      engineRef.current = null;
    };
  }, [group]);

  const end = useCallback(
    (result: MatchResult) => {
      const engine = engineRef.current;
      if (!engine || sessionRef.current?.status !== 'on') return;
      const now = engine.ctx.currentTime;
      for (const s of matchEndSounds(result)) {
        engine.play({ ref: s.ref, when: now + s.delay, bus: 'music', group, gain: s.gain, wet: s.wet });
      }
    },
    [group],
  );
  return { end };
}
