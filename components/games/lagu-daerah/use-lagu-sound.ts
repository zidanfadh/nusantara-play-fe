'use client';

/**
 * Sound of Lagu Daerah (Phase 42), on the Phase 21 engine like the other games: the shared runtime chunk through a dynamic
 * import on /main/lagu-daerah only, the shared mute key (`localStorage['np_sound_muted_v1']`), the same autoplay rule
 * ("Mulai main" and any tap unlock it unless muted) and `SoundControls`. A hidden tab suspends the context.
 *
 * Unlike the other games the sound is also the CLOCK: `heard(perfMs)` is the context time being heard at a
 * performance.now() moment (from `getOutputTimestamp()`, smoothed: small jitter is filtered, a jump of more than 30 ms
 * snaps), which the song clock (lib/games/lagu-daerah/clock.ts) runs on while sound is on. `schedule` plays a sound at a
 * context time; guide notes are remembered so a hit can fade its guide (`fadeGuide`). `cancel()` drops everything
 * scheduled ahead (pause) and fades what sounds.
 */
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { Engine, Voice } from '@/lib/audio/engine';
import type { SoundSession, SoundStatus } from '@/lib/audio/session';
import { heardTime, type OutputStamp } from '@/lib/games/lagu-daerah/clock';
import { LAGU_SOUND_GROUP, laguSoundList, type GameSound } from '@/lib/games/lagu-daerah/sound';
import type { Chart, Song } from '@/lib/games/lagu-daerah/types';

export interface LaguSoundApi {
  /** The engine while sound is on, else null. */
  live(): Engine | null;
  /** Renders the buffers a song and mode need (in the order they are needed). */
  prepare(song: Song, chart: Chart): void;
  /** The context time heard at `perfMs` (smoothed), or null while sound is off. */
  heard(perfMs: number): number | null;
  /** Plays a sound at context time `when` (now when omitted). */
  play(s: GameSound, when?: number, note?: number): Voice | null;
  /** Fades the guide note of song note `note` (the player hit it). */
  fadeGuide(note: number): void;
  /** Cancels every sound scheduled ahead and fades the ones sounding (pause, restart). */
  cancel(): void;
  unlock(): void;
}

export interface LaguSound {
  status: SoundStatus;
  toggle(): void;
  enable(): void;
  api: MutableRefObject<LaguSoundApi | null>;
}

const SNAP = 0.03;
const SMOOTH = 0.08;

export function useLaguSound(): LaguSound {
  const [status, setStatus] = useState<SoundStatus>('starting');
  const sessionRef = useRef<SoundSession | null>(null);
  const engineRef = useRef<Engine | null>(null);
  const api = useRef<LaguSoundApi | null>(null);
  const listRef = useRef<ReturnType<typeof laguSoundList>>([]);

  useEffect(() => {
    let cancelled = false;
    void import('@/lib/audio/runtime').then((rt) => {
      if (cancelled) return;
      const session = rt.createSoundSession({
        group: LAGU_SOUND_GROUP,
        sounds: () => listRef.current,
        onStatus: setStatus,
        onLive: (engine) => {
          engineRef.current = engine;
          offset = null;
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

    /** heard context time − performance seconds, smoothed. */
    let offset: number | null = null;
    const guides = new Map<number, Voice>();
    const live = () => (engineRef.current && sessionRef.current?.status === 'on' ? engineRef.current : null);

    api.current = {
      live,
      prepare(song, chart) {
        listRef.current = laguSoundList(song, chart);
        engineRef.current?.store.request(listRef.current);
      },
      heard(perfMs) {
        const engine = live();
        if (!engine) return null;
        const ctx = engine.ctx as AudioContext;
        let out: OutputStamp | null = null;
        try {
          out = typeof ctx.getOutputTimestamp === 'function' ? (ctx.getOutputTimestamp() as OutputStamp) : null;
        } catch {
          out = null;
        }
        const latency = (ctx.outputLatency || ctx.baseLatency || 0) as number;
        const nowPerf = performance.now();
        const raw = heardTime(nowPerf, out, ctx.currentTime, nowPerf, latency) - nowPerf / 1000;
        if (offset === null || Math.abs(raw - offset) > SNAP) offset = raw;
        else offset += (raw - offset) * SMOOTH;
        return perfMs / 1000 + offset;
      },
      play(s, when, note) {
        const engine = live();
        if (!engine) return null;
        const at = (when ?? engine.ctx.currentTime) + (s.delay ?? 0);
        const v = engine.play({ ref: s.ref, when: at, bus: s.bus ?? 'sfx', group: LAGU_SOUND_GROUP, gain: s.gain, pan: s.pan, wet: s.wet, ...(s.dur ? { dur: s.dur, release: 0.06 } : {}) });
        if (v && note !== undefined) {
          guides.set(note, v);
          if (guides.size > 64) guides.delete(guides.keys().next().value as number);
        }
        return v;
      },
      fadeGuide(note) {
        const v = guides.get(note);
        const engine = live();
        if (!v || !engine) return;
        guides.delete(note);
        const t = Math.max(engine.ctx.currentTime, v.start);
        try {
          v.gain.gain.cancelScheduledValues(t);
          v.gain.gain.setTargetAtTime(0, t, 0.02);
        } catch {
          // a voice already stopped
        }
      },
      cancel() {
        const engine = live();
        guides.clear();
        if (!engine) return;
        engine.cancelPending(LAGU_SOUND_GROUP);
        engine.fadeGroup(LAGU_SOUND_GROUP, 90);
      },
      unlock() {
        if (sessionRef.current?.status === 'blocked') sessionRef.current.enable();
      },
    };
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      engineRef.current?.fadeGroup(LAGU_SOUND_GROUP, 200);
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
