/**
 * Screen layout of the Dapur Rasa scene (Phase 39), pure: rectangles in CSS pixels of the play area (the canvas below
 * the HUD). The canvas draws at these places and the transparent DOM buttons (trays, stations, trash, customers, the
 * plate) sit exactly over them, so touch, mouse, keyboard and screen readers share one geometry.
 *
 * - Portrait phones: the awning, customers in the upper part, the counter in the middle (stations | plate | bin), the
 *   trays in TWO rows at the bottom.
 * - Landscape phones and desktop: the same, wider, with ONE row of trays.
 * - Sulit (Phase 43): TWO plates side by side ("Piring 1", "Piring 2") and THREE stoves. Portrait: two stoves left of
 *   the plates, one right; landscape: the three stoves left, the bin right. Every target stays at least 44 px.
 */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SeatPlace {
  /** Ground point of the customer figure (feet; the counter hides the legs). */
  x: number;
  y: number;
  /** Pixels per model unit of the flat character (about 100 units tall). */
  scale: number;
  /** The order ticket above the head. */
  bubble: Rect;
  /** Patience bar under the ticket. */
  bar: Rect;
  /** Tap / drop area of the customer (figure + ticket). */
  hit: Rect;
  /** Where the ticket's tail points: down to the head, or left to a customer standing beside it. */
  tail: 'down' | 'left';
}

export interface SceneLayout {
  w: number;
  h: number;
  portrait: boolean;
  awning: Rect;
  /** Wall / sky area behind the customers. */
  back: Rect;
  counter: Rect;
  seats: SeatPlace[];
  /** The plates (one, or two on Sulit), left to right. */
  plates: Rect[];
  /** The area of all plates (the single plate when there is one). */
  plate: Rect;
  stations: Rect[];
  trash: Rect;
  trays: Rect[];
  /** Tray area background (the shelf). */
  shelf: Rect;
}

export const MIN_TAP = 44;

function rect(x: number, y: number, w: number, h: number): Rect {
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
}

