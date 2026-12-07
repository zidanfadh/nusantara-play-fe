/**
 * Galasin screen layout (Phase 40): where the court sits on the canvas, at what scale, and where the backdrop band and
 * the surroundings go. Pure (tests: the court is on screen, centred, a zone is at least 34 px deep, at 390x700,
 * 844x320 and 1440x780). The court is drawn top-down with the home line at the bottom; the characters stand upright
 * on it (their feet at their place).
 */
import { ZONE_DEPTH } from './rules';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CourtLayout {
  w: number;
  h: number;
  lines: number;
  /** Pixels per court unit (the court is 1 wide). */
  scale: number;
  /** The court's rectangle (home edge at the bottom). */
  court: Rect;
  /** The backdrop band above the court (sky, landscape, the rumah adat). */
  back: Rect;
  /** A figure's height in px (skull top to the feet, without headwear). */
  figH: number;
  portrait: boolean;
  /** Landscape phones (height ≤ 500 px). */
  short: boolean;
}

/** A figure is this tall in court units (a little more than a zone: chibi heads overlap the zone behind). */
export const FIGURE_UNITS = 0.34;

/** Depth of the whole court in court units: the home zone, the boxes and the far zone. */
export function courtDepth(lines: number): number {
  return (lines + 1) * ZONE_DEPTH;
}

export function computeLayout(w: number, h: number, lines: number): CourtLayout {
  const portrait = h >= w;
  const short = h <= 500;
  const depth = courtDepth(lines);
  const backH = Math.round(Math.max(short ? 26 : 48, Math.min(h * 0.14, 130)));
  const marginB = Math.max(6, Math.round(h * 0.02));
  const availH = h - backH - marginB;
  // The far zone's figures stand on the court and reach up into the backdrop band by about half their height.
  const byH = availH / (depth + FIGURE_UNITS * 0.35);
  const byW = (portrait ? w * 0.9 : w * (short ? 0.42 : 0.5));
  const scale = Math.max(40, Math.min(byH, byW));
  const cw = scale;
  const ch = depth * scale;
  const court: Rect = { x: Math.round((w - cw) / 2), y: Math.round(h - marginB - ch), w: Math.round(cw), h: Math.round(ch) };
  return { w, h, lines, scale, court, back: { x: 0, y: 0, w, h: Math.max(backH, court.y) }, figH: FIGURE_UNITS * scale, portrait, short };
}

/** Screen position of a court point (x across, y up from the home zone's middle). */
export function toScreen(L: CourtLayout, x: number, y: number): [number, number] {
  return [L.court.x + (x + 0.5) * L.scale, L.court.y + L.court.h - (y + ZONE_DEPTH / 2) * L.scale];
}

/** Screen y of guard line k (1 … L). */
export function lineScreenY(L: CourtLayout, k: number): number {
  return toScreen(L, 0, (k - 0.5) * ZONE_DEPTH)[1];
}
