/** Phase 45: Congklak's cue sheet and sound player (lib/games/congklak/sound.ts, sound-player.ts). */
import { describe, expect, it } from 'vitest';
import { createBufferStore, soundKey } from '@/lib/audio/buffers';
import { createEngine } from '@/lib/audio/engine';
import { slendroStep } from '@/lib/audio/pitch';
import { applyMove, type MoveEvent } from '@/lib/games/congklak/engine';
import { eventDelayMs } from '@/lib/games/congklak/playback';
import {
  CONGKLAK_MAX_VOICES,
  congklakSoundList,
  eventCue,
  musicBeat,
  rattleSize,
  sowHz,
  sowSounds,
  sowStep,
} from '@/lib/games/congklak/sound';
import { createCongklakSoundPlayer } from '@/lib/games/congklak/sound-player';
import { createInitialState, legalMoves } from '@/lib/games/congklak/state';
import { asCtx, FakeAudioContext } from '../audio/fake-audio';

function setup() {
  const fake = new FakeAudioContext();
  const store = createBufferStore(asCtx(fake), { worker: false });
  store.renderNow(congklakSoundList());
  const engine = createEngine(asCtx(fake), store, { maxVoices: 12 });
  return { fake, engine, player: createCongklakSoundPlayer(engine) };
}

/** A seeded whole game (both sides pick pseudo-randomly), with every move's events. */
function wholeGame(seed: number): MoveEvent[][] {
  let s = createInitialState(0);
  let r = seed;
  const moves: MoveEvent[][] = [];
  while (!s.over && moves.length < 400) {
    const legal = legalMoves(s);
    r = (r * 1103515245 + 12345) & 0x7fffffff;
    const res = applyMove(s, legal[r % legal.length]);
    moves.push(res.events);
    s = res.state;
  }
  return moves;
}

describe('congklak cue sheet (Phase 45)', () => {
  it('sowing walks a slendro scale from the mover’s first hole, wraps gently and never goes shrill', () => {
    for (const mover of [0, 1] as const) {
      for (let pit = 0; pit < 16; pit += 1) {
        const step = sowStep(pit, mover);
        expect(step).toBeGreaterThanOrEqual(0);
        expect(step).toBeLessThanOrEqual(6);
        expect(sowHz(pit, mover)).toBeGreaterThanOrEqual(293);
        expect(sowHz(pit, mover)).toBeLessThan(680);
      }
      // the first holes rise step by step
      expect([0, 1, 2, 3, 4, 5, 6].map((h) => sowStep(8 * mover + h, mover))).toEqual([0, 1, 2, 3, 4, 5, 6]);
    }
    // across the other side the walk falls back: a lap is a wave that never jumps more than one step
    expect([8, 9, 10, 11, 12, 13, 14].map((p) => sowStep(p, 0))).toEqual([6, 5, 4, 3, 2, 1, 0]);
    for (let pit = 0; pit < 16; pit += 1) expect(Math.abs(sowStep((pit + 1) % 16, 0) - sowStep(pit, 0))).toBeLessThanOrEqual(1);
    expect(sowHz(0, 0)).toBeCloseTo(slendroStep(0));
  });

  it('a seed in a store is the deeper dug + a tiny chime; a tok is cut to fit fast sowing', () => {
    expect(sowSounds(7, 0, 0, 0.23).map((s) => s.ref.id)).toEqual(['dug', 'chime']);
    expect(sowSounds(15, 1, 0, 0.23).map((s) => s.ref.id)).toEqual(['dug', 'chime']);
    const tok = sowSounds(3, 0, 1, 0.09)[0];
    expect(tok.ref).toMatchObject({ id: 'biji', v: 1 });
    expect(tok.dur).toBeLessThanOrEqual(0.28);
    expect(tok.dur).toBeCloseTo(0.144);
  });

  it('the pickup rattle grows with the seeds and is capped', () => {
    expect([1, 2, 3, 4, 6, 7, 11, 12, 98].map(rattleSize)).toEqual([1, 2, 2, 3, 3, 4, 4, 5, 5]);
  });

  it('capture = kendang + sweep with the music ducked; extra turn = bonang; the turn cue differs per player', () => {
    const cap = eventCue({ type: 'capture', player: 0, pit: 2, opposite: 12, captured: 4, store: 7 });
    expect(cap.sounds.map((s) => s.ref.id)).toEqual(['dang', 'rattle']);
    expect(cap.duck?.level).toBe(0.5);
    expect(eventCue({ type: 'extra-turn', player: 1 }).sounds[0].ref.id).toBe('bonang');
    const toPlayer = eventCue({ type: 'turn-end', reason: 'empty-own', next: 0 }).sounds;
    const toComputer = eventCue({ type: 'turn-end', reason: 'empty-own', next: 1 }).sounds;
    const hz = (l: typeof toPlayer) => l.map((s) => (s.ref as { hz: number }).hz);
    expect(hz(toPlayer)[1]).toBeGreaterThan(hz(toPlayer)[0]);
    expect(hz(toComputer)[1]).toBeLessThan(hz(toComputer)[0]);
    // soft and low: below the toks
    for (const s of [...toPlayer, ...toComputer]) {
      expect(s.gain).toBeLessThan(0.2);
      expect((s.ref as { hz: number }).hz).toBeLessThan(slendroStep(0));
    }
  });

  it('the calm music: gong on each cycle, quiet layers, every sound in the render list', () => {
    expect(musicBeat(0).some((s) => s.ref.id === 'gong')).toBe(true);
    expect(musicBeat(16).some((s) => s.ref.id === 'gong')).toBe(true);
    const keys = new Set(congklakSoundList().map(soundKey));
    for (let b = 0; b < 16; b += 1) for (const s of musicBeat(b)) {
      expect(s.bus).toBe('music');
      expect(s.gain).toBeLessThanOrEqual(0.16);
      expect(keys.has(soundKey(s.ref))).toBe(true);
    }
    for (const mover of [0, 1] as const) for (let pit = 0; pit < 16; pit += 1) for (let v = 0; v < 3; v += 1) {
      for (const s of sowSounds(pit, mover, v, 0.2)) expect(keys.has(soundKey(s.ref))).toBe(true);
    }
  });
});

