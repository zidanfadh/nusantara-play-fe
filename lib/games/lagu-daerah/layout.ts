/**
 * Screen layout of Lagu Daerah (Phase 42), pure: where the stage (the pendopo with the player and the audience) and the
 * lane highway go, the hit line, the pads (the tap targets, always at the bottom, at least 44 px wide and tall), and how
 * fast notes fall. Three shapes:
 *
 * - portrait (phones upright): the stage on top, the highway below it, centred;
 * - landscape (short screens, at most 500 px high): the stage on the left, the highway on the right, full height;
 * - wide (tablets, desktop): the stage fills the background, the highway stands in the middle in front of it.
 */
import type { PlayMode } from './types';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface StageLayout {
  w: number;
  h: number;
  orient: 'portrait' | 'landscape' | 'wide';
  stage: Rect;
  highway: Rect;
  lanes: number;
  laneW: number;
  /** Left edge of each lane (px). */
  laneX: number[];
  /** The hit line (px) and the top where notes appear. */
  hitY: number;
  topY: number;
  /** Height of the pad zone under the hit line (the DOM tap targets). */
  padH: number;
  /** Seconds a note takes from the top to the hit line. */
  lead: number;
  /** Pixels per model unit for the stage's characters. */
  figScale: number;
}

/** Screens at most this high are "short" (the site's landscape-phone rule, Phase 30). */
export const SHORT_MAX = 500;
/** Seconds a note falls from the top to the hit line, per mode (slower where the notes are few). */
export const NOTE_LEAD: Readonly<Record<PlayMode, number>> = { mudah: 1.9, dengar: 1.9, sedang: 1.6, sulit: 1.4 };
export const MIN_LANE = 48;
/** The band at the top of the highway for the karaoke line and the countdown (notes appear below it). */
export const TOP_BAND = 44;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function computeLayout(w: number, h: number, lanes: number, mode: PlayMode): StageLayout {
  const lead = NOTE_LEAD[mode];
  let stage: Rect;
  let highway: Rect;
  let padH: number;
  let orient: StageLayout['orient'];
  const want = lanes === 1 ? 220 : lanes * 112;
  if (h <= SHORT_MAX && w > h) {
    orient = 'landscape';
    const sw = Math.round(w * 0.42);
    stage = { x: 0, y: 0, w: sw, h };
    const hw = Math.round(clamp(Math.min(want, w - sw - 16, 460), lanes * MIN_LANE, w));
    highway = { x: sw + Math.round((w - sw - hw) / 2), y: 0, w: hw, h };
    padH = Math.round(clamp(h * 0.2, 52, 72));
  } else if (w < h * 0.9) {
    orient = 'portrait';
    const sh = Math.round(clamp(h * 0.3, 140, 300));
    stage = { x: 0, y: 0, w, h: sh };
    const hw = Math.round(clamp(Math.min(want, w - 16, 460), lanes * MIN_LANE, w));
    highway = { x: Math.round((w - hw) / 2), y: sh, w: hw, h: h - sh };
    padH = Math.round(clamp(h * 0.11, 64, 96));
  } else {
    orient = 'wide';
    stage = { x: 0, y: 0, w, h };
    const hw = Math.round(clamp(Math.min(want, 480, w * 0.5), lanes * MIN_LANE, w));
    const top = Math.round(h * 0.16);
    highway = { x: Math.round((w - hw) / 2), y: top, w: hw, h: h - top };
    padH = Math.round(clamp(h * 0.12, 64, 96));
  }
  const laneW = highway.w / lanes;
  const laneX = Array.from({ length: lanes }, (_, i) => highway.x + i * laneW);
  const hitY = highway.y + highway.h - padH;
  const topY = highway.y + TOP_BAND;
  // characters: about 40 % of the stage's height tall (model units: about 100 high)
  const figScale = clamp((orient === 'wide' ? stage.h * 0.3 : stage.h * 0.55) / 100, 0.6, 3.2);
  return { w, h, orient, stage, highway, lanes, laneW, laneX, hitY, topY, padH, lead, figScale };
}

/** The y (px) of a note at song time `t` when the song is at `now` (below the hit line once it is past). */
export function noteY(L: StageLayout, t: number, now: number): number {
  return L.hitY - ((t - now) / L.lead) * (L.hitY - L.topY);
}

/** The lane under an x (px), or −1. */
export function laneAt(L: StageLayout, x: number): number {
  if (x < L.highway.x || x >= L.highway.x + L.highway.w) return -1;
  return Math.min(L.lanes - 1, Math.floor((x - L.highway.x) / L.laneW));
}
