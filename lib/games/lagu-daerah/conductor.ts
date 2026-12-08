/**
 * The conductor of one Lagu Daerah song (Phase 43). Pure: no React, no DOM, no AudioContext — the page feeds it the
 * performance.now() moment of each frame and a sample of the AudioContext (audio-clock.ts), and it owns the song clock
 * (clock.ts): which time source it runs on, when it may start, when it stops, and how far the song has really progressed.
 *
 * Rules (each one a Phase 43 bug fix, see the report):
 * - The clock runs on the context's HEARD time while the player wants sound (it is on, starting or blocked), else on
 *   performance time (sound muted or unsupported).
 * - It may START on audio only when the context is running AND its time advanced over ~100 ms (`AudioTimeline.ready`);
 *   until then the phase is `waiting` (the page shows "Ketuk untuk mulai suara").
 * - Every reading of the clock and every rebase uses times of the clock's OWN source (Phase 42 anchored a new song on
 *   audio time while it believed it ran on performance time; the next frame's rebase moved the song forward by the
 *   time the page had been open before the context started → "Lagu selesai!" at once on phones).
 * - The song never jumps: a source that moves more than JUMP_TOLERANCE faster than real time, or backwards, is absorbed
 *   (the anchor shifts so the song advances by the real time), and the engine may never be stepped past
 *   start + progressed, where `progressed` only counts real advance on a running clock.
 * - While the context makes no progress the song stands still; after STALL_PAUSE_MS the phase is `stalled` ("Suara
 *   terhenti — ketuk untuk lanjut"): it goes on (with the resume countdown) only after a tap AND a ready context.
 */
import { createAudioTimeline, type AudioSample, type AudioTimeline } from './audio-clock';
import { pauseClock, rebaseClock, resumeClock, songAt, startClock, timeAt, type SongClock } from './clock';

export type ConductorPhase = 'waiting' | 'running' | 'stalled' | 'over';
export type ClockKind = 'audio' | 'perf';

export const CONDUCTOR = {
  /** A source step more than this (s) faster than real time is a jump, never song progress. */
  JUMP_TOLERANCE: 0.25,
  /** A source step back by more than this (s) is absorbed too. */
  BACK_TOLERANCE: 0.05,
  /** No audio progress for this long (ms) while playing → `stalled`. */
  STALL_PAUSE_MS: 500,
  /** `waiting` this long (ms) before the page asks for a tap (a quick unlock never flashes the prompt). */
  PROMPT_AFTER_MS: 350,
} as const;

export interface ConductorOptions {
  /** Song time of the clock's start (the count-in's first beat, negative). */
  startSong: number;
  /** Seconds between the start and the first count-in tap; seconds of the resume countdown. */
  startLead: number;
  resumeLead: number;
}

export interface AudioInput {
  /** The player wants sound (status on / starting / blocked); false = muted or unsupported. */
  wants: boolean;
  sample: AudioSample | null;
}

export interface Tick {
  phase: ConductorPhase;
  kind: ClockKind;
  /** Song time now and at the moment this frame reaches the screen. */
  songReal: number;
  songDraw: number;
  /** The engine may be stepped up to here (start + real progress). */
  engineLimit: number;
  /** Seconds the clock still stands before its anchor (count-in, resume countdown). */
  waiting: number;
  /** The source changed or jumped: everything scheduled ahead must be dropped and planned again. */
  reschedule: boolean;
  /** Show "Ketuk untuk mulai suara" / "Suara terhenti — ketuk untuk lanjut". */
  prompt: 'start' | 'stall' | null;
}

export interface ConductorEvent {
  at: number;
  type: 'start' | 'rebase' | 'jump' | 'stall' | 'resume' | 'pause';
  detail?: string;
}

export interface Conductor {
  tick(perfNow: number, frameMs: number, audio: AudioInput): Tick;
  /** User pause / resume (the pause sheet, a hidden tab). */
  pause(perfNow: number): void;
  resume(perfNow: number): void;
  /** A tap or a key on the prompt: the page also resumes the context inside the same gesture. */
  ack(): void;
  /** The song ended (the engine's `over`). */
  finish(): void;
  /** Song time at a performance.now() moment (a tap's own timestamp); null before the clock runs. */
  songAtPerf(perfMs: number): number | null;
  /** Source time (context time when `kind` is audio) at which the clock reads song time `x`. */
  timeAt(x: number): number | null;
  readonly clock: SongClock | null;
  readonly kind: ClockKind;
  readonly phase: ConductorPhase;
  readonly progressed: number;
  readonly timeline: AudioTimeline;
  readonly userPaused: boolean;
  /** The last 20 clock events (diagnostics). */
  readonly events: readonly ConductorEvent[];
}

