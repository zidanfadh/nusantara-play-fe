/** Phase 45: Gasing's cue sheet and sound player (lib/games/gasing/sound.ts, sound-player.ts). */
import { describe, expect, it } from 'vitest';
import { createBufferStore, soundKey } from '@/lib/audio/buffers';
import { createEngine } from '@/lib/audio/engine';
import {
  GASING_MAX_VOICES,
  gasingSoundList,
  hitSounds,
  humParams,
  musicBeat,
  panFor,
  powerFromFlight,
  throwSounds,
  windupParams,
  type TopSound,
} from '@/lib/games/gasing/sound';
import { createGasingSoundPlayer } from '@/lib/games/gasing/sound-player';
import { asCtx, FakeAudioContext, type FakeSource } from '../audio/fake-audio';

function setup(stereo = true) {
  const fake = new FakeAudioContext();
  const store = createBufferStore(asCtx(fake), { worker: false });
  store.renderNow(gasingSoundList());
  const engine = createEngine(asCtx(fake), store, { maxVoices: 12 });
  return { fake, engine, player: createGasingSoundPlayer(engine, { stereo }) };
}
const top = (spin: number, x = 0, tilt = 0, precession = 0, on = true): TopSound => ({ on, spin, tilt, precession, x });
const loops = (fake: FakeAudioContext) => fake.sources.filter((s) => (s as FakeSource & { loop?: boolean }).loop);

describe('gasing cue sheet (Phase 45)', () => {
  it('the hum follows the spin: faster = higher and louder; tilt wobbles it', () => {
    const fast = humParams(top(140));
    const slow = humParams(top(30));
    expect(fast.rate).toBeGreaterThan(slow.rate);
    expect(fast.gain).toBeGreaterThan(slow.gain);
    expect(fast.gain).toBeLessThanOrEqual(0.2);
    const a = humParams(top(60, 0, 0.8, Math.PI / 2));
    const b = humParams(top(60, 0, 0.8, -Math.PI / 2));
    expect(a.rate).not.toBeCloseTo(b.rate);
    expect(humParams(top(60, 0, 0, 1)).rate).toBeCloseTo(humParams(top(60, 0, 0, 2)).rate);
  });

  it('wind-up, throw and hit scale with power and impact; the flight time gives the power', () => {
    expect(windupParams(1).gain).toBeGreaterThan(windupParams(0).gain);
    expect(windupParams(1).rate).toBeGreaterThan(windupParams(0).rate);
    expect(throwSounds(1, false)[0].gain).toBeGreaterThan(throwSounds(0, false)[0].gain);
    expect(throwSounds(0.5, true).map((s) => s.ref.id)).toEqual(['whoosh', 'sparkle']);
    expect(powerFromFlight(0.3)).toBe(0);
    expect(powerFromFlight(0.52)).toBeCloseTo(1);
    expect(hitSounds(2.5, undefined)[0].gain).toBeGreaterThan(hitSounds(0.3, undefined)[0].gain);
    expect(hitSounds(2.5, undefined)[0].ref).toMatchObject({ v: 2 });
    expect(hitSounds(0.3, undefined)[0].ref).toMatchObject({ v: 0 });
  });

  it('pans by x on desktop only', () => {
    expect(panFor(1, true)).toBeCloseTo(0.7);
    expect(panFor(-2, true)).toBeCloseTo(-0.7);
    expect(panFor(0.5, false)).toBeUndefined();
  });

  it('livelier music: the kendang follows the intensity; every sound is in the render list', () => {
    const count = (l: number) => Array.from({ length: 16 }, (_, b) => musicBeat(b, l as 0 | 1 | 2).filter((s) => s.ref.id === 'tak').length).reduce((a, b) => a + b, 0);
    expect(count(0)).toBe(0);
    expect(count(1)).toBeGreaterThan(0);
    expect(count(2)).toBeGreaterThan(count(1));
    const keys = new Set(gasingSoundList().map(soundKey));
    for (let b = 0; b < 16; b += 1) for (const s of musicBeat(b, 2)) expect(keys.has(soundKey(s.ref))).toBe(true);
  });
});

