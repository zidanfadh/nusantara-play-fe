'use client';

/**
 * Sound of Dapur Rasa (Phase 39), on the Phase 21 engine: the shared runtime chunk is loaded with a dynamic import only
 * on /main/dapur-rasa, the same sound choice (`localStorage['np_sound_muted_v1']`), the same autoplay rule (on when the
 * browser allows it, otherwise "Nyalakan suara"; "Mulai main" and any tap in the kitchen unlock it unless muted) and the
 * same `SoundControls`. A hidden tab or a pause suspends the context. What plays for what: lib/games/dapur-rasa/sound.ts.
 *
 * The music and the murmur are scheduled a little ahead on the GAME clock (each frame, `tick`), so they stop with a
 * pause and speed up exactly when Jam Sibuk starts. Each stove's loop has its own group and is faded out when its item
 * leaves the stove.
 */
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { Engine } from '@/lib/audio/engine';
import type { SoundSession, SoundStatus } from '@/lib/audio/session';
import { JAM_SIBUK_SECONDS, ROUND_SECONDS, starsFor } from '@/lib/games/dapur-rasa/rules';
import { AMBIENCE, AMBIENCE_EVERY, DAPUR_SOUND_GROUP, STOVE_SECONDS, beatSeconds, dapurSoundList, endPhrase, eventSounds, musicBeat, stoveSound, timeUpSounds, TIME_UP_SECONDS, type GameSound } from '@/lib/games/dapur-rasa/sound';
import type { CookMethod, GameEvent, GameState } from '@/lib/games/dapur-rasa/types';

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

const LOOKAHEAD = 0.25;
const MUSIC_GROUP = `${DAPUR_SOUND_GROUP}-music`;
const stoveGroup = (j: number) => `${DAPUR_SOUND_GROUP}-st${j}`;

export function useDapurSound(stations: readonly CookMethod[]): DapurSound {
  const [status, setStatus] = useState<SoundStatus>('starting');
  const sessionRef = useRef<SoundSession | null>(null);
  const engineRef = useRef<Engine | null>(null);
  const stationsRef = useRef(stations);
  const api = useRef<DapurSoundApi | null>(null);
  const key = stations.join(',');

  useEffect(() => {
    stationsRef.current = stations;
    engineRef.current?.store.request(dapurSoundList(stations));
    // `key` stands for the stations' content
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    let cancelled = false;
    void import('@/lib/audio/runtime').then((rt) => {
      if (cancelled) return;
      const session = rt.createSoundSession({
        group: DAPUR_SOUND_GROUP,
        sounds: () => dapurSoundList(stationsRef.current),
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

    // Music / ambience scheduling state (game time), reset for every new round.
    let round: Readonly<GameState> | null = null;
    let nextBeat = 0;
    let beat = 0;
    let nextAmbience = 0;

    const live = () => (engineRef.current && sessionRef.current?.status === 'on' ? engineRef.current : null);
    const play = (engine: Engine, s: GameSound, when: number, group: string = DAPUR_SOUND_GROUP, dur?: number) => {
      engine.play({ ref: s.ref, when: when + (s.delay ?? 0), bus: s.bus ?? 'sfx', group, gain: s.gain, pan: s.pan, wet: s.wet, ...(dur !== undefined ? { dur, release: 0.15 } : {}) });
    };
    const stopStove = (engine: Engine, j: number) => engine.fadeGroup(stoveGroup(j), 150);

    api.current = {
      event(e, s) {
        const engine = live();
        if (!engine) return;
        const now = engine.ctx.currentTime;
        if (e.type === 'cookStart') play(engine, stoveSound(stationsRef.current[e.station] ?? 'goreng', e.station), now, stoveGroup(e.station), STOVE_SECONDS);
        if (e.type === 'add' && e.from === 'station') stopStove(engine, e.index);
        if (e.type === 'burnt') stopStove(engine, e.station);
        for (const snd of eventSounds(e)) play(engine, snd, now);
        if (e.type === 'over') {
          engine.fadeGroup(MUSIC_GROUP, 400);
          stationsRef.current.forEach((_, j) => stopStove(engine, j));
          const stars = starsFor(s.score, s.difficulty, s.served.length);
          if (e.reason === 'time') {
            // Phase 43: the kentongan and the gong with the "Waktu habis!" banner, the phrase with the end screen
            for (const snd of timeUpSounds()) play(engine, snd, now);
            for (const snd of endPhrase(stars, false)) play(engine, snd, now + TIME_UP_SECONDS);
          } else for (const snd of endPhrase(stars)) play(engine, snd, now + 0.2);
        }
      },
      tick(s) {
        if (s !== round || s.time + 1e-9 < nextBeat - 2) {
          round = s;
          nextBeat = s.time;
          beat = 0;
          nextAmbience = s.time;
        }
        const engine = live();
        if (!engine || s.over) return;
        // After a pause or while sound was off, do not play the missed beats: continue from now.
        if (nextBeat < s.time - 0.1) {
          while (nextBeat < s.time) {
            nextBeat += beatSeconds(nextBeat);
            beat += 1;
          }
        }
        if (nextAmbience < s.time - 1) nextAmbience = s.time;
        const now = engine.ctx.currentTime;
        while (nextBeat < s.time + LOOKAHEAD && nextBeat < ROUND_SECONDS) {
          const jam = nextBeat >= ROUND_SECONDS - JAM_SIBUK_SECONDS;
          for (const snd of musicBeat(beat, jam)) play(engine, snd, now + Math.max(0, nextBeat - s.time), MUSIC_GROUP);
          nextBeat += beatSeconds(nextBeat);
          beat += 1;
        }
        while (nextAmbience < s.time + LOOKAHEAD && nextAmbience < ROUND_SECONDS) {
          play(engine, AMBIENCE, now + Math.max(0, nextAmbience - s.time), MUSIC_GROUP);
          nextAmbience += AMBIENCE_EVERY;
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
      engineRef.current?.fadeGroup(DAPUR_SOUND_GROUP, 200);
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
