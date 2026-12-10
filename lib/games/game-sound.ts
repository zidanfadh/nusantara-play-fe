/**
 * Phase 45: the sound controller of Congklak and Gasing (framework-free; the hooks are thin wrappers). It owns the
 * sound session of the shared Phase 21 engine and follows the Phase 43 phone rules:
 *
 * - Sound follows the saved choice (`np_sound_muted_v1`, the 🔊/🔇 toggle shared by every game): muted = no
 *   AudioContext, nothing plays. The first tap only UNLOCKS audio (`session.wake()` on pointerdown / keydown, never on
 *   the sound button itself, so a tap on 🔊 mutes instead of turning sound on first).
 * - `visibilitychange` / `pageshow` resume a hidden page's context, an "interrupted" / unexpected "suspended" context
 *   is resumed while visible; none of these resume a PAUSED game (the pause sheet): `setPaused(true)` suspends the
 *   context at once (every voice, hums included, stops where it is) and `setPaused(false)` resumes it.
 * - The sound player (`make(engine)`) exists only while the session is on; every call goes through `call(name, ...)`,
 *   which adds the context time and, with `record`, keeps the call for the offline WAV (lib/audio/replay.ts).
 * - The music pump calls `music` every 100 ms while `setMusic(true)` and not paused (the player schedules ahead).
 */
import type { Engine } from '@/lib/audio/engine';
import type { RecordedCall } from '@/lib/audio/replay';
import type { SoundSession, SoundStatus } from '@/lib/audio/session';

/** A player method's arguments without the trailing context time. */
type ArgsBeforeAt<F> = F extends (...args: infer A) => unknown ? (A extends [...infer H, number] ? H : never) : never;
type Methods<P> = { [K in keyof P]: P[K] extends (...args: never[]) => unknown ? K : never }[keyof P];

export interface GameSoundEnv {
  doc: Pick<Document, 'addEventListener' | 'removeEventListener' | 'hidden'>;
  win: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  setInterval: (fn: () => void, ms: number) => unknown;
  clearInterval: (id: unknown) => void;
}

export interface GameSoundOptions<P> {
  make: (engine: Engine) => P;
  /** Stops every voice of the game (`player.stopAll`). */
  stopAll: (player: P, at: number) => void;
  /** The music method's name; pumped every `pumpMs` while music is on. */
  music?: Methods<P>;
  pumpMs?: number;
  /** Keep every call for the offline render (`?debug=1`). */
  record?: boolean;
  env?: Partial<GameSoundEnv>;
}

export interface GameSoundController<P> {
  /** The session from `import('@/lib/audio/runtime').createSoundSession`, created with `onLive` / `onSilent` / `onStatus` from `sessionHandlers`. */
  attach(session: SoundSession): void;
  readonly sessionHandlers: { onLive: (engine: Engine) => void; onSilent: () => void; onStatus: (s: SoundStatus) => void };
  readonly status: SoundStatus;
  subscribe(fn: (s: SoundStatus) => void): () => void;
  call<K extends Methods<P>>(name: K, ...args: ArgsBeforeAt<P[K]>): void;
  /** Stops every voice of the game now, also while paused (a restart or leaving under the pause sheet). */
  stopAll(): void;
  /** The pause sheet / a dialog: suspends everything at once; false resumes. */
  setPaused(paused: boolean): void;
  readonly paused: boolean;
  setMusic(on: boolean): void;
  toggle(): void;
  enable(): void;
  /** Wakes (unlocks) the session from a user gesture, unless muted or paused. */
  wake(): void;
  readonly calls: readonly RecordedCall[];
  readonly player: P | null;
  dispose(fadeMs?: number): void;
}

const MAX_RECORDED = 100_000;
/** Taps on these do not wake the session (the sound button decides by itself). */
const SOUND_BUTTON = '[data-sound-toggle],[data-sound-enable]';