describe('gasing sound player (Phase 45)', () => {
  it('one looping hum per spinning top, updated with setTargetAtTime (no new nodes), at most every 50 ms', () => {
    const { fake, player } = setup();
    player.tops([top(140, -0.5), top(120, 0.5)], 0);
    expect(loops(fake)).toHaveLength(2);
    const before = fake.sources.length;
    for (let i = 1; i <= 40; i += 1) player.tops([top(140 - i, -0.5), top(120 - i, 0.5, 0.3, i)], i * 0.025);
    expect(fake.sources.length).toBe(before);
    const rate = loops(fake)[0].playbackRate.events.filter((e) => e.type === 'target');
    // 40 calls 25 ms apart over 1 s → about 20 updates, never one per call
    expect(rate.length).toBeGreaterThanOrEqual(15);
    expect(rate.length).toBeLessThanOrEqual(21);
    expect(player.live.hums).toBe(2);
  });

  it('a top that stops or leaves fades its hum: nothing keeps humming', () => {
    const { fake, engine, player } = setup();
    player.tops([top(140), top(120)], 0);
    fake.currentTime = 1;
    player.stop(0, 0.2, 1);
    player.out(1, 0.9, 1);
    expect(player.live.hums).toBe(0);
    for (const s of loops(fake)) expect(s.stopAt).not.toBeNull();
    expect(engine.activeAt(1.5).filter((v) => v.sustain && !v.stopped)).toHaveLength(0);
    // the next round's held tops do not start a hum
    player.tops([top(0, 0, 0, 0, false), top(0, 0, 0, 0, false)], 2);
    expect(loops(fake)).toHaveLength(2);
  });

  it('the rope creak is one loop that follows power and stops at the throw', () => {
    const { fake, player } = setup();
    player.windup(0.2, 0);
    player.windup(0.5, 0.06);
    player.windup(0.9, 0.12);
    expect(loops(fake)).toHaveLength(1);
    expect(player.live.rope).toBe(true);
    player.throwTop(0, 0.9, false, 0.2);
    expect(player.live.rope).toBe(false);
  });

  it('strong hits: a crowd ooh at most once per 4 s', () => {
    const { fake, player } = setup();
    const oohs = () => fake.sources.filter((s) => s.buffer && s.buffer.duration > 1 && !(s as FakeSource & { loop?: boolean }).loop).length;
    player.hit(0, 2, 0);
    player.hit(0, 2, 1);
    player.hit(0, 2, 4.5);
    expect(oohs()).toBe(2);
  });

  it('a busy 2-top spin with hits, the rope and the music stays within 10 voices and keeps both hums', () => {
    const { fake, engine, player } = setup();
    player.roundStart(0);
    player.tops([top(140, -0.3), top(130, 0.3)], 0.1);
    for (let i = 0; i < 200; i += 1) {
      const t = 0.1 + i * 0.05;
      fake.currentTime = t;
      player.intensity(2, t);
      player.music(t);
      player.tops([top(140 - i * 0.5, -0.3), top(130 - i * 0.5, 0.3, 0.2, i)], t);
      if (i % 3 === 0) player.hit(0, 1 + (i % 7) * 0.3, t);
    }
    expect(engine.peakVoices).toBeLessThanOrEqual(GASING_MAX_VOICES);
    expect(player.live.hums).toBe(2);
  });

  it('mono on phones: no panner on the hums', () => {
    const { engine, player } = setup(false);
    player.tops([top(140, 0.8), top(120, -0.8)], 0);
    expect(engine.activeAt(0.01).every((v) => v.panner === null)).toBe(true);
  });

  it('stopAll silences hums, rope and music at once', () => {
    const { fake, engine, player } = setup();
    player.music(0);
    player.windup(0.5, 0);
    player.tops([top(140), top(120)], 0);
    fake.currentTime = 0.2;
    player.stopAll(0.2);
    expect(engine.activeAt(0.3).filter((v) => !v.stopped)).toHaveLength(0);
    expect(player.live).toEqual({ hums: 0, rope: false });
  });
});
