/**
 * Phase 43: the Lagu Daerah phone fixes outside the conductor (lagu-daerah-audio-clock.test.ts has the clock): the sound
 * api requests the song's sounds before the context is live (the silent first song), the session's `wake()` inside a
 * tap, the engine's voice cap and node cleanup, the lite sound layers, the lyric cursor, the diagnostics text and the
 * one-time calibration suggestion.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBufferStore } from '@/lib/audio/buffers';
import { createEngine, MAX_VOICES_TOUCH, type Engine } from '@/lib/audio/engine';
import { createSoundSession, resetLiveSessions, type SessionDeps, type SoundSession, type SoundStatus } from '@/lib/audio/session';
import { resetSoundMutedMemory } from '@/lib/audio/mute';
import { buildChart } from '@/lib/games/lagu-daerah/chart';
import { diagnosticsText, mergeEvents, type DiagnosticsSnapshot } from '@/lib/games/lagu-daerah/diagnostics';
import { markCalibrationSuggested, resetTutorialMemoryForTests, shouldSuggestCalibration, TOUCH_CAL_KEY } from '@/lib/games/lagu-daerah/settings';
import { planSounds } from '@/lib/games/lagu-daerah/sound';
import { songBySlug } from '@/lib/games/lagu-daerah/songs';
import { createLaguSoundApi } from '@/components/games/lagu-daerah/use-lagu-sound';
import { createLyricCursor, isLowTier } from '@/components/games/lagu-daerah/LaguPlay';
import { audiencePose, createCast, playerPose } from '@/components/games/lagu-daerah/figures';
import { stagePrewarm } from '@/components/games/lagu-daerah/render';
import { computeLayout } from '@/lib/games/lagu-daerah/layout';
import { DEFAULT_CHOICE } from '@/lib/character/types';
import { asCtx, FakeAudioContext } from '../audio/fake-audio';

const song = songBySlug('cublak-cublak-suweng')!;

function fakeSession(status: SoundStatus, engine: Partial<Engine> | null): SoundSession & { wakes: number } {
  const s = {
    status,
    engine,
    wakes: 0,
    wake() {
      s.wakes += 1;
    },
  };
  return s as unknown as SoundSession & { wakes: number };
}

describe('Lagu Daerah sound api (Phase 43)', () => {
  it('requests the song’s sounds from the engine BEFORE sound is live (the first song is no longer silent)', () => {
    const request = vi.fn();
    const session = fakeSession('starting', { store: { request } as unknown as Engine['store'], ctx: asCtx(new FakeAudioContext()) });
    let list: unknown[] = [];
    const api = createLaguSoundApi(
      () => session,
      (l) => {
        list = l;
      },
    );
    api.prepare(song, buildChart(song, 'sedang'));
    expect(request).toHaveBeenCalledTimes(1);
    expect(list.length).toBeGreaterThan(5);
    expect(api.live()).toBeNull();
  });

  it('wants sound while on / starting / blocked; a context the session does not use never counts as playing', () => {
    const fake = new FakeAudioContext();
    fake.state = 'running';
    for (const [st, wants] of [['on', true], ['starting', true], ['blocked', true], ['muted', false], ['unsupported', false]] as const) {
      const api = createLaguSoundApi(() => fakeSession(st, { ctx: asCtx(fake), store: { request() {} } as unknown as Engine['store'] }), () => {});
      expect(api.wants()).toBe(wants);
      expect(api.sample()?.state).toBe(st === 'on' ? 'running' : 'suspended');
    }
  });

  it('unlock() wakes the session inside the gesture and notes it', () => {
    const fake = new FakeAudioContext();
    fake.state = 'suspended';
    const session = fakeSession('on', { ctx: asCtx(fake) });
    const api = createLaguSoundApi(() => session, () => {});
    api.unlock();
    expect(session.wakes).toBe(1);
    expect(api.log().at(-1)).toMatch(/wake \(on, suspended\)/);
  });
});

function sessionHarness(gesture = true) {
  const fake = new FakeAudioContext();
  let engine: Engine | null = null;
  let made = 0;
  const unlocks: number[] = [];
  const deps: SessionDeps = {
    getEngine: () => {
      made += 1;
      engine = createEngine(asCtx(fake), createBufferStore(asCtx(fake), { worker: false }));
      return engine;
    },
    tryStart: async () => false,
    unlock: async () => {
      unlocks.push(1);
      if (gesture) fake.state = 'running';
      return gesture;
    },
    suspend: () => {},
    resume: () => {},
    setPlayback: () => {},
    readMuted: () => false,
    writeMuted: () => {},
    setTimer: () => {},
  };
  const session = createSoundSession({ group: 'lagu', sounds: () => [], onStatus: () => {}, onLive: () => {}, deps });
  return { fake, session, unlocks, made: () => made };
}

describe('sound session wake() (Phase 43)', () => {
  afterEach(() => {
    resetLiveSessions();
    resetSoundMutedMemory();
  });
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it('autoplay blocked on a phone: the first tap turns the sound on', async () => {
    const h = sessionHarness();
    h.session.start();
    await flush();
    expect(h.session.status).toBe('blocked');
    h.session.wake();
    await flush();
    expect(h.session.status).toBe('on');
  });

  it('a suspended or "interrupted" context is resumed by the next tap; a closed one is replaced', async () => {
    const h = sessionHarness();
    h.session.enable();
    await flush();
    expect(h.session.status).toBe('on');
    const before = h.unlocks.length;
    (h.fake as unknown as { state: string }).state = 'interrupted';
    h.session.wake();
    expect(h.unlocks.length).toBe(before + 1);
    // running: a tap does nothing
    h.fake.state = 'running';
    h.session.wake();
    expect(h.unlocks.length).toBe(before + 1);
    h.fake.state = 'closed';
    const engines = h.made();
    h.session.wake();
    await flush();
    expect(h.made()).toBe(engines + 1);
  });

  it('never wakes a muted session', async () => {
    const h = sessionHarness();
    h.session.enable();
    await flush();
    h.session.toggle();
    expect(h.session.status).toBe('muted');
    h.session.wake();
    await flush();
    expect(h.session.status).toBe('muted');
  });
});

describe('engine on phones (Phase 43)', () => {
  function setup(maxVoices?: number) {
    const fake = new FakeAudioContext();
    const store = createBufferStore(asCtx(fake), { worker: false });
    store.renderNow([{ id: 'gong', hz: 65 }, { id: 'saron', hz: 300 }]);
    return { fake, engine: createEngine(asCtx(fake), store, { maxVoices }) };
  }

  it(`caps the voices at ${MAX_VOICES_TOUCH} on touch devices, stealing the oldest first`, () => {
    const { fake, engine } = setup(MAX_VOICES_TOUCH);
    expect(engine.maxVoices).toBe(MAX_VOICES_TOUCH);
    for (let i = 0; i < 30; i += 1) engine.play({ ref: { id: 'gong', hz: 65 }, when: i * 0.01, bus: 'sfx', group: 'g' });
    expect(engine.peakVoices).toBeLessThanOrEqual(MAX_VOICES_TOUCH);
    expect(fake.sources[0].stopAt).not.toBeNull();
    expect(fake.sources[29].stopAt).toBeNull();
  });

  it('disconnects a finished voice’s nodes (no node leak over a song)', () => {
    const { fake, engine } = setup();
    const v = engine.play({ ref: { id: 'saron', hz: 300 }, when: 0, bus: 'music', group: 'g', gain: 0.5, pan: 0.3, wet: 0.2 });
    expect(v).not.toBeNull();
    const src = fake.sources.at(-1)!;
    const gain = v!.gain as unknown as { connections: unknown[] };
    expect(src.connections.length).toBeGreaterThan(0);
    expect(gain.connections.length).toBeGreaterThan(0);
    src.onended?.();
    expect(src.connections).toEqual([]);
    expect(gain.connections).toEqual([]);
  });
});

describe('lite layers, lyrics, tiers (Phase 43)', () => {
  const chart = buildChart(song, 'sedang');

  it('lite: no claps and no beat-3 tak; the count-in, the bar dang, the guide and the gongs stay', () => {
    const full = planSounds(song, chart, -10, chart.duration + 1);
    const lite = planSounds(song, chart, -10, chart.duration + 1, { lite: true });
    expect(full.some((p) => p.kind === 'clap')).toBe(true);
    expect(lite.some((p) => p.kind === 'clap')).toBe(false);
    for (const kind of ['countIn', 'guide', 'gong'] as const) expect(lite.filter((p) => p.kind === kind).length).toBe(full.filter((p) => p.kind === kind).length);
    expect(lite.filter((p) => p.kind === 'kendang').every((p) => p.sound.ref.id === 'dang')).toBe(true);
    expect(lite.length).toBeLessThan(full.length * 0.8);
  });

  it('isLowTier: little memory or few cores; ?lite= forces it', () => {
    expect(isLowTier({ deviceMemory: 4, hardwareConcurrency: 8 }, null)).toBe(true);
    expect(isLowTier({ deviceMemory: 8, hardwareConcurrency: 4 }, null)).toBe(true);
    expect(isLowTier({ deviceMemory: 8, hardwareConcurrency: 8 }, null)).toBe(false);
    expect(isLowTier({}, null)).toBe(false);
    expect(isLowTier({ hardwareConcurrency: 8 }, '1')).toBe(true);
    expect(isLowTier({ hardwareConcurrency: 2 }, '0')).toBe(false);
  });

  it('the lyric cursor equals a full search over every note (precomputed per song)', () => {
    const at = createLyricCursor(song);
    for (let t = -3; t < song.notes[song.notes.length - 1].time + 2; t += 0.137) {
      let line = 0;
      for (let i = 0; i < song.lines.length; i += 1) if (song.lines[i].start - 0.6 <= t) line = i;
      let syllable = -1;
      for (const n of song.notes) if (n.line === line && n.time <= t + 0.02) syllable = n.syllableIndex;
      expect(at(t)).toEqual({ line, syllable });
    }
  });
});

describe('diagnostics and the calibration suggestion (Phase 43)', () => {
  it('"Salin info" text carries every field and the merged events in time order', () => {
    const events = mergeEvents(['1200 status on', '300 status blocked'], [{ at: 900, type: 'start', detail: 'audio' }]);
    expect(events).toEqual(['0.30 s status blocked', '0.90 s jam start (audio)', '1.20 s status on']);
    const d: DiagnosticsSnapshot = {
      at: 0,
      userAgent: 'TestPhone',
      status: 'on',
      state: 'running',
      sampleRate: 48000,
      baseLatency: 0.01,
      outputLatency: 0.04,
      activeVoices: 3,
      maxVoices: 12,
      peakVoices: 9,
      phase: 'running',
      kind: 'audio',
      song: 12.345,
      lite: true,
      longTasks5s: 1,
      longTasksTotal: 4,
      longestTaskMs: 72,
      fps: 58.2,
      tapToSoundMs: 61,
      offsetMs: 30,
      events,
    };
    const text = diagnosticsText(d);
    for (const s of ['TestPhone', 'running', '48000 Hz', 'base 10 ms', 'output 40 ms', '3/12', 'mode ringan', '12.35 s', '1 / 5 s', '72 ms', '61 ms', '+30 ms', 'jam start (audio)']) expect(text).toContain(s);
  });

  it('suggests the calibration once, only on touch and only while nothing is calibrated', () => {
    resetTutorialMemoryForTests();
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
    expect(shouldSuggestCalibration(false, null, storage)).toBe(false);
    expect(shouldSuggestCalibration(true, 20, storage)).toBe(false);
    expect(shouldSuggestCalibration(true, null, storage)).toBe(true);
    markCalibrationSuggested(storage);
    expect(store.get(TOUCH_CAL_KEY)).toBe('1');
    expect(shouldSuggestCalibration(true, null, storage)).toBe(false);
    resetTutorialMemoryForTests();
    expect(shouldSuggestCalibration(true, null, storage)).toBe(false);
    resetTutorialMemoryForTests();
  });
});

describe('stage cast without long tasks (Phase 43)', () => {
  it('pre-warms every pose the cast shows while playing (no bank miss inside a frame)', () => {
    const L = computeLayout(374, 640, 3, 'sedang');
    const cast = createCast('jawa-tengah', DEFAULT_CHOICE, 4);
    const list = stagePrewarm(L, cast, false);
    const has = (fig: unknown, key: string) => list.some((o) => o.fig === fig && o.key === key);
    for (const blink of [0, 1, 2] as const) {
      for (let b = 0; b < 1; b += 0.05) {
        for (const happy of [false, true]) expect(has(cast.player, playerPose({ kind: 'sing', beat: b, happy }, blink).key)).toBe(true);
        cast.audience.forEach((fig, i) => expect(has(fig, audiencePose('clap', b, 0, blink, i).key)).toBe(true));
      }
      for (let k = 0; k <= 1; k += 0.03) for (const side of ['L', 'R'] as const) expect(has(cast.player, playerPose({ kind: 'strike', side, k, happy: false }, blink).key)).toBe(true);
      expect(has(cast.player, playerPose({ kind: 'oops', t: 0.1 }, blink).key)).toBe(true);
    }
    // the short poses have no blink variants: player 24 sing + 20 strike + 1 oops, audience 12 each
    expect(list.filter((o) => o.fig === cast.player).length).toBe(45);
    expect(list.length).toBe(45 + 4 * 12);
    // reduced motion: only the still poses
    expect(stagePrewarm(L, cast, true).filter((o) => o.fig !== cast.player).length).toBe(4 * 3);
  });

  it('a pose is built once per key and reused (no IK per frame)', () => {
    expect(audiencePose('clap', 0.3, 0, 1, 0)).toBe(audiencePose('clap', 0.3, 0, 1, 2));
    expect(playerPose({ kind: 'sing', beat: 0.1, happy: true }, 0)).toBe(playerPose({ kind: 'sing', beat: 0.2, happy: true }, 0));
    expect(playerPose({ kind: 'strike', side: 'L', k: 0.5, happy: false }, 2).key).toBe(playerPose({ kind: 'strike', side: 'L', k: 0.5, happy: false }, 0).key);
  });
});
