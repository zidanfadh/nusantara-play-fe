'use client';

/**
 * Sound of Lagu Daerah (Phase 42, made phone-proof in Phase 43), on the Phase 21 engine like the other games: the shared
 * runtime chunk through a dynamic import on /main/lagu-daerah only, the shared mute key (`np_sound_muted_v1`), the same
 * autoplay rule and `SoundControls`.
 *
 * The sound is also the CLOCK: the page's conductor (lib/games/lagu-daerah/conductor.ts) reads `sample()` every frame
 * (state, currentTime, the output timestamp, the latencies) and decides itself whether the context really plays.
 *
 * Phase 43 (the boss's phone bugs, see the report):
 * - `prepare()` requests the song's sounds from the session's engine even while it is not live yet (a phone cannot start
 *   audio at page load; Phase 42 requested them only when the engine was already live, so the first song was silent).
 * - The first `pointerdown` anywhere on the page wakes the audio inside that gesture (`session.wake()`: turn on, resume a
 *   suspended or "interrupted" context, replace a closed one); `visibilitychange` / `pageshow` resume it; a `statechange`
 *   to "interrupted" / "suspended" while visible tries to resume.
 * - `info()` and `log()` feed the `?debug=1` diagnostics panel.
 */
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { Engine, Voice } from '@/lib/audio/engine';
import type { SoundSession, SoundStatus } from '@/lib/audio/session';
import { createAudioTimeline, type AudioSample } from '@/lib/games/lagu-daerah/audio-clock';
import type { OutputStamp } from '@/lib/games/lagu-daerah/clock';
import { LAGU_SOUND_GROUP, laguSoundList, type GameSound } from '@/lib/games/lagu-daerah/sound';
import type { Chart, Song } from '@/lib/games/lagu-daerah/types';

export interface AudioInfo {
  status: SoundStatus;
  state: string;
  sampleRate: number | null;
  baseLatency: number | null;
  outputLatency: number | null;
  activeVoices: number;
  maxVoices: number | null;
  peakVoices: number;
}

export interface LaguSoundApi {
  /** The engine while sound is on, else null. */
  live(): Engine | null;
  /** The player wants sound (on, starting or blocked); false when muted or unsupported. */
  wants(): boolean;
  /** A sample of the context for the conductor (null without an engine). */
  sample(): AudioSample | null;
  /**
   * The context time HEARD at `perfMs`, through the Phase 43 guard (only while the context really plays and its time
   * advances; null otherwise). The calibration schedules its beats with it.
   */
  heard(perfMs: number): number | null;
  /** Renders the buffers a song and mode need (in the order they are needed), also before sound is live. */
  prepare(song: Song, chart: Chart): void;
  /** Plays a sound at context time `when` (now when omitted). */
  play(s: GameSound, when?: number, note?: number): Voice | null;
  /** Fades the guide note of song note `note` (the player hit it). */
  fadeGuide(note: number): void;
  /** Cancels every sound scheduled ahead and fades the ones sounding (pause, restart, a source jump). */
  cancel(): void;
  /** Call inside a tap: (re)starts audio unless muted. */
  unlock(): void;
  info(): AudioInfo;
  /** The last 20 audio events (diagnostics). */
  log(): readonly string[];
  note(event: string): void;
}

export interface LaguSound {
  status: SoundStatus;
  toggle(): void;
  enable(): void;
  api: MutableRefObject<LaguSoundApi | null>;
}

