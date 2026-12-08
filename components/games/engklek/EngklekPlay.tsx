'use client';

/**
 * One game of Engklek (Phase 41): two stacked canvases (the static court, redrawn on resize, theme and province; the
 * live layer every frame) inside a layer the page shakes on a Meleset (never with reduced motion), the HUD ("Skor",
 * "Meleset n/3", the target box), and the two big buttons "1 KAKI" / "2 KAKI" always at the bottom (thumb reach), with
 * "Ambil" appearing between them when the gacuk is to be picked up.
 *
 * Throwing: drag back from anywhere on the court while aiming (slingshot: the pull's direction and length set the way
 * and the power) and release; or the keyboard: ← → aim, hold Space for power (it rises and falls), release throws;
 * Phase 42: or ↑ ↓ set the power step by step (KEY_POWER_STEP) and Enter throws.
 * Hopping: the buttons, or A / 1 = 1 KAKI, S / 2 = 2 KAKI, Space = Ambil. P / Esc pause; a hidden tab pauses; the
 * tutorial and the sheets pause. A polite live region announces the target, the throw's result, every row with what the
 * next row needs, the Meleset count and the cleared boxes.
 *
 * Phase 43: the line above the buttons always says what to do next (the next row's need); the button it names glows on
 * Mudah at once, on Sedang after 2 s, never on Sulit (`DIFFICULTY[d].hint`). The guided first turn (`guided`): an
 * animated hand shows "Tarik ke belakang, lalu lepas", the needed button always glows, and Meleset are not counted until
 * box 1 is cleared (engine `practice`); "Lewati panduan" ends it.
 *
 * The engine runs at a fixed 1/120 s step from an accumulator (at most 60 steps per frame); inputs queue and are applied
 * at the next step.
 */
import { Hand, Pause, Play, RotateCcw, Settings2, Star, Trophy } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatCharacter } from '@/components/character/FlatCharacter';
import type { CharacterChoice } from '@/lib/character/types';
import { aimAt, cloneGame, createGame, nextNeed, playerPoint, powerFor, stepGame } from '@/lib/games/engklek/engine';
import { boxCenter, nextRow } from '@/lib/games/engklek/court';
import { computeLayout, maxPull, screenToCourtVector, toScreen, type CourtLayout } from '@/lib/games/engklek/layout';
import { DIFFICULTY, STEP, THROW_ORIGIN, guideFor, melesetLimit, starsFor } from '@/lib/games/engklek/rules';
import { recordBest, type EngklekSettings } from '@/lib/games/engklek/settings';
import { createSimPlayer } from '@/lib/games/engklek/sim-player';
import { ANNOUNCE, BUTTONS, CAUSE_TEXTS, END_TEXT, FEEDBACK, GUIDE, HINT, PROVINCE_NAMES, UI, endSummary, needText, rowName } from '@/lib/games/engklek/texts';
import type { Feet, GameEvent, GameState, Input } from '@/lib/games/engklek/types';
import { drawCourt, lineLook } from './court-art';
import { clearBanks, createCast, refreshCast, stepCast } from './figures';
import { AboutContent } from './InfoSheets';
import { createEffects, drawLive, dustPuff, floatText, updateEffects, type AimView } from './render';
import { Tutorial } from './Tutorial';
import type { EngklekSoundApi } from './use-engklek-sound';

const DPR_CAP = 2;
const MAX_STEPS_PER_FRAME = 60;
/** The end screen appears this long after the game ends (the last cheer or fall). */
const END_DELAY_MS = 900;
/** Throw angles are limited to ± this (rad) from straight up the court. */
const MAX_ANGLE = 1.1;
/** Keyboard: one arrow press turns the aim by this (rad); holding Space runs the power up and down in this many s. */
const KEY_TURN = 0.025;
const POWER_PERIOD = 2.4;
/** Phase 42: ArrowUp / ArrowDown change the power by this step (Enter throws with it); the Space cycle stays. */
export const KEY_POWER_STEP = 0.05;
/** A drag shorter than this (px) is not a throw. */
const MIN_PULL = 12;

function isDarkTheme(): boolean {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
}

export interface GameResult {
  score: number;
  cleared: number;
  sawah: number | null;
  bestStreak: number;
  seconds: number;
  stars: 0 | 1 | 2 | 3;
  complete: boolean;
  assist: boolean;
  best: number | null;
  isNew: boolean;
}

