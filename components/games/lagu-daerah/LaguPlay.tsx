'use client';

/**
 * One song of Lagu Daerah (Phase 42): two stacked canvases (the static stage and highway, redrawn on resize and theme;
 * the live layer every frame), the HUD (Skor, Kombo, Ketepatan, the Semangat meter, the section), the karaoke line, the
 * lane pads (DOM buttons over the instruments, ≥ 44 px, always at the bottom), pause with a countdown, the end screen.
 *
 * Timing (lib/games/lagu-daerah/clock.ts): ONE song clock runs on the AudioContext's heard time while sound is on (on
 * performance.now() while it is off, rebased when that changes). Backing and guide are scheduled on it 0.25 s ahead; a
 * frame draws the song time of the moment it reaches the screen; a tap is judged at its own event timestamp mapped to
 * song time, minus the device's calibration (touch +30 ms by default). The engine is stepped to the real song time
 * minus 30 ms every frame (so a tap whose event arrives late still finds its note), and each tap is judged as it
 * arrives (its sound plays at once). Pause stops the clock and drops what was scheduled; resume counts three beats and
 * goes on exactly where it stopped.
 *
 * Keys: D F J K (and 1–4) the lanes; Space, P or Esc pause; a hidden tab pauses. Mode dengar: one big pad (also Enter).
 */
import { Pause, Play, RotateCcw, Star, Trophy, Info, ListMusic } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatCharacter } from '@/components/character/FlatCharacter';
import type { CharacterChoice } from '@/lib/character/types';
import { tapOffsetMs } from '@/lib/games/lagu-daerah/calibration';
import { buildChart } from '@/lib/games/lagu-daerah/chart';
import { pauseClock, rebaseClock, resumeClock, songAt, startClock, timeAt, type SongClock } from '@/lib/games/lagu-daerah/clock';
import { accuracyOf, cloneGame, createGame, stepGame } from '@/lib/games/lagu-daerah/engine';
import { computeLayout, type StageLayout } from '@/lib/games/lagu-daerah/layout';
import { COUNT_IN_BEATS, MODES, RESUME_BEATS, starsFor } from '@/lib/games/lagu-daerah/rules';
import { playModeOf, recordBest, type LaguSettings } from '@/lib/games/lagu-daerah/settings';
import { createSimPlayer, type InputType } from '@/lib/games/lagu-daerah/sim-player';
import { COMBO_SOUND, INSTRUMENT_NAMES, LANE_INSTRUMENTS, endSounds, hitSound, nearestPitch, planSounds, type RecordedHit } from '@/lib/games/lagu-daerah/sound';
import { ANNOUNCE, END_TEXT, MODE_LABELS, PROVINCE_NAMES, UI } from '@/lib/games/lagu-daerah/texts';
import type { GameEvent, GameState, LaneInput, Song } from '@/lib/games/lagu-daerah/types';
import { clearBanks, createCast, refreshCast, stepCast } from './figures';
import { AboutSongContent } from './InfoSheets';
import { createEffects, drawLive, drawStageLive, onCombo, onJudge, stageFrame, updateEffects } from './render';
import { drawStage } from './stage-art';
import { Tutorial } from './Tutorial';
import type { LaguSoundApi } from './use-lagu-sound';

const DPR_CAP = 2;
/** Sounds are scheduled this far ahead on the song clock (s). */
const LOOKAHEAD = 0.25;
/** The engine trails the real song time by this much (s), so a tap that arrives a frame late still finds its note. */
const INPUT_GRACE = 0.03;
/** The song starts this long after "start" (s), so the first count-in tap is never cut. */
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
  dialogOpen: boolean;
  showTutorial: boolean;
  onTutorialDone: () => void;
  sound: { current: LaguSoundApi | null };
  title?: React.ReactNode;
  tools?: React.ReactNode;
  onRestart: () => void;
  onChoose: () => void;
  onAbout: () => void;
}

interface Hud {
  score: number;
  combo: number;
  accuracy: number;
  meter: number;
  section: string;
  line: number;
  syllable: number;
  countdown: number;
}

