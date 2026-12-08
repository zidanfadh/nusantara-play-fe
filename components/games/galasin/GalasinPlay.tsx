'use client';

/**
 * One run of Galasin (Phase 40): two stacked canvases (the static court, redrawn on resize, theme and at each new lap;
 * the live layer every frame) inside a layer that the page shakes ("Mati!") or nudges ("Balik!") with a CSS transform
 * (never with reduced motion). The WHOLE play area is one big labelled `<button>`: a tap or a click hops (pointerdown,
 * so the timing is the press), Space or Enter hops from anywhere (key repeat ignored), a screen reader's activation
 * hops too. P or Esc pause; a hidden tab pauses; so do the tutorial and the sheets. A polite live region announces
 * lines crossed, "Balik!", "Pulang!", speed-ups, new patterns, near-misses and "Mati!".
 *
 * The engine runs at a fixed 1/120 s step from an accumulator (at most 60 steps per frame); inputs queue and are applied
 * at the next step.
 */
import { Gauge, Pause, Play, RotateCcw, Settings2, Star, Trophy } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatCharacter } from '@/components/character/FlatCharacter';
import type { CharacterChoice } from '@/lib/character/types';
import { cloneGame, createGame, playerY, stepGame } from '@/lib/games/galasin/engine';
import { computeLayout, toScreen, type CourtLayout } from '@/lib/games/galasin/layout';
import { STEP, speedFor, starsFor } from '@/lib/games/galasin/rules';
import { recordBest, type GalasinSettings } from '@/lib/games/galasin/settings';
import { createSimPlayer } from '@/lib/games/galasin/sim-player';
import { ANNOUNCE, END_TEXT, FEEDBACK, PATTERN_TEXTS, PROVINCE_NAMES, UI, endSummary } from '@/lib/games/galasin/texts';
import type { GameEvent, GameState, Input } from '@/lib/games/galasin/types';
import { drawCourt } from './court-art';
import { clearBanks, createCast, stepCast } from './figures';
import { AboutContent } from './InfoSheets';
import { createEffects, drawLive, dustPuff, floatText, updateEffects } from './render';
import { Tutorial } from './Tutorial';
import type { GalasinSoundApi } from './use-galasin-sound';

const DPR_CAP = 2;
const MAX_STEPS_PER_FRAME = 60;
/** The end screen appears this long after "Mati!" (the fall and the whistle). */
const END_DELAY_MS = 1300;

function isDarkTheme(): boolean {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
}

export interface RunResult {
  score: number;
  laps: number;
  lines: number;
  bestStreak: number;
  seconds: number;
  stars: 0 | 1 | 2 | 3;
  assist: boolean;
  best: number | null;
  isNew: boolean;
}

interface Props {
  settings: GalasinSettings;
  seed: number;
  character: CharacterChoice;
  reducedMotion: boolean;
  debug: boolean;
  dialogOpen: boolean;
  /** Phase 43: told when the round ends (true) or a new one runs (false), for the back link. */
  onOver?: (over: boolean) => void;
  showTutorial: boolean;
  onTutorialDone: () => void;
  sound: { current: GalasinSoundApi | null };
  title?: React.ReactNode;
  tools?: React.ReactNode;
  onRestart: () => void;
  onChangeProvince: () => void;
}

interface Hud {
  score: number;
  laps: number;
  lines: number;
  semangat: number;
  speed: number;
  zone: number;
  dir: 1 | -1;
}

