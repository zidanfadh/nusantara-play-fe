/**
 * Phase 45: an offline WAV of a whole game by REPLAYING the calls a sound player received live (`?debug=1` only).
 * A player's methods all take the context time `at` as their LAST argument; the page records each call (name, the other
 * arguments, its wall-clock time) and `renderReplay` calls a fresh player on an OfflineAudioContext with the recorded
 * times. Same engine, same buffers, same player code as live playback: what the WAV shows is what was heard.
 *
 * Loaded with a dynamic import from the debug hooks only, never part of a normal visit.
 */
import { createBufferStore } from './buffers';
import type { SoundRef } from './core';
import { createEngine, type Engine } from './engine';
import { encodeWav16 } from './offline';

export interface RecordedCall {
  /** Seconds since the first recorded call. */
  t: number;
  name: string;
  /** The arguments without the trailing `at`. */
  args: unknown[];
}

export interface ReplayResult {
  wav: Uint8Array;
  sampleRate: number;
  seconds: number;
  /** Calls replayed and voices started (the "cue count"). */
  calls: number;
  cues: number;
  peakVoices: number;
  /** Sample peak and RMS over the whole render (dBFS), and samples at or beyond full scale (clipped in 16-bit). */
  peakDb: number;
  rmsDb: number;
  clipped: number;
}

/** The calls' replay lead: the first call is replayed at this context time (s). */
export const REPLAY_LEAD = 0.1;

export async function renderReplay<P extends object>(options: {
  calls: readonly RecordedCall[];
  sounds: readonly SoundRef[];
  make: (engine: Engine) => P;
  /** Seconds after the last call (long sounds ring out). */
  tail?: number;
  sampleRate?: number;
}): Promise<ReplayResult> {
  const sampleRate = options.sampleRate ?? 48000;
  const last = options.calls.length ? options.calls[options.calls.length - 1].t : 0;
  const seconds = REPLAY_LEAD + last + (options.tail ?? 6);
  const w = window as unknown as { OfflineAudioContext?: typeof OfflineAudioContext; webkitOfflineAudioContext?: typeof OfflineAudioContext };
  const Ctor = w.OfflineAudioContext ?? w.webkitOfflineAudioContext;
  if (!Ctor) throw new Error('OfflineAudioContext is not available');
  const ctx = new Ctor(2, Math.ceil(seconds * sampleRate), sampleRate);
  const store = createBufferStore(ctx, { worker: false });
  store.renderNow(options.sounds);
  const engine = createEngine(ctx, store);
  const player = options.make(engine) as Record<string, unknown>;
  for (const c of options.calls) {
    const fn = player[c.name];
    if (typeof fn === 'function') (fn as (...a: unknown[]) => void).apply(player, [...c.args, REPLAY_LEAD + c.t]);
  }
  const rendered = await ctx.startRendering();
  let peak = 0;
  let sum = 0;
  let clipped = 0;
  for (let ch = 0; ch < rendered.numberOfChannels; ch += 1) {
    const d = rendered.getChannelData(ch);
    for (let i = 0; i < d.length; i += 1) {
      const a = Math.abs(d[i]);
      if (a > peak) peak = a;
      if (a >= 1) clipped += 1;
      sum += d[i] * d[i];
    }
  }
  const n = rendered.length * rendered.numberOfChannels;
  const db = (x: number) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
  return {
    wav: encodeWav16(rendered),
    sampleRate,
    seconds,
    calls: options.calls.length,
    cues: engine.played,
    peakVoices: engine.peakVoices,
    peakDb: Math.round(db(peak) * 100) / 100,
    rmsDb: Math.round(db(Math.sqrt(sum / Math.max(1, n))) * 100) / 100,
    clipped,
  };
}
