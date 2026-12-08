'use client';

/**
 * One round of Dapur Rasa (Phase 39): the kitchen view. Two stacked canvases (the static warung, redrawn on resize,
 * theme or province change; the live layer every frame) and, exactly over the layout's rectangles, real DOM buttons for
 * every tray, station, the plate (drag it onto a customer), the bin and each customer, so touch, mouse, keyboard and
 * screen readers share one geometry (lib/games/dapur-rasa/layout.ts). The HUD is DOM: the cook (the user's character
 * in the province's costume), "Skor", the timer, three hearts, the combo, the pause button.
 *
 * The engine runs at a fixed 1/60 s step from an accumulator (at most 30 steps per frame); inputs queue and are applied
 * at the next step. Pauses: the pause button / Space / Esc, a hidden tab, the tutorial, a dialog. Keys: 1..9 trays then
 * stations, arrows choose a customer (focus moves to its button, Enter serves), Enter serves the chosen customer,
 * Backspace empties the plate, Space pauses. Everything important is announced in a polite live region.
 *
 * Phase 43 (Sulit): two plates (tap one, or Q / Tab, to choose; trays and stoves fill the chosen one; a tap on a
 * customer serves it, a drag serves the dragged one) and a third stove (key 0). Shift+Tab is never taken, so the
 * keyboard can always leave the kitchen. Time up: "Waktu habis!" for 1.2 s (kentongan + gong), then the end screen.
 */
import { Heart, Pause, Play, RotateCcw, Settings2, Star, Trophy } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatCharacter } from '@/components/character/FlatCharacter';
import type { CharacterChoice } from '@/lib/character/types';
import { cloneGame, createGame, stationMethods, stepGame, timeLeft } from '@/lib/games/dapur-rasa/engine';
import { computeLayout, inside, stationKey, type SceneLayout } from '@/lib/games/dapur-rasa/layout';
import { DIFFICULTY, LIVES, ROUND_SECONDS, STEP, starsFor } from '@/lib/games/dapur-rasa/rules';
import { TIME_UP_SECONDS } from '@/lib/games/dapur-rasa/sound';
import { recordBest } from '@/lib/games/dapur-rasa/settings';
import type { DapurSettings } from '@/lib/games/dapur-rasa/settings';
import { createRoundPlayer } from '@/lib/games/dapur-rasa/sim-player';
import {
  ANNOUNCE,
  END_TEXT,
  FEEDBACK,
  MENUS,
  METHOD_TEXTS,
  STATION_STATE,
  UI,
  componentName,
  dishName,
  endSummary,
  formatClock,
  livesText,
  overTitle,
  recipeText,
} from '@/lib/games/dapur-rasa/texts';
import type { GameEvent, GameState, Input, OverReason } from '@/lib/games/dapur-rasa/types';
import { DishPicture } from './DishPicture';
import { coinsTo, createEffects, createLiveArt, drawLive, floatText, popAt, shake, stepLooks, updateEffects } from './render';
import { Tutorial } from './Tutorial';
import { drawWarung } from './warung-art';
import type { DapurSoundApi } from './use-dapur-sound';

const DPR_CAP = 2;
const MAX_STEPS_PER_FRAME = 30;
/**
 * Phase 40: the live canvas's backing store is at most this many device pixels (its CSS size is unchanged; the image
 * is scaled up a little on very large canvases). `?debug=1&cap=<megapixels>` overrides it for measurements.
 */
export const LIVE_CANVAS_MAX_MP = 1.6;

/** The live layer's pixel ratio: the device's (≤ DPR_CAP), lowered so the backing store stays under `maxMp`. */
export function liveRatio(cssW: number, cssH: number, dpr: number, maxMp: number = LIVE_CANVAS_MAX_MP): number {
  const area = Math.max(1, cssW * cssH);
  return Math.min(dpr, Math.sqrt((maxMp * 1e6) / area));
}

function isDarkTheme(): boolean {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
}

export interface RoundResult {
  reason: OverReason;
  score: number;
  served: string[];
  bestCombo: number;
  stars: 0 | 1 | 2 | 3;
  best: number;
  isNew: boolean;
}

interface Props {
  settings: DapurSettings;
  seed: number;
  character: CharacterChoice;
  reducedMotion: boolean;
  debug: boolean;
  dialogOpen: boolean;
  /** Phase 43: told when the round ends (true) or a new one runs (false), for the back link. */
  onOver?: (over: boolean) => void;
  showTutorial: boolean;
  onTutorialDone: () => void;
  sound: { current: DapurSoundApi | null };
  /** The page's title (or back link) and tool buttons: one row with the HUD on short screens, above it otherwise. */
  title?: React.ReactNode;
  tools?: React.ReactNode;
  onRestart: () => void;
  onChangeProvince: () => void;
}

