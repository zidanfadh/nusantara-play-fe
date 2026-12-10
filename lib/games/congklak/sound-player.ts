/**
 * Phase 45: plays Congklak's cue sheet (`sound.ts`) on an engine. Framework-free; every method takes the context time
 * `at` as its LAST argument, so the page's recorded calls can be replayed on an OfflineAudioContext (lib/audio/replay.ts)
 * and the WAV is exactly what was heard. At most `CONGKLAK_MAX_VOICES` voices of the game at once.
 */
import type { Engine } from '@/lib/audio/engine';
import { matchEndSounds, type MatchResult } from '@/lib/games/end-sound';
import { createMusicLoop, duckMusic, playCapped, seededRandom, type GameSound } from '@/lib/games/sound-kit';
import type { MoveEvent } from './engine';
import {
  CONGKLAK_BEAT,
  CONGKLAK_MAX_VOICES,
  CONGKLAK_MUSIC_GROUP,
  CONGKLAK_SOUND_GROUP,
  INVALID_GAP,
  SUMMARY_GAP,
  SUMMARY_TOKS,
  eventCue,
  invalidSound,
  musicBeat,
  sowSounds,
} from './sound';

export interface CongklakSoundPlayer {
  /** One animated engine event; `stepSec` = the time until the next event (the tok is cut to fit it). */
  event(event: MoveEvent, stepSec: number, at: number): void;
  /** A whole move at once (instant speed, "Lewati animasi"): rattle, at most 8 quick toks, then the move's cues. */
  summary(events: readonly MoveEvent[], at: number): void;
  invalid(at: number): void;
  /** Keeps the music loop scheduled ahead (call every ~100 ms while a game runs). */
  music(at: number): void;
  /** Fades the music (the end screen, leaving). */
  musicStop(at: number): void;
  end(result: MatchResult, at: number): void;
  /** Stops every voice of the game at once. */
  stopAll(at: number): void;
}

const PREFIX = CONGKLAK_SOUND_GROUP;
/** MIX.music / MIX.sfx: the end phrase moved from the music bus to the sfx bus at the same loudness. */
export const END_LEVEL = 0.42 / 0.8;

export function createCongklakSoundPlayer(engine: Engine, seed = 45): CongklakSoundPlayer {
  const rnd = seededRandom(seed);
  const loop = createMusicLoop(CONGKLAK_BEAT);
  let mover: 0 | 1 = 0;
  let lastInvalid = -Infinity;
  let musicOn = true;

  const sfx = (s: GameSound, at: number) => playCapped(engine, s, at, CONGKLAK_SOUND_GROUP, PREFIX, CONGKLAK_MAX_VOICES, 'steal');
  const cue = (event: MoveEvent, at: number) => {
    const c = eventCue(event);
    for (const s of c.sounds) sfx(s, at);
    if (c.duck) duckMusic(engine, at, c.duck.level, c.duck.hold);
  };
  const sow = (pit: number, step: number, at: number) => {
    for (const s of sowSounds(pit, mover, Math.floor(rnd() * 3), step)) sfx(s, at);
  };

  return {
    event(event, stepSec, at) {
      if (event.type === 'pickup') mover = event.player;
      if (event.type === 'sow') sow(event.pit, stepSec, at);
      else cue(event, at);
    },
    summary(events, at) {
      const pickup = events.find((e) => e.type === 'pickup');
      if (pickup && pickup.type === 'pickup') {
        mover = pickup.player;
        cue(pickup, at);
      }
      const sows = events.filter((e): e is Extract<MoveEvent, { type: 'sow' }> => e.type === 'sow');
      // The last toks of the move (where it ended matters most), at most SUMMARY_TOKS.
      const shown = sows.slice(-SUMMARY_TOKS);
      shown.forEach((e, i) => sow(e.pit, SUMMARY_GAP, at + 0.06 + i * SUMMARY_GAP));
      const after = at + 0.06 + shown.length * SUMMARY_GAP + 0.04;
      for (const e of events) {
        if (e.type === 'capture' || e.type === 'extra-turn' || e.type === 'turn-end' || e.type === 'sweep') cue(e, after);
      }
    },
    invalid(at) {
      if (at - lastInvalid < INVALID_GAP) return;
      lastInvalid = at;
      sfx(invalidSound(), at);
    },
    music(at) {
      if (!musicOn) {
        musicOn = true;
        loop.reset();
      }
      loop.pump(at, (beat, when) => {
        for (const s of musicBeat(beat)) playCapped(engine, s, when, CONGKLAK_MUSIC_GROUP, PREFIX, CONGKLAK_MAX_VOICES, 'skip');
      });
    },
    musicStop(at) {
      musicOn = false;
      engine.fadeGroup(CONGKLAK_MUSIC_GROUP, 600, at);
    },
    end(result, at) {
      musicOn = false;
      engine.fadeGroup(CONGKLAK_MUSIC_GROUP, 600, at);
      duckMusic(engine, at, 0.4, 2);
      for (const s of matchEndSounds(result)) {
        // On the sfx bus (the music bus is ducked under it) at the level it had on the music bus in Phase 43.
        playCapped(engine, { ref: s.ref, gain: s.gain * END_LEVEL, delay: s.delay, wet: s.wet }, at, CONGKLAK_SOUND_GROUP, PREFIX, CONGKLAK_MAX_VOICES, 'steal');
      }
    },
    stopAll(at) {
      engine.fadeGroup(CONGKLAK_SOUND_GROUP, 30, at);
      engine.fadeGroup(CONGKLAK_MUSIC_GROUP, 30, at);
      musicOn = false;
    },
  };
}
