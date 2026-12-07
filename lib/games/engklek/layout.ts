/**
 * Engklek screen layout (Phase 41): where the court sits on the canvas, at what scale, and which way it runs. Pure
 * (tests: the court and the figures are on screen and a box is at least 44 px at 390x620, 844x250 and 1440x700).
 *
 * The court is drawn top-down; the characters stand upright on it (their feet at their place). Two orientations:
 * - `up` (portrait phones, tablets, desktop): the base line at the bottom, the head at the top, the backdrop band above;
 * - `right` (landscape phones, short and wide): the court lies along the screen, the base line on the left and the head
 *   on the right, so the boxes stay big; the friends watch from above the court.
 * The two big buttons are DOM elements below the canvas (not part of this layout).
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Orientation = 'up' | 'right';

export interface CourtLayout {
  w: number;
  h: number;
  orient: Orientation;
  /** Pixels per court unit (a box is 1 × 1). */
  scale: number;
  /** Screen position of the court's origin (the middle of the base line). */
  ox: number;
  oy: number;
  /** The backdrop band (sky, landscape, the rumah adat). */
  back: Rect;
  /** A figure's height in px (skull top to the feet, without headwear). */
  figH: number;
  /** Where the friends stand (court units). */
  friends: [number, number][];
  /** Landscape phones (height ≤ 520 px). */
  short: boolean;
}

/** A figure is this tall in court units (a chibi a little taller than a box). */
export const FIGURE_UNITS = 1.2;
/** The court's extent along its length (court units): home below the base line … the head's top. */
export const COURT_FROM = -1.25;
export const COURT_TO = 7.05;
/** Half its width. */
export const COURT_HALF = 1.05;

export function computeLayout(w: number, h: number): CourtLayout {
  const short = h <= 520;
  const orient: Orientation = short && w > h * 1.35 ? 'right' : 'up';
  if (orient === 'up') {
    const bandMin = Math.round(Math.max(40, Math.min(h * 0.11, 110)));
    const margin = Math.max(6, Math.round(h * 0.015));
    // the head's player reaches about one figure above the head's middle (6.4 + 1.2): a little above COURT_TO
    const top = Math.max(COURT_TO, 6.42 + FIGURE_UNITS) + 0.15;
    const byH = (h - bandMin * 0.55 - margin) / (top - COURT_FROM);
    const byW = w / 4.6;
    const scale = Math.max(24, Math.min(byH, byW, 120));
    const oy = Math.round(h - margin + COURT_FROM * scale);
    const ox = Math.round(w / 2);
    const courtTop = oy - COURT_TO * scale;
    const friends: [number, number][] = w / scale >= 4.2 ? [[-1.75, 0.4], [1.75, 1.5], [-1.75, 2.9]] : [[-1.45, -0.75], [1.45, -0.75]];
    return { w, h, orient, scale, ox, oy, back: { x: 0, y: 0, w, h: Math.round(Math.max(bandMin, courtTop + scale * 0.3)) }, figH: FIGURE_UNITS * scale, friends, short };
  }
  // right: along the screen; the friends stand above the court (court x −1.8 = screen up)
  const margin = Math.max(6, Math.round(w * 0.012));
  const byW = (w - margin * 2) / (COURT_TO - COURT_FROM + 0.4);
  const byH = (h - margin) / (COURT_HALF + 1.8 + FIGURE_UNITS + 0.1);
  const scale = Math.max(24, Math.min(byW, byH, 110));
  const span = (COURT_TO - COURT_FROM) * scale;
  const ox = Math.round((w - span) / 2 - COURT_FROM * scale);
  const oy = Math.round(h - margin - COURT_HALF * scale);
  const friends: [number, number][] = [[-1.8, 0.6], [-1.8, 2.6], [-1.8, 4.6]];
  return { w, h, orient, scale, ox, oy, back: { x: 0, y: 0, w, h: Math.round(Math.max(20, oy - (COURT_HALF + 0.9) * scale)) }, figH: FIGURE_UNITS * scale, friends, short };
}

/** Screen position of a court point (x across, y up the court). */
export function toScreen(L: CourtLayout, x: number, y: number): [number, number] {
  return L.orient === 'up' ? [L.ox + x * L.scale, L.oy - y * L.scale] : [L.ox + y * L.scale, L.oy + x * L.scale];
}

/** Court point of a screen position (the inverse). */
export function toCourt(L: CourtLayout, sx: number, sy: number): [number, number] {
  return L.orient === 'up' ? [(sx - L.ox) / L.scale, (L.oy - sy) / L.scale] : [(sy - L.oy) / L.scale, (sx - L.ox) / L.scale];
}

/** A screen drag vector (px) as a court vector. */
export function screenToCourtVector(L: CourtLayout, dx: number, dy: number): [number, number] {
  return L.orient === 'up' ? [dx / L.scale, -dy / L.scale] : [dy / L.scale, dx / L.scale];
}

/** The pull (px) that gives full power: a third of the shorter side, at least 120 px. */
export function maxPull(L: CourtLayout): number {
  return Math.max(120, Math.min(L.w, L.h) * 0.36);
}
