/**
 * Phase 45: plays Gasing's cue sheet (`sound.ts`) on an engine. Framework-free; every method takes the context time
 * `at` as its LAST argument (the offline WAV replays the recorded calls, lib/audio/replay.ts). The hums and the rope
 * creak are ONE looping voice each, changed with setTargetAtTime (never a node per update); at most
 * `GASING_MAX_VOICES` voices of the game at once, the hums stolen last.
 */
import type { Engine, Voice } from '@/lib/audio/engine';
import { matchEndSounds, type MatchResult } from '@/lib/games/end-sound';
import { createMusicLoop, duckMusic, playCapped, type GameSound } from '@/lib/games/sound-kit';
import {
  DENGUNG,
  GASING_BEAT,
  GASING_HUM_GROUP,
  GASING_MAX_VOICES,
  GASING_MUSIC_GROUP,
  GASING_SOUND_GROUP,
  HIT_DUCK,
  HUM_FADE_IN,
  HUM_TAU,
  OOH,
  OOH_GAP,
  OUT_HUM_FADE_MS,
  STOP_HUM_FADE_MS,
  STRONG_HIT,
  TALI,
  UPDATE_GAP,
  WINDUP_FADE_MS,
  WINDUP_TAU,
  hitSounds,
  humParams,
  landSounds,
  musicBeat,
  outSounds,
  panFor,
  roundOverSounds,
  roundStartSounds,
  stopSounds,
  throwSounds,
  windupParams,
  type Intensity,
  type RoundResult,
  type TopSound,
} from './sound';

export interface GasingSoundPlayer {
  /** The rope while the player winds up (power 0..1), or null when the wind-up ends (released or cancelled). */
  windup(power: number | null, at: number): void;
  throwTop(side: 0 | 1, power: number, perfect: boolean, at: number): void;
  land(x: number, strength: number, at: number): void;
  /** Both tops (player first): starts, updates or fades each top's hum. */
  tops(tops: readonly TopSound[], at: number): void;
  hit(x: number, strength: number, at: number): void;
  stop(side: 0 | 1, x: number, at: number): void;
  out(side: 0 | 1, x: number, at: number): void;
  roundStart(at: number): void;
  roundOver(result: RoundResult, at: number): void;
  intensity(level: Intensity, at: number): void;
  music(at: number): void;
  musicStop(at: number): void;
  end(result: MatchResult, at: number): void;
  stopAll(at: number): void;
  /** Tests: the live hums and rope. */
  readonly live: { hums: number; rope: boolean };
}

const PREFIX = GASING_SOUND_GROUP;
const END_LEVEL = 0.42 / 0.8;

