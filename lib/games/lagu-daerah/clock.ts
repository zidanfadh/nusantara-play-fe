/**
 * The song clock of Lagu Daerah (Phase 42). Pure.
 *
 * ONE clock decides what is heard, what is drawn and how a tap is judged. Its source is the AudioContext's time AS
 * HEARD (the context time whose samples are leaving the speaker now) while sound is on, and performance.now() (in
 * seconds) while it is off. Then:
 *
 * - a sound for song time x is scheduled at context time `timeAt(clock, x)`: it is heard exactly when the clock reads x;
 * - a frame shows song time `songAt(clock, heard time when the frame reaches the screen)`;
 * - a tap is judged at `songAt(clock, heard time at the tap's own timestamp)` minus the calibration offset.
 *
 * The clock is an anchor (source time ↔ song time) that runs at 1 s per s. Before the anchor it stands still, which
 * gives the count-in its start and the resume its countdown without moving the song: `resume` puts the anchor
 * RESUME_BEATS beats into the future at the song time where the pause stopped, so the song goes on exactly where it was.
 */

export interface SongClock {
  /** Source time (s) of the anchor. */
  anchorT: number;
  /** Song time (s) at the anchor; the clock reads this before the anchor too. */
  anchorSong: number;
  paused: boolean;
  /** Song time where a pause stopped the clock. */
  pausedSong: number;
}

/** A clock whose song time `startSong` is reached at source time `t0` (and that stands at `startSong` before it). */
export function startClock(t0: number, startSong: number): SongClock {
  return { anchorT: t0, anchorSong: startSong, paused: false, pausedSong: startSong };
}

/** The song time at source time `t`. */
export function songAt(c: Readonly<SongClock>, t: number): number {
  if (c.paused) return c.pausedSong;
  return c.anchorSong + Math.max(0, t - c.anchorT);
}

/** The source time at which the clock reads song time `x` (x ≥ the anchor's song time). */
export function timeAt(c: Readonly<SongClock>, x: number): number {
  return c.anchorT + (x - c.anchorSong);
}

export function pauseClock(c: Readonly<SongClock>, t: number): SongClock {
  if (c.paused) return { ...c };
  return { ...c, paused: true, pausedSong: songAt(c, t) };
}

/** Goes on after `lead` seconds (the countdown) from where the pause stopped. */
export function resumeClock(c: Readonly<SongClock>, t: number, lead: number): SongClock {
  if (!c.paused) return { ...c };
  return { anchorT: t + lead, anchorSong: c.pausedSong, paused: false, pausedSong: c.pausedSong };
}

/**
 * The same song position on another time source (sound switched on or off mid-song): `tOld` and `tNew` are the same
 * moment on the old and the new source. A clock standing before its anchor keeps the time it still has to wait.
 */
export function rebaseClock(c: Readonly<SongClock>, tOld: number, tNew: number): SongClock {
  if (c.paused) return { ...c };
  if (tOld < c.anchorT) return { ...c, anchorT: tNew + (c.anchorT - tOld) };
  return { anchorT: tNew, anchorSong: songAt(c, tOld), paused: false, pausedSong: c.pausedSong };
}

/** What `AudioContext.getOutputTimestamp()` returns. */
export interface OutputStamp {
  contextTime: number;
  /** performance.now() ms. */
  performanceTime: number;
}

/**
 * The context time HEARD at performance.now() moment `perfMs`: from the output timestamp when the browser gives one,
 * else `currentTime` minus the output latency (both read at `nowPerfMs`).
 */
export function heardTime(perfMs: number, out: OutputStamp | null, currentTime: number, nowPerfMs: number, latency: number): number {
  if (out && out.performanceTime > 0 && out.contextTime > 0) return out.contextTime + (perfMs - out.performanceTime) / 1000;
  return currentTime - latency + (perfMs - nowPerfMs) / 1000;
}
