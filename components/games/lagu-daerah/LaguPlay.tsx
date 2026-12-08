'use client';

/**
 * One song of Lagu Daerah (Phase 42): two stacked canvases (the static stage and highway, redrawn on resize and theme;
 * the live layer every frame), the HUD (Skor, Kombo, Ketepatan, the Semangat meter, the section), the karaoke line, the
 * lane pads (DOM buttons over the instruments, ≥ 44 px, always at the bottom), pause with a countdown, the end screen.
 *
 * Timing (Phase 43, lib/games/lagu-daerah/conductor.ts): ONE conductor per song owns the song clock. It runs on the
 * AudioContext's heard time while the player wants sound, and STARTS only when the context is running and its time
 * advances ("Ketuk untuk mulai suara" until then); a context that stops advancing pauses the song ("Suara terhenti —
 * ketuk untuk lanjut"). Backing and guide are scheduled on it in small batches (0.25 s ahead); a frame draws the song
 * time of the moment it reaches the screen; a tap (pointerdown only) is judged at its own event timestamp mapped to song
 * time, minus the device's calibration (touch +30 ms by default). The engine is stepped to the real song time minus
 * 30 ms, never past the clock's real progress, so the song can only end after it was really played. Pause stops the
 * clock and drops what was scheduled; resume counts three beats and goes on exactly where it stopped. "Main lagi" and
 * "Pilih lagu" remount the component: a new conductor, nothing carried over.
 *
 * Per frame no React state changes: the HUD, the karaoke line and the pads' pressed look are written by small views
 * that re-render only when their own value changes (Phase 43: fewer long tasks on phones).
 *
 * Keys: D F J K (and 1–4) the lanes; Space, P or Esc pause; a hidden tab pauses. Mode dengar: one big pad (also Enter).
 */
import { Pause, Play, RotateCcw, Star, Trophy, Info, ListMusic } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { FlatCharacter } from '@/components/character/FlatCharacter';
import type { CharacterChoice } from '@/lib/character/types';
import { tapOffsetMs } from '@/lib/games/lagu-daerah/calibration';
import { buildChart } from '@/lib/games/lagu-daerah/chart';
import { createConductor, type Tick } from '@/lib/games/lagu-daerah/conductor';
import { mergeEvents, type DiagnosticsSnapshot } from '@/lib/games/lagu-daerah/diagnostics';
import { accuracyOf, cloneGame, createGame, stepGame } from '@/lib/games/lagu-daerah/engine';
import { computeLayout, type StageLayout } from '@/lib/games/lagu-daerah/layout';
import { COUNT_IN_BEATS, MODES, RESUME_BEATS, starsFor } from '@/lib/games/lagu-daerah/rules';
import { playModeOf, recordBest, type LaguSettings } from '@/lib/games/lagu-daerah/settings';
import { createSimPlayer, type InputType } from '@/lib/games/lagu-daerah/sim-player';
import { COMBO_SOUND, INSTRUMENT_NAMES, LANE_INSTRUMENTS, endSounds, hitSound, nearestPitch, planSounds, type RecordedHit } from '@/lib/games/lagu-daerah/sound';
import { ANNOUNCE, END_TEXT, MODE_LABELS, PROVINCE_NAMES, UI } from '@/lib/games/lagu-daerah/texts';
import type { GameEvent, GameState, LaneInput, Song } from '@/lib/games/lagu-daerah/types';
import { clearBanks, createCast, drawFigure, refreshCast, stepCast } from './figures';
import { AboutSongContent } from './InfoSheets';
import { Diagnostics } from './Diagnostics';
import { createEffects, drawLive, drawStageLive, onCombo, onJudge, stageFrame, stagePrewarm, updateEffects } from './render';
import { drawStage } from './stage-art';
import { Tutorial } from './Tutorial';
import type { LaguSoundApi } from './use-lagu-sound';

const DPR_CAP = 2;
/** The stage layer (the cast and the gong, decorative) is rasterised at most at this pixel ratio. */
const STAGE_DPR_CAP = 2;
/** Sounds are scheduled this far ahead on the song clock (s): small batches, dropped at once on a pause or a stall. */
const LOOKAHEAD = 0.25;
/** The engine trails the real song time by this much (s), so a tap that arrives a frame late still finds its note. */
const INPUT_GRACE = 0.03;
/** The song starts this long after the clock may start (s), so the first count-in tap is never cut. */
const START_LEAD = 0.15;
const END_DELAY_MS = 1400;

/** The keys of each lane per lane count (the first is shown on the pad). */
export const LANE_KEYS: Readonly<Record<number, readonly (readonly string[])[]>> = {
  1: [['d', 'f', 'j', 'k', '1']],
  2: [['f', 'd', '1'], ['j', 'k', '2']],
  3: [['d', '1'], ['f', 'j', '2'], ['k', '3']],
  4: [['d', '1'], ['f', '2'], ['j', '3'], ['k', '4']],
};

/** The karaoke band: centred on the highway, at least 360 px wide when the screen allows (Mudah and Mode dengar have a
 * narrow highway), never off the field. */
export function lyricBand(L: StageLayout): { left: number; top: number; width: number; height: number } {
  const width = Math.min(L.w - 16, Math.max(L.highway.w, 360));
  const left = Math.max(8, Math.min(L.w - 8 - width, L.highway.x + L.highway.w / 2 - width / 2));
  return { left, top: L.highway.y + 4, width, height: 36 };
}

export function laneForKey(key: string, lanes: number): number {
  const k = key.toLowerCase();
  return (LANE_KEYS[lanes] ?? []).findIndex((ks) => ks.includes(k));
}

function isDarkTheme(): boolean {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
}

/**
 * The minimal sound layers (Phase 43) on low-end devices: little memory or few cores (phones mostly). `?lite=1` / `?lite=0`
 * forces it (measurements).
 */
export function isLowTier(nav: { deviceMemory?: number; hardwareConcurrency?: number } | null, force: string | null): boolean {
  if (force === '1') return true;
  if (force === '0' || !nav) return false;
  return (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4) || (typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4);
}