export function GalasinPlay({ settings, seed, character, reducedMotion, debug, dialogOpen, onOver, showTutorial, onTutorialDone, sound, title, tools, onRestart, onChangeProvince }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const bgRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const fpsRef = useRef<HTMLParagraphElement>(null);
  const queueRef = useRef<Input[]>([]);
  const lastKeyHop = useRef(-1e9);

  const [hud, setHud] = useState<Hud>({ score: 0, laps: 0, lines: 0, semangat: 1, speed: 1, zone: 0, dir: 1 });
  const [userPaused, setUserPaused] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(showTutorial);
  const [announcement, setAnnouncement] = useState('');
  const [banner, setBanner] = useState<{ text: string; sub?: string; key: number; tone: 'good' | 'bad' | 'info' } | null>(null);
  const [result, setResult] = useState<RunResult | null>(null);
  useEffect(() => {
    onOver?.(!!result);
  }, [result, onOver]);
  const [lineCount, setLineCount] = useState(5);

  const paused = userPaused || tutorialOpen || dialogOpen || !!result;
  const pausedRef = useRef(paused);
  const reducedRef = useRef(reducedMotion);
  useEffect(() => {
    pausedRef.current = paused;
    sound.current?.pause(paused);
  }, [paused, sound]);
  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  const hop = useCallback(() => {
    if (pausedRef.current) return;
    sound.current?.unlock();
    queueRef.current.push({ type: 'hop' });
  }, [sound]);

  // ---- the loop ----------------------------------------------------------------------------------------------------
  useEffect(() => {
    const wrap = wrapRef.current;
    const layer = layerRef.current;
    const bg = bgRef.current;
    const live = liveRef.current;
    if (!wrap || !layer || !bg || !live) return;
    const ctx = live.getContext('2d');
    const bctx = bg.getContext('2d');
    if (!ctx || !bctx) return;
    const s = createGame({ difficulty: settings.difficulty, province: settings.province, seed, assist: settings.assist });
    setLineCount(s.lines);
    const cast = createCast(settings.province, character, s.lines * 2);
    const fx = createEffects(reducedRef.current);
    let L: CourtLayout = computeLayout(1, 1, s.lines);
    let dpr = 1;
    let dark = isDarkTheme();
    let autoplay: ((g: Readonly<GameState>) => Input[]) | null = null;
    let staticLap = -1;
    let shakeUntil = 0;
    let transform = '';
    const record: { t: number; event: GameEvent; x?: number }[] = [];
    const timers: number[] = [];

    const drawStatic = () => {
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bctx.clearRect(0, 0, L.w, L.h);
      drawCourt(bctx, L, settings.province, s.lineStates, dark);
      staticLap = s.laps;
    };
    const resize = () => {
      const r = wrap.getBoundingClientRect();
      dpr = Math.min(DPR_CAP, window.devicePixelRatio || 1);
      L = computeLayout(Math.max(1, Math.round(r.width)), Math.max(1, Math.round(r.height)), s.lines);
      for (const c of [bg, live]) {
        c.width = Math.round(L.w * dpr);
        c.height = Math.round(L.h * dpr);
      }
      clearBanks(cast);
      drawStatic();
    };
    resize();
    // Phase 43: while the page leaves, the wrapper collapses for a moment; a layout that small would draw negative sizes
    const ro = new ResizeObserver(() => {
      const r = wrap.getBoundingClientRect();
      if (r.width >= 64 && r.height >= 64) resize();
    });
    ro.observe(wrap);
    const mo = new MutationObserver(() => {
      const d = isDarkTheme();
      if (d !== dark) {
        dark = d;
        drawStatic();
      }
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    const say = (text: string) => setAnnouncement(text);
    let bannerKey = 0;
    const showBanner = (text: string, tone: 'good' | 'bad' | 'info', sub?: string, ms = 1100) => {
      bannerKey += 1;
      const k = bannerKey;
      setBanner({ text, sub, key: k, tone });
      timers.push(window.setTimeout(() => setBanner((b) => (b && b.key === k ? null : b)), ms));
    };
    const nudge = () => {
      if (reducedRef.current) return;
      layer.style.transition = 'transform 120ms ease-out';
      layer.style.transform = 'translateY(-8px)';
      timers.push(
        window.setTimeout(() => {
          layer.style.transform = '';
        }, 160),
      );
    };
    const playerPoint = () => toScreen(L, 0, playerY(s));

    const handle = (e: GameEvent) => {
      sound.current?.event(e, s);
      if (debug) record.push({ t: s.time, event: e, x: e.type === 'stamp' ? s.guards.find((g) => g.id === e.guard)?.x : undefined });
      switch (e.type) {
        case 'land': {
          fx.sinceLand = 0;
          const [x, y] = playerPoint();
          dustPuff(fx, x, y, 7);
          break;
        }
        case 'cross': {
          const [x, y] = playerPoint();
          floatText(fx, x + L.figH * 0.45, y - L.figH * 0.6, `+${e.points + e.bonus}`, '#F7D36A');
          say(ANNOUNCE.cross(e.line, s.lines, s.dir));
          break;
        }
        case 'nearMiss': {
          const [x, y] = playerPoint();
          floatText(fx, x - L.figH * 0.45, y - L.figH * 0.9, `${FEEDBACK.nearMiss} +${e.points}`, '#9BE3A6');
          say(ANNOUNCE.nearMiss(e.streak));
          break;
        }
        case 'turn':
          showBanner(FEEDBACK.turn, 'info');
          nudge();
          say(ANNOUNCE.turn);
          break;
        case 'lap':
          fx.sinceLap = 0;
          showBanner(FEEDBACK.lap, 'good', `+${e.points}`, 1400);
          say(ANNOUNCE.lap(e.laps, e.points));
          break;
        case 'speedUp':
          timers.push(window.setTimeout(() => showBanner(FEEDBACK.speedUp, 'info', undefined, 1100), 1250));
          timers.push(window.setTimeout(() => say(ANNOUNCE.speedUp), 1500));
          break;
        case 'pattern':
          timers.push(window.setTimeout(() => say(PATTERN_TEXTS[e.pattern].announce), 2600));
          break;
        case 'out':
          shakeUntil = performance.now() + 450;
          showBanner(FEEDBACK.out, 'bad', undefined, END_DELAY_MS);
          break;
        case 'over': {
          const stars = starsFor(s.score, s.difficulty);
          const best = s.assist ? null : recordBest(s.province, s.difficulty, s.score);
          say(ANNOUNCE.out(s.score));
          const res: RunResult = { score: s.score, laps: s.laps, lines: s.linesCrossed, bestStreak: s.bestStreak, seconds: s.time, stars, assist: s.assist, best: best ? best.best : null, isNew: best ? best.isNew : false };
          timers.push(window.setTimeout(() => setResult(res), END_DELAY_MS));
          break;
        }
        default:
          break;
      }
    };

    let lastHud = '';
    const sync = () => {
      const h: Hud = { score: s.score, laps: s.laps, lines: s.linesCrossed, semangat: Math.round(s.semangat * 20) / 20, speed: Math.round((speedFor(s.difficulty, s.level) / speedFor(s.difficulty, 0)) * 10) / 10, zone: s.zone, dir: s.dir };
      const k = JSON.stringify(h);
      if (k !== lastHud) {
        lastHud = k;
        setHud(h);
      }
    };

    let acc = 0;
    let last = performance.now();
    let raf = 0;
    const fpsTimes: number[] = [];
    let fpsShown = 0;
    /** Real seconds since "Mati!" (the fall animates on real time). */
    let outClock = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      fx.reduced = reducedRef.current;
      if (!pausedRef.current && !s.over) {
        acc += dt;
        let n = 0;
        while (acc >= STEP - 1e-9 && n < MAX_STEPS_PER_FRAME && !s.over) {
          const inputs = queueRef.current.splice(0);
          if (autoplay) inputs.push(...autoplay(s));
          for (const e of stepGame(s, inputs)) handle(e);
          acc -= STEP;
          n += 1;
        }
        if (n === MAX_STEPS_PER_FRAME) acc = 0;
        sound.current?.tick(s);
      } else {
        queueRef.current.length = 0;
      }
      if (s.laps !== staticLap) drawStatic();
      stepCast(cast, dt);
      updateEffects(fx, dt, pausedRef.current);
      // shake on "Mati!" (not with reduced motion)
      let t = '';
      if (now < shakeUntil && !reducedRef.current) {
        const k = (shakeUntil - now) / 450;
        t = `translate(${(Math.sin(now * 0.09) * 7 * k).toFixed(1)}px, ${(Math.cos(now * 0.11) * 4 * k).toFixed(1)}px)`;
      }
      if (t !== transform && (t || !layer.style.transition)) {
        layer.style.transition = '';
        layer.style.transform = t;
        transform = t;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      outClock = s.over ? outClock + dt : 0;
      drawLive(ctx, s, L, cast, fx, { outFor: s.over ? outClock : null });
      sync();
      if (debug) {
        fpsTimes.push(now);
        while (fpsTimes.length && now - fpsTimes[0] > 2000) fpsTimes.shift();
        const fps = fpsTimes.length > 1 ? ((fpsTimes.length - 1) * 1000) / (fpsTimes[fpsTimes.length - 1] - fpsTimes[0]) : 0;
        if (Math.abs(fps - fpsShown) >= 0.5 && fpsRef.current) {
          fpsShown = fps;
          fpsRef.current.textContent = `${fps.toFixed(1)} fps · dpr ${dpr} · ${Math.round(L.w * dpr)}x${Math.round(L.h * dpr)}`;
        }
      }
    };
    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
        setUserPaused(true);
      } else if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    raf = requestAnimationFrame(frame);
    say(ANNOUNCE.start(s.lines));

    const hook = debug
      ? {
          state: () => cloneGame(s),
          /** The documented typical player plays (recordings, measurements); false stops it. */
          autoplay: (on: boolean) => {
            autoplay = on ? createSimPlayer(seed + 17) : null;
          },
          hop: () => queueRef.current.push({ type: 'hop' }),
          fps: () => (fpsTimes.length > 1 ? ((fpsTimes.length - 1) * 1000) / (fpsTimes[fpsTimes.length - 1] - fpsTimes[0]) : 0),
          layout: () => L,
          /** Freezes every guard (tests: a lap without touches) or puts guard `id` at x (tests: a touch). */
          freeze: () => {
            for (const g of s.guards) {
              g.speed = 0;
              g.x = -0.45;
              g.pauseAt = null;
            }
          },
          placeGuard: (id: number, x: number) => {
            const g = s.guards.find((q) => q.id === id);
            if (g) {
              g.x = x;
              g.speed = 0;
            }
          },
          /** Offline WAV of the run so far (base64, 48 kHz stereo; WAV time 0 = the run's start). */
          renderWav: async () => {
            const [{ renderOffline, toBase64 }, { runCueSheet, galasinSoundList }] = await Promise.all([import('@/lib/audio/offline'), import('@/lib/games/galasin/sound')]);
            const cues = runCueSheet(record, s.difficulty, s.assist, starsFor(s.score, s.difficulty));
            const seconds = Math.max(5, (cues.length ? cues[cues.length - 1].at / 1000 : s.time) + 6);
            const out = await renderOffline({ cues, sounds: galasinSoundList(), seconds });
            return { wav: toBase64(out.wav), seconds, cues: out.cues, peakVoices: out.peakVoices };
          },
        }
      : null;
    if (hook) (window as unknown as { __nlGalasin?: unknown }).__nlGalasin = hook;

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      for (const t of timers) window.clearTimeout(t);
      document.removeEventListener('visibilitychange', onVisibility);
      if (hook) delete (window as unknown as { __nlGalasin?: unknown }).__nlGalasin;
    };
    // The run restarts through `key` (seed); settings and the character are fixed for a run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- keyboard -----------------------------------------------------------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (dialogOpen || tutorialOpen || result) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.closest('dialog'))) return;
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        setUserPaused((p) => !p);
        return;
      }
      if (e.key !== ' ' && e.key !== 'Enter') return;
      // Space / Enter on another button or link presses that control; anywhere else (and on the court) they hop.
      const onCourt = !!t?.closest('[data-galasin-court]');
      if (!onCourt && t && (t.tagName === 'BUTTON' || t.tagName === 'A')) return;
      e.preventDefault();
      if (e.repeat || userPaused) return;
      lastKeyHop.current = performance.now();
      hop();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialogOpen, tutorialOpen, result, userPaused, hop]);

  const courtLabel = UI.court(hud.zone, lineCount, hud.dir);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col" data-testid="galasin-play" data-paused={paused ? '1' : '0'} data-over={result ? '1' : ''} data-zone={hud.zone} data-laps={hud.laps}>
      <div className="flex flex-wrap items-center gap-x-2">
        <div className="flex w-full items-center gap-1 short:order-last short:w-auto">
          {title}
          {tools}
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-2 px-1 py-1 text-foreground short:py-0" data-testid="galasin-hud">
          <FlatCharacter province={settings.province} gender={character.gender} skinTone={character.skinTone} crop="bust" className="h-9 w-9 shrink-0 rounded-full bg-primary/10 max-[380px]:hidden" label={UI.player} />
          <p className="shrink-0 whitespace-nowrap text-sm font-extrabold sm:text-base" data-testid="galasin-score">
            {UI.score}: {hud.score.toLocaleString('id-ID')}
          </p>
          <p className="shrink-0 whitespace-nowrap text-xs font-semibold sm:text-sm" data-testid="galasin-laps">
            {UI.laps}: {hud.laps}
          </p>
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <span className="whitespace-nowrap text-[11px] font-semibold text-muted-foreground max-sm:sr-only">{UI.semangat}</span>
            <div className="h-2.5 min-w-[40px] flex-1 overflow-hidden rounded-full bg-muted" role="meter" aria-label={UI.semangat} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(hud.semangat * 100)} data-testid="galasin-semangat">
              <div className="h-full origin-left rounded-full bg-[#D3AF37]" style={{ transform: `scaleX(${hud.semangat})` }} />
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-bold sm:text-xs" title={UI.speed} data-testid="galasin-speed">
            <Gauge className="h-3.5 w-3.5" aria-hidden />
            <span className="sr-only">{UI.speed} </span>×{hud.speed.toFixed(1)}
          </span>
          {settings.assist && (
            <span className="shrink-0 whitespace-nowrap rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold text-accent-foreground max-sm:sr-only" data-testid="galasin-assist-on">
              {UI.assistOn}
            </span>
          )}
          <button
            type="button"
            onClick={() => setUserPaused((p) => !p)}
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-border bg-card text-card-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={userPaused ? UI.resume : UI.pause}
            aria-keyshortcuts="P Escape"
            data-testid="galasin-pause"
            disabled={!!result}
          >
            {userPaused ? <Play className="h-5 w-5" aria-hidden /> : <Pause className="h-5 w-5" aria-hidden />}
          </button>
        </div>
      </div>

      <div ref={wrapRef} className="relative min-h-0 flex-1 touch-none select-none overflow-hidden rounded-xl" data-testid="galasin-field">
        <div ref={layerRef} className="absolute inset-0">
          <canvas ref={bgRef} className="absolute inset-0 h-full w-full" aria-hidden />
          <canvas ref={liveRef} className="absolute inset-0 h-full w-full" aria-hidden />
        </div>
        <button
          type="button"
          data-galasin-court
          className="absolute inset-0 h-full w-full cursor-pointer rounded-xl bg-transparent focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ring"
          aria-label={courtLabel}
          aria-keyshortcuts="Space Enter"
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            hop();
          }}
          onClick={(e) => {
            // a screen reader's activation (no pointer, no key handled above) hops too
            if (e.detail === 0 && performance.now() - lastKeyHop.current > 400) hop();
          }}
          data-testid="galasin-court"
        />
        {banner && (
          <p
            key={banner.key}
            aria-hidden
            className={`pointer-events-none absolute inset-x-0 top-[28%] mx-auto w-fit rounded-2xl px-5 py-2 text-center text-3xl font-extrabold shadow-lg ${
              banner.tone === 'bad' ? 'bg-[#7A1E14]/90 text-[#FFE7B0]' : 'bg-[#2A1A0E]/90 text-[#F7D36A]'
            }`}
            data-testid="galasin-banner"
          >
            {banner.text}
            {banner.sub && <span className="block text-base font-bold text-[#FEF3E2]">{banner.sub}</span>}
          </p>
        )}
        {debug && <p ref={fpsRef} className="pointer-events-none absolute right-2 top-2 rounded bg-black/60 px-2 py-0.5 font-mono text-[11px] text-white" data-testid="galasin-fps" />}
        {userPaused && !result && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/45 p-4" data-testid="galasin-paused">
            <div className="rounded-2xl border border-border bg-card p-5 text-center text-card-foreground shadow-2xl">
              <h2 className="text-xl font-extrabold">{UI.paused}</h2>
              <p className="mt-1 max-w-xs text-xs text-muted-foreground">{UI.keysHint}</p>
              <div className="mt-3 flex justify-center gap-2">
                <button type="button" autoFocus onClick={() => setUserPaused(false)} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus:outline-none focus-visible:ring-4 focus-visible:ring-ring" data-testid="galasin-resume">
                  <Play className="h-4 w-4" aria-hidden /> {UI.resume}
                </button>
                <button type="button" onClick={onChangeProvince} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <Settings2 className="h-4 w-4" aria-hidden /> {UI.settings}
                </button>
              </div>
            </div>
          </div>
        )}
        {tutorialOpen && (
          <Tutorial
            onClose={() => {
              setTutorialOpen(false);
              onTutorialDone();
            }}
          />
        )}
        {result && <EndScreen result={result} settings={settings} onRestart={onRestart} onChangeProvince={onChangeProvince} />}
      </div>
      <p className="sr-only" aria-live="polite" data-testid="galasin-live">
        {announcement}
      </p>
    </div>
  );
}

