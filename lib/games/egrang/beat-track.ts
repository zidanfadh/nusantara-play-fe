/**
 * The Batok beat track (Phase 36): what the timing indicator shows, as data. Pure, no DOM; render.ts draws it and the
 * page highlights the pads from it; tests/games/egrang-beat-track.test.ts checks every state.
 *
 * Rhythm-game style: one marker per beat travels down a lane towards a fixed hit line and reaches it exactly on the
 * beat (the page passes the time that will be ON SCREEN, so the marker hits the line when the beat is heard). Two
 * lanes, left and right, above the "Kiri" / "Kanan" pads; each marker carries the foot to use, as text: colour is
 * never the only cue. A marker for "either foot" (the first step, or the first after a slip) shows in both lanes.
 *
 * Marker kinds:
 * - `countIn`: the kendang during the countdown (k ≤ 0; steps do not count yet), small, no foot;
 * - `step`: a beat to step on (`foot` = the foot that keeps the feet alternating, or 'any');
 * - `hit` / `missed`: a beat that has passed (stepped on / not); `hit` carries the verdict for the feedback mark;
 * - `rest`: a beat skipped because the shell slipped (no step counts);
 * - `resume`: the first beat on which a step counts again after a slip ('any' foot).
 */
import { beatTime, firstCountInBeat, otherFoot, TUNING } from './engine';
import type { Foot, RacerState } from './types';

/** How far ahead markers appear (s: three beats) and how long a passed marker stays below the line (s). */
export const TRACK_TIMING = { lead: TUNING.batok.beat * 3, tail: 0.3 } as const;

export type MarkerFoot = Foot | 'any';
export type MarkerKind = 'countIn' | 'step' | 'hit' | 'missed' | 'rest' | 'resume';

export interface TrackMarker {
  k: number;
  /** Seconds until the beat (negative = passed). */
  dt: number;
  kind: MarkerKind;
  /** The foot asked for ('any' = either), null for count-in, rest and missed beats. */
  foot: MarkerFoot | null;
}

export type TrackStatus = 'countdown' | 'walk' | 'stumble' | 'finished';

export interface TrackState {
  status: TrackStatus;
  markers: TrackMarker[];
  /** The foot of the next beat to step on (highlights that pad); 'any' = either; null = no step now. */
  next: MarkerFoot | null;
  /** After a slip: the beat to come back in on. */
  resumeBeat: number | null;
}

/**
 * The track for racer `r` at race time `raceT` (seconds from the start signal; negative in the countdown).
 * `hitBeats` = the beats the racer stepped on (the page keeps them; the engine only keeps the last).
 */
export function beatTrackState(r: RacerState, raceT: number, countdown: number, hitBeats: ReadonlySet<number> = new Set()): TrackState {
  const beat = TUNING.batok.beat;
  const win = TUNING.batok.goodWindow;
  const from = Math.max(firstCountInBeat(countdown), Math.ceil((raceT - TRACK_TIMING.tail) / beat - 1e-9));
  const to = Math.floor((raceT + TRACK_TIMING.lead) / beat + 1e-9);
  const status: TrackStatus = raceT < 0 ? 'countdown' : r.phase === 'finished' ? 'finished' : r.phase === 'stumbling' ? 'stumble' : 'walk';
  const resume = status === 'stumble' && r.resumeBeat > 0 ? r.resumeBeat : null;
  // The first beat still open for a step: after the last used beat, its window not closed yet (and after a slip not
  // before the resume beat).
  let first = Math.max(r.lastBeat + 1, Math.ceil((raceT - win) / beat - 1e-9), 1);
  if (resume !== null) first = Math.max(first, resume);
  const nextFoot: MarkerFoot = status === 'walk' && r.lastFoot ? otherFoot(r.lastFoot) : 'any';
  const markers: TrackMarker[] = [];
  for (let k = from; k <= to; k += 1) {
    const dt = beatTime(k) - raceT;
    if (k <= 0) {
      markers.push({ k, dt, kind: 'countIn', foot: null });
      continue;
    }
    if (status === 'finished') continue;
    if (hitBeats.has(k)) {
      markers.push({ k, dt, kind: 'hit', foot: null });
      continue;
    }
    if (k < first) {
      markers.push({ k, dt, kind: resume !== null && k > r.lastBeat ? 'rest' : 'missed', foot: null });
      continue;
    }
    if (resume !== null && k === resume) {
      markers.push({ k, dt, kind: 'resume', foot: 'any' });
      continue;
    }
    // Alternate from the next foot; 'any' stays 'any' until the player has chosen.
    const i = k - first;
    const foot: MarkerFoot = nextFoot === 'any' ? 'any' : i % 2 === 0 ? nextFoot : otherFoot(nextFoot);
    markers.push({ k, dt, kind: 'step', foot });
  }
  const next = status === 'walk' ? nextFoot : status === 'countdown' ? 'any' : null;
  return { status, markers, next, resumeBeat: resume };
}