/** The lyric line and syllable shown at song time `t` (precomputed per song: no search over every note per frame). */
export function createLyricCursor(song: Song): (t: number) => { line: number; syllable: number } {
  const starts = song.lines.map((l) => l.start - 0.6);
  const perLine: { time: number; syl: number }[][] = song.lines.map(() => []);
  for (const n of song.notes) perLine[n.line]?.push({ time: n.time, syl: n.syllableIndex });
  for (const l of perLine) l.sort((a, b) => a.time - b.time);
  return (t) => {
    let line = 0;
    for (let i = 0; i < starts.length; i += 1) if (starts[i] <= t) line = i;
    let syllable = -1;
    for (const n of perLine[line] ?? []) {
      if (n.time > t + 0.02) break;
      syllable = n.syl;
    }
    return { line, syllable };
  };
}

export interface SongResult {
  score: number;
  accuracy: number;
  bestCombo: number;
  counts: GameState['counts'];
  stars: 0 | 1 | 2 | 3;
  failed: boolean;
  best: number | null;
  isNew: boolean;
}

interface Props {
  settings: LaguSettings;
  song: Song;
  seed: number;
  character: CharacterChoice;
  reducedMotion: boolean;
  debug: boolean;
  /** `?lite=` (debug override of the low-tier sound layers). */
  liteParam?: string | null;
  /** `?dpr=` / `?sdpr=` (debug: the canvases' / the stage layer's pixel-ratio cap, for measurements). */
  dprParam?: string | null;
  stageDprParam?: string | null;
  /** The ?debug=1 diagnostics panel (`&diag=0` hides it, e.g. for measurements). */
  diagnostics?: boolean;
  dialogOpen: boolean;
  /** Phase 43: told when the round ends (true) or a new one runs (false), for the back link. */
  onOver?: (over: boolean) => void;
  showTutorial: boolean;
  onTutorialDone: () => void;
  sound: { current: LaguSoundApi | null };
  title?: React.ReactNode;
  tools?: React.ReactNode;
  onRestart: () => void;
  onChoose: () => void;
  onAbout: () => void;
}

interface HudStats {
  score: number;
  combo: number;
  accuracy: number;
  meter: number;
}

interface FieldText {
  section: string;
  line: number;
  syllable: number;
  countdown: number;
  prompt: Tick['prompt'];
}

/** A value the frame loop writes and only its own small view re-renders for (no state change in LaguPlay per frame). */
type Sink<T> = MutableRefObject<((v: T) => void) | null>;

function useSink<T>(sinkRef: Sink<T>, initial: T): T {
  const [v, setV] = useState<T>(initial);
  useEffect(() => {
    sinkRef.current = setV;
    return () => {
      sinkRef.current = null;
    };
  }, [sinkRef]);
  return v;
}

function HudStatsView({ sink, initial }: { sink: Sink<HudStats>; initial: HudStats }) {
  const hud = useSink(sink, initial);
  const meterPct = Math.round(hud.meter * 100);
  return (
    <>
      <p className="shrink-0 whitespace-nowrap text-sm font-extrabold sm:text-base" data-testid="lagu-score">
        {UI.score}: {hud.score.toLocaleString('id-ID')}
      </p>
      <p className="shrink-0 whitespace-nowrap text-sm font-bold" data-testid="lagu-combo">
        {UI.combo} {hud.combo}
      </p>
      <p className="shrink-0 whitespace-nowrap text-xs font-semibold text-muted-foreground max-sm:sr-only sm:text-sm" data-testid="lagu-accuracy">
        {UI.accuracy} {hud.accuracy}%
      </p>
      <div className="flex min-w-[64px] flex-1 items-center gap-1.5" title={UI.meter}>
        <span className="text-xs font-semibold text-muted-foreground max-sm:sr-only">{UI.meter}</span>
        <div
          role="meter"
          aria-label={UI.meter}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={meterPct}
          aria-valuetext={`${meterPct} persen`}
          className="relative h-3 min-w-[48px] flex-1 overflow-hidden rounded-full border border-border bg-muted"
          data-testid="lagu-meter"
        >
          <div className={`h-full rounded-full ${meterPct < 30 ? 'bg-[#C8382C]' : 'bg-[#4F8A3A]'}`} style={{ width: `${meterPct}%` }} />
          {/* the low mark: shape, not only colour */}
          <span className="absolute inset-y-0 left-[30%] w-0.5 bg-foreground/60" aria-hidden />
        </div>
      </div>
    </>
  );
}

function FieldTextView({ sink, L, song, lyrics, onPrompt }: { sink: Sink<FieldText>; L: StageLayout; song: Song; lyrics: boolean; onPrompt: () => void }) {
  const t = useSink<FieldText>(sink, { section: '', line: 0, syllable: -1, countdown: 0, prompt: null });
  const lyricLine = song.lines[t.line];
  return (
    <>
      {/* the karaoke line and the countdown, at the top of the highway (wider than a narrow highway, so a line fits) */}
      <div className="pointer-events-none absolute flex items-center justify-center" style={lyricBand(L)}>
        {t.countdown > 0 ? (
          <p className="rounded-xl bg-[#2A1A0E]/90 px-4 py-1 text-xl font-extrabold text-[#F7D36A]" data-testid="lagu-countdown" aria-hidden>
            {t.countdown}
          </p>
        ) : lyrics && lyricLine ? (
          <p className="max-w-full truncate rounded-xl bg-[#2A1A0E]/90 px-3 py-1 text-sm font-bold text-[#FEF3E2] sm:text-base" data-testid="lagu-lyrics" aria-hidden>
            {lyricLine.syllables.map((syl, i) => (
              <span key={i} className={i === t.syllable ? 'rounded bg-[#F7D36A] px-0.5 text-[#2A1A0E] underline decoration-2 underline-offset-2' : i < t.syllable ? 'text-[#F2D7A6]' : ''} data-current={i === t.syllable ? '1' : undefined}>
                {syl}
                {syl.endsWith('-') ? '' : ' '}
              </span>
            ))}
          </p>
        ) : null}
      </div>
      {t.section && (
        <p className="pointer-events-none absolute rounded-lg bg-[#2A1A0E]/85 px-2 py-0.5 text-xs font-bold text-[#FEF3E2]" style={{ left: L.stage.x + 8, top: L.stage.y + 8 }} data-testid="lagu-section">
          {t.section}
        </p>
      )}
      {t.prompt && (
        <button
          type="button"
          autoFocus
          // the whole field: one tap anywhere starts (or restarts) the sound inside the gesture
          onPointerDown={onPrompt}
          onClick={(e) => {
            if (e.detail === 0) onPrompt();
          }}
          className="absolute inset-0 z-[5] flex flex-col items-center justify-center gap-2 bg-black/55 p-4 text-center focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ring"
          data-testid="lagu-sound-prompt"
          data-prompt={t.prompt}
        >
          <span className="rounded-2xl bg-[#2A1A0E]/95 px-5 py-3 text-lg font-extrabold text-[#F7D36A] shadow-xl">{t.prompt === 'start' ? UI.tapToStart : UI.soundStalled}</span>
          <span className="max-w-xs rounded-lg bg-[#2A1A0E]/90 px-3 py-1 text-xs font-semibold text-[#FEF3E2]">{t.prompt === 'start' ? UI.tapToStartHint : UI.soundStalledHint}</span>
        </button>
      )}
    </>
  );
}