function EndScreen({ result, settings, onRestart, onChangeProvince }: { result: RunResult; settings: GalasinSettings; onRestart: () => void; onChangeProvince: () => void }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  const tiles: [string, string, string][] = [
    [UI.score, result.score.toLocaleString('id-ID'), 'galasin-end-score'],
    [END_TEXT.laps, String(result.laps), 'galasin-end-laps'],
    [END_TEXT.lines, String(result.lines), 'galasin-end-lines'],
    [END_TEXT.streak, String(result.bestStreak), 'galasin-end-streak'],
  ];
  return (
    <div className="absolute inset-0 z-10 overflow-y-auto bg-black/50 p-3" data-testid="galasin-end">
      <section className="mx-auto w-full max-w-lg rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-2xl sm:p-5" aria-labelledby="galasin-end-title">
        <h2 id="galasin-end-title" ref={ref} tabIndex={-1} className="text-2xl font-extrabold text-primary-text focus:outline-none">
          {END_TEXT.title}
        </h2>
        <p className="text-xs text-muted-foreground">
          {PROVINCE_NAMES[settings.province]} · {endSummary(result.score, result.laps, result.lines)} {END_TEXT.time} {Math.round(result.seconds)} detik.
        </p>
        <div className="mt-2 flex items-center gap-1" role="img" aria-label={END_TEXT.stars(result.stars)} data-testid="galasin-stars" data-stars={result.stars}>
          {[1, 2, 3].map((n) => (
            <Star key={n} className={`h-8 w-8 ${n <= result.stars ? 'fill-[#D3AF37] text-[#A8801E]' : 'text-muted-foreground'}`} aria-hidden />
          ))}
          <span className="ml-2 text-sm font-semibold text-muted-foreground">{END_TEXT.stars(result.stars)}</span>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
          {tiles.map(([label, value, id]) => (
            <div key={id} className="rounded-xl bg-muted p-2">
              <dt className="text-[11px] font-semibold text-muted-foreground">{label}</dt>
              <dd className="text-xl font-extrabold" data-testid={id}>
                {value}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 flex items-center gap-1.5 text-sm" data-testid="galasin-best">
          <Trophy className="h-4 w-4 shrink-0 text-primary-text" aria-hidden />
          {result.assist ? (
            <span>{END_TEXT.assistNote}</span>
          ) : result.isNew ? (
            <span className="font-bold text-primary-text">{END_TEXT.newBest}</span>
          ) : (
            <span>
              {END_TEXT.best}: {(result.best ?? 0).toLocaleString('id-ID')}
            </span>
          )}
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <button type="button" onClick={onRestart} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus:outline-none focus-visible:ring-4 focus-visible:ring-ring" data-testid="galasin-again">
            <RotateCcw className="h-4 w-4" aria-hidden /> {UI.restart}
          </button>
          <button type="button" onClick={onChangeProvince} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring" data-testid="galasin-change">
            <Settings2 className="h-4 w-4" aria-hidden /> {UI.changeProvince}
          </button>
        </div>
        <section className="mt-4 rounded-xl border border-border p-3" aria-labelledby="galasin-end-about">
          <h3 id="galasin-end-about" className="text-sm font-bold uppercase tracking-wide text-muted-foreground">
            {UI.about}
          </h3>
          <div className="mt-1">
            <AboutContent compact />
          </div>
        </section>
      </section>
    </div>
  );
}