describe('congklak sound player (Phase 45)', () => {
  it('a whole game at Normal and Cepat speed never has more than 8 voices', () => {
    for (const speed of ['normal', 'cepat'] as const) {
      const { fake, engine, player } = setup();
      let t = 0.1;
      for (const events of wholeGame(speed === 'normal' ? 7 : 11)) {
        let sown = 0;
        for (const e of events) {
          if (e.type === 'sow') sown += 1;
          const d = eventDelayMs(e, sown, speed) / 1000;
          fake.currentTime = t;
          player.event(e, Math.max(d, 0.06), t);
          player.music(t);
          t += d;
        }
        t += 0.6;
      }
      fake.currentTime = t;
      player.end('win', t);
      expect(engine.peakVoices).toBeLessThanOrEqual(CONGKLAK_MAX_VOICES);
      expect(engine.played).toBeGreaterThan(100);
    }
  });

  it('a compressed move (instant, skip) plays at most 8 toks and stays within 8 voices', () => {
    const { engine, fake, player } = setup();
    const big = wholeGame(3).reduce((a, b) => (b.length > a.length ? b : a));
    player.summary(big, 0);
    const toks = fake.sources.filter((s) => s.buffer && s.startedAt !== null).length;
    expect(toks).toBeLessThanOrEqual(8 + 6);
    expect(engine.peakVoices).toBeLessThanOrEqual(CONGKLAK_MAX_VOICES);
  });

  it('an invalid tap is a muted thud, at most one per 180 ms', () => {
    const { fake, player } = setup();
    player.invalid(1);
    player.invalid(1.1);
    player.invalid(1.2);
    expect(fake.sources.length).toBe(2);
  });

  it('stopAll silences every voice of the game at once (music included)', () => {
    const { engine, fake, player } = setup();
    player.music(0);
    player.event({ type: 'pickup', player: 0, pit: 2, count: 7 }, 0.23, 0);
    fake.currentTime = 0.1;
    player.stopAll(0.1);
    expect(engine.activeAt(0.2).filter((v) => !v.stopped)).toHaveLength(0);
  });
});
