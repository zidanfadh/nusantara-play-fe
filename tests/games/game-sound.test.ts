/** Phase 45: the games' sound controller (lib/games/game-sound.ts): saved choice, unlock, pause, hidden tab, music pump. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createBufferStore } from '@/lib/audio/buffers';
import { createEngine, type Engine } from '@/lib/audio/engine';
import { createSoundSession, resetLiveSessions, type SessionDeps } from '@/lib/audio/session';
import { gasingSoundList } from '@/lib/games/gasing/sound';
import { createGasingSoundPlayer, type GasingSoundPlayer } from '@/lib/games/gasing/sound-player';
import { createGameSound } from '@/lib/games/game-sound';
import { asCtx, FakeAudioContext } from '../audio/fake-audio';

class FakeDoc extends EventTarget {
  hidden = false;
}

function harness(opts: { muted?: boolean; autoplay?: boolean } = {}) {
  const fake = new FakeAudioContext();
  let engine: Engine | null = null;
  let muted = opts.muted ?? false;
  const calls = { suspend: 0, resume: 0, unlock: 0 };
  const deps: SessionDeps = {
    getEngine: () => {
      if (!engine) {
        const store = createBufferStore(asCtx(fake), { worker: false });
        store.renderNow(gasingSoundList());
        engine = createEngine(asCtx(fake), store);
      }
      return engine;
    },
    tryStart: async () => opts.autoplay ?? true,
    unlock: async () => {
      calls.unlock += 1;
      return true;
    },
    suspend: () => {
      calls.suspend += 1;
      fake.state = 'suspended';
    },
    resume: () => {
      calls.resume += 1;
      fake.state = 'running';
    },
    setPlayback: () => {},
    readMuted: () => muted,
    writeMuted: (m) => void (muted = m),
    setTimer: () => {},
  };
  const doc = new FakeDoc();
  const win = new EventTarget();
  const intervals: (() => void)[] = [];
  const make = vi.fn((e: Engine) => createGasingSoundPlayer(e));
  const controller = createGameSound<GasingSoundPlayer>({
    make,
    stopAll: (p, at) => p.stopAll(at),
    music: 'music',
    record: true,
    env: {
      doc: doc as unknown as Document,
      win: win as unknown as Window,
      setInterval: (fn) => intervals.push(fn) - 1,
      clearInterval: (id) => void (intervals[id as number] = () => {}),
    },
  });
  controller.attach(createSoundSession({ group: 'gasing', sounds: gasingSoundList, ...controller.sessionHandlers, deps }));
  const flush = () => new Promise((r) => setTimeout(r, 0));
  const tickPump = () => intervals.forEach((fn) => fn());
  const tap = (target?: { closest: (s: string) => unknown }) => {
    const e = new Event('pointerdown');
    Object.defineProperty(e, 'target', { value: target ?? { closest: () => null } });
    doc.dispatchEvent(e);
  };
  return { fake, controller, calls, doc, win, flush, tickPump, tap, make, isMuted: () => muted };
}

describe('game sound controller (Phase 45)', () => {
  afterEach(() => resetLiveSessions());

  it('muted (the saved choice): no AudioContext, no player, every call is silent', async () => {
    const h = harness({ muted: true });
    await h.flush();
    expect(h.controller.status).toBe('muted');
    h.controller.call('hit', 0, 2);
    h.controller.setMusic(true);
    h.tickPump();
    expect(h.make).not.toHaveBeenCalled();
    expect(h.fake.sources).toHaveLength(0);
    // a tap only unlocks: it never turns sound on against the saved choice
    h.tap();
    await h.flush();
    expect(h.controller.status).toBe('muted');
    expect(h.fake.sources).toHaveLength(0);
  });

  it('blocked autoplay: the first tap unlocks (sound was not muted); a tap on the sound button does not', async () => {
    const h = harness({ autoplay: false });
    await h.flush();
    expect(h.controller.status).toBe('blocked');
    h.tap({ closest: (s: string) => (s.includes('data-sound-toggle') ? {} : null) });
    await h.flush();
    expect(h.controller.status).toBe('blocked');
    h.tap();
    await h.flush();
    expect(h.controller.status).toBe('on');
    expect(h.isMuted()).toBe(false);
  });

  it('a tap on the toggle while sound is still starting (shown as 🔊) mutes it', async () => {
    const h = harness();
    expect(h.controller.status).toBe('starting');
    h.controller.toggle();
    await h.flush();
    expect(h.controller.status).toBe('muted');
    expect(h.isMuted()).toBe(true);
  });

  it('the toggle mutes and stops every voice at once (no hum left)', async () => {
    const h = harness();
    await h.flush();
    h.controller.call('tops', [{ on: true, spin: 140, tilt: 0, precession: 0, x: 0 }]);
    expect(h.controller.player?.live.hums).toBe(1);
    const player = h.controller.player!;
    h.controller.toggle();
    expect(h.controller.status).toBe('muted');
    expect(player.live.hums).toBe(0);
    expect(h.isMuted()).toBe(true);
  });

  it('the pause sheet suspends everything at once, ignores calls, and a visible tab does not resume it', async () => {
    const h = harness();
    await h.flush();
    h.controller.setMusic(true);
    const pumped = h.controller.calls.filter((c) => c.name === 'music').length;
    h.controller.setPaused(true);
    expect(h.fake.state).toBe('suspended');
    h.controller.call('hit', 0, 2);
    h.tickPump();
    expect(h.controller.calls.filter((c) => c.name === 'music').length).toBe(pumped);
    h.doc.hidden = false;
    h.doc.dispatchEvent(new Event('visibilitychange'));
    h.win.dispatchEvent(new Event('pageshow'));
    h.tap();
    expect(h.fake.state).toBe('suspended');
    h.controller.setPaused(false);
    expect(h.fake.state).toBe('running');
  });

  it('a hidden tab suspends; coming back resumes', async () => {
    const h = harness();
    await h.flush();
    h.doc.hidden = true;
    h.doc.dispatchEvent(new Event('visibilitychange'));
    expect(h.fake.state).toBe('suspended');
    h.doc.hidden = false;
    h.win.dispatchEvent(new Event('pageshow'));
    expect(h.fake.state).toBe('running');
  });

  it('records every call with its context time for the offline WAV; stopAll works while paused', async () => {
    const h = harness();
    await h.flush();
    h.fake.currentTime = 2;
    h.controller.call('land', 0.2, 2.4);
    h.fake.currentTime = 2.5;
    h.controller.call('hit', 0.1, 1.8);
    expect(h.controller.calls.map((c) => [c.name, c.t, c.args])).toEqual([
      ['land', 0, [0.2, 2.4]],
      ['hit', 0.5, [0.1, 1.8]],
    ]);
    h.controller.call('windup', 0.5);
    h.controller.setPaused(true);
    h.controller.stopAll();
    expect(h.controller.player?.live.rope).toBe(false);
  });

  it('dispose stops every voice and removes its listeners', async () => {
    const h = harness();
    await h.flush();
    h.controller.call('tops', [{ on: true, spin: 140, tilt: 0, precession: 0, x: 0 }]);
    const player = h.controller.player!;
    h.controller.dispose();
    expect(player.live.hums).toBe(0);
    const unlocks = h.calls.unlock;
    h.tap();
    expect(h.calls.unlock).toBe(unlocks);
  });

  it('the games load the audio runtime only dynamically, and the toggle sits first in both toolbars', () => {
    const src = (p: string) => readFileSync(p, 'utf8');
    for (const p of ['components/games/congklak/CongklakGame.tsx', 'components/games/gasing/GasingGame.tsx']) {
      const s = src(p);
      expect(s).not.toMatch(/from '@\/lib\/audio\/runtime'/);
      expect(s).toMatch(/ml-auto flex items-center gap-[0-9.]+">\s*<SoundControls /);
    }
  });
});