interface Hud {
  score: number;
  clock: string;
  lives: number;
  combo: number;
  jamSibuk: boolean;
}

interface SeatInfo {
  dish: string;
  special: boolean;
  guest: boolean;
  waiting: boolean;
  share: number;
}

const btnReset = 'absolute rounded-xl bg-transparent focus:outline-none focus-visible:ring-4 focus-visible:ring-ring active:bg-black/10';

export function DapurRasaPlay({ settings, seed, character, reducedMotion, debug, dialogOpen, onOver, showTutorial, onTutorialDone, sound, title, tools, onRestart, onChangeProvince }: Props) {
  const menu = MENUS[settings.province];
  const methods = useMemo(() => stationMethods(menu, settings.difficulty), [menu, settings.difficulty]);
  const plateCount = DIFFICULTY[settings.difficulty].plates;
  const wrapRef = useRef<HTMLDivElement>(null);
  const bgRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const fpsRef = useRef<HTMLParagraphElement>(null);
  const seatBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const queueRef = useRef<Input[]>([]);
  const gameRef = useRef<GameState | null>(null);
  const dragRef = useRef<{ id: number; plate: number; x0: number; y0: number; x: number; y: number; moving: boolean } | null>(null);
  const selectedRef = useRef<number | null>(null);

  const [layout, setLayout] = useState<SceneLayout | null>(null);
  const [hud, setHud] = useState<Hud>({ score: 0, clock: formatClock(ROUND_SECONDS), lives: LIVES, combo: 0, jamSibuk: false });
  const [seats, setSeats] = useState<(SeatInfo | null)[]>([null, null, null]);
  const [stations, setStations] = useState<string[]>(() => methods.map(() => 'idle'));
  const [plates, setPlates] = useState<string[][]>(() => Array.from({ length: plateCount }, () => []));
  const [active, setActive] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [userPaused, setUserPaused] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(showTutorial);
  const [announcement, setAnnouncement] = useState('');
  const [banner, setBanner] = useState<string | null>(null);
  const [timeUp, setTimeUp] = useState(false);
  const [result, setResult] = useState<RoundResult | null>(null);
  useEffect(() => {
    onOver?.(!!result);
  }, [result, onOver]);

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
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  const queue = useCallback((input: Input) => {
    if (pausedRef.current) return;
    sound.current?.unlock();
    queueRef.current.push(input);
  }, [sound]);

  // ---- the loop ----------------------------------------------------------------------------------------------------
  useEffect(() => {
    const wrap = wrapRef.current;
    const bg = bgRef.current;
    const live = liveRef.current;
    if (!wrap || !bg || !live) return;
    const ctx = live.getContext('2d');
    const bctx = bg.getContext('2d');
    if (!ctx || !bctx) return;
    const s = createGame({ province: settings.province, difficulty: settings.difficulty, seed });
    gameRef.current = s;
    const art = createLiveArt();
    const fx = createEffects(reducedRef.current);
    let L = computeLayout(1, 1, menu.trays.length, methods.length, plateCount);
    let timeUpTimer = 0;
    let dpr = 1;
    /** Phase 40: the live layer's own ratio (liveRatio). */
    let liveDpr = 1;
    const capParam = debug ? Number(new URLSearchParams(window.location.search).get('cap')) : NaN;
    const capMp = Number.isFinite(capParam) && capParam > 0 ? capParam : LIVE_CANVAS_MAX_MP;
    let dark = isDarkTheme();
    let autoplay: ((g: Readonly<GameState>) => Input[]) | null = null;
    // ?debug=1: the round's events, for the offline WAV render
    const record: { t: number; event: GameEvent }[] = [];

    const drawStatic = () => {
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bctx.clearRect(0, 0, L.w, L.h);
      drawWarung(bctx, menu, L, dark, settings.province, methods);
    };
    const resize = () => {
      const r = wrap.getBoundingClientRect();
      dpr = Math.min(DPR_CAP, window.devicePixelRatio || 1);
      L = computeLayout(Math.max(1, Math.round(r.width)), Math.max(1, Math.round(r.height)), menu.trays.length, methods.length, plateCount);
      bg.width = Math.round(L.w * dpr);
      bg.height = Math.round(L.h * dpr);
      liveDpr = liveRatio(L.w, L.h, dpr, capMp);
      live.width = Math.round(L.w * liveDpr);
      live.height = Math.round(L.h * liveDpr);
      art.plates = [];
      for (const l of art.looks.values()) l.ticket = null;
      drawStatic();
      setLayout(L);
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
        for (const l of art.looks.values()) l.ticket = null;
        drawStatic();
      }
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    const say = (text: string) => setAnnouncement(text);
    const seatCentre = (k: number) => {
      const st = L.seats[k];
      return { x: st.x, y: st.bubble.y + st.bubble.h + 18 };
    };
    const handle = (e: GameEvent) => {
      sound.current?.event(e, s);
      if (debug) record.push({ t: s.time, event: e });
      switch (e.type) {
        case 'arrive':
          say(ANNOUNCE.arrive(e.seat, dishName(menu.province, e.customer.dish), recipeText(menu.province, e.customer.dish), e.customer.special, e.customer.costume !== menu.province));
          break;
        case 'add': {
          const p = L.plates[e.plate] ?? L.plate;
          popAt(fx, p.x + p.w / 2, p.y + p.h / 2, undefined, e.plate);
          say(ANNOUNCE.add(componentName(menu.province, e.component), s.plates[e.plate].length, s.plates.length > 1 ? e.plate : undefined));
          break;
        }
        case 'plate':
          say(ANNOUNCE.plate(e.plate, s.plates[e.plate].map((c) => componentName(menu.province, c)).join(', ')));
          break;
        case 'lifeBack': {
          const p = L.plate;
          floatText(fx, p.x + p.w / 2, p.y - 8, FEEDBACK.lifeBack, '#FF9C8A');
          say(ANNOUNCE.lifeBack(DIFFICULTY[s.difficulty].lifeBack ?? 0, e.lives));
          break;
        }
        case 'refused': {
          const text = FEEDBACK[e.reason];
          const r = e.reason === 'notReady' ? L.stations[e.index] : e.reason === 'stationBusy' ? L.trays[e.index] : (L.plates[s.active] ?? L.plate);
          if (r) floatText(fx, r.x + r.w / 2, r.y + 10, text, '#FEF3E2');
          say(text);
          break;
        }
        case 'cookStart':
          say(ANNOUNCE.cookStart(componentName(menu.province, e.component)));
          break;
        case 'cooked': {
          const r = L.stations[e.station];
          if (r) floatText(fx, r.x + r.w / 2, r.y - 6, FEEDBACK.ready, '#9BE3A6');
          say(ANNOUNCE.cooked(componentName(menu.province, e.component)));
          break;
        }
        case 'burnt': {
          const r = L.stations[e.station];
          if (r) floatText(fx, r.x + r.w / 2, r.y - 6, FEEDBACK.burnt, '#C9C9CF');
          say(ANNOUNCE.burnt(componentName(menu.province, e.component)));
          break;
        }
        case 'binned':
          say(FEEDBACK.binned);
          break;
        case 'trash':
          say(FEEDBACK.trash);
          break;
        case 'serveOk': {
          const c = seatCentre(e.seat);
          floatText(fx, c.x, c.y, `+${e.score.total}`, '#F7D36A');
          coinsTo(fx, c.x, c.y, 26, 8, Math.min(8, 3 + Math.floor(e.score.total / 120)));
          say(ANNOUNCE.serveOk(dishName(menu.province, e.dish), e.score.total, e.combo));
          break;
        }
        case 'serveWrong': {
          const c = seatCentre(e.seat);
          floatText(fx, c.x, c.y, FEEDBACK.wrong, '#FF9C8A');
          shake(fx);
          say(ANNOUNCE.serveWrong(dishName(menu.province, e.dish), e.lives));
          break;
        }
        case 'leave':
          say(ANNOUNCE.leave(e.seat, dishName(menu.province, e.dish)));
          break;
        case 'jamSibuk':
          say(ANNOUNCE.jamSibuk);
          setBanner(UI.jamSibuk);
          window.setTimeout(() => setBanner(null), 2600);
          break;
        case 'over': {
          const stars = starsFor(s.score, s.difficulty, s.served.length);
          const best = recordBest(s.province, s.difficulty, s.score);
          const show = () => {
            setTimeUp(false);
            setResult({ reason: e.reason, score: s.score, served: [...s.served], bestCombo: s.bestCombo, stars, best: best.best, isNew: best.isNew });
            say(`${overTitle(e.reason)} ${endSummary(s.served.length, s.score, s.bestCombo)}`);
          };
          if (e.reason === 'time') {
            // Phase 43: "Waktu habis!" for 1.2 s (the kentongan and the gong), then the end screen
            setBanner(null);
            setTimeUp(true);
            say(UI.timeUp);
            timeUpTimer = window.setTimeout(show, TIME_UP_SECONDS * 1000);
          } else show();
          break;
        }
        case 'vacated':
          break;
      }
    };

    // React mirrors (only set when something changed).
    let lastHud = '';
    let lastSeats = '';
    let lastStations = '';
    let lastPlate = '';
    let lastActive = -1;
    const sync = () => {
      const h: Hud = { score: s.score, clock: formatClock(timeLeft(s)), lives: s.lives, combo: s.combo, jamSibuk: s.jamSibuk };
      const hk = JSON.stringify(h);
      if (hk !== lastHud) {
        lastHud = hk;
        setHud(h);
      }
      const si = s.seats.map((c) => (c ? { dish: c.dish, special: c.special, guest: c.costume !== s.province, waiting: c.state === 'waiting', share: Math.round((c.left / c.patience) * 10) / 10 } : null));
      const sk = JSON.stringify(si);
      if (sk !== lastSeats) {
        lastSeats = sk;
        setSeats(si);
      }
      const stk = s.stations.map((st) => `${st.phase}:${st.item ?? ''}`).join('|');
      if (stk !== lastStations) {
        lastStations = stk;
        setStations(s.stations.map((st) => `${st.phase}:${st.item ?? ''}`));
      }
      const pk = s.plates.map((p) => p.join(',')).join('|');
      if (pk !== lastPlate) {
        lastPlate = pk;
        setPlates(s.plates.map((p) => [...p]));
      }
      if (s.active !== lastActive) {
        lastActive = s.active;
        setActive(s.active);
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
      stepLooks(art, s, dt);
      updateEffects(fx, s, L, dt, pausedRef.current);
      ctx.setTransform(liveDpr, 0, 0, liveDpr, 0, 0);
      const d = dragRef.current;
      drawLive(ctx, s, menu, L, art, fx, { dark, px: liveDpr, selectedSeat: selectedRef.current, drag: d && d.moving ? { x: d.x, y: d.y, plate: d.plate } : null, time: now / 1000 });
      sync();
      if (debug) {
        fpsTimes.push(now);
        while (fpsTimes.length && now - fpsTimes[0] > 2000) fpsTimes.shift();
        const fps = fpsTimes.length > 1 ? ((fpsTimes.length - 1) * 1000) / (fpsTimes[fpsTimes.length - 1] - fpsTimes[0]) : 0;
        if (Math.abs(fps - fpsShown) >= 0.5 && fpsRef.current) {
          fpsShown = fps;
          fpsRef.current.textContent = `${fps.toFixed(1)} fps · dpr ${dpr} · ${Math.round(L.w * dpr)}x${Math.round(L.h * dpr)} · live ${Math.round(L.w * liveDpr)}x${Math.round(L.h * liveDpr)}`;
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

    const hook = debug
      ? {
          state: () => cloneGame(s),
          /** The documented typical player plays (recordings, measurements); false stops it. */
          autoplay: (on: boolean) => {
            autoplay = on ? createRoundPlayer(seed + 17) : null;
          },
          input: (i: Input) => queueRef.current.push(i),
          /** Fast-forwards the round to `t` seconds (with the autoplayer when it is on). */
          skipTo: (t: number) => {
            while (s.time < t && !s.over) {
              const inputs = autoplay ? autoplay(s) : [];
              for (const e of stepGame(s, inputs)) {
                if (e.type === 'over' || e.type === 'jamSibuk') handle(e);
                else record.push({ t: s.time, event: e });
              }
            }
          },
          fps: () => (fpsTimes.length > 1 ? ((fpsTimes.length - 1) * 1000) / (fpsTimes[fpsTimes.length - 1] - fpsTimes[0]) : 0),
          layout: () => L,
          /** Offline WAV of the round so far (base64, 48 kHz stereo; WAV time 0 = the round's start). */
          renderWav: async () => {
            const [{ renderOffline, toBase64 }, { roundCueSheet, dapurSoundList }] = await Promise.all([import('@/lib/audio/offline'), import('@/lib/games/dapur-rasa/sound')]);
            const cues = roundCueSheet(record, methods, starsFor(s.score, s.difficulty, s.served.length));
            const seconds = Math.max(5, (cues.length ? cues[cues.length - 1].at / 1000 : s.time) + 6);
            const out = await renderOffline({ cues, sounds: dapurSoundList(methods), seconds });
            return { wav: toBase64(out.wav), seconds, cues: out.cues, peakVoices: out.peakVoices };
          },
        }
      : null;
    if (hook) (window as unknown as { __nlDapur?: unknown }).__nlDapur = hook;

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timeUpTimer);
      ro.disconnect();
      mo.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      if (hook) delete (window as unknown as { __nlDapur?: unknown }).__nlDapur;
      gameRef.current = null;
    };
    // The round restarts through `key` (seed); settings and menu are fixed for a round.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- keyboard -----------------------------------------------------------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (dialogOpen || tutorialOpen || result) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.closest('dialog'))) return;
      if (e.key === ' ' || e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        setUserPaused((p) => !p);
        return;
      }
      if (userPaused) return;
      if (/^[0-9]$/.test(e.key)) {
        const i = Number(e.key) - 1;
        const j = methods.findIndex((_, k) => stationKey(menu.trays.length, k) === e.key);
        if (i >= 0 && i < menu.trays.length) queue({ type: 'tray', index: i });
        else if (j >= 0) queue({ type: 'station', index: j });
        e.preventDefault();
        return;
      }
      // Phase 43: Q or Tab switches Sulit's plate (Shift+Tab stays focus navigation, so the keyboard is never trapped)
      if (plateCount > 1 && (e.key === 'q' || e.key === 'Q' || (e.key === 'Tab' && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey))) {
        e.preventDefault();
        const g = gameRef.current;
        if (g) queue({ type: 'plate', index: (g.active + 1) % g.plates.length });
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        queue({ type: 'trash' });
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const g = gameRef.current;
        if (!g) return;
        const occupied = g.seats.map((c, k) => (c && c.state === 'waiting' ? k : -1)).filter((k) => k >= 0);
        if (!occupied.length) return;
        const dir = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
        const cur = selectedRef.current;
        const pos = cur === null ? (dir > 0 ? -1 : occupied.length) : occupied.indexOf(cur);
        const next = occupied[(((pos + dir) % occupied.length) + occupied.length) % occupied.length];
        setSelected(next);
        seatBtnRefs.current[next]?.focus({ preventScroll: true });
        return;
      }
      if (e.key === 'Enter' && !(t && t.tagName === 'BUTTON') && selectedRef.current !== null) {
        e.preventDefault();
        queue({ type: 'serve', seat: selectedRef.current });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialogOpen, tutorialOpen, result, userPaused, menu, methods, plateCount, queue]);

  // ---- drag the plate -----------------------------------------------------------------------------------------------
  const onPlateDown = (e: React.PointerEvent<HTMLButtonElement>, i: number) => {
    if (pausedRef.current || (plates[i]?.length ?? 0) === 0) return;
    const wr = wrapRef.current?.getBoundingClientRect();
    if (!wr) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = { id: e.pointerId, plate: i, x0: e.clientX - wr.left, y0: e.clientY - wr.top, x: e.clientX - wr.left, y: e.clientY - wr.top, moving: false };
  };
  const onPlateMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    const wr = wrapRef.current?.getBoundingClientRect();
    if (!d || d.id !== e.pointerId || !wr) return;
    d.x = e.clientX - wr.left;
    d.y = e.clientY - wr.top;
    if (!d.moving && Math.hypot(d.x - d.x0, d.y - d.y0) > 8) d.moving = true;
  };
  const onPlateUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d || d.id !== e.pointerId || !d.moving || !layout) return;
    const k = layout.seats.findIndex((s) => inside(s.hit, d.x, d.y));
    if (k >= 0) queue({ type: 'serve', seat: k, plate: d.plate });
  };

  const seatLabel = (k: number, info: SeatInfo | null) => {
    if (!info) return `Kursi ${k + 1}: kosong`;
    const dish = dishName(menu.province, info.dish);
    const extra = `${info.special ? `, ${UI.special}` : ''}${info.guest ? `, ${UI.guest}` : ''}`;
    if (!info.waiting) return `Kursi ${k + 1}: ${dish}${extra}`;
    return `Kursi ${k + 1}${extra}: pesan ${dish} (${recipeText(menu.province, info.dish)}), sisa sabar ${Math.round(info.share * 100)} persen. Sajikan isi piring.`;
  };
  const stationLabel = (j: number) => {
    const [phase, item] = stations[j]?.split(':') ?? ['idle', ''];
    const name = METHOD_TEXTS[methods[j]].name;
    const word = STATION_STATE[phase as keyof typeof STATION_STATE] ?? STATION_STATE.idle;
    return `${stationKey(menu.trays.length, j)}: ${name}, ${word}${item ? ` ${componentName(menu.province, item)}` : ''}`;
  };
  const plateLabel = (i: number) => {
    const items = plates[i] ?? [];
    const name = plateCount > 1 ? `${UI.plateN(i)}${i === active ? `, ${UI.plateActive}` : ''}` : UI.plate;
    if (!items.length) return plateCount > 1 ? `${name}: kosong.${i === active ? '' : ' Ketuk untuk memilih.'}` : UI.plateEmpty;
    return `${name}: ${items.map((c) => componentName(menu.province, c)).join(', ')}. ${plateCount > 1 && i !== active ? 'Ketuk untuk memilih, atau seret' : 'Seret'} ke pelanggan untuk menyajikan.`;
  };

  const cook = useMemo(
    () => <FlatCharacter province={settings.province} gender={character.gender} skinTone={character.skinTone} crop="bust" className="h-9 w-9 shrink-0 rounded-full bg-primary/10 max-[380px]:hidden" label={UI.cook} />,
    [settings.province, character.gender, character.skinTone],
  );

  return (
    <div className="relative flex min-h-0 flex-1 flex-col" data-testid="dapur-play" data-paused={paused ? '1' : '0'} data-over={result ? result.reason : ''}>
      {/* toolbar + HUD: two lines, one on short screens (landscape phones) */}
      <div className="flex flex-wrap items-center gap-x-2">
      <div className="flex w-full items-center gap-1 short:order-last short:w-auto">
        {title}
        {tools}
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-2 px-1 py-1 text-foreground short:py-0" data-testid="dapur-hud">
        {cook}
        <p className="shrink-0 whitespace-nowrap text-sm font-extrabold sm:text-base" data-testid="dapur-score">
          {UI.score}: {hud.score.toLocaleString('id-ID')}
        </p>
        <div className="flex min-w-0 flex-1 flex-col items-center leading-none">
          <span className={`font-mono text-2xl font-extrabold tabular-nums ${hud.jamSibuk ? 'text-danger' : ''}`} role="timer" aria-label={`${UI.time} ${hud.clock}`} data-testid="dapur-clock">
            {hud.clock}
          </span>
          {hud.jamSibuk && <span className="whitespace-nowrap text-[10px] font-bold uppercase tracking-wide text-danger sm:text-[11px]">{UI.jamSibuk}</span>}
        </div>
        {hud.combo >= 3 && (
          <span className="shrink-0 whitespace-nowrap rounded-full bg-accent px-1.5 py-0.5 text-[11px] font-bold text-accent-foreground sm:px-2 sm:text-xs" data-testid="dapur-combo">
            <span className="max-sm:sr-only">{UI.combo} </span>×{hud.combo}
          </span>
        )}
        <div className="flex shrink-0 items-center gap-0.5" role="img" aria-label={livesText(hud.lives)} data-testid="dapur-lives" data-lives={hud.lives}>
          {Array.from({ length: LIVES }, (_, i) => (
            <Heart key={i} className={`h-4 w-4 sm:h-5 sm:w-5 ${i < hud.lives ? 'fill-danger text-danger' : 'text-muted-foreground'}`} aria-hidden />
          ))}
        </div>
        <button
          type="button"
          onClick={() => setUserPaused((p) => !p)}
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-border bg-card text-card-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={userPaused ? UI.resume : UI.pause}
          aria-keyshortcuts="Space"
          data-testid="dapur-pause"
          disabled={!!result}
        >
          {userPaused ? <Play className="h-5 w-5" aria-hidden /> : <Pause className="h-5 w-5" aria-hidden />}
        </button>
      </div>
      </div>

      {/* the kitchen */}
      <div ref={wrapRef} className="relative min-h-0 flex-1 touch-none select-none overflow-hidden rounded-xl" data-testid="dapur-kitchen">
        <canvas ref={bgRef} className="absolute inset-0 h-full w-full" aria-hidden />
        <canvas ref={liveRef} className="absolute inset-0 h-full w-full" aria-hidden />
        {layout && (
          <div className="absolute inset-0" role="group" aria-label={`${menu.warungName}, ${menu.provinceName}`}>
            {layout.seats.map((st, k) => (
              <button
                key={`seat-${k}`}
                ref={(el) => {
                  seatBtnRefs.current[k] = el;
                }}
                type="button"
                className={btnReset}
                style={{ left: st.hit.x, top: st.hit.y, width: st.hit.w, height: st.hit.h }}
                aria-label={seatLabel(k, seats[k])}
                aria-disabled={!seats[k]?.waiting}
                onFocus={() => setSelected(k)}
                onClick={() => {
                  setSelected(k);
                  if (seats[k]?.waiting) queue({ type: 'serve', seat: k });
                }}
                data-testid={`dapur-seat-${k}`}
              />
            ))}
            {layout.stations.map((r, j) => (
              <button
                key={`station-${j}`}
                type="button"
                className={btnReset}
                style={{ left: r.x, top: r.y, width: r.w, height: r.h }}
                aria-label={stationLabel(j)}
                aria-keyshortcuts={stationKey(menu.trays.length, j)}
                onClick={() => queue({ type: 'station', index: j })}
                data-testid={`dapur-station-${j}`}
                data-phase={stations[j]?.split(':')[0]}
              />
            ))}
            {layout.plates.map((r, i) => (
              <button
                key={`plate-${i}`}
                type="button"
                className={btnReset}
                style={{ left: r.x, top: r.y, width: r.w, height: r.h }}
                aria-label={plateLabel(i)}
                aria-pressed={plateCount > 1 ? i === active : undefined}
                aria-keyshortcuts={plateCount > 1 ? 'Q Tab' : undefined}
                onClick={plateCount > 1 ? () => queue({ type: 'plate', index: i }) : undefined}
                onPointerDown={(e) => onPlateDown(e, i)}
                onPointerMove={onPlateMove}
                onPointerUp={onPlateUp}
                onPointerCancel={() => (dragRef.current = null)}
                data-testid={plateCount > 1 ? `dapur-plate-${i}` : 'dapur-plate'}
                data-items={(plates[i] ?? []).join(',')}
                data-active={i === active ? '1' : '0'}
              >
                {plateCount > 1 && (
                  <span
                    aria-hidden
                    className={`pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full px-1.5 py-px text-[11px] font-bold leading-4 shadow ${i === active ? 'bg-[#2A1A0E] text-[#F7D36A]' : 'bg-[#FEF3E2] text-[#5A3E28]'}`}
                  >
                    {i === active ? '▸ ' : ''}
                    {UI.plateN(i)}
                  </span>
                )}
              </button>
            ))}
            <button
              type="button"
              className={btnReset}
              style={{ left: layout.trash.x, top: layout.trash.y, width: layout.trash.w, height: layout.trash.h }}
              aria-label={UI.trash}
              aria-keyshortcuts="Backspace"
              onClick={() => queue({ type: 'trash' })}
              data-testid="dapur-trash"
            />
            {layout.trays.map((r, i) => {
              const t = menu.trays[i];
              return (
                <button
                  key={`tray-${i}`}
                  type="button"
                  className={btnReset}
                  style={{ left: r.x, top: r.y, width: r.w, height: r.h }}
                  aria-label={`${i + 1}: ${t.label}${t.cook ? `, dimasak di ${METHOD_TEXTS[t.cook].name}` : ''}`}
                  aria-keyshortcuts={String(i + 1)}
                  onClick={() => queue({ type: 'tray', index: i })}
                  data-testid={`dapur-tray-${i}`}
                />
              );
            })}
          </div>
        )}
        {timeUp && (
          <p
            className="pointer-events-none absolute inset-x-0 top-1/3 z-20 mx-auto w-fit rounded-2xl bg-[#2A1A0E]/90 px-6 py-3 text-3xl font-extrabold text-[#F7D36A] shadow-lg"
            style={{ animation: `${reducedMotion ? 'nl-dapur-fade' : 'nl-dapur-timeup'} ${TIME_UP_SECONDS}s ease-out both` }}
            role="status"
            data-testid="dapur-timeup"
          >
            <style>{'@keyframes nl-dapur-timeup{0%{opacity:0;transform:scale(.6)}18%{opacity:1;transform:scale(1.08)}30%{transform:scale(1)}85%{opacity:1}100%{opacity:0}}@keyframes nl-dapur-fade{0%{opacity:0}20%,85%{opacity:1}100%{opacity:0}}'}</style>
            {UI.timeUp}
          </p>
        )}
        {banner && (
          <p className="pointer-events-none absolute inset-x-0 top-1/3 mx-auto w-fit rounded-2xl bg-[#2A1A0E]/90 px-5 py-2 text-2xl font-extrabold text-[#F7D36A] shadow-lg" data-testid="dapur-banner">
            {banner}
          </p>
        )}
        {debug && <p ref={fpsRef} className="pointer-events-none absolute right-2 top-2 rounded bg-black/60 px-2 py-0.5 font-mono text-[11px] text-white" data-testid="dapur-fps" />}
        {userPaused && !result && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/45 p-4" data-testid="dapur-paused">
            <div className="rounded-2xl border border-border bg-card p-5 text-center text-card-foreground shadow-2xl">
              <h2 className="text-xl font-extrabold">{UI.paused}</h2>
              <p className="mt-1 max-w-xs text-xs text-muted-foreground">{plateCount > 1 ? UI.keysHintSulit : UI.keysHint}</p>
              <div className="mt-3 flex justify-center gap-2">
                <button type="button" autoFocus onClick={() => setUserPaused(false)} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus:outline-none focus-visible:ring-4 focus-visible:ring-ring">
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
        {result && <EndScreen result={result} province={settings.province} difficultyLabel={settings.difficulty} onRestart={onRestart} onChangeProvince={onChangeProvince} />}
      </div>
      <p className="sr-only" aria-live="polite" data-testid="dapur-live">
        {announcement}
      </p>
    </div>
  );
}

function EndScreen({ result, province, onRestart, onChangeProvince }: { result: RoundResult; province: DapurSettings['province']; difficultyLabel: string; onRestart: () => void; onChangeProvince: () => void }) {
  const menu = MENUS[province];
  const served = [...new Set(result.served)];
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="absolute inset-0 z-10 overflow-y-auto bg-black/50 p-3" data-testid="dapur-end">
      <section className="mx-auto w-full max-w-lg rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-2xl sm:p-5" aria-labelledby="dapur-end-title">
        <h2 id="dapur-end-title" ref={ref} tabIndex={-1} className="text-2xl font-extrabold text-primary-text focus:outline-none">
          {overTitle(result.reason)}
        </h2>
        <div className="mt-2 flex items-center gap-1" role="img" aria-label={END_TEXT.stars(result.stars)} data-testid="dapur-stars" data-stars={result.stars}>
          {[1, 2, 3].map((n) => (
            <Star key={n} className={`h-8 w-8 ${n <= result.stars ? 'fill-[#D3AF37] text-[#A8801E]' : 'text-muted-foreground'}`} aria-hidden />
          ))}
          <span className="ml-2 text-sm font-semibold text-muted-foreground">{END_TEXT.stars(result.stars)}</span>
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-muted p-2">
            <dt className="text-[11px] font-semibold text-muted-foreground">{UI.score}</dt>
            <dd className="text-xl font-extrabold" data-testid="dapur-end-score">{result.score.toLocaleString('id-ID')}</dd>
          </div>
          <div className="rounded-xl bg-muted p-2">
            <dt className="text-[11px] font-semibold text-muted-foreground">{END_TEXT.served}</dt>
            <dd className="text-xl font-extrabold" data-testid="dapur-end-served">{result.served.length}</dd>
          </div>
          <div className="rounded-xl bg-muted p-2">
            <dt className="text-[11px] font-semibold text-muted-foreground">{END_TEXT.bestCombo}</dt>
            <dd className="text-xl font-extrabold">{result.bestCombo}</dd>
          </div>
        </dl>
        <p className="mt-2 flex items-center gap-1.5 text-sm" data-testid="dapur-best">
          <Trophy className="h-4 w-4 text-primary-text" aria-hidden />
          {result.isNew ? <span className="font-bold text-primary-text">{END_TEXT.newBest}</span> : <span>{END_TEXT.best}: {result.best.toLocaleString('id-ID')}</span>}
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <button type="button" onClick={onRestart} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus:outline-none focus-visible:ring-4 focus-visible:ring-ring" data-testid="dapur-again">
            <RotateCcw className="h-4 w-4" aria-hidden /> {UI.restart}
          </button>
          <button type="button" onClick={onChangeProvince} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring" data-testid="dapur-change">
            <Settings2 className="h-4 w-4" aria-hidden /> {UI.changeProvince}
          </button>
        </div>
        <h3 className="mt-4 text-sm font-bold uppercase tracking-wide text-muted-foreground">{END_TEXT.learn}</h3>
        {served.length === 0 ? (
          <p className="mt-1 text-sm text-muted-foreground">{END_TEXT.learnEmpty}</p>
        ) : (
          <ul className="mt-2 space-y-2" data-testid="dapur-learn">
            {served.map((id) => {
              const d = menu.dishes.find((x) => x.id === id);
              if (!d) return null;
              return (
                <li key={id} className="flex gap-3 rounded-xl border border-border p-2">
                  <DishPicture menu={menu} dish={id} size={56} className="shrink-0" />
                  <div className="min-w-0 text-sm leading-snug">
                    <p className="font-semibold">{d.name}</p>
                    <p className="text-xs text-muted-foreground">{recipeText(province, id)}</p>
                    <p className="mt-0.5 text-xs">
                      <span className="font-semibold">{END_TEXT.fact}</span> {d.fact}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
