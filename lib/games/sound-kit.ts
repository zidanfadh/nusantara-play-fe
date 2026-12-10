/**
 * Phase 45: small shared pieces of the games' sound players (Congklak and Gasing): one cue type, playing a cue on the
 * engine, ducking the music bus under an important cue, and a music loop scheduled a little ahead on the AUDIO clock.
 * Framework-free; the players get the context time `at` from the caller, so the offline WAV replay runs the same code.
 */
import type { SoundRef } from '@/lib/audio/core';
import type { Bus, Engine, Voice } from '@/lib/audio/engine';

/** One sound of a cue sheet. `delay` is seconds after the moment; `dur` cuts a long sound (with a short release). */
export interface GameSound {
  ref: SoundRef;
  gain: number;
  delay?: number;
  pan?: number;
  rate?: number;
  dur?: number;
  wet?: number;
  bus?: Bus;
  /** A looping, sustained voice (a hum, the rope): sounds until stopped. */
  loop?: boolean;
  fadeIn?: number;
}

export function playGameSound(engine: Engine, s: GameSound, at: number, group: string): Voice | null {
  return engine.play({
    ref: s.ref,
    when: at + (s.delay ?? 0),
    bus: s.bus ?? 'sfx',
    group,
    gain: s.gain,
    pan: s.pan,
    rate: s.rate,
    wet: s.wet,
    loop: s.loop,
    fadeIn: s.fadeIn,
    ...(s.dur !== undefined ? { dur: s.dur, release: Math.min(0.12, s.dur / 3) } : {}),
  });
}

type Holdable = AudioParam & { cancelAndHoldAtTime?: (t: number) => AudioParam };

/** Ducks the music bus to `level` at `at`, holds it `hold` s, then lets it come back (time constant 0.25 s). */
export function duckMusic(engine: Engine, at: number, level: number, hold: number): void {
  const p = engine.params.duck as Holdable;
  if (typeof p.cancelAndHoldAtTime === 'function') p.cancelAndHoldAtTime(at);
  else p.cancelScheduledValues(at);
  p.setTargetAtTime(level, at, 0.03);
  p.setTargetAtTime(1, at + hold, 0.25);
}

/** Sets an AudioParam smoothly (no zipper noise): `setTargetAtTime` from `at` with time constant `tau`. */
export function glideParam(param: AudioParam, value: number, at: number, tau: number): void {
  param.setTargetAtTime(value, at, tau);
}

export interface MusicLoop {
  /** Schedules every beat whose time falls before `at + lookahead` (`emit(beat, when)`); never twice. */
  pump(at: number, emit: (beat: number, when: number) => void): void;
  /** Forget the position: the next pump starts again from beat 0. */
  reset(): void;
}

/**
 * A steady beat on the audio clock. A pause (suspended context) stops the clock, so nothing piles up; a stall longer
 * than a quarter of a second restarts a little ahead of now instead of catching up with a burst of missed beats.
 */
export function createMusicLoop(beatSec: number, lookahead = 0.4): MusicLoop {
  let next: number | null = null;
  let beat = 0;
  return {
    pump(at, emit) {
      if (next === null || next < at - 0.25) next = at + 0.05;
      while (next < at + lookahead) {
        emit(beat, next);
        beat += 1;
        next += beatSec;
      }
    },
    reset() {
      next = null;
      beat = 0;
    },
  };
}

/**
 * Plays `s` under a per-game voice cap: the game's voices are those whose group starts with `prefix`. When `cap` of
 * them overlap the start, `mode` 'steal' fades the game's oldest short voice (15 ms; sustained hums are kept), 'skip'
 * drops the new sound (music and other background layers).
 */
export function playCapped(
  engine: Engine,
  s: GameSound,
  at: number,
  group: string,
  prefix: string,
  cap: number,
  mode: 'steal' | 'skip',
): Voice | null {
  const when = Math.max(at + (s.delay ?? 0), engine.ctx.currentTime);
  const mine = engine.activeAt(when).filter((v) => !v.stopped && v.group.startsWith(prefix));
  if (mine.length >= cap) {
    if (mode === 'skip') return null;
    // Music scheduled ahead can already fill the moment: steal as many as needed, oldest first, hums last.
    const short = mine.filter((v) => !v.sustain).sort((a, b) => a.start - b.start);
    const excess = mine.length - cap + 1;
    if (short.length < excess) return null;
    for (const v of short.slice(0, excess)) engine.stop(v, 15, when);
  }
  return playGameSound(engine, s, at, group);
}

/** A small seeded generator (mulberry32) for timbre variation; deterministic, so a replay sounds the same. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