export function computeLayout(w: number, h: number, trayCount: number, stationCount: number, plateCount = 1): SceneLayout {
  const portrait = w / h < 0.85;
  const awningH = Math.max(18, Math.min(46, h * (portrait ? 0.055 : 0.07)));
  const shelfH = portrait ? Math.max(2 * (MIN_TAP + 30), h * 0.3) : Math.max(MIN_TAP + 30, Math.min(h * 0.24, 140));
  const shelf = rect(0, h - shelfH, w, shelfH);
  const counterH = portrait ? Math.max(110, h * 0.2) : Math.max(84, Math.min(h * 0.26, 190));
  const counter = rect(0, shelf.y - counterH, w, counterH);
  const back = rect(0, awningH, w, counter.y - awningH);

  // Customers: three seats spread over the width; the figure's feet sit below the counter top (legs hidden). The
  // order ticket goes above the head, or BESIDE the customer when the back area is low (landscape phones).
  const n = 3;
  const spread = portrait ? 0.94 : Math.min(0.86, 1000 / w);
  const left = (w * (1 - spread)) / 2;
  const slot = (w * spread) / n;
  const backH = back.h;
  const side = !portrait && backH < 190;
  const seats: SeatPlace[] = [];
  for (let k = 0; k < n; k += 1) {
    const cx = left + slot * (k + 0.5);
    if (side) {
      // the figure on the slot's left, the ticket on its right
      const scale = Math.max(0.5, Math.min((backH - 4) / 60, slot / 150, 2));
      const fx = cx - slot * 0.27;
      const bw = Math.min(slot * 0.58, 200);
      const bh = Math.max(46, Math.min(backH - 22, 96));
      const bubble = rect(fx + 24 * scale, back.y + Math.max(4, (backH - bh - 12) / 2), bw, bh);
      const bar = rect(bubble.x + 6, bubble.y + bubble.h + 3, bw - 12, 7);
      seats.push({ x: Math.round(fx), y: Math.round(counter.y + 38 * scale), scale, bubble, bar, hit: rect(cx - slot / 2 + 2, back.y, slot - 4, counter.y - back.y), tail: 'left' });
      continue;
    }
    const bubbleH = Math.max(56, Math.min(portrait ? 92 : 112, backH * (portrait ? 0.4 : 0.34)));
    const barH = 8;
    const figureRoom = Math.max(40, backH - bubbleH - barH - 10);
    const scale = Math.max(0.5, Math.min(figureRoom / 64, slot / 75, portrait ? 3.2 : 2.3));
    const bw = Math.min(slot - 10, portrait ? 190 : 250);
    const bubble = rect(cx - bw / 2, back.y + 4, bw, bubbleH);
    const bar = rect(cx - bw / 2 + 6, bubble.y + bubble.h + 3, bw - 12, barH);
    seats.push({ x: Math.round(cx), y: Math.round(counter.y + 38 * scale), scale, bubble, bar, hit: rect(cx - slot / 2 + 2, back.y, slot - 4, counter.y - back.y), tail: 'down' });
  }

  // Counter: stations left (and right), the plate in the middle, the bin right of the plate.
  const ch = counter.h;
  const plateW = Math.min(portrait ? w * 0.38 : w * 0.22, ch * 1.5, 260);
  const plateH = Math.min(ch - 16, plateW * 0.78);
  let plate = rect(w / 2 - plateW / 2, counter.y + (ch - plateH) / 2, plateW, plateH);
  let stSize = Math.max(MIN_TAP + 16, Math.min(ch - 16, portrait ? w * 0.27 : w * 0.16, 170));
  const trashSize = Math.max(MIN_TAP, Math.min(ch * 0.46, 64));
  const stations: Rect[] = [];
  const gap = portrait ? 6 : Math.max(10, w * 0.02);
  let plates = [plate];
  if (plateCount >= 2 || stationCount >= 3) {
    // Sulit: two plates and three stoves share the counter.
    const two = plateCount >= 2;
    const pGap = portrait ? 6 : Math.max(8, gap * 0.6);
    let pw: number;
    if (portrait) {
      const avail = w - 8 - 5 * gap;
      stSize = Math.max(MIN_TAP, Math.min(stSize, ch - 16, avail * 0.19));
      pw = Math.min((avail - 3 * stSize) / (two ? 2 : 1), two ? 150 : 260);
    } else {
      pw = two ? Math.max(MIN_TAP + 20, Math.min(plateW * 0.78, 200)) : plateW;
    }
    const ph = Math.max(MIN_TAP, Math.min(ch - 16, pw * 0.78));
    const groupW = two ? 2 * pw + pGap : pw;
    // portrait: [st st] [plates] [st], the row centred; landscape: the plates centred, the stoves to their left
    const rowW = 3 * stSize + 3 * gap + groupW;
    const left = portrait ? Math.max(4, (w - rowW) / 2) + 2 * (stSize + gap) : w / 2 - groupW / 2;
    // landscape: the stoves shrink (never under 44 px) when the space left of the plates is short
    if (!portrait) stSize = Math.max(MIN_TAP, Math.min(stSize, (left - 4 - stationCount * gap) / stationCount));
    const py = counter.y + (ch - ph) / 2;
    plates = two ? [rect(left, py, pw, ph), rect(left + pw + pGap, py, pw, ph)] : [rect(left, py, pw, ph)];
    plate = rect(left, py, groupW, ph);
    const sy = counter.y + (ch - stSize) / 2;
    if (portrait) {
      stations.push(rect(plate.x - 2 * gap - 2 * stSize, sy, stSize, stSize));
      stations.push(rect(plate.x - gap - stSize, sy, stSize, stSize));
      if (stationCount >= 3) stations.push(rect(Math.min(w - 4 - stSize, plate.x + plate.w + gap), sy, stSize, stSize));
    } else {
      for (let j = 0; j < stationCount; j += 1) stations.push(rect(plate.x - (stationCount - j) * (gap + stSize), sy, stSize, stSize));
    }
  } else if (stationCount === 1) {
    stations.push(rect(plate.x - gap - stSize, counter.y + (ch - stSize) / 2, stSize, stSize));
  } else if (stationCount >= 2) {
    if (portrait) {
      // both on the left half would squeeze the plate: one each side, the bin under the right one's corner
      stations.push(rect(Math.max(4, plate.x - gap - stSize), counter.y + (ch - stSize) / 2, stSize, stSize));
      stations.push(rect(Math.min(w - 4 - stSize, plate.x + plate.w + gap), counter.y + (ch - stSize) / 2, stSize, stSize));
    } else {
      stations.push(rect(plate.x - 2 * gap - 2 * stSize, counter.y + (ch - stSize) / 2, stSize, stSize));
      stations.push(rect(plate.x - gap - stSize, counter.y + (ch - stSize) / 2, stSize, stSize));
    }
  }
  // Landscape: the bin right of the plate. Portrait: the free slot at the end of the second tray row (set below).
  let trash = rect(plate.x + plate.w + gap * 1.5, counter.y + (ch - trashSize) / 2, trashSize, trashSize);

  // Trays: one row (landscape / desktop) or two rows (portrait: 4 + 3).
  const trays: Rect[] = [];
  const pad = 6;
  const rows = portrait ? 2 : 1;
  const perRow = rows === 2 ? Math.ceil(trayCount / 2) : trayCount;
  const maxTrayW = portrait ? Infinity : 150;
  const tw = Math.min(maxTrayW, (w - pad * (perRow + 1)) / Math.max(1, perRow));
  const th = (shelf.h - pad * (rows + 1)) / rows;
  // Portrait: the second row gets one slot more than its trays (the bin), so both rows line up.
  const slots = rows === 2 ? [perRow, Math.min(perRow, trayCount - perRow + 1)] : [trayCount];
  const slotRect = (r: number, c: number) => {
    const rowW = slots[r] * tw + (slots[r] - 1) * pad;
    return rect((w - rowW) / 2 + c * (tw + pad), shelf.y + pad + r * (th + pad), tw, th);
  };
  for (let i = 0; i < trayCount; i += 1) trays.push(rows === 2 && i >= perRow ? slotRect(1, i - perRow) : slotRect(0, i));
  if (rows === 2) {
    const slot = slotRect(1, trayCount - perRow);
    const size = Math.max(MIN_TAP, Math.min(slot.w, slot.h));
    trash = rect(slot.x + (slot.w - size) / 2, slot.y + (slot.h - size) / 2, size, size);
  }

  return { w, h, portrait, awning: rect(0, 0, w, awningH), back, counter, seats, plates, plate, stations, trash, trays, shelf };
}

/** The key of stove j after `trayCount` trays: 8, 9, then 0 for Sulit's third stove (Phase 43). */
export function stationKey(trayCount: number, j: number): string {
  return String((trayCount + j + 1) % 10);
}

export function inside(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