interface Props {
  settings: EngklekSettings;
  seed: number;
  character: CharacterChoice;
  reducedMotion: boolean;
  debug: boolean;
  dialogOpen: boolean;
  /** Phase 43: told when the round ends (true) or a new one runs (false), for the back link. */
  onOver?: (over: boolean) => void;
  showTutorial: boolean;
  onTutorialDone: () => void;
  /** Phase 43: the guided first turn (Meleset not counted until box 1 is cleared). */
  guided?: boolean;
  /** Phase 43: the guided turn ended (box 1 cleared or "Lewati panduan"): remember it. */
  onGuidedDone?: () => void;
  sound: { current: EngklekSoundApi | null };
  title?: React.ReactNode;
  tools?: React.ReactNode;
  onRestart: () => void;
  onChangeProvince: () => void;
}

interface Hud {
  score: number;
  meleset: number;
  target: number;
  phase: GameState['phase'];
  need: Feet | 'ambil' | null;
  /** Phase 43: the line above the buttons, whether the needed button glows, the guided turn and where to show the hand. */
  hint: string;
  glow: boolean;
  practice: boolean;
  orient: CourtLayout['orient'];
  origin: [number, number];
}

export function EngklekPlay({ settings, seed, character, reducedMotion, debug, dialogOpen, onOver, showTutorial, onTutorialDone, guided = false, onGuidedDone, sound, title, tools, onRestart, onChangeProvince }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const bgRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const fpsRef = useRef<HTMLParagraphElement>(null);
  const queueRef = useRef<Input[]>([]);
  /** The aim, shared by the pointer, the keyboard and the live layer. */
  const aimRef = useRef<AimView & { charging: boolean; chargeT: number; drag: { id: number; x: number; y: number } | null }>({
    active: false,
    angle: 0,
    power: 0,
    guide: guideFor(settings.difficulty, settings.assist),
    pull: null,
    charging: false,
    chargeT: 0,
    drag: null,
  });
  const layoutRef = useRef<CourtLayout>(computeLayout(1, 1));
  const phaseRef = useRef<GameState['phase']>('aim');
  /** Phase 43: "Lewati panduan" (ends the guided turn inside the loop). */
  const skipGuideRef = useRef(false);
  const guidedDone = useRef(onGuidedDone);
  useEffect(() => {
    guidedDone.current = onGuidedDone;
  });

  const [hud, setHud] = useState<Hud>({ score: 0, meleset: 0, target: 1, phase: 'aim', need: null, hint: HINT.aim(1), glow: false, practice: guided, orient: 'up', origin: [0, 0] });
  const maxMeleset = melesetLimit(settings.difficulty);
  const [userPaused, setUserPaused] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(showTutorial);
  const [announcement, setAnnouncement] = useState('');
  const [banner, setBanner] = useState<{ text: string; sub?: string; key: number; tone: 'good' | 'bad' | 'info' } | null>(null);
  const [result, setResult] = useState<GameResult | null>(null);
  useEffect(() => {
    onOver?.(!!result);
  }, [result, onOver]);

  const paused = userPaused || tutorialOpen || dialogOpen || !!result;
  const pausedRef = useRef(paused);
  const reducedRef = useRef(reducedMotion);
  useEffect(() => {
    pausedRef.current = paused;
    sound.current?.pause(paused);
    if (paused) {
      const a = aimRef.current;
      a.active = false;
      a.charging = false;
      a.drag = null;
      a.pull = null;
    }
  }, [paused, sound]);
  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  const send = useCallback(
    (input: Input) => {
      if (pausedRef.current) return;
      sound.current?.unlock();
      queueRef.current.push(input);
    },
    [sound],
  );
  const press = useCallback((feet: Feet) => send({ type: 'feet', feet }), [send]);
  const ambil = useCallback(() => send({ type: 'ambil' }), [send]);
  const aiming = hud.phase === 'aim' || hud.phase === 'sawahAim';

  /** Throws with the current aim (pointer release or Space release). */
  const release = useCallback(() => {
    const a = aimRef.current;
    if (!a.active) return;
    const power = a.power;
    a.active = false;
    a.charging = false;
    a.pull = null;
    a.drag = null;
    if (power <= 0.01) return;
    send({ type: 'throw', angle: a.angle, power });
  }, [send]);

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
    const s = createGame({ difficulty: settings.difficulty, province: settings.province, seed, assist: settings.assist, guided });
    let L: CourtLayout = computeLayout(1, 1);
    const cast = createCast(settings.province, character, 3);
    const fx = createEffects(reducedRef.current);
    let dpr = 1;
    let dark = isDarkTheme();
    let autoplay: ((g: Readonly<GameState>) => Input[]) | null = null;
    let shakeUntil = 0;
    let transform = '';
    const record: { t: number; event: GameEvent }[] = [];
    const timers: number[] = [];

    const drawStatic = () => {
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bctx.clearRect(0, 0, L.w, L.h);
      drawCourt(bctx, L, settings.province, dark);
    };
    const resize = () => {
      const r = wrap.getBoundingClientRect();
      dpr = Math.min(DPR_CAP, window.devicePixelRatio || 1);
      L = computeLayout(Math.max(1, Math.round(r.width)), Math.max(1, Math.round(r.height)));
      layoutRef.current = L;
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
    const at = (x: number, y: number) => toScreen(L, x, y);
    let justPicked = false;
    const dustColour = () => (lineLook(settings.province, dark).kind === 'kapur' ? 'rgba(250,246,232,0.8)' : 'rgba(214,190,150,0.75)');

    const handle = (e: GameEvent) => {
      sound.current?.event(e, s);
      if (debug) record.push({ t: s.time, event: e });
      switch (e.type) {
        case 'throw':
          fx.sinceThrow = 0;
          break;
        case 'gacukLand': {
          const [x, y] = at(e.x, e.y);
          dustPuff(fx, x, y, 6, dustColour());
          break;
        }
        case 'gacukRest':
          if (e.sawah) break;
          if (e.result === 'ok') {
            const [x, y] = at(...boxCenter(e.target));
            floatText(fx, x, y - L.scale * 0.5, `+${e.points}`, '#F7D36A');
            say(ANNOUNCE.throwOk(e.target, e.points));
          } else say(ANNOUNCE.throwMiss(e.result, e.box, e.target));
          break;
        case 'land': {
          fx.sinceLand = 0;
          const p = playerPoint(s);
          const [x, y] = at(p.x, p.y);
          dustPuff(fx, x, y, e.feet === 2 ? 7 : 4, dustColour());
          if (e.points > 0) floatText(fx, x + L.figH * 0.45, y - L.figH * 0.7, `+${e.points}`, '#9BE3A6');
          if (e.row > 0 && s.trip) say(ANNOUNCE.land(rowName(e.row, s.trip.target, s.trip.holding), needText(e.next)));
          break;
        }
        case 'early':
          showBanner(FEEDBACK.early, 'info', undefined, 700);
          say(ANNOUNCE.early);
          break;
        case 'turn':
          showBanner(FEEDBACK.turn, 'info', undefined, 800);
          break;
        case 'ready':
          // after the bend ("picked" came first) or after the turn at the top
          say(justPicked ? ANNOUNCE.picked(needText(e.next)) : ANNOUNCE.turn(needText(e.next)));
          justPicked = false;
          break;
        case 'picked':
          justPicked = true;
          showBanner(FEEDBACK.picked, 'good', undefined, 800);
          break;
        case 'meleset':
          fx.sinceMiss = 0;
          shakeUntil = performance.now() + 420;
          showBanner(FEEDBACK.meleset, 'bad', e.practice ? `${CAUSE_TEXTS[e.cause]} · ${GUIDE.miss}` : CAUSE_TEXTS[e.cause], 1300);
          say(e.practice ? ANNOUNCE.practiceMeleset(e.cause) : ANNOUNCE.meleset(e.cause, e.count, melesetLimit(s.difficulty)));
          break;
        case 'practiceDone':
          // after the clear's banner
          timers.push(window.setTimeout(() => showBanner(GUIDE.done, 'good', GUIDE.doneSub, 1600), 1300));
          timers.push(window.setTimeout(() => say(ANNOUNCE.practiceDone), 1400));
          guidedDone.current?.();
          break;
        case 'ambil':
          if (e.auto) say(ANNOUNCE.autoAmbil);
          break;
        case 'clear': {
          fx.sinceClear = 0;
          showBanner(`Kotak ${e.box} selesai!`, 'good', `+${e.total}`, 1300);
          say(ANNOUNCE.clear(e.box, e.total));
          break;
        }
        case 'target':
          say(ANNOUNCE.target(e.box));
          break;
        case 'sawahStart':
          showBanner('Bonus sawah!', 'good', undefined, 1600);
          say(ANNOUNCE.sawahStart);
          break;
        case 'sawah':
          if (e.box) {
            fx.sinceClear = 0;
            showBanner(FEEDBACK.sawah, 'good', `Kotak ${e.box} · +${e.points}`, 1600);
          }
          say(ANNOUNCE.sawah(e.box, e.points));
          break;
        case 'over': {
          const stars = starsFor(s.score, s.difficulty);
          const best = s.assist ? null : recordBest(s.province, s.difficulty, s.score);
          timers.push(window.setTimeout(() => say(ANNOUNCE.over(s.score, s.cleared)), 400));
          const res: GameResult = {
            score: s.score,
            cleared: s.cleared,
            sawah: s.sawah,
            bestStreak: s.bestStreak,
            seconds: s.time,
            stars,
            complete: s.complete,
            assist: s.assist,
            best: best ? best.best : null,
            isNew: best ? best.isNew : false,
          };
          timers.push(window.setTimeout(() => setResult(res), END_DELAY_MS + (s.complete ? 900 : 0)));
          break;
        }
        default:
          break;
      }
    };

    let lastHud = '';
    // Phase 43: the hint line keeps the last need while hopping / turning; the glow starts after the difficulty's delay
    let lastHint: string = HINT.aim(1);
    let needKey = '';
    let needSince = 0;
    const hintDelay = DIFFICULTY[settings.difficulty].hint;
    const sync = () => {
      if (skipGuideRef.current) {
        skipGuideRef.current = false;
        if (s.practice) {
          s.practice = false;
          guidedDone.current?.();
        }
      }
      const need = s.trip ? nextNeed(s.trip) : null;
      let hint = lastHint;
      if (s.phase === 'aim') hint = HINT.aim(s.target);
      else if (s.phase === 'sawahAim') hint = HINT.sawah;
      else if (s.phase === 'flight' || s.phase === 'sawahFlight') hint = HINT.flight;
      else if (s.phase === 'pause') hint = HINT.pause;
      else if (need !== null && s.trip) {
        const t = s.trip;
        const to = need === 'ambil' ? null : nextRow(t.pos, t.dir, t.target, t.holding);
        hint = HINT.next(need, to !== null && to > 0 ? rowName(to, t.target, t.holding) : null);
      }
      lastHint = hint;
      const key = need === null ? '' : `${need}:${s.trip?.pos}:${s.trip?.dir}:${s.trip?.holding}`;
      if (key !== needKey) {
        needKey = key;
        needSince = s.time;
      }
      const delay = s.practice ? 0 : hintDelay;
      const glow = need !== null && delay !== null && s.time - needSince >= delay - 1e-9;
      const [ox, oy] = toScreen(L, THROW_ORIGIN[0], THROW_ORIGIN[1]);
      const h: Hud = {
        score: s.score,
        meleset: s.meleset,
        target: Math.min(9, s.target),
        phase: s.phase,
        need,
        hint,
        glow,
        practice: s.practice,
        orient: L.orient,
        origin: [Math.round(ox), Math.round(oy)],
      };
      phaseRef.current = s.phase;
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
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      fx.reduced = reducedRef.current;
      const aim = aimRef.current;
      if (!pausedRef.current && !s.over) {
        // the keyboard's power runs up and down while Space is held
        if (aim.charging) {
          aim.chargeT += dt;
          const u = (aim.chargeT % POWER_PERIOD) / POWER_PERIOD;
          aim.power = u < 0.5 ? u * 2 : 2 - u * 2;
        }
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
      if (s.phase !== 'aim' && s.phase !== 'sawahAim') {
        aim.active = false;
        aim.charging = false;
        aim.drag = null;
        aim.pull = null;
      }
      aim.guide = s.phase === 'sawahAim' ? 0 : guideFor(s.difficulty, s.assist);
      refreshCast(cast);
      stepCast(cast, dt);
      updateEffects(fx, dt, pausedRef.current);
      let t = '';
      if (now < shakeUntil && !reducedRef.current) {
        const k = (shakeUntil - now) / 420;
        t = `translate(${(Math.sin(now * 0.09) * 6 * k).toFixed(1)}px, ${(Math.cos(now * 0.11) * 3 * k).toFixed(1)}px)`;
      }
      if (t !== transform) {
        layer.style.transform = t;
        transform = t;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawLive(ctx, s, L, cast, fx, aim);
      sync();
      if (debug) {
        fpsTimes.push(now);
        while (fpsTimes.length && now - fpsTimes[0] > 2000) fpsTimes.shift();
        const fps = fpsTimes.length > 1 ? ((fpsTimes.length - 1) * 1000) / (fpsTimes[fpsTimes.length - 1] - fpsTimes[0]) : 0;
        if (Math.abs(fps - fpsShown) >= 0.5 && fpsRef.current) {
          fpsShown = fps;
          fpsRef.current.textContent = `${fps.toFixed(1)} fps · dpr ${dpr} · ${Math.round(L.w * dpr)}x${Math.round(L.h * dpr)} · ${L.orient}`;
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
    say(ANNOUNCE.start);

    const hook = debug
      ? {
          state: () => cloneGame(s),
          /** The documented typical player plays (recordings, measurements); false stops it. */
          autoplay: (on: boolean) => {
            autoplay = on ? createSimPlayer(seed + 17) : null;
          },
          input: (i: Input) => queueRef.current.push(i),
          /** A throw aimed exactly at a box's centre (tests). */
          throwAt: (box: number, offset: [number, number] = [0, 0]) => {
            const [x, y] = boxCenter(box);
            const a = aimAt(x + offset[0], y + offset[1]);
            queueRef.current.push({ type: 'throw', angle: a.angle, power: powerFor(a.distance, s.surface) });
          },
          /** Sets the target (tests: a trip to a given box) while aiming. */
          setTarget: (box: number) => {
            if (s.phase === 'aim') s.target = box;
          },
          /** Jumps to the bonus sawah throw (tests: as if all nine boxes were cleared). */
          toSawah: () => {
            if (s.phase !== 'aim') return;
            s.cleared = 9;
            s.target = 10;
            s.phase = 'sawahAim';
          },
          fps: () => (fpsTimes.length > 1 ? ((fpsTimes.length - 1) * 1000) / (fpsTimes[fpsTimes.length - 1] - fpsTimes[0]) : 0),
          layout: () => L,
          /** Offline WAV of the game so far (base64, 48 kHz stereo; WAV time 0 = the game's start). */
          renderWav: async () => {
            const [{ renderOffline, toBase64 }, { runCueSheet, engklekSoundList }] = await Promise.all([import('@/lib/audio/offline'), import('@/lib/games/engklek/sound')]);
            const cues = runCueSheet(record, s.surface, starsFor(s.score, s.difficulty));
            const seconds = Math.max(5, (cues.length ? cues[cues.length - 1].at / 1000 : s.time) + 6);
            const out = await renderOffline({ cues, sounds: engklekSoundList(), seconds });
            return { wav: toBase64(out.wav), seconds, cues: out.cues, peakVoices: out.peakVoices };
          },
        }
      : null;
    if (hook) (window as unknown as { __nlEngklek?: unknown }).__nlEngklek = hook;

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      for (const t of timers) window.clearTimeout(t);
      document.removeEventListener('visibilitychange', onVisibility);
      if (hook) delete (window as unknown as { __nlEngklek?: unknown }).__nlEngklek;
    };
    // The game restarts through `key` (seed); settings and the character are fixed for a game.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- keyboard -----------------------------------------------------------------------------------------------------
  useEffect(() => {
    const blocked = (e: KeyboardEvent) => {
      if (dialogOpen || tutorialOpen || result) return true;
      const t = e.target as HTMLElement | null;
      return !!t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || !!t.closest('dialog'));
    };
    const onKey = (e: KeyboardEvent) => {
      if (blocked(e)) return;
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        setUserPaused((p) => !p);
        return;
      }
      if (userPaused) return;
      const phase = phaseRef.current;
      const aim = aimRef.current;
      if (phase === 'aim' || phase === 'sawahAim') {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          const dir = e.key === 'ArrowLeft' ? -1 : 1;
          aim.angle = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, aim.angle + dir * KEY_TURN));
          aim.active = true;
          return;
        }
        // Phase 42: the power step by step (the guide shows it); Enter throws with it
        if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !aim.charging) {
          e.preventDefault();
          aim.power = Math.round(Math.max(0, Math.min(1, aim.power + (e.key === 'ArrowUp' ? 1 : -1) * KEY_POWER_STEP)) * 100) / 100;
          aim.pull = null;
          aim.active = true;
          sound.current?.unlock();
          return;
        }
        if (e.key === 'Enter' && !aim.charging && aim.active && !(e.target as HTMLElement | null)?.closest('button, a')) {
          e.preventDefault();
          if (!e.repeat) release();
          return;
        }
        if (e.key === ' ') {
          e.preventDefault();
          if (e.repeat || aim.charging) return;
          aim.active = true;
          aim.charging = true;
          aim.chargeT = 0;
          aim.power = 0;
          aim.pull = null;
          sound.current?.unlock();
        }
        return;
      }
      if (phase !== 'trip') return;
      const k = e.key.toLowerCase();
      if (k === 'a' || k === '1') {
        e.preventDefault();
        if (!e.repeat) press(1);
      } else if (k === 's' || k === '2') {
        e.preventDefault();
        if (!e.repeat) press(2);
      } else if (e.key === ' ') {
        e.preventDefault();
        if (!e.repeat) ambil();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key !== ' ') return;
      const aim = aimRef.current;
      if (aim.charging) {
        e.preventDefault();
        release();
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [dialogOpen, tutorialOpen, result, userPaused, press, ambil, release, sound]);

  // ---- pointer: drag back to throw ----------------------------------------------------------------------------------
  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (pausedRef.current || !(phaseRef.current === 'aim' || phaseRef.current === 'sawahAim')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    sound.current?.unlock();
    const a = aimRef.current;
    a.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    a.active = false;
    a.pull = [0, 0];
    a.power = 0;
  };
  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const a = aimRef.current;
    if (!a.drag || a.drag.id !== e.pointerId) return;
    const L = layoutRef.current;
    const px = e.clientX - a.drag.x;
    const py = e.clientY - a.drag.y;
    const len = Math.hypot(px, py);
    a.pull = [px, py];
    if (len < MIN_PULL) {
      a.active = false;
      return;
    }
    // the throw goes the other way from the pull
    const [cx, cy] = screenToCourtVector(L, -px, -py);
    a.angle = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, Math.atan2(cx, cy)));
    a.power = Math.min(1, (len - MIN_PULL) / (maxPull(L) - MIN_PULL));
    a.active = true;
  };
  const onPointerUp = (e: React.PointerEvent<HTMLElement>) => {
    const a = aimRef.current;
    if (!a.drag || a.drag.id !== e.pointerId) return;
    if (a.active) release();
    a.drag = null;
    a.pull = null;
    a.active = false;
  };

  const needAmbil = hud.phase === 'trip' && hud.need === 'ambil';
  const tripOn = hud.phase === 'trip' && !paused;
  const glowOn = (n: Feet | 'ambil') => tripOn && hud.glow && hud.need === n;
  // a gold ring and halo (no opacity pulse: it made the needed button look fainter than the other one)
  const glowClass = 'ring-4 ring-[#F7D36A] ring-offset-2 ring-offset-background shadow-[0_0_22px_rgba(247,211,106,0.85)]';
  const bigButton =
    'flex min-h-[56px] min-w-0 flex-1 items-center justify-center rounded-2xl px-3 text-lg font-extrabold shadow-md transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-ring disabled:opacity-45 short:min-h-[48px] short:text-base';

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col"
      data-testid="engklek-play"
      data-paused={paused ? '1' : '0'}
      data-over={result ? '1' : ''}
      data-phase={hud.phase}
      data-target={hud.target}
      data-meleset={hud.meleset}
      data-need={hud.need ?? ''}
    >
      <div className="flex flex-wrap items-center gap-x-2">
        <div className="flex w-full items-center gap-1 short:order-last short:w-auto">
          {title}
          {tools}
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-2 px-1 py-1 text-foreground short:py-0" data-testid="engklek-hud">
          <FlatCharacter province={settings.province} gender={character.gender} skinTone={character.skinTone} crop="bust" className="h-9 w-9 shrink-0 rounded-full bg-primary/10 max-[380px]:hidden" label={UI.player} />
          <p className="shrink-0 whitespace-nowrap text-sm font-extrabold sm:text-base" data-testid="engklek-score">
            {UI.score}: {hud.score.toLocaleString('id-ID')}
          </p>
          <p className="flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-bold sm:text-base" data-testid="engklek-meleset">
            {UI.meleset} {UI.melesetCount(hud.meleset, maxMeleset)}
            <span className="flex gap-0.5" aria-hidden>
              {Array.from({ length: maxMeleset }, (_, i) => (
                <span key={i} className={`inline-block h-2.5 w-2.5 rounded-full border border-[#7A1E14] ${i < hud.meleset ? 'bg-[#C8382C]' : 'bg-transparent'}`} />
              ))}
            </span>
          </p>
          <p className="min-w-0 truncate whitespace-nowrap text-xs font-semibold text-muted-foreground sm:text-sm" data-testid="engklek-target">
            {hud.phase === 'sawahAim' || hud.phase === 'sawahFlight' ? 'Bonus sawah' : `${UI.target} ${hud.target}`}
          </p>
          {hud.practice && (
            <span className="shrink-0 whitespace-nowrap rounded-full bg-[#F7D36A] px-1.5 py-0.5 text-[10px] font-bold text-[#2A1A0E]" data-testid="engklek-practice">
              {GUIDE.badge}
            </span>
          )}
          {settings.assist && (
            <span className="shrink-0 whitespace-nowrap rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold text-accent-foreground max-sm:sr-only" data-testid="engklek-assist-on">
              {UI.assistOn}
            </span>
          )}
          <button
            type="button"
            onClick={() => setUserPaused((p) => !p)}
            className="ml-auto inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-border bg-card text-card-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={userPaused ? UI.resume : UI.pause}
            aria-keyshortcuts="P Escape"
            data-testid="engklek-pause"
            disabled={!!result}
          >
            {userPaused ? <Play className="h-5 w-5" aria-hidden /> : <Pause className="h-5 w-5" aria-hidden />}
          </button>
        </div>
      </div>

      <div ref={wrapRef} className="relative min-h-0 flex-1 touch-none select-none overflow-hidden rounded-xl" data-testid="engklek-field">
        <div ref={layerRef} className="absolute inset-0">
          <canvas ref={bgRef} className="absolute inset-0 h-full w-full" aria-hidden />
          <canvas ref={liveRef} className="absolute inset-0 h-full w-full" aria-hidden />
        </div>
        {/* While aiming the whole court is the throwing area: drag back and release (keys: arrows + Space). */}
        <div
          role="application"
          tabIndex={aiming && !paused ? 0 : -1}
          aria-label={UI.aimArea(hud.target, hud.phase === 'sawahAim')}
          aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Enter Space"
          aria-disabled={!aiming}
          className={`absolute inset-0 rounded-xl focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ring ${aiming ? 'cursor-grab active:cursor-grabbing' : ''}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          data-testid="engklek-court"
        />
        {hud.practice && !paused && <Coach hud={hud} reducedMotion={reducedMotion} onSkip={() => (skipGuideRef.current = true)} />}
        {banner && (
          <p
            key={banner.key}
            aria-hidden
            className={`pointer-events-none absolute inset-x-0 top-[22%] mx-auto w-fit max-w-[90%] rounded-2xl px-5 py-2 text-center text-2xl font-extrabold shadow-lg sm:text-3xl ${
              banner.tone === 'bad' ? 'bg-[#7A1E14]/90 text-[#FFE7B0]' : 'bg-[#2A1A0E]/90 text-[#F7D36A]'
            }`}
            data-testid="engklek-banner"
          >
            {banner.text}
            {banner.sub && <span className="block text-sm font-bold text-[#FEF3E2] sm:text-base">{banner.sub}</span>}
          </p>
        )}
        {debug && <p ref={fpsRef} className="pointer-events-none absolute right-2 top-2 rounded bg-black/60 px-2 py-0.5 font-mono text-[11px] text-white" data-testid="engklek-fps" />}
        {userPaused && !result && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/45 p-4" data-testid="engklek-paused">
            <div className="rounded-2xl border border-border bg-card p-5 text-center text-card-foreground shadow-2xl">
              <h2 className="text-xl font-extrabold">{UI.paused}</h2>
              <p className="mt-1 max-w-xs text-xs text-muted-foreground">{UI.keysHint}</p>
              <div className="mt-3 flex justify-center gap-2">
                <button type="button" autoFocus onClick={() => setUserPaused(false)} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus:outline-none focus-visible:ring-4 focus-visible:ring-ring" data-testid="engklek-resume">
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

      {/* Phase 43: what to do next, always in words (the glow is never the only cue) */}
      <p className="truncate px-2 pt-1.5 text-center text-sm font-bold text-foreground short:pt-0.5 short:text-xs" data-testid="engklek-hint" data-glow={hud.glow ? '1' : '0'}>
        {hud.hint}
      </p>
      {/* The two big buttons, always at the bottom; "Ambil" appears between them when the gacuk is to be picked up. */}
      <div className="flex gap-2 px-1 pb-1 pt-1.5 short:pt-1" data-testid="engklek-buttons">
        <button type="button" onClick={() => press(1)} disabled={!tripOn} aria-keyshortcuts="A 1" className={`${bigButton} bg-[#2A1A0E] text-[#FEF3E2] hover:bg-[#3d2817] dark:bg-[#FEF3E2] dark:text-[#2A1A0E] dark:hover:bg-[#f3e2c8] ${glowOn(1) ? glowClass : ''}`} data-testid="engklek-one" data-glow={glowOn(1) ? '1' : '0'}>
          {BUTTONS.one}
        </button>
        {needAmbil && (
          <button type="button" onClick={ambil} disabled={!tripOn} aria-keyshortcuts="Space" className={`${bigButton} bg-[#A8321F] text-white hover:bg-[#8f2a1a] ${glowOn('ambil') ? glowClass : ''}`} data-testid="engklek-ambil" data-glow={glowOn('ambil') ? '1' : '0'}>
            {BUTTONS.ambil}
          </button>
        )}
        <button type="button" onClick={() => press(2)} disabled={!tripOn} aria-keyshortcuts="S 2" className={`${bigButton} bg-[#2A1A0E] text-[#FEF3E2] hover:bg-[#3d2817] dark:bg-[#FEF3E2] dark:text-[#2A1A0E] dark:hover:bg-[#f3e2c8] ${glowOn(2) ? glowClass : ''}`} data-testid="engklek-two" data-glow={glowOn(2) ? '1' : '0'}>
          {BUTTONS.two}
        </button>
      </div>
      <p className="sr-only" aria-live="polite" data-testid="engklek-live">
        {announcement}
      </p>
    </div>
  );
}