export function LaguPlay({ settings, song, seed, character, reducedMotion, debug, dialogOpen, showTutorial, onTutorialDone, sound, title, tools, onRestart, onChoose, onAbout }: Props) {
  const mode = playModeOf(settings);
  const listen = mode === 'dengar';
  const lanes = MODES[mode].lanes;
  const instruments = LANE_INSTRUMENTS[lanes];
  const wrapRef = useRef<HTMLDivElement>(null);
  const bgRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const fpsRef = useRef<HTMLParagraphElement>(null);
  const [layout, setLayout] = useState<StageLayout | null>(null);
  const [hud, setHud] = useState<Hud>({ score: 0, combo: 0, accuracy: 100, meter: MODES[mode].meter.start, section: '', line: 0, syllable: -1, countdown: 0 });
  const [userPaused, setUserPaused] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(showTutorial);
  const [announcement, setAnnouncement] = useState('');
  const [result, setResult] = useState<SongResult | null>(null);
  const [pressed, setPressed] = useState<boolean[]>(() => new Array(lanes).fill(false));

  const paused = userPaused || tutorialOpen || dialogOpen || !!result;
  const pausedRef = useRef(paused);
  const reducedRef = useRef(reducedMotion);
  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  /** The game's moving parts, created once per song (the component restarts through `key`). */
  const game = useRef<{
    s: GameState;
    clock: SongClock | null;
    kind: 'audio' | 'perf';
    lastOffset: number;
    scheduled: Set<string>;
    scheduledUntil: number;
    hits: RecordedHit[];
    fx: ReturnType<typeof createEffects>;
    input: (kind: 'down' | 'up', lane: number, timeStamp: number, source: string) => void;
    pause: (on: boolean) => void;
  } | null>(null);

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
    sound.current?.prepare(song, chart);
    let L: StageLayout = computeLayout(1, 1, lanes, mode);
    let dpr = 1;
    let dark = isDarkTheme();
    let autoplay: ((now: number) => LaneInput[]) | null = null;
    const autoQueue: LaneInput[] = [];
    const timers: number[] = [];
    const g = {
      s,
      clock: null as SongClock | null,
      kind: 'perf' as 'audio' | 'perf',
      lastOffset: 0,
      scheduled: new Set<string>(),
      scheduledUntil: -COUNT_IN_BEATS * song.spb - 1,
      hits: [] as RecordedHit[],
      fx,
      input: (() => {}) as (kind: 'down' | 'up', lane: number, timeStamp: number, source: string) => void,
      pause: (() => {}) as (on: boolean) => void,
    };
    game.current = g;
    const startSong = -COUNT_IN_BEATS * song.spb;

    const drawStatic = () => {
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bctx.clearRect(0, 0, L.w, L.h);
      drawStage(bctx, L, song.source.province, dark, instruments);
    };
    const resize = () => {
      const r = wrap.getBoundingClientRect();
      dpr = Math.min(DPR_CAP, window.devicePixelRatio || 1);
      L = computeLayout(Math.max(1, Math.round(r.width)), Math.max(1, Math.round(r.height)), lanes, mode);
      setLayout(L);
      bg.width = Math.round(L.w * dpr);
      bg.height = Math.round(L.h * dpr);
      // the moving layers cover only their own area: the stage, and the lane highway (smaller layers to raster and
      // composite every frame)
      for (const [c, rect] of [[stage, L.stage], [live, L.highway]] as const) {
        c.width = Math.round(rect.w * dpr);
        c.height = Math.round(rect.h * dpr);
        c.style.left = `${rect.x}px`;
        c.style.top = `${rect.y}px`;
        c.style.width = `${rect.w}px`;
        c.style.height = `${rect.h}px`;
      }
      clearBanks(cast);
      stageSig = '';
      drawStatic();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    const mo = new MutationObserver(() => {
      const d = isDarkTheme();
      if (d !== dark) {
        dark = d;
        drawStatic();
      }
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    // ---- the clock's source: the heard audio time, or performance.now() ------------------------------------------------
    const srcAt = (perfMs: number): number => {
      const h = sound.current?.heard(perfMs) ?? null;
      if (h !== null) {
        g.lastOffset = h - perfMs / 1000;
        return h;
      }
      return perfMs / 1000;
    };
    const syncSource = (perfMs: number) => {
      const kind: 'audio' | 'perf' = sound.current?.live() ? 'audio' : 'perf';
      if (kind === g.kind) return;
      const tOld = g.kind === 'audio' ? perfMs / 1000 + g.lastOffset : perfMs / 1000;
      g.kind = kind;
      const tNew = srcAt(perfMs);
      if (g.clock) g.clock = rebaseClock(g.clock, tOld, tNew);
      g.scheduled.clear();
      g.scheduledUntil = g.clock ? songAt(g.clock, tNew) : startSong - 1;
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
              if (debug && !fromAuto) g.hits.push({ at: e.at, lane: e.lane, hz: n.hz, stray: false, note: n.note });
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
    g.input = (kind, lane, timeStamp, source) => {
      if (pausedRef.current || !g.clock || s.over || lane < 0 || lane >= lanes) return;
      sound.current?.unlock();
      const off = kind === 'down' ? tapOffsetMs(source, settings.offsetMs) / 1000 : 0;
      const at = songAt(g.clock, srcAt(timeStamp)) - off;
      if (kind === 'down') fx.press[lane] = 0.12;
      handle(stepGame(s, Math.max(s.time, at), [{ kind, lane, at }]), false);
    };

    // ---- pause / resume ------------------------------------------------------------------------------------------------
    g.pause = (on) => {
      const t = srcAt(performance.now());
      if (on) {
        if (!g.clock || g.clock.paused) return;
        g.clock = pauseClock(g.clock, t);
        // a hold is let go by the pause
        const ups: LaneInput[] = [];
        s.holding.forEach((id, lane) => {
          if (id >= 0) ups.push({ kind: 'up', lane, at: g.clock!.pausedSong });
        });
        if (ups.length) handle(stepGame(s, Math.max(s.time, g.clock.pausedSong), ups), false);
        sound.current?.cancel();
        g.scheduled.clear();
        g.scheduledUntil = g.clock.pausedSong;
        if (!s.over) say(ANNOUNCE.paused);
        return;
      }
      if (!g.clock) {
        g.clock = startClock(t + START_LEAD, startSong);
        say(ANNOUNCE.start(song.source.title, mode));
        return;
      }
      if (!g.clock.paused) return;
      const lead = RESUME_BEATS * song.spb;
      g.clock = resumeClock(g.clock, t, lead);
      // the countdown: three soft kendang taps
      const engine = sound.current?.live();
      if (engine) for (let k = 0; k < RESUME_BEATS; k += 1) sound.current?.play({ ref: { id: 'tak' }, gain: 0.16, bus: 'music' }, t + k * song.spb + 0.02);
      say(ANNOUNCE.resumed);
    };
    if (!pausedRef.current) g.pause(false);

    // ---- the frame loop ------------------------------------------------------------------------------------------------
    let last = performance.now();
    let raf = 0;
    let frameDt = 1 / 60;
    let lastHud = '';
    const fpsTimes: number[] = [];
    let fpsShown = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      frameDt += (Math.min(0.05, dt) - frameDt) * 0.1;
      fx.reduced = reducedRef.current;
      syncSource(performance.now());
      const clock = g.clock;
      const realPerf = performance.now();
      const songReal = clock ? songAt(clock, srcAt(realPerf)) : startSong;
      const songDraw = clock ? songAt(clock, srcAt(realPerf + frameDt * 1000)) : startSong;
      if (clock && !pausedRef.current && !s.over) {
        // autoplay (?debug=1): the typical player's inputs, their sounds scheduled exactly at their moment
        if (autoplay) {
          for (const inp of autoplay(songReal + LOOKAHEAD)) {
            autoQueue.push(inp);
            if (inp.kind === 'down') {
              const hz = nearestPitch(chart, inp.lane, inp.at);
              if (g.kind === 'audio') sound.current?.play(hitSound(inp.lane, lanes, hz), timeAt(clock, inp.at));
              // recorded with or without sound: the offline render and the timing check use them
              if (debug) g.hits.push({ at: inp.at, lane: inp.lane, hz, stray: false, note: chart.notes.find((n) => n.lane === inp.lane && Math.abs(n.time - inp.at) < 0.2)?.note });
            }
          }
        }
        const due: LaneInput[] = [];
        while (autoQueue.length && autoQueue[0].at <= songReal) due.push(autoQueue.shift()!);
        handle(stepGame(s, Math.max(s.time, songReal - INPUT_GRACE), due), true);
        // the backing and the guide, scheduled ahead on the song clock
        if (g.kind === 'audio' && !s.over) {
          const to = songReal + LOOKAHEAD;
          if (to > g.scheduledUntil) {
            for (const p of planSounds(song, chart, g.scheduledUntil, to)) {
              if (g.scheduled.has(p.key)) continue;
              g.scheduled.add(p.key);
              const when = timeAt(clock, p.at);
              const engine = sound.current?.live();
              if (!engine || when < engine.ctx.currentTime - 0.02) continue;
              sound.current?.play(p.sound, when, p.kind === 'guide' ? p.note : undefined);
            }
            g.scheduledUntil = to;
          }
        }
      } else if (s.over && autoQueue.length) autoQueue.length = 0;
      if (refreshCast(cast)) stageSig = '';
      stepCast(cast, dt);
      updateEffects(fx, dt, pausedRef.current && !s.over);
      const beatPos = songDraw / song.spb;
      const view = {
        song,
        chart,
        now: songDraw,
        instruments,
        beat: beatPos - Math.floor(beatPos),
        playing: !!clock && !pausedRef.current && songDraw >= 0 && !s.over,
        failed: s.over ? s.failed : null,
      };
      const sf = stageFrame(s, L, cast, fx, view);
      if (sf.sig !== stageSig) {
        stageSig = sf.sig;
        sctx.setTransform(dpr, 0, 0, dpr, -L.stage.x * dpr, -L.stage.y * dpr);
        drawStageLive(sctx, L, sf);
      }
      ctx.setTransform(dpr, 0, 0, dpr, -L.highway.x * dpr, -L.highway.y * dpr);
      drawLive(ctx, s, L, fx, view);
      // HUD and karaoke (state only when something changed)
      let line = 0;
      for (let i = 0; i < song.lines.length; i += 1) if (song.lines[i].start - 0.6 <= songDraw) line = i;
      let syllable = -1;
      for (const n of song.notes) {
        if (n.line !== line) continue;
        if (n.time <= songDraw + 0.02) syllable = n.syllableIndex;
      }
      // the count-in before the first beat, and the resume countdown (the clock stands before its anchor)
      const waiting = clock && !clock.paused ? Math.max(0, clock.anchorT - srcAt(realPerf)) : 0;
      const countdown = !clock || s.over ? 0 : songDraw < 0 ? Math.ceil(-songDraw / song.spb - 1e-6) : Math.ceil(waiting / song.spb - 1e-6);
      const h: Hud = { score: s.score, combo: s.combo, accuracy: Math.round(accuracyOf(s)), meter: Math.round(s.meter * 100) / 100, section, line, syllable, countdown };
      const k = JSON.stringify(h);
      if (k !== lastHud) {
        lastHud = k;
        setHud(h);
      }
      if (debug) {
        fpsTimes.push(now);
        while (fpsTimes.length && now - fpsTimes[0] > 2000) fpsTimes.shift();
        const fps = fpsTimes.length > 1 ? ((fpsTimes.length - 1) * 1000) / (fpsTimes[fpsTimes.length - 1] - fpsTimes[0]) : 0;
        if (Math.abs(fps - fpsShown) >= 0.5 && fpsRef.current) {
          fpsShown = fps;
          fpsRef.current.textContent = `${fps.toFixed(1)} fps · dpr ${dpr} · ${Math.round(L.w * dpr)}x${Math.round(L.h * dpr)} · ${L.orient} · ${g.kind}`;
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
          chart: () => chart,
          /** The documented typical player plays (recordings, measurements; 'perfect' = exactly on time); false stops it. */
          autoplay: (on: boolean, input: InputType | 'perfect' = 'touch') => {
            autoplay = on ? createSimPlayer(chart, seed + 17, input) : null;
          },
          /** A lane input at the CURRENT song time (tests). */
          tap: (lane: number, kind: 'down' | 'up' = 'down') => g.input(kind, lane, performance.now(), 'key'),
          clock: () => (g.clock ? { ...g.clock, kind: g.kind, song: songAt(g.clock, srcAt(performance.now())) } : null),
          fps: () => (fpsTimes.length > 1 ? ((fpsTimes.length - 1) * 1000) / (fpsTimes[fpsTimes.length - 1] - fpsTimes[0]) : 0),
          layout: () => L,
          hits: () => g.hits.slice(),
          /** Offline WAV of the round so far (base64, 48 kHz stereo; WAV time 0 = the first count-in tap). */
          renderWav: async (only?: 'hits') => {
            const [{ renderOffline, toBase64 }, snd] = await Promise.all([import('@/lib/audio/offline'), import('@/lib/games/lagu-daerah/sound')]);
            const end = s.over ? { at: s.failed ? s.time : chart.duration, failed: s.failed } : null;
            const cues = snd.roundCueSheet(song, chart, g.hits, end, only);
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

  // ---- keyboard ---------------------------------------------------------------------------------------------------------
  useEffect(() => {
    const blocked = (e: KeyboardEvent) => {
      if (dialogOpen || tutorialOpen || result) return true;
      const t = e.target as HTMLElement | null;
      return !!t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || !!t.closest('dialog'));
    };
    const onKey = (e: KeyboardEvent) => {
      if (blocked(e)) return;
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
      setPressed((p) => p.map((v, i) => (i === lane ? true : v)));
      game.current?.input('down', lane, e.timeStamp, 'key');
    };
    const onKeyUp = (e: KeyboardEvent) => {
      let lane = laneForKey(e.key, lanes);
      if (lane < 0 && listen && e.key === 'Enter') lane = 0;
      if (lane < 0) return;
      setPressed((p) => p.map((v, i) => (i === lane ? false : v)));
      game.current?.input('up', lane, e.timeStamp, 'key');
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [dialogOpen, tutorialOpen, result, userPaused, lanes, listen]);

  const padDown = useCallback((lane: number, e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setPressed((p) => p.map((v, i) => (i === lane ? true : v)));
    game.current?.input('down', lane, e.timeStamp, e.pointerType);
  }, []);
  const padUp = useCallback((lane: number, e: React.PointerEvent<HTMLButtonElement>) => {
    setPressed((p) => p.map((v, i) => (i === lane ? false : v)));
    game.current?.input('up', lane, e.timeStamp, e.pointerType);
  }, []);
  /** A screen reader's or keyboard's activation (no pointer): a tap now. */
  const padClick = useCallback((lane: number, e: React.MouseEvent<HTMLButtonElement>) => {
    if (e.detail !== 0) return;
    game.current?.input('down', lane, e.timeStamp, 'key');
    game.current?.input('up', lane, e.timeStamp + 60, 'key');
  }, []);

  const L = layout;
  const lyricLine = song.lines[hud.line];
  const meterPct = Math.round(hud.meter * 100);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col" data-testid="lagu-play" data-paused={paused ? '1' : '0'} data-over={result ? '1' : ''} data-mode={mode} data-combo={hud.combo}>
      <div className="flex flex-wrap items-center gap-x-2">
        <div className="flex w-full items-center gap-1 short:order-last short:w-auto">
          {title}
          {tools}
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-2 px-1 py-1 text-foreground short:py-0" data-testid="lagu-hud">
          <FlatCharacter province={song.source.province} gender={character.gender} skinTone={character.skinTone} crop="bust" className="h-9 w-9 shrink-0 rounded-full bg-primary/10 max-[380px]:hidden" label={UI.player} />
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

      <div ref={wrapRef} className="relative min-h-0 flex-1 touch-none select-none overflow-hidden rounded-xl" data-testid="lagu-field">
        <canvas ref={bgRef} className="absolute inset-0 h-full w-full" aria-hidden />
        <canvas ref={stageRef} className="absolute" aria-hidden />
        <canvas ref={liveRef} className="absolute" aria-hidden />
        {L && (
          <>
            {/* the karaoke line and the countdown, at the top of the highway (wider than a narrow highway, so a line fits) */}
            <div className="pointer-events-none absolute flex items-center justify-center" style={lyricBand(L)}>
              {hud.countdown > 0 ? (
                <p className="rounded-xl bg-[#2A1A0E]/90 px-4 py-1 text-xl font-extrabold text-[#F7D36A]" data-testid="lagu-countdown" aria-hidden>
                  {hud.countdown}
                </p>
              ) : settings.lyrics && lyricLine ? (
                <p className="max-w-full truncate rounded-xl bg-[#2A1A0E]/90 px-3 py-1 text-sm font-bold text-[#FEF3E2] sm:text-base" data-testid="lagu-lyrics" aria-hidden>
                  {lyricLine.syllables.map((syl, i) => (
                    <span key={i} className={i === hud.syllable ? 'rounded bg-[#F7D36A] px-0.5 text-[#2A1A0E] underline decoration-2 underline-offset-2' : i < hud.syllable ? 'text-[#F2D7A6]' : ''} data-current={i === hud.syllable ? '1' : undefined}>
                      {syl}
                      {syl.endsWith('-') ? '' : ' '}
                    </span>
                  ))}
                </p>
              ) : null}
            </div>
            {hud.section && (
              <p className="pointer-events-none absolute rounded-lg bg-[#2A1A0E]/85 px-2 py-0.5 text-xs font-bold text-[#FEF3E2]" style={{ left: L.stage.x + 8, top: L.stage.y + 8 }} data-testid="lagu-section">
                {hud.section}
              </p>
            )}
            {/* the pads: one button per lane over its instrument */}
            <div role="group" aria-label={listen ? UI.bigButton : UI.lanesLabel} data-testid="lagu-pads">
              {instruments.map((inst, i) => (
                <button
                  key={i}
                  type="button"
                  onPointerDown={(e) => padDown(i, e)}
                  onPointerUp={(e) => padUp(i, e)}
                  onPointerCancel={(e) => padUp(i, e)}
                  onClick={(e) => padClick(i, e)}
                  onContextMenu={(e) => e.preventDefault()}
                  aria-label={listen ? `${UI.bigButton} (${INSTRUMENT_NAMES[inst]})` : `${INSTRUMENT_NAMES[inst]}, jalur ${i + 1}, tombol ${(LANE_KEYS[lanes][i][0] ?? '').toUpperCase()}`}
                  aria-keyshortcuts={(LANE_KEYS[lanes][i] ?? []).map((k) => k.toUpperCase()).join(' ')}
                  disabled={!!result}
                  className={`absolute flex items-end justify-center rounded-xl pb-1 transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ring ${pressed[i] ? 'bg-[#FEF3E2]/25' : 'bg-transparent hover:bg-[#FEF3E2]/10'}`}
                  style={{ left: L.laneX[i] + 2, top: L.hitY + 2, width: L.laneW - 4, height: L.padH - 4 }}
                  data-testid={`lagu-pad-${i}`}
                >
                  <span className="rounded-md bg-[#2A1A0E]/90 px-1.5 text-[11px] font-bold leading-5 text-[#FEF3E2]">
                    {listen ? UI.bigButton : `${INSTRUMENT_NAMES[inst]} · ${(LANE_KEYS[lanes][i][0] ?? '').toUpperCase()}`}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
        {debug && <p ref={fpsRef} className="pointer-events-none absolute right-2 top-2 rounded bg-black/60 px-2 py-0.5 font-mono text-[11px] text-white" data-testid="lagu-fps" />}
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