/** The api over a session (framework-free; tests drive it with a fake session). */
export function createLaguSoundApi(getSession: () => SoundSession | null, setList: (refs: ReturnType<typeof laguSoundList>) => void): LaguSoundApi {
  const guides = new Map<number, Voice>();
  const events: string[] = [];
  const timeline = createAudioTimeline();
  const note = (e: string) => {
    events.push(`${Math.round(typeof performance !== 'undefined' ? performance.now() : 0)} ${e}`);
    if (events.length > 20) events.shift();
  };
  const live = (): Engine | null => {
    const s = getSession();
    return s && s.status === 'on' && s.engine ? s.engine : null;
  };
  const wants = () => {
    const st = getSession()?.status;
    return st === 'on' || st === 'starting' || st === 'blocked';
  };
  return {
    live,
    wants,
    sample() {
      const engine = getSession()?.engine;
      if (!engine) return null;
      const ctx = engine.ctx as AudioContext;
      let stamp: OutputStamp | null = null;
      try {
        stamp = typeof ctx.getOutputTimestamp === 'function' ? (ctx.getOutputTimestamp() as OutputStamp) : null;
      } catch {
        stamp = null;
      }
      const latency = (Number(ctx.baseLatency) || 0) + (Number(ctx.outputLatency) || 0);
      // a context the session does not use (muted) never counts as playing
      const state = live() ? (ctx.state as string) : 'suspended';
      return { state, currentTime: ctx.currentTime, stamp, latency };
    },
    heard(perfMs) {
      const s = this.sample();
      const now = performance.now();
      timeline.observe(s, now);
      return timeline.ready(now) ? timeline.heard(perfMs) : null;
    },
    prepare(song, chart) {
      const list = laguSoundList(song, chart);
      setList(list);
      getSession()?.engine?.store.request(list);
      guides.clear();
    },
    play(s, when, n) {
      const engine = live();
      if (!engine) return null;
      const at = (when ?? engine.ctx.currentTime) + (s.delay ?? 0);
      const v = engine.play({ ref: s.ref, when: at, bus: s.bus ?? 'sfx', group: LAGU_SOUND_GROUP, gain: s.gain, pan: s.pan, wet: s.wet, ...(s.dur ? { dur: s.dur, release: 0.06 } : {}) });
      if (v && n !== undefined) {
        guides.set(n, v);
        if (guides.size > 64) guides.delete(guides.keys().next().value as number);
      }
      return v;
    },
    fadeGuide(n) {
      const v = guides.get(n);
      const engine = live();
      if (!v || !engine) return;
      guides.delete(n);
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
      const s = getSession();
      if (!s) return;
      const before = (s.engine?.ctx as AudioContext | undefined)?.state ?? 'none';
      s.wake();
      if (before !== 'running' || s.status !== 'on') note(`wake (${s.status}, ${before})`);
    },
    info() {
      const s = getSession();
      const engine = s?.engine ?? null;
      const ctx = engine?.ctx as AudioContext | undefined;
      return {
        status: s?.status ?? 'starting',
        state: ctx ? (ctx.state as string) : 'none',
        sampleRate: ctx ? ctx.sampleRate : null,
        baseLatency: ctx && typeof ctx.baseLatency === 'number' ? ctx.baseLatency : null,
        outputLatency: ctx && typeof ctx.outputLatency === 'number' ? ctx.outputLatency : null,
        activeVoices: engine ? engine.activeAt().filter((v) => !v.stopped).length : 0,
        maxVoices: engine ? engine.maxVoices : null,
        peakVoices: engine ? engine.peakVoices : 0,
      };
    },
    log: () => events,
    note,
  };
}

export function useLaguSound(): LaguSound {
  const [status, setStatus] = useState<SoundStatus>('starting');
  const sessionRef = useRef<SoundSession | null>(null);
  const api = useRef<LaguSoundApi | null>(null);
  const listRef = useRef<ReturnType<typeof laguSoundList>>([]);

  useEffect(() => {
    let cancelled = false;
    const laguApi = createLaguSoundApi(
      () => sessionRef.current,
      (l) => {
        listRef.current = l;
      },
    );
    api.current = laguApi;
    let watched: AudioContext | null = null;
    const onState = () => {
      const st = watched?.state as string | undefined;
      laguApi.note(`state ${st}`);
      // iOS "interrupted" / an unexpected suspension while the page is visible: try to resume (allowed after a gesture)
      if ((st === 'interrupted' || st === 'suspended') && !document.hidden && sessionRef.current?.status === 'on') sessionRef.current.resume();
    };
    const watch = (engine: Engine | null) => {
      const ctx = (engine?.ctx as AudioContext | undefined) ?? null;
      if (ctx === watched) return;
      watched?.removeEventListener?.('statechange', onState);
      watched = ctx;
      watched?.addEventListener?.('statechange', onState);
    };
    void import('@/lib/audio/runtime').then((rt) => {
      if (cancelled) return;
      const session = rt.createSoundSession({
        group: LAGU_SOUND_GROUP,
        sounds: () => listRef.current,
        onStatus: (s) => {
          setStatus(s);
          laguApi.note(`status ${s}`);
        },
        onLive: (engine) => {
          watch(engine);
          engine.store.request(listRef.current);
        },
      });
      sessionRef.current = session;
      session.start();
      watch(session.engine);
      if (document.hidden) session.setHidden(true);
    });
    const onVisibility = () => sessionRef.current?.setHidden(document.hidden);
    const onPageShow = () => {
      if (!document.hidden) sessionRef.current?.setHidden(false);
    };
    // the first tap anywhere (and every later one while the context is not running) wakes the audio inside the gesture
    const onPointerDown = () => {
      const s = sessionRef.current;
      if (!s || s.status === 'muted' || s.status === 'unsupported') return;
      const st = (s.engine?.ctx as AudioContext | undefined)?.state;
      if (s.status !== 'on' || st !== 'running') laguApi.unlock();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('pointerdown', onPointerDown, { capture: true });
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('pointerdown', onPointerDown, { capture: true });
      watch(null);
      sessionRef.current?.engine?.fadeGroup(LAGU_SOUND_GROUP, 200);
      sessionRef.current?.close(300);
      sessionRef.current = null;
      api.current = null;
    };
  }, []);

  const toggle = useCallback(() => sessionRef.current?.toggle(), []);
  const enable = useCallback(() => sessionRef.current?.enable(), []);
  return { status, toggle, enable, api };
}
