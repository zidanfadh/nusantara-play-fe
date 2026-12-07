/**
 * Hand-drawn chalk (or charcoal) lines on the ground for the 2D court games (Phase 41: moved here from Galasin's
 * court-art.ts, Phase 40, unchanged, and shared with Engklek): a strip whose edges wobble a little, deterministic per
 * `seed`. Flat fills, no strokes.
 */
import type { Ctx } from './province-backdrop';

/** A deterministic wobble (the chalk line is drawn by hand). */
export function wobble(i: number): number {
  return Math.sin(i * 12.9898) * 0.5 + Math.sin(i * 4.1414) * 0.5;
}

/** A straight line of `width` px from (x0, y0) to (x1, y1). */
export function chalkLine(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, width: number, color: string, seed: number): void {
  const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 18));
  const nx = -(y1 - y0);
  const ny = x1 - x0;
  const len = Math.hypot(nx, ny) || 1;
  ctx.fillStyle = color;
  ctx.beginPath();
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i += 1) {
    const t = i / n;
    const off = wobble(seed * 31 + i) * width * 0.35;
    pts.push([x0 + (x1 - x0) * t + (nx / len) * off, y0 + (y1 - y0) * t + (ny / len) * off]);
  }
  for (let i = 0; i < pts.length; i += 1) {
    const [x, y] = pts[i];
    const w = (width / 2) * (0.85 + 0.15 * wobble(seed + i * 7));
    if (i === 0) ctx.moveTo(x + (nx / len) * w, y + (ny / len) * w);
    else ctx.lineTo(x + (nx / len) * w, y + (ny / len) * w);
  }
  for (let i = pts.length - 1; i >= 0; i -= 1) {
    const [x, y] = pts[i];
    const w = (width / 2) * (0.85 + 0.15 * wobble(seed + i * 5 + 3));
    ctx.lineTo(x - (nx / len) * w, y - (ny / len) * w);
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * Phase 41: a chalk arc through screen points `pts` (a polyline, at least two points), drawn as joined chalk segments
 * with round-ish joints (a dot at every joint).
 */
export function chalkPolyline(ctx: Ctx, pts: readonly (readonly [number, number])[], width: number, color: string, seed: number): void {
  for (let i = 1; i < pts.length; i += 1) chalkLine(ctx, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], width, color, seed + i);
  ctx.fillStyle = color;
  for (let i = 1; i < pts.length - 1; i += 1) {
    ctx.beginPath();
    ctx.arc(pts[i][0], pts[i][1], width * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
}