export function createGameSound<P>(options: GameSoundOptions<P>): GameSoundController<P> {
  const env: GameSoundEnv = {
    doc: options.env?.doc ?? document,
    win: options.env?.win ?? window,
    setInterval: options.env?.setInterval ?? ((fn, ms) => setInterval(fn, ms)),
    clearInterval: options.env?.clearInterval ?? ((id) => clearInterval(id as ReturnType<typeof setInterval>)),
  };
  let session: SoundSession | null = null;
  let engine: Engine | null = null;
  let player: P | null = null;
  let status: SoundStatus = 'starting';
  let paused = false;
  let musicOn = false;
  let pump: unknown = null;
  let disposed = false;
  let base: number | null = null;
  const calls: RecordedCall[] = [];
  const listeners = new Set<(s: SoundStatus) => void>();
  let watchedCtx: AudioContext | null = null;

  const now = () => (engine ? engine.ctx.currentTime : 0);
  const live = () => !disposed && !!player && !!engine && status === 'on';

  const invoke = (name: PropertyKey, args: unknown[]) => {
    if (!live()) return;
    const at = now();
    if (options.record && calls.length < MAX_RECORDED) {
      if (base === null) base = at;
      calls.push({ t: at - base, name: String(name), args: JSON.parse(JSON.stringify(args)) as unknown[] });
    }
    const fn = (player as Record<PropertyKey, unknown>)[name];
    if (typeof fn === 'function') (fn as (...a: unknown[]) => void).apply(player, [...args, at]);
  };

  const updatePump = () => {
    const want = musicOn && !paused && live() && !!options.music;
    if (want && pump === null) {
      pump = env.setInterval(() => {
        if (options.music) invoke(options.music, []);
      }, options.pumpMs ?? 100);
      if (options.music) invoke(options.music, []);
    } else if (!want && pump !== null) {
      env.clearInterval(pump);
      pump = null;
    }
  };

  const onState = () => {
    const st = watchedCtx?.state as string | undefined;
    if ((st === 'interrupted' || st === 'suspended') && !env.doc.hidden && !paused && status === 'on') session?.resume();
  };
  const watch = (ctx: AudioContext | null) => {
    if (watchedCtx === ctx) return;
    watchedCtx?.removeEventListener?.('statechange', onState);
    watchedCtx = ctx;
    watchedCtx?.addEventListener?.('statechange', onState);
  };

  const sessionHandlers = {
    onLive(e: Engine) {
      if (disposed) return;
      if (engine !== e) base = null;
      engine = e;
      player = options.make(e);
      watch(typeof (e.ctx as AudioContext).resume === 'function' ? (e.ctx as AudioContext) : null);
      if (paused || env.doc.hidden) session?.pause();
      updatePump();
    },
    onSilent() {
      // Muted with the toggle: let go of everything at once (no hum may continue when sound comes back).
      if (player && engine) options.stopAll(player, engine.ctx.currentTime);
      player = null;
      updatePump();
    },
    onStatus(s: SoundStatus) {
      status = s;
      if (s !== 'on') updatePump();
      for (const fn of listeners) fn(s);
    },
  };

  const onVisibility = () => {
    if (env.doc.hidden) session?.setHidden(true);
    else if (!paused) session?.setHidden(false);
  };
  const onPageShow = () => {
    if (!env.doc.hidden && !paused) session?.setHidden(false);
  };
  const onGesture = (e: Event) => {
    const target = e.target as Element | null;
    if (target && typeof target.closest === 'function' && target.closest(SOUND_BUTTON)) return;
    controller.wake();
  };
  env.doc.addEventListener('visibilitychange', onVisibility);
  env.win.addEventListener('pageshow', onPageShow);
  env.doc.addEventListener('pointerdown', onGesture, true);
  env.doc.addEventListener('keydown', onGesture, true);

  const controller: GameSoundController<P> = {
    attach(s) {
      if (disposed) {
        s.close(0);
        return;
      }
      session = s;
      s.start();
      if (env.doc.hidden) s.setHidden(true);
    },
    sessionHandlers,
    get status() {
      return status;
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    call(name, ...args) {
      if (paused) return;
      invoke(name, args as unknown[]);
    },
    stopAll() {
      if (!live() || !player || !engine) return;
      const at = now();
      if (options.record && calls.length < MAX_RECORDED) {
        if (base === null) base = at;
        calls.push({ t: at - base, name: 'stopAll', args: [] });
      }
      options.stopAll(player, at);
    },
    setPaused(p) {
      if (paused === p) return;
      paused = p;
      if (p) session?.pause();
      else if (!env.doc.hidden) session?.resume();
      updatePump();
    },
    get paused() {
      return paused;
    },
    setMusic(on) {
      musicOn = on;
      updatePump();
    },
    toggle() {
      session?.toggle();
    },
    enable() {
      session?.enable();
    },
    wake() {
      if (disposed || paused || !session) return;
      session.wake();
    },
    get calls() {
      return calls;
    },
    get player() {
      return player;
    },
    dispose(fadeMs = 200) {
      if (disposed) return;
      if (player && engine) options.stopAll(player, engine.ctx.currentTime);
      disposed = true;
      musicOn = false;
      updatePump();
      if (pump !== null) env.clearInterval(pump);
      watch(null);
      env.doc.removeEventListener('visibilitychange', onVisibility);
      env.win.removeEventListener('pageshow', onPageShow);
      env.doc.removeEventListener('pointerdown', onGesture, true);
      env.doc.removeEventListener('keydown', onGesture, true);
      session?.close(fadeMs);
      session = null;
      player = null;
      engine = null;
      listeners.clear();
    },
  };
  return controller;
}
