'use client';

/**
 * Sound of Engklek (Phase 41), on the Phase 21 engine like the other games: the shared runtime chunk through a dynamic
 * import on /main/engklek only, the shared mute key (`localStorage['np_sound_muted_v1']`), the same autoplay rule ("Mulai
 * main" and any tap on the court unlock it unless muted) and `SoundControls`. A hidden tab or a pause suspends the
 * context. What plays for what: lib/games/engklek/sound.ts.
 *
 * The light gamelan loop (saron and kendang, 100 bpm) is scheduled a little ahead on the GAME clock (each frame,
 * `tick`), so a pause stops it.
 */
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { Engine } from '@/lib/audio/engine';
import type { SoundSession, SoundStatus } from '@/lib/audio/session';
import { starsFor } from '@/lib/games/engklek/rules';
import { ENGKLEK_SOUND_GROUP, MUSIC_BEAT, endPhrase, eventSounds, engklekSoundList, musicBeat, type GameSound } from '@/lib/games/engklek/sound';
import type { GameEvent, GameState } from '@/lib/games/engklek/types';

export interface EngklekSoundApi {
  event(e: GameEvent, s: Readonly<GameState>): void;
  tick(s: Readonly<GameState>): void;
  pause(paused: boolean): void;
  unlock(): void;
}

export interface EngklekSound {
  status: SoundStatus;
  toggle(): void;
  enable(): void;
  api: MutableRefObject<EngklekSoundApi | null>;
}

const LOOKAHEAD = 0.25;
const MUSIC_GROUP = `${ENGKLEK_SOUND_GROUP}-music`;

export function useEngklekSound(): EngklekSound {
  const [status, setStatus] = useState<SoundStatus>('starting');
  const sessionRef = useRef<SoundSession | null>(null);
  const engineRef = useRef<Engine | null>(null);
  const api = useRef<EngklekSoundApi | null>(null);

  useEffect(() => {
    let cancelled = false;
    void import('@/lib/audio/runtime').then((rt) => {
      if (cancelled) return;
      const session = rt.createSoundSession({
        group: ENGKLEK_SOUND_GROUP,
        sounds: () => engklekSoundList(),
        onStatus: setStatus,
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

    let run: Readonly<GameState> | null = null;
    let nextBeat = 0;
    let beat = 0;

    const live = () => (engineRef.current && sessionRef.current?.status === 'on' ? engineRef.current : null);
    const play = (engine: Engine, s: GameSound, when: number, group: string = ENGKLEK_SOUND_GROUP) => {
      engine.play({ ref: s.ref, when: when + (s.delay ?? 0), bus: s.bus ?? 'sfx', group, gain: s.gain, pan: s.pan, wet: s.wet });
    };

    api.current = {
      event(e, s) {
        const engine = live();
        if (!engine) return;
        const now = engine.ctx.currentTime;
        for (const snd of eventSounds(e, s.surface)) play(engine, snd, now);
        if (e.type === 'over') {
          engine.fadeGroup(MUSIC_GROUP, 300);
          for (const snd of endPhrase(starsFor(s.score, s.difficulty))) play(engine, snd, now);
        }
      },
      tick(s) {
        if (s !== run || s.time + 1e-9 < nextBeat - 2) {
          run = s;
          nextBeat = s.time;
          beat = 0;
        }
        const engine = live();
        if (!engine || s.over) return;
        // After a pause or while sound was off: continue from now, do not play the missed beats.
        const step = MUSIC_BEAT;
        if (nextBeat < s.time - 0.1) {
          while (nextBeat < s.time) {
            nextBeat += step;
            beat += 1;
          }
        }
        const now = engine.ctx.currentTime;
        while (nextBeat < s.time + LOOKAHEAD) {
          for (const snd of musicBeat(beat)) play(engine, snd, now + Math.max(0, nextBeat - s.time), MUSIC_GROUP);
          nextBeat += step;
          beat += 1;
        }
      },
      pause(paused) {
        if (paused) sessionRef.current?.pause();
        else sessionRef.current?.resume();
      },
      unlock() {
        if (sessionRef.current?.status === 'blocked') sessionRef.current.enable();
      },
    };
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      engineRef.current?.fadeGroup(ENGKLEK_SOUND_GROUP, 200);
      engineRef.current?.fadeGroup(MUSIC_GROUP, 200);
      sessionRef.current?.close(300);
      sessionRef.current = null;
      engineRef.current = null;
      api.current = null;
    };
  }, []);

  const toggle = useCallback(() => sessionRef.current?.toggle(), []);
  const enable = useCallback(() => sessionRef.current?.enable(), []);
  return { status, toggle, enable, api };
}