export function createGasingSoundPlayer(engine: Engine, options: { stereo?: boolean } = {}): GasingSoundPlayer {
  const stereo = !!options.stereo;
  const loop = createMusicLoop(GASING_BEAT);
  const hums: [Voice | null, Voice | null] = [null, null];
  const humAt: [number, number] = [-Infinity, -Infinity];
  let rope: Voice | null = null;
  let ropeAt = -Infinity;
  let lastOoh = -Infinity;
  let level: Intensity = 0;
  let musicOn = true;

  const sfx = (s: GameSound, at: number, group = GASING_SOUND_GROUP) => playCapped(engine, s, at, group, PREFIX, GASING_MAX_VOICES, 'steal');
  const glide = (v: Voice, rate: number, gain: number, at: number, tau: number) => {
    v.source.playbackRate.setTargetAtTime(rate, at, tau);
    v.gain.gain.setTargetAtTime(gain, at, tau);
  };
  const fadeHum = (side: 0 | 1, ms: number, at: number) => {
    const v = hums[side];
    if (v) engine.stop(v, ms, at);
    hums[side] = null;
  };

  return {
    windup(power, at) {
      if (power === null) {
        if (rope) engine.stop(rope, WINDUP_FADE_MS, at);
        rope = null;
        return;
      }
      const p = windupParams(power);
      if (!rope || rope.stopped) {
        rope = sfx({ ref: TALI, gain: p.gain, rate: p.rate, loop: true, fadeIn: 0.04 }, at);
        ropeAt = at;
        return;
      }
      if (at - ropeAt < UPDATE_GAP - 1e-6) return;
      ropeAt = at;
      glide(rope, p.rate, p.gain, at, WINDUP_TAU);
    },
    throwTop(side, power, perfect, at) {
      if (side === 0 && rope) {
        engine.stop(rope, WINDUP_FADE_MS, at);
        rope = null;
      }
      for (const s of throwSounds(power, perfect)) sfx(s, at);
    },
    land(x, strength, at) {
      for (const s of landSounds(strength, panFor(x, stereo))) sfx(s, at);
    },
    tops(tops, at) {
      tops.forEach((t, i) => {
        const side = i as 0 | 1;
        const v = hums[side];
        if (!t.on) {
          if (v) fadeHum(side, STOP_HUM_FADE_MS, at);
          return;
        }
        const p = humParams(t);
        const pan = panFor(t.x, stereo);
        if (!v || v.stopped) {
          hums[side] = playCapped(
            engine,
            { ref: DENGUNG, gain: p.gain, rate: p.rate, pan, loop: true, fadeIn: HUM_FADE_IN },
            at,
            GASING_HUM_GROUP,
            PREFIX,
            GASING_MAX_VOICES,
            'steal',
          );
          humAt[side] = at;
          return;
        }
        if (at - humAt[side] < UPDATE_GAP - 1e-6) return;
        humAt[side] = at;
        glide(v, p.rate, p.gain, at, HUM_TAU);
        if (v.panner && pan !== undefined) v.panner.pan.setTargetAtTime(pan, at, HUM_TAU);
      });
    },
    hit(x, strength, at) {
      const pan = panFor(x, stereo);
      for (const s of hitSounds(strength, pan)) sfx(s, at);
      if (strength >= STRONG_HIT) {
        duckMusic(engine, at, HIT_DUCK.level, HIT_DUCK.hold);
        if (at - lastOoh >= OOH_GAP) {
          lastOoh = at;
          sfx(OOH, at);
        }
      }
    },
    stop(side, x, at) {
      fadeHum(side, STOP_HUM_FADE_MS, at);
      for (const s of stopSounds(panFor(x, stereo))) sfx(s, at);
    },
    out(side, x, at) {
      fadeHum(side, OUT_HUM_FADE_MS, at);
      for (const s of outSounds(panFor(x, stereo))) sfx(s, at);
    },
    roundStart(at) {
      fadeHum(0, STOP_HUM_FADE_MS, at);
      fadeHum(1, STOP_HUM_FADE_MS, at);
      for (const s of roundStartSounds()) sfx(s, at);
    },
    roundOver(result, at) {
      for (const s of roundOverSounds(result)) sfx(s, at);
    },
    intensity(l) {
      level = l;
    },
    music(at) {
      if (!musicOn) {
        musicOn = true;
        loop.reset();
      }
      loop.pump(at, (beat, when) => {
        for (const s of musicBeat(beat, level)) playCapped(engine, s, when, GASING_MUSIC_GROUP, PREFIX, GASING_MAX_VOICES, 'skip');
      });
    },
    musicStop(at) {
      musicOn = false;
      engine.fadeGroup(GASING_MUSIC_GROUP, 600, at);
    },
    end(result, at) {
      musicOn = false;
      engine.fadeGroup(GASING_MUSIC_GROUP, 600, at);
      duckMusic(engine, at, 0.4, 2);
      for (const s of matchEndSounds(result)) sfx({ ref: s.ref, gain: s.gain * END_LEVEL, delay: s.delay, wet: s.wet }, at);
    },
    stopAll(at) {
      musicOn = false;
      if (rope) engine.stop(rope, 30, at);
      rope = null;
      hums[0] = null;
      hums[1] = null;
      engine.fadeGroup(GASING_SOUND_GROUP, 30, at);
      engine.fadeGroup(GASING_HUM_GROUP, 30, at);
      engine.fadeGroup(GASING_MUSIC_GROUP, 30, at);
    },
    get live() {
      return { hums: hums.filter((h) => h && !h.stopped).length, rope: !!rope && !rope.stopped };
    },
  };
}
