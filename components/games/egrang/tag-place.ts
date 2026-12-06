/**
 * Where a racer's name tag goes (Phase 39 fix of a Phase 38 observation): above the head as before, unless that
 * overlaps something the player must read: the finish banner ("JUARA") as a racer passes under it, or (landscape
 * phones) the HUD chips over the sky. Then the tag moves just below the obstacle, else beside it, else as little over
 * it as possible. Pure: rectangles in canvas pixels.
 */
export interface TagRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function overlapArea(a: TagRect, b: TagRect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/** The tag's rectangle: `desired` moved off every rectangle in `avoid`, kept inside `viewW` x `viewH`. */
export function placeTag(desired: TagRect, avoid: readonly TagRect[], viewW: number, viewH: number, gap = 3): TagRect {
  const clamp = (r: TagRect): TagRect => ({ ...r, x: Math.max(4, Math.min(viewW - r.w - 4, r.x)), y: Math.max(0, Math.min(viewH - r.h, r.y)) });
  const total = (r: TagRect) => avoid.reduce((s, a) => s + overlapArea(r, a), 0);
  const start = clamp(desired);
  if (total(start) === 0) return start;
  const candidates: TagRect[] = [];
  for (const a of avoid) {
    if (overlapArea(start, a) === 0) continue;
    candidates.push(clamp({ ...start, y: a.y + a.h + gap }));
    candidates.push(clamp({ ...start, x: a.x - start.w - gap }));
    candidates.push(clamp({ ...start, x: a.x + a.w + gap }));
  }
  // first the closest candidate without any overlap, else the one with the least overlap
  const dist = (r: TagRect) => Math.abs(r.x - start.x) + Math.abs(r.y - start.y);
  const clear = candidates.filter((r) => total(r) === 0).sort((p, q) => dist(p) - dist(q));
  if (clear.length) return clear[0];
  return [start, ...candidates].sort((p, q) => total(p) - total(q) || dist(p) - dist(q))[0];
}
