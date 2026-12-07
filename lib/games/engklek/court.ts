/**
 * The engklek court of Phase 41 (pure geometry, no state): the rows and boxes, where a point lies (which box, how far
 * from the nearest line), the trip's path (which row comes next and what it needs) and where the player stands.
 *
 * Court units: a box is 1 × 1; x across (−1 … +1), y up from the base line (types.ts). Rows 1, 2, 3, 5 are single
 * boxes (x −0.5 … 0.5), rows 4 and 6 two boxes side by side (left x −1 … 0, right 0 … 1), row 7 the head: a half
 * disc of radius 1 centred on (0, 6).
 */
import { GACUK_RADIUS, LINE_HALF } from './rules';
import type { Feet, RowDef } from './types';

export const ROWS: readonly RowDef[] = [
  { index: 1, kind: 'single', boxes: [1] },
  { index: 2, kind: 'single', boxes: [2] },
  { index: 3, kind: 'single', boxes: [3] },
  { index: 4, kind: 'double', boxes: [4, 5] },
  { index: 5, kind: 'single', boxes: [6] },
  { index: 6, kind: 'double', boxes: [7, 8] },
  { index: 7, kind: 'head', boxes: [9] },
];

export const TOP_ROW = 7;
/** The head's centre (on the top edge of row 6) and radius. */
export const HEAD = { x: 0, y: 6, r: 1 } as const;
/** How far inside every line the gacuk's centre must rest. */
export const INSIDE_MARGIN = GACUK_RADIUS + LINE_HALF;

export function rowDef(row: number): RowDef | null {
  return ROWS[row - 1] ?? null;
}

export function rowOfBox(box: number): number {
  return ROWS.find((r) => r.boxes.includes(box))?.index ?? 0;
}

/** A box's rectangle (the head: its bounding box) in court units. */
export function boxRect(box: number): { x0: number; x1: number; y0: number; y1: number } {
  const row = rowOfBox(box);
  const def = rowDef(row)!;
  if (def.kind === 'head') return { x0: -1, x1: 1, y0: 6, y1: 7 };
  const y0 = row - 1;
  if (def.kind === 'single') return { x0: -0.5, x1: 0.5, y0, y1: y0 + 1 };
  return def.boxes[0] === box ? { x0: -1, x1: 0, y0, y1: y0 + 1 } : { x0: 0, x1: 1, y0, y1: y0 + 1 };
}

/** A box's centre (the head: the centroid of the half disc, 4r / 3π above its straight edge). */
export function boxCenter(box: number): [number, number] {
  if (box === 9) return [HEAD.x, HEAD.y + (4 * HEAD.r) / (3 * Math.PI)];
  const r = boxRect(box);
  return [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2];
}

/**
 * Which box a point lies in, and its clearance: the distance to the nearest line of that box (> 0 inside). Points on
 * a line between two boxes belong to the box whose inside they are nearer to. Null when the point is off the court.
 */
export function locate(x: number, y: number): { box: number; clearance: number } | null {
  if (y < 0) return null;
  if (y >= HEAD.y) {
    const d = Math.hypot(x - HEAD.x, y - HEAD.y);
    if (d > HEAD.r) return null;
    return { box: 9, clearance: Math.min(HEAD.r - d, y - HEAD.y) };
  }
  const row = Math.floor(y) + 1;
  const def = rowDef(row);
  if (!def) return null;
  let box: number;
  if (def.kind === 'single') {
    if (Math.abs(x) > 0.5) return null;
    box = def.boxes[0];
  } else {
    if (Math.abs(x) > 1) return null;
    box = x < 0 ? def.boxes[0] : def.boxes[1];
  }
  const r = boxRect(box);
  let clearance = Math.min(x - r.x0, r.x1 - x, y - r.y0, r.y1 - y);
  // the head's straight edge is the top line of row 6 for the whole double row
  if (box === 7 || box === 8) clearance = Math.min(clearance, HEAD.y - y);
  return { box, clearance };
}

/** True when a gacuk resting at (x, y) lies fully inside `box` (clear of every line). */
export function insideBox(x: number, y: number, box: number): boolean {
  const at = locate(x, y);
  return !!at && at.box === box && at.clearance >= INSIDE_MARGIN;
}

/**
 * What a row needs right now, given where the gacuk lies: `blocked` = the player must not land there at all (the
 * gacuk's single box or the head: the hop goes over it); otherwise the feet. A double row holding the gacuk needs ONE
 * foot (in the free box). Home (row 0) needs both feet (both feet down outside the court).
 */
export function rowNeed(row: number, gacukBox: number, holding: boolean): { blocked: boolean; feet: Feet } {
  if (row <= 0) return { blocked: false, feet: 2 };
  const def = rowDef(row)!;
  const hasGacuk = !holding && def.boxes.includes(gacukBox);
  if (def.kind === 'double') return { blocked: false, feet: hasGacuk ? 1 : 2 };
  if (hasGacuk) return { blocked: true, feet: def.kind === 'head' ? 2 : 1 };
  return { blocked: false, feet: def.kind === 'head' ? 2 : 1 };
}

/** The top of the trip: the head, or row 6 when the gacuk lies in the head. */
export function topRow(gacukBox: number): number {
  return gacukBox === 9 ? TOP_ROW - 1 : TOP_ROW;
}

/**
 * Where the player picks the gacuk up: on the way back, the row before the gacuk's row (above it; for the head, the row
 * below it, where the player turns).
 */
export function pickupRow(gacukBox: number): number {
  const r = rowOfBox(gacukBox);
  return r === TOP_ROW ? TOP_ROW - 1 : r + 1;
}

/**
 * The row the next hop lands on: up, the next row that is not blocked; down, simply the next row below (before the
 * pickup that may be the gacuk's own row: landing there is stepping on the gacuk). Null at the top going up.
 */
export function nextRow(pos: number, dir: 1 | -1, gacukBox: number, holding: boolean): number | null {
  if (dir > 0) {
    let r = pos + 1;
    while (r <= TOP_ROW && rowNeed(r, gacukBox, holding).blocked) r += 1;
    return r <= TOP_ROW ? r : null;
  }
  return pos - 1 >= 0 ? pos - 1 : null;
}

/**
 * Where the player stands on a row (the ground point between the feet): a single box's centre; between the two boxes
 * of a double row (one foot in each), or in the free box when the gacuk lies in the other; inside the head; home.
 */
export function standPoint(row: number, gacukBox: number, holding: boolean): [number, number] {
  if (row <= 0) return [0, -0.5];
  const def = rowDef(row)!;
  if (def.kind === 'head') return [0, HEAD.y + 0.42];
  if (def.kind === 'single') return [0, row - 0.5];
  if (!holding && def.boxes.includes(gacukBox)) return [gacukBox === def.boxes[0] ? 0.5 : -0.5, row - 0.5];
  return [0, row - 0.5];
}