export function LaguPlay({ settings, song, seed, character, reducedMotion, debug, liteParam = null, dprParam = null, stageDprParam = null, diagnostics = true, dialogOpen, onOver, showTutorial, onTutorialDone, sound, title, tools, onRestart, onChoose, onAbout }: Props) {
  const mode = playModeOf(settings);
  const listen = mode === 'dengar';
  const lanes = MODES[mode].lanes;
  const instruments = LANE_INSTRUMENTS[lanes];
  const rootRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const bgRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const fpsRef = useRef<HTMLParagraphElement>(null);
  const padRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const hudSink: Sink<HudStats> = useRef(null);
  const fieldSink: Sink<FieldText> = useRef(null);
  const [layout, setLayout] = useState<StageLayout | null>(null);
  const [userPaused, setUserPaused] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(showTutorial);
  const [announcement, setAnnouncement] = useState('');
  const [result, setResult] = useState<SongResult | null>(null);
  useEffect(() => {
    onOver?.(!!result);
  }, [result, onOver]);
  const hudInitial = useRef<HudStats>({ score: 0, combo: 0, accuracy: 100, meter: MODES[mode].meter.start }).current;

  const paused = userPaused || tutorialOpen || dialogOpen || !!result;
  const pausedRef = useRef(paused);
  const reducedRef = useRef(reducedMotion);
  /** The sound prompt is showing (keys answer it). */
  const promptRef = useRef<Tick['prompt']>(null);
  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  /** The game's moving parts, created once per song (the component restarts through `key`). */
  const game = useRef<{
    input: (kind: 'down' | 'up', lane: number, timeStamp: number, source: string) => void;
    pause: (on: boolean) => void;
    ack: () => void;
    diag: () => DiagnosticsSnapshot | null;
  } | null>(null);
  const readDiag = useCallback(() => game.current?.diag() ?? null, []);

  // ---- the loop -----------------------------------------------------------------------------------------------------
  useEffect(() => {
    const wrap = wrapRef.current;
    const bg = bgRef.current;
    const stage = stageRef.current;
    const live = liveRef.current;
    if (!wrap || !bg || !stage || !live) return;
    const ctx = live.getContext('2d');
    const bctx = bg.getContext('2d');
    const sctx = stage.getContext('2d');
    if (!ctx || !bctx || !sctx) return;
    /** The stage layer (the cast, the gong) is redrawn only when its picture changes (a few times per beat). */
    let stageSig = '';
    // the sound API object lives for the page (use-lagu-sound.ts); keep the one this song started with
    const soundApi = sound;
    const chart = buildChart(song, mode);
    const s = createGame(chart);
    const cast = createCast(song.source.province, character, 4);
    const fx = createEffects(lanes, reducedRef.current);
    const lite = isLowTier(typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }) : null, liteParam);
    const lyricAt = createLyricCursor(song);
    const dprCap = debug && Number(dprParam) > 0 ? Number(dprParam) : DPR_CAP;
    sound.current?.prepare(song, chart);
    const startSong = -COUNT_IN_BEATS * song.spb;
    const conductor = createConductor({ startSong, startLead: START_LEAD, resumeLead: RESUME_BEATS * song.spb });
    let L: StageLayout = computeLayout(1, 1, lanes, mode);
    let dpr = 1;
    let sdpr = 1;
    const stageDprCap = debug && Number(stageDprParam) > 0 ? Number(stageDprParam) : STAGE_DPR_CAP;
    let dark = isDarkTheme();
    let autoplay: ((now: number) => LaneInput[]) | null = null;
    const autoQueue: LaneInput[] = [];
    const timers: number[] = [];
    const scheduled = new Set<string>();
    let scheduledUntil = startSong - 1;
    const hits: RecordedHit[] = [];
    let started = false;
    let lastTapToSound: number | null = null;
    // long tasks (diagnostics only)
    const longTasks: { at: number; dur: number }[] = [];
    let longTasksTotal = 0;
    let longest = 0;
    let longObserver: PerformanceObserver | null = null;
    if (debug && diagnostics && typeof PerformanceObserver !== 'undefined') {
      try {
        longObserver = new PerformanceObserver((list) => {
          for (const e of list.getEntries()) {
            longTasks.push({ at: e.startTime, dur: e.duration });
            longTasksTotal += 1;
            longest = Math.max(longest, e.duration);
          }
          while (longTasks.length > 200) longTasks.shift();
        });
        longObserver.observe({ type: 'longtask', buffered: false });
      } catch {
        longObserver = null;
      }
    }

    const drawStatic = () => {
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bctx.clearRect(0, 0, L.w, L.h);
      drawStage(bctx, L, song.source.province, dark, instruments);
    };
    const resize = () => {
      const r = wrap.getBoundingClientRect();
      dpr = Math.min(dprCap, window.devicePixelRatio || 1);
      L = computeLayout(Math.max(1, Math.round(r.width)), Math.max(1, Math.round(r.height)), lanes, mode);
      setLayout(L);
      bg.width = Math.round(L.w * dpr);
      bg.height = Math.round(L.h * dpr);
      // the moving layers cover only their own area: the stage, and the lane highway (smaller layers to raster and
      // composite every frame)
      sdpr = Math.min(dpr, stageDprCap);
      for (const [c, rect, r] of [[stage, L.stage, sdpr], [live, L.highway, dpr]] as const) {
        c.width = Math.round(rect.w * r);
        c.height = Math.round(rect.h * r);
        c.style.left = `${rect.x}px`;
        c.style.top = `${rect.y}px`;
        c.style.width = `${rect.w}px`;
        c.style.height = `${rect.h}px`;
      }
      clearBanks(cast);
      stageSig = '';
      drawStatic();
      schedulePrewarm();
    };
    // ---- the cast's poses, baked in idle time (one pose per idle slot; never inside a frame) -------------------------
    let prewarmQueue: ReturnType<typeof stagePrewarm> = [];
    let prewarmHandle = 0;
    const scratch = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1, 1).getContext('2d') : document.createElement('canvas').getContext('2d');
    const idle = (fn: (d?: IdleDeadline) => void) =>
      typeof window.requestIdleCallback === 'function' ? window.requestIdleCallback(fn, { timeout: 1000 }) : window.setTimeout(() => fn(), 30);
    const cancelIdle = (h: number) => (typeof window.cancelIdleCallback === 'function' ? window.cancelIdleCallback(h) : window.clearTimeout(h));
    const prewarmStep = (d?: IdleDeadline) => {
      prewarmHandle = 0;
      if (!scratch) return;
      // one pose per slot (a pose costs a few ms on a phone; more only while plenty of idle time is left)
      do {
        const o = prewarmQueue.shift();
        if (!o) return;
        if (o.fig.bank.has(o.key)) continue;
        // the same device-pixel scale as the stage layer: the baked bitmap is the one the stage will draw
        scratch.setTransform(sdpr, 0, 0, sdpr, 0, 0);
        drawFigure(scratch as CanvasRenderingContext2D, o.fig, o.pose, o.key, 0, 0, o.scale, false);
      } while (d && d.timeRemaining() > 25 && prewarmQueue.length);
      if (prewarmQueue.length) prewarmHandle = idle(prewarmStep);
    };
    function schedulePrewarm() {
      prewarmQueue = stagePrewarm(L, cast, reducedRef.current);
      if (!prewarmHandle && prewarmQueue.length) prewarmHandle = idle(prewarmStep);
    }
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

    const audioIn = () => ({ wants: sound.current?.wants() ?? false, sample: sound.current?.sample() ?? null });
    const dropScheduled = (from: number) => {
      sound.current?.cancel();
      scheduled.clear();
      scheduledUntil = from;
    };

    const say = (text: string) => setAnnouncement(text);
    let section = '';
    const handle = (events: GameEvent[], fromAuto: boolean) => {
      const api = sound.current;
      for (const e of events) {
        switch (e.type) {
          case 'judge': {
            const n = chart.notes[e.id];
            onJudge(fx, L, e.lane, e.judgement, instruments);
            if (e.judgement !== 'meleset') {
              if (!fromAuto) api?.play(hitSound(e.lane, lanes, n.hz));
              if (n.note >= 0) api?.fadeGuide(n.note);
              if (debug && !fromAuto) hits.push({ at: e.at, lane: e.lane, hz: n.hz, stray: false, note: n.note });
            } else if (Number.isFinite(e.err) && !fromAuto) api?.play(hitSound(e.lane, lanes, n.hz, true));
            break;
          }
          case 'stray':
            if (!fromAuto) api?.play(hitSound(e.lane, lanes, nearestPitch(chart, e.lane, e.at), true));
            fx.press[e.lane] = 0.12;
            break;
          case 'holdEnd':
            if (e.result === 'lepas') fx.words.push({ lane: e.lane, text: 'Lepas', col: '#F2B8A8', life: 0.6 });
            break;
          case 'combo':
            onCombo(fx, e.combo);
            api?.play(COMBO_SOUND);
            say(ANNOUNCE.combo(e.combo));
            break;
          case 'section':
            section = e.label;
            say(ANNOUNCE.section(e.label));
            break;
          case 'sectionEnd':
            fx.sinceGong = 0;
            break;
          case 'meterLow':
            say(ANNOUNCE.meterLow);
            break;
          case 'over': {
            conductor.finish();
            fx.sinceEnd = 0;
            if (e.failed) api?.cancel();
            for (const snd of endSounds(e.failed)) api?.play(snd);
            const accuracy = accuracyOf(s);
            const stars = starsFor(accuracy, mode, e.failed);
            const best = e.failed ? null : recordBest(song.source.slug, mode, s.score);
            timers.push(window.setTimeout(() => say(e.failed ? ANNOUNCE.fail(accuracy) : ANNOUNCE.end(accuracy, s.score)), 500));
            const res: SongResult = { score: s.score, accuracy, bestCombo: s.bestCombo, counts: { ...s.counts }, stars, failed: e.failed, best: best ? best.best : null, isNew: best ? best.isNew : false };
            timers.push(window.setTimeout(() => setResult(res), END_DELAY_MS));
            break;
          }
          default:
            break;
        }
      }
    };

    // ---- a tap or a release, judged at its own timestamp -----------------------------------------------------------
    const ack = () => {
      sound.current?.unlock();
      conductor.ack();
    };
    const input = (kind: 'down' | 'up', lane: number, timeStamp: number, source: string) => {
      if (pausedRef.current || s.over || lane < 0 || lane >= lanes) return;
      if (kind === 'down') sound.current?.unlock();
      // waiting for the sound or stalled: the tap answers the prompt, it is not judged
      if (conductor.phase !== 'running') {
        if (kind === 'down') conductor.ack();
        return;
      }
      const song0 = conductor.songAtPerf(timeStamp);
      if (song0 === null) return;
      const off = kind === 'down' ? tapOffsetMs(source, settings.offsetMs) / 1000 : 0;
      const at = song0 - off;
      if (kind === 'down') {
        fx.press[lane] = 0.12;
        const engine = sound.current?.live();
        if (engine) {
          const c = engine.ctx as AudioContext;
          lastTapToSound = performance.now() - timeStamp + ((Number(c.baseLatency) || 0) + (Number(c.outputLatency) || 0)) * 1000;
        }
      }
      handle(stepGame(s, Math.max(s.time, at), [{ kind, lane, at }]), false);
    };

    // ---- pause / resume ------------------------------------------------------------------------------------------------
    const pause = (on: boolean) => {
      const now = performance.now();
      if (on) {
        if (conductor.userPaused) return;
        conductor.pause(now);
        const clock = conductor.clock;
        if (clock) {
          // a hold is let go by the pause
          const ups: LaneInput[] = [];
          s.holding.forEach((id, lane) => {
            if (id >= 0) ups.push({ kind: 'up', lane, at: clock.pausedSong });
          });
          if (ups.length) handle(stepGame(s, Math.max(s.time, clock.pausedSong), ups), false);
          dropScheduled(clock.pausedSong);
          if (!s.over) say(ANNOUNCE.paused);
        }
        return;
      }
      if (!conductor.userPaused) return;
      conductor.resume(now);
      if (conductor.clock && !s.over) say(ANNOUNCE.resumed);
    };
    game.current = { input, pause, ack, diag: () => null };

    // ---- the frame loop ------------------------------------------------------------------------------------------------
    let last = performance.now();
    let raf = 0;
    let frameDt = 1 / 60;
    let lastHud = '';
    let lastField = '';
    let lastCombo = -1;
    const fpsTimes: number[] = [];
    let fpsShown = 0;
    const fpsNow = () => (fpsTimes.length > 1 ? ((fpsTimes.length - 1) * 1000) / (fpsTimes[fpsTimes.length - 1] - fpsTimes[0]) : 0);
    let tick: Tick | null = null;
    /** ?debug=1: the slowest frames split into their parts (ms), for the long-task hunt on phones. */
    const slowFrames: Record<string, number>[] = [];
    const frame = (now: number) => {
      const f0 = debug ? performance.now() : 0;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      frameDt += (Math.min(0.05, dt) - frameDt) * 0.1;
      fx.reduced = reducedRef.current;
      const perf = performance.now();
      tick = conductor.tick(perf, frameDt * 1000, audioIn());
      if (tick.reschedule) dropScheduled(tick.songReal);
      if (tick.phase === 'running' && !started) {
        started = true;
        say(ANNOUNCE.start(song.source.title, mode));
      }
      const clock = conductor.clock;
      const playing = tick.phase === 'running' && !pausedRef.current && !s.over && !!clock;
      if (playing && clock) {
        const audio = conductor.kind === 'audio';
        // the resume countdown: three soft kendang taps before the anchor (they are not in the song's plan)
        if (tick.reschedule && audio && tick.waiting > song.spb * 0.5 && clock.anchorSong >= 0) {
          const engine = sound.current?.live();
          for (let k = 1; k <= RESUME_BEATS && engine; k += 1) {
            const when = clock.anchorT - k * song.spb;
            if (when >= engine.ctx.currentTime) sound.current?.play({ ref: { id: 'tak' }, gain: 0.16, bus: 'music' }, when + 0.02);
          }
        }
        // autoplay (?debug=1): the typical player's inputs, their sounds scheduled exactly at their moment
        if (autoplay) {
          for (const inp of autoplay(tick.songReal + LOOKAHEAD)) {
            autoQueue.push(inp);
            if (inp.kind === 'down') {
              const hz = nearestPitch(chart, inp.lane, inp.at);
              if (audio) sound.current?.play(hitSound(inp.lane, lanes, hz), conductor.timeAt(inp.at) ?? undefined);
              // recorded with or without sound: the offline render and the timing check use them
              if (debug) hits.push({ at: inp.at, lane: inp.lane, hz, stray: false, note: chart.notes.find((n) => n.lane === inp.lane && Math.abs(n.time - inp.at) < 0.2)?.note });
            }
          }
        }
        const due: LaneInput[] = [];
        while (autoQueue.length && autoQueue[0].at <= tick.songReal) due.push(autoQueue.shift()!);
        // never past the clock's real progress: the song can only end after it was really played
        handle(stepGame(s, Math.max(s.time, Math.min(tick.songReal - INPUT_GRACE, tick.engineLimit)), due), true);
        // the backing and the guide, scheduled ahead on the song clock in small batches
        if (audio && !s.over) {
          const to = tick.songReal + LOOKAHEAD;
          if (to > scheduledUntil) {
            const engine = sound.current?.live();
            for (const p of planSounds(song, chart, scheduledUntil, to, { lite })) {
              if (scheduled.has(p.key)) continue;
              scheduled.add(p.key);
              const when = conductor.timeAt(p.at);
              if (!engine || when === null || when < engine.ctx.currentTime - 0.02) continue;
              sound.current?.play(p.sound, when, p.kind === 'guide' ? p.note : undefined);
            }
            scheduledUntil = to;
          }
        }
      } else if (s.over && autoQueue.length) autoQueue.length = 0;
      const f1 = debug ? performance.now() : 0;
      if (refreshCast(cast)) {
        // the costume arrived (loaded on demand): new figures, new banks
        stageSig = '';
        schedulePrewarm();
      }
      stepCast(cast, dt);
      updateEffects(fx, dt, pausedRef.current && !s.over);
      const songDraw = tick.songDraw;
      const beatPos = songDraw / song.spb;
      const view = {
        song,
        chart,
        now: songDraw,
        instruments,
        beat: beatPos - Math.floor(beatPos),
        playing: playing && songDraw >= 0,
        failed: s.over ? s.failed : null,
      };
      const f2 = debug ? performance.now() : 0;
      const sf = stageFrame(s, L, cast, fx, view);
      const stageRedraw = sf.sig !== stageSig;
      if (sf.sig !== stageSig) {
        stageSig = sf.sig;
        sctx.setTransform(sdpr, 0, 0, sdpr, -L.stage.x * sdpr, -L.stage.y * sdpr);
        drawStageLive(sctx, L, sf);
      }
      const f3 = debug ? performance.now() : 0;
      ctx.setTransform(dpr, 0, 0, dpr, -L.highway.x * dpr, -L.highway.y * dpr);
      drawLive(ctx, s, L, fx, view);
      const f4 = debug ? performance.now() : 0;
      // HUD and karaoke: only the small views re-render, and only when their value changed
      const hs: HudStats = { score: s.score, combo: s.combo, accuracy: Math.round(accuracyOf(s)), meter: Math.round(s.meter * 100) / 100 };
      const hk = `${hs.score}|${hs.combo}|${hs.accuracy}|${hs.meter}`;
      if (hk !== lastHud) {
        lastHud = hk;
        hudSink.current?.(hs);
      }
      if (s.combo !== lastCombo && rootRef.current) {
        lastCombo = s.combo;
        rootRef.current.dataset.combo = String(s.combo);
      }
      const { line, syllable } = lyricAt(songDraw);
      // the count-in before the first beat, and the resume countdown (the clock stands before its anchor)
      const countdown = !clock || s.over || tick.phase !== 'running' ? 0 : songDraw < 0 ? Math.ceil(-songDraw / song.spb - 1e-6) : Math.ceil(tick.waiting / song.spb - 1e-6);
      const prompt = pausedRef.current || s.over ? null : tick.prompt;
      promptRef.current = prompt;
      const fk = `${section}|${line}|${syllable}|${countdown}|${prompt}`;
      if (fk !== lastField) {
        lastField = fk;
        fieldSink.current?.({ section, line, syllable, countdown, prompt });
      }
      if (debug) {
        const f5 = performance.now();
        if (f5 - f0 > 12) {
          slowFrames.push({ at: Math.round(f0), total: f5 - f0, game: f1 - f0, cast: f2 - f1, stage: f3 - f2, stageRedraw: stageRedraw ? 1 : 0, live: f4 - f3, hud: f5 - f4 });
          if (slowFrames.length > 100) slowFrames.shift();
        }
        fpsTimes.push(now);
        while (fpsTimes.length && now - fpsTimes[0] > 2000) fpsTimes.shift();
        const fps = fpsNow();
        if (Math.abs(fps - fpsShown) >= 0.5 && fpsRef.current) {
          fpsShown = fps;
          fpsRef.current.textContent = `${fps.toFixed(1)} fps · dpr ${dpr} · ${Math.round(L.w * dpr)}x${Math.round(L.h * dpr)} · ${L.orient} · ${conductor.kind}`;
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

    if (debug) {
      game.current.diag = () => {
        const api = sound.current;
        const info = api?.info();
        const now = performance.now();
        while (longTasks.length && now - longTasks[0].at > 5000) longTasks.shift();
        return {
          at: now,
          userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
          status: info?.status ?? 'none',
          state: info?.state ?? 'none',
          sampleRate: info?.sampleRate ?? null,
          baseLatency: info?.baseLatency ?? null,
          outputLatency: info?.outputLatency ?? null,
          activeVoices: info?.activeVoices ?? 0,
          maxVoices: info?.maxVoices ?? null,
          peakVoices: info?.peakVoices ?? 0,
          phase: conductor.phase,
          kind: conductor.kind,
          song: conductor.songAtPerf(now),
          lite,
          longTasks5s: longTasks.length,
          longTasksTotal,
          longestTaskMs: longest,
          fps: fpsNow(),
          tapToSoundMs: lastTapToSound,
          offsetMs: settings.offsetMs ?? 0,
          events: mergeEvents(api?.log() ?? [], conductor.events),
        };
      };
    }

    const hook = debug
      ? {
          state: () => cloneGame(s),
          chart: () => chart,
          /** The documented typical player plays (recordings, measurements; 'perfect' = exactly on time); false stops it. */
          autoplay: (on: boolean, input: InputType | 'perfect' = 'touch') => {
            autoplay = on ? createSimPlayer(chart, seed + 17, input) : null;
          },
          /** A lane input at the CURRENT song time (tests). */
          tap: (lane: number, kind: 'down' | 'up' = 'down') => input(kind, lane, performance.now(), 'key'),
          clock: () => {
            const now = performance.now();
            return conductor.clock ? { ...conductor.clock, kind: conductor.kind, phase: conductor.phase, progressed: conductor.progressed, song: conductor.songAtPerf(now) } : { phase: conductor.phase, kind: conductor.kind, song: null };
          },
          conductor: () => ({ phase: conductor.phase, kind: conductor.kind, progressed: conductor.progressed, events: conductor.events.slice(), tick }),
          diagnostics: () => game.current?.diag() ?? null,
          fps: fpsNow,
          slowFrames: () => slowFrames.slice(),
          /** Redraws the stage layer n times with the current frame (ms per redraw), and the sprite banks' sizes. */
          stageBench: (n = 20) => {
            const beatPos = 0;
            const sf = stageFrame(s, L, cast, fx, { song, chart, now: 0, instruments, beat: beatPos, playing: true, failed: null });
            const t0 = performance.now();
            for (let i = 0; i < n; i += 1) {
              sctx.setTransform(sdpr, 0, 0, sdpr, -L.stage.x * sdpr, -L.stage.y * sdpr);
              drawStageLive(sctx, L, sf);
            }
            sctx.getImageData(0, 0, 1, 1);
            return { ms: (performance.now() - t0) / n, sdpr, stage: L.stage, banks: [cast.player, ...cast.audience].map((f) => f.bank.size) };
          },
          layout: () => L,
          lite: () => lite,
          hits: () => hits.slice(),
          /** Offline WAV of the round so far (base64, 48 kHz stereo; WAV time 0 = the first count-in tap). */
          renderWav: async (only?: 'hits') => {
            const [{ renderOffline, toBase64 }, snd] = await Promise.all([import('@/lib/audio/offline'), import('@/lib/games/lagu-daerah/sound')]);
            const end = s.over ? { at: s.failed ? s.time : chart.duration, failed: s.failed } : null;
            const cues = snd.roundCueSheet(song, chart, hits, end, only);
            const seconds = Math.max(5, (cues.length ? cues[cues.length - 1].at / 1000 : 0) + (only ? 2 : 7));
            const out = await renderOffline({ cues, sounds: snd.laguSoundList(song, chart), seconds });
            return { wav: toBase64(out.wav), seconds, cues: out.cues, peakVoices: out.peakVoices, hitTimes: cues.map((c) => c.at) };
          },
        }
      : null;
    if (hook) (window as unknown as { __nlLagu?: unknown }).__nlLagu = hook;

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      longObserver?.disconnect();
      if (prewarmHandle) cancelIdle(prewarmHandle);
      for (const t of timers) window.clearTimeout(t);
      document.removeEventListener('visibilitychange', onVisibility);
      soundApi.current?.cancel();
      if (hook) delete (window as unknown as { __nlLagu?: unknown }).__nlLagu;
      game.current = null;
    };
    // The song restarts through `key` (seed); settings and the character are fixed for a song.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // pause and resume follow `paused`
  useEffect(() => {
    pausedRef.current = paused;
    game.current?.pause(paused);
  }, [paused]);

  const setPadPressed = (lane: number, on: boolean) => {
    const el = padRefs.current[lane];
    if (el) el.dataset.pressed = on ? '1' : '0';
  };

  // ---- keyboard ---------------------------------------------------------------------------------------------------------
  useEffect(() => {
    const blocked = (e: KeyboardEvent) => {
      if (dialogOpen || tutorialOpen || result) return true;
      const t = e.target as HTMLElement | null;
      return !!t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || !!t.closest('dialog'));
    };
    const onKey = (e: KeyboardEvent) => {
      if (blocked(e)) return;
      // the sound prompt: Enter, Space or a lane key answers it (a key is a user gesture: the context may resume)
      if (promptRef.current && !userPaused && (e.key === 'Enter' || e.key === ' ' || laneForKey(e.key, lanes) >= 0)) {
        e.preventDefault();
        if (!e.repeat) game.current?.ack();
        return;
      }
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P' || e.key === ' ') {
        e.preventDefault();
        if (!e.repeat) setUserPaused((p) => !p);
        return;
      }
      if (userPaused) return;
      let lane = laneForKey(e.key, lanes);
      if (lane < 0 && listen && e.key === 'Enter' && (e.target as HTMLElement | null)?.tagName !== 'BUTTON') lane = 0;
      if (lane < 0) return;
      e.preventDefault();
      if (e.repeat) return;
      setPadPressed(lane, true);
      game.current?.input('down', lane, e.timeStamp, 'key');
    };
    const onKeyUp = (e: KeyboardEvent) => {
      let lane = laneForKey(e.key, lanes);
      if (lane < 0 && listen && e.key === 'Enter') lane = 0;
      if (lane < 0) return;
      setPadPressed(lane, false);
      game.current?.input('up', lane, e.timeStamp, 'key');
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [dialogOpen, tutorialOpen, result, userPaused, lanes, listen]);

  /** pointerdown only (Phase 43): the press is the tap; no click, no touchstart, no delay. */
  const padDown = useCallback((lane: number, e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // a pointer that already ended
    }
    e.currentTarget.dataset.pressed = '1';
    game.current?.input('down', lane, e.timeStamp, e.pointerType);
  }, []);
  const padUp = useCallback((lane: number, e: React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.dataset.pressed = '0';
    game.current?.input('up', lane, e.timeStamp, e.pointerType);
  }, []);
  /** A screen reader's or keyboard's activation (no pointer): a tap now. */
  const padClick = useCallback((lane: number, e: React.MouseEvent<HTMLButtonElement>) => {
    if (e.detail !== 0) return;
    game.current?.input('down', lane, e.timeStamp, 'key');
    game.current?.input('up', lane, e.timeStamp + 60, 'key');
  }, []);
  const onPrompt = useCallback(() => game.current?.ack(), []);

  const L = layout;

  return (
    <div ref={rootRef} className="relative flex min-h-0 flex-1 flex-col" data-testid="lagu-play" data-paused={paused ? '1' : '0'} data-over={result ? '1' : ''} data-mode={mode} data-combo={0}>
      <div className="flex flex-wrap items-center gap-x-2">
        <div className="flex w-full items-center gap-1 short:order-last short:w-auto">
          {title}
          {tools}
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-2 px-1 py-1 text-foreground short:py-0" data-testid="lagu-hud">
          <FlatCharacter province={song.source.province} gender={character.gender} skinTone={character.skinTone} crop="bust" className="h-9 w-9 shrink-0 rounded-full bg-primary/10 max-[380px]:hidden" label={UI.player} />
          <HudStatsView sink={hudSink} initial={hudInitial} />
          <button
            type="button"
            onClick={() => setUserPaused((p) => !p)}
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-border bg-card text-card-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={userPaused ? UI.resume : UI.pause}
            aria-keyshortcuts="Space P Escape"
            data-testid="lagu-pause"
            disabled={!!result}
          >
            {userPaused ? <Play className="h-5 w-5" aria-hidden /> : <Pause className="h-5 w-5" aria-hidden />}
          </button>
        </div>
      </div>

      <div ref={wrapRef} className="relative min-h-0 flex-1 touch-none select-none overflow-hidden rounded-xl" style={{ touchAction: 'none' }} data-testid="lagu-field">
        <canvas ref={bgRef} className="absolute inset-0 h-full w-full" aria-hidden />
        <canvas ref={stageRef} className="absolute" aria-hidden />
        <canvas ref={liveRef} className="absolute" aria-hidden />
        {L && (
          <>
            {/* the pads: one button per lane over its instrument (touch-action none: no scroll, zoom or delay) */}
            <div role="group" aria-label={listen ? UI.bigButton : UI.lanesLabel} data-testid="lagu-pads">
              {instruments.map((inst, i) => (
                <button
                  key={i}
                  ref={(el) => {
                    padRefs.current[i] = el;
                  }}
                  type="button"
                  onPointerDown={(e) => padDown(i, e)}
                  onPointerUp={(e) => padUp(i, e)}
                  onPointerCancel={(e) => padUp(i, e)}
                  onClick={(e) => padClick(i, e)}
                  onContextMenu={(e) => e.preventDefault()}
                  aria-label={listen ? `${UI.bigButton} (${INSTRUMENT_NAMES[inst]})` : `${INSTRUMENT_NAMES[inst]}, jalur ${i + 1}, tombol ${(LANE_KEYS[lanes][i][0] ?? '').toUpperCase()}`}
                  aria-keyshortcuts={(LANE_KEYS[lanes][i] ?? []).map((k) => k.toUpperCase()).join(' ')}
                  disabled={!!result}
                  className="absolute flex touch-none items-end justify-center rounded-xl bg-transparent pb-1 transition-colors hover:bg-[#FEF3E2]/10 focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ring data-[pressed=1]:bg-[#FEF3E2]/25"
                  style={{ left: L.laneX[i] + 2, top: L.hitY + 2, width: L.laneW - 4, height: L.padH - 4, touchAction: 'none' }}
                  data-testid={`lagu-pad-${i}`}
                  data-pressed="0"
                >
                  <span className="rounded-md bg-[#2A1A0E]/90 px-1.5 text-[11px] font-bold leading-5 text-[#FEF3E2]">
                    {listen ? UI.bigButton : `${INSTRUMENT_NAMES[inst]} · ${(LANE_KEYS[lanes][i][0] ?? '').toUpperCase()}`}
                  </span>
                </button>
              ))}
            </div>
            <FieldTextView sink={fieldSink} L={L} song={song} lyrics={settings.lyrics} onPrompt={onPrompt} />
          </>
        )}
        {debug && <p ref={fpsRef} className="pointer-events-none absolute right-2 top-2 rounded bg-black/60 px-2 py-0.5 font-mono text-[11px] text-white" data-testid="lagu-fps" />}
        {debug && diagnostics && <Diagnostics read={readDiag} />}
        {userPaused && !result && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/45 p-4" data-testid="lagu-paused">
            <div className="rounded-2xl border border-border bg-card p-5 text-center text-card-foreground shadow-2xl">
              <h2 className="text-xl font-extrabold">{UI.paused}</h2>
              <p className="mt-1 max-w-xs text-xs text-muted-foreground">{listen ? UI.keysHintListen : UI.keysHint}</p>
              <div className="mt-3 flex justify-center gap-2">
                <button type="button" autoFocus onClick={() => setUserPaused(false)} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus:outline-none focus-visible:ring-4 focus-visible:ring-ring" data-testid="lagu-resume">
                  <Play className="h-4 w-4" aria-hidden /> {UI.resume}
                </button>
                <button type="button" onClick={onChoose} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <ListMusic className="h-4 w-4" aria-hidden /> {UI.chooseAgain}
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
        {result && <EndScreen result={result} song={song} settings={settings} onRestart={onRestart} onChoose={onChoose} onAbout={onAbout} />}
      </div>
      <p className="sr-only" aria-live="polite" data-testid="lagu-live">
        {announcement}
      </p>
    </div>
  );
}

function EndScreen({ result, song, settings, onRestart, onChoose, onAbout }: { result: SongResult; song: Song; settings: LaguSettings; onRestart: () => void; onChoose: () => void; onAbout: () => void }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  const mode = playModeOf(settings);
  const tiles: [string, string, string][] = [
    [UI.score, result.score.toLocaleString('id-ID'), 'lagu-end-score'],
    [END_TEXT.accuracy, `${Math.round(result.accuracy)}%`, 'lagu-end-accuracy'],
    [END_TEXT.bestCombo, String(result.bestCombo), 'lagu-end-combo'],
    [END_TEXT.counts, `${result.counts.pas} / ${result.counts.bagus} / ${result.counts.meleset}`, 'lagu-end-counts'],
  ];
  return (
    <div className="absolute inset-0 z-10 overflow-y-auto bg-black/50 p-3" data-testid="lagu-end">
      <section className="mx-auto w-full max-w-lg rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-2xl sm:p-5" aria-labelledby="lagu-end-title">
        <h2 id="lagu-end-title" ref={ref} tabIndex={-1} className="text-2xl font-extrabold text-primary-text focus:outline-none">
          {result.failed ? END_TEXT.titleFail : END_TEXT.titleDone}
        </h2>
        <p className="text-xs text-muted-foreground">
          {song.source.title} · {PROVINCE_NAMES[song.source.province]} · {MODE_LABELS[mode]}
        </p>
        {result.failed && <p className="mt-1 text-sm">{END_TEXT.failNote}</p>}
        <div className="mt-2 flex items-center gap-1" role="img" aria-label={END_TEXT.stars(result.stars)} data-testid="lagu-stars" data-stars={result.stars}>
          {[1, 2, 3].map((n) => (
            <Star key={n} className={`h-8 w-8 ${n <= result.stars ? 'fill-[#D3AF37] text-[#A8801E]' : 'text-muted-foreground'}`} aria-hidden />
          ))}
          <span className="ml-2 text-sm font-semibold text-muted-foreground">{END_TEXT.stars(result.stars)}</span>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
          {tiles.map(([label, value, id]) => (
            <div key={id} className="rounded-xl bg-muted p-2">
              <dt className="text-[11px] font-semibold text-muted-foreground">{label}</dt>
              <dd className="text-lg font-extrabold" data-testid={id}>
                {value}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 flex items-center gap-1.5 text-sm" data-testid="lagu-best">
          <Trophy className="h-4 w-4 shrink-0 text-primary-text" aria-hidden />
          {result.isNew ? (
            <span className="font-bold text-primary-text">{END_TEXT.newBest}</span>
          ) : (
            <span>
              {UI.best}: {result.best === null ? UI.bestNone : result.best.toLocaleString('id-ID')}
            </span>
          )}
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <button type="button" onClick={onRestart} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus:outline-none focus-visible:ring-4 focus-visible:ring-ring" data-testid="lagu-again">
            <RotateCcw className="h-4 w-4" aria-hidden /> {UI.restart}
          </button>
          <button type="button" onClick={onChoose} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring" data-testid="lagu-choose">
            <ListMusic className="h-4 w-4" aria-hidden /> {UI.chooseAgain}
          </button>
          <button type="button" onClick={onAbout} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring" data-testid="lagu-about">
            <Info className="h-4 w-4" aria-hidden /> {UI.about}
          </button>
        </div>
        <section className="mt-4 rounded-xl border border-border p-3" aria-labelledby="lagu-end-about">
          <h3 id="lagu-end-about" className="text-sm font-bold uppercase tracking-wide text-muted-foreground">
            {UI.about}
          </h3>
          <div className="mt-1">
            <AboutSongContent song={song} compact />
          </div>
        </section>
      </section>
    </div>
  );
}