/**
 * Phase 43: the guided turn's coach. While aiming, a hand starts at the throwing spot and pulls back (towards the
 * player: down in portrait, left when the court lies sideways), then lets go; with reduced motion it stands still beside
 * an arrow. On the trip a short card says "Tekan tombol yang menyala". "Lewati panduan" ends the guided turn.
 */
function Coach({ hud, reducedMotion, onSkip }: { hud: Hud; reducedMotion: boolean; onSkip: () => void }) {
  const aiming = hud.phase === 'aim';
  const trip = hud.phase === 'trip';
  const [ox, oy] = hud.origin;
  const back = hud.orient === 'up' ? { x: 0, y: 1 } : { x: -1, y: 0 };
  return (
    <div className="pointer-events-none absolute inset-0 z-[5]" data-testid="engklek-coach" data-step={aiming ? 'throw' : trip ? 'trip' : 'wait'}>
      {aiming && (
        <>
          <style>{`@keyframes nl-engklek-pull{0%{transform:translate(0,0);opacity:0}12%{opacity:1}60%{transform:translate(${back.x * 56}px,${back.y * 56}px)}72%{transform:translate(${back.x * 56}px,${back.y * 56}px);opacity:1}90%,100%{transform:translate(0,0);opacity:0}}`}</style>
          <span
            className="absolute flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
            style={{ left: ox, top: Math.max(24, oy - (hud.orient === 'up' ? 40 : 0)) }}
            aria-hidden
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#F7D36A]/90 text-[#2A1A0E] shadow-lg" style={reducedMotion ? undefined : { animation: 'nl-engklek-pull 1.8s ease-in-out infinite' }}>
              <Hand className="h-7 w-7" aria-hidden />
            </span>
          </span>
        </>
      )}
      {(aiming || trip) && (
        // on the trip in portrait the card moves to the grass beside the court, so the boxes the player hops on stay visible
        <div
          className={`absolute rounded-2xl bg-[#2A1A0E]/90 px-3 py-2 text-center text-[#FEF3E2] shadow-lg short:top-1 short:py-1 ${
            trip && hud.orient === 'up' ? 'left-2 top-2 w-[7.5rem] px-2' : 'inset-x-2 top-2 mx-auto max-w-sm'
          }`}
        >
          <p className="text-sm font-extrabold" data-testid="engklek-coach-title">
            {aiming ? GUIDE.throwTitle : GUIDE.tripTitle}
            {reducedMotion && aiming && <span aria-hidden>{hud.orient === 'up' ? ' ↓' : ' ←'}</span>}
          </p>
          <p className={`text-xs short:hidden ${trip && hud.orient === 'up' ? 'hidden' : ''}`}>{aiming ? GUIDE.throwText : hud.need === 'ambil' ? GUIDE.ambilText : GUIDE.tripText}</p>
          <button type="button" onClick={onSkip} className="pointer-events-auto mt-1 min-h-[44px] rounded-lg px-3 text-xs font-bold text-[#F7D36A] underline underline-offset-2 hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F7D36A] short:mt-0" data-testid="engklek-coach-skip">
            {GUIDE.skip}
          </button>
        </div>
      )}
    </div>
  );
}