export function createConductor(o: ConductorOptions, timeline: AudioTimeline = createAudioTimeline()): Conductor {
  let clock: SongClock | null = null;
  let kind: ClockKind = 'perf';
  let phase: ConductorPhase = 'waiting';
  let userPaused = false;
  let acked = false;
  let waitingSince: number | null = null;
  let unhealthySince: number | null = null;
  let lastHealthyPerf = -Infinity;
  let lastSrc: number | null = null;
  let lastPerf: number | null = null;
  let lastSong: number | null = null;
  let progressed = 0;
  let pendingReschedule = false;
  const events: ConductorEvent[] = [];
  const log = (at: number, type: ConductorEvent['type'], detail?: string) => {
    events.push({ at: Math.round(at), type, detail });
    if (events.length > 20) events.shift();
  };

  /** The clock's source time at a performance moment (its own source; frozen at the last healthy moment on a stall). */
  const src = (perfMs: number): number => {
    if (kind === 'perf') return perfMs / 1000;
    const h = timeline.heard(Math.min(perfMs, lastHealthyPerf + 50));
    return h ?? perfMs / 1000;
  };

  const resetTracking = () => {
    lastSrc = null;
    lastPerf = null;
    lastSong = null;
  };

  return {
    tick(perfNow, frameMs, audio) {
      let reschedule = pendingReschedule;
      pendingReschedule = false;
      if (audio.wants) timeline.observe(audio.sample, perfNow);
      const healthy = audio.wants && timeline.healthy(perfNow);
      if (healthy) {
        lastHealthyPerf = perfNow;
        unhealthySince = null;
      } else if (unhealthySince === null) unhealthySince = perfNow;
      const want: ClockKind = audio.wants ? 'audio' : 'perf';

      if (phase === 'over' || userPaused) {
        // nothing moves; keep the source readings fresh so a resume starts from now
        resetTracking();
      } else if (phase === 'waiting') {
        if (waitingSince === null) waitingSince = perfNow;
        if (want === 'perf' || timeline.ready(perfNow)) {
          kind = want;
          clock = startClock(src(perfNow) + o.startLead, o.startSong);
          phase = 'running';
          waitingSince = null;
          reschedule = true;
          log(perfNow, 'start', kind);
        }
      } else if (phase === 'stalled') {
        if (want === 'perf' || (acked && timeline.ready(perfNow))) {
          kind = want;
          clock = resumeClock(clock!, src(perfNow), o.resumeLead);
          phase = 'running';
          acked = false;
          reschedule = true;
          resetTracking();
          log(perfNow, 'resume', kind);
        }
      } else if (phase === 'running' && clock) {
        // the source follows the player's choice (sound toggled mid-song); to audio only on a ready context
        if (kind !== want && (want === 'perf' || timeline.ready(perfNow))) {
          const tOld = src(perfNow);
          kind = want;
          clock = rebaseClock(clock, tOld, src(perfNow));
          reschedule = true;
          resetTracking();
          log(perfNow, 'rebase', kind);
        }
        if (kind === 'audio' && !healthy && unhealthySince !== null && perfNow - unhealthySince >= CONDUCTOR.STALL_PAUSE_MS) {
          clock = pauseClock(clock, src(perfNow));
          phase = 'stalled';
          acked = false;
          reschedule = true;
          resetTracking();
          log(perfNow, 'stall', timeline.lastState ?? 'none');
        } else {
          const s = src(perfNow);
          if (lastSrc !== null && lastPerf !== null) {
            const d = s - lastSrc;
            const r = (perfNow - lastPerf) / 1000;
            if (d > r + CONDUCTOR.JUMP_TOLERANCE || d < -CONDUCTOR.BACK_TOLERANCE) {
              clock = { ...clock, anchorT: clock.anchorT + (d - r) };
              reschedule = true;
              log(perfNow, 'jump', `${Math.round((d - r) * 1000)} ms`);
            }
          }
          lastSrc = s;
          const song = songAt(clock, s);
          if (lastSong !== null && lastPerf !== null && song > lastSong) progressed += Math.min(song - lastSong, (perfNow - lastPerf) / 1000 + 0.05);
          lastSong = song;
          lastPerf = perfNow;
        }
      }

      const running = phase === 'running' && !userPaused && clock;
      const songReal = clock ? songAt(clock, src(perfNow)) : o.startSong;
      const songDraw = clock ? songAt(clock, src(perfNow + frameMs)) : o.startSong;
      const waiting = running ? Math.max(0, clock!.anchorT - src(perfNow)) : 0;
      let prompt: Tick['prompt'] = null;
      if (!userPaused && phase === 'waiting' && waitingSince !== null && perfNow - waitingSince >= CONDUCTOR.PROMPT_AFTER_MS) prompt = 'start';
      if (!userPaused && phase === 'stalled') prompt = 'stall';
      return { phase, kind, songReal, songDraw, engineLimit: o.startSong + progressed, waiting, reschedule, prompt };
    },
    pause(perfNow) {
      if (userPaused) return;
      userPaused = true;
      if (clock && phase === 'running') {
        clock = pauseClock(clock, src(perfNow));
        pendingReschedule = true;
        log(perfNow, 'pause');
      }
    },
    resume(perfNow) {
      if (!userPaused) return;
      userPaused = false;
      resetTracking();
      // "Lanjut" is a tap: it answers a stall prompt too
      if (phase === 'stalled') acked = true;
      if (!clock || phase !== 'running') return;
      if (kind === 'audio' && !timeline.ready(perfNow)) {
        // the context is not playing (suspended while hidden, interrupted): wait for it, like a stall the player
        // already answered (the tap on "Lanjut" resumed the context)
        phase = 'stalled';
        acked = true;
        log(perfNow, 'stall', 'resume');
        return;
      }
      clock = resumeClock(clock, src(perfNow), o.resumeLead);
      pendingReschedule = true;
      log(perfNow, 'resume', kind);
    },
    ack() {
      acked = true;
    },
    finish() {
      phase = 'over';
    },
    songAtPerf(perfMs) {
      return clock ? songAt(clock, src(perfMs)) : null;
    },
    timeAt(x) {
      return clock ? timeAt(clock, x) : null;
    },
    get clock() {
      return clock;
    },
    get kind() {
      return kind;
    },
    get phase() {
      return phase;
    },
    get progressed() {
      return progressed;
    },
    get timeline() {
      return timeline;
    },
    get userPaused() {
      return userPaused;
    },
    get events() {
      return events;
    },
  };
}