function EndScreen({ result, settings, onRestart, onChangeProvince }: { result: GameResult; settings: EngklekSettings; onRestart: () => void; onChangeProvince: () => void }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  const tiles: [string, string, string][] = [
    [UI.score, result.score.toLocaleString('id-ID'), 'engklek-end-score'],
    [END_TEXT.cleared, `${result.cleared}/9`, 'engklek-end-cleared'],
    [END_TEXT.sawah, result.sawah ? `Kotak ${result.sawah}` : END_TEXT.sawahNone, 'engklek-end-sawah'],
    [END_TEXT.streak, String(result.bestStreak), 'engklek-end-streak'],
  ];
  return (
    <div className="absolute inset-0 z-10 overflow-y-auto bg-black/50 p-3" data-testid="engklek-end">
      <section className="mx-auto w-full max-w-lg rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-2xl sm:p-5" aria-labelledby="engklek-end-title">
        <h2 id="engklek-end-title" ref={ref} tabIndex={-1} className="text-2xl font-extrabold text-primary-text focus:outline-none">
          {result.complete ? END_TEXT.titleDone : END_TEXT.titleOut(melesetLimit(settings.difficulty))}
        </h2>
        <p className="text-xs text-muted-foreground">
          {PROVINCE_NAMES[settings.province]} · {endSummary(result.score, result.cleared)} {END_TEXT.time} {Math.round(result.seconds)} detik.
        </p>
        <div className="mt-2 flex items-center gap-1" role="img" aria-label={END_TEXT.stars(result.stars)} data-testid="engklek-stars" data-stars={result.stars}>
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
        <p className="mt-2 flex items-center gap-1.5 text-sm" data-testid="engklek-best">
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
          <button type="button" onClick={onRestart} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus:outline-none focus-visible:ring-4 focus-visible:ring-ring" data-testid="engklek-again">
            <RotateCcw className="h-4 w-4" aria-hidden /> {UI.restart}
          </button>
          <button type="button" onClick={onChangeProvince} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring" data-testid="engklek-change">
            <Settings2 className="h-4 w-4" aria-hidden /> {UI.changeProvince}
          </button>
        </div>
        <section className="mt-4 rounded-xl border border-border p-3" aria-labelledby="engklek-end-about">
          <h3 id="engklek-end-about" className="text-sm font-bold uppercase tracking-wide text-muted-foreground">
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
