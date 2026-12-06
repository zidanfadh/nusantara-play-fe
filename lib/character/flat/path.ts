/**
 * Flat 2D characters (Phase 38): a tiny path builder. Every shape is authored ONCE as SVG path data in model units
 * (see skeleton.ts) and used by both renderers: the SVG string (badges, the gallery) and the canvas (games, through
 * `Path2D`). The builder also tracks a bounding box (control points included, so it is conservative), which the
 * canvas renderer uses to size the cached part sprites. Pure: no DOM.
 */

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export const EMPTY_BOX: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };

export function unionBox(a: Box, b: Box): Box {
  return { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) };
}

/** Numbers in path data: at most 2 decimals, no "-0" (deterministic strings for the tests and the caches). */
export function n(v: number): string {
  const r = Math.round(v * 100) / 100;
  return Object.is(r, -0) || r === 0 ? '0' : String(r);
}

export class PathBuilder {
  private parts: string[] = [];
  box: Box = { ...EMPTY_BOX };

  private grow(x: number, y: number) {
    const b = this.box;
    if (x < b.x0) b.x0 = x;
    if (y < b.y0) b.y0 = y;
    if (x > b.x1) b.x1 = x;
    if (y > b.y1) b.y1 = y;
  }

  M(x: number, y: number): this {
    this.grow(x, y);
    this.parts.push(`M${n(x)} ${n(y)}`);
    return this;
  }

  L(x: number, y: number): this {
    this.grow(x, y);
    this.parts.push(`L${n(x)} ${n(y)}`);
    return this;
  }

  Q(cx: number, cy: number, x: number, y: number): this {
    this.grow(cx, cy);
    this.grow(x, y);
    this.parts.push(`Q${n(cx)} ${n(cy)} ${n(x)} ${n(y)}`);
    return this;
  }

  C(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number): this {
    this.grow(c1x, c1y);
    this.grow(c2x, c2y);
    this.grow(x, y);
    this.parts.push(`C${n(c1x)} ${n(c1y)} ${n(c2x)} ${n(c2y)} ${n(x)} ${n(y)}`);
    return this;
  }

  Z(): this {
    this.parts.push('Z');
    return this;
  }

  /** A closed polygon through the points. */
  poly(pts: readonly (readonly [number, number])[]): this {
    pts.forEach(([x, y], i) => (i === 0 ? this.M(x, y) : this.L(x, y)));
    return this.Z();
  }

  /**
   * A closed smooth shape through the points (quadratic curves between the midpoints, the points as controls), like
   * a soft polygon. Used for hair locks, cloth and headwear.
   */
  smooth(pts: readonly (readonly [number, number])[]): this {
    const k = pts.length;
    const mid = (i: number): [number, number] => {
      const a = pts[i % k];
      const b = pts[(i + 1) % k];
      return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    };
    const m0 = mid(k - 1);
    this.M(m0[0], m0[1]);
    for (let i = 0; i < k; i += 1) {
      const m = mid(i);
      this.Q(pts[i][0], pts[i][1], m[0], m[1]);
    }
    return this.Z();
  }

  /** An ellipse as four cubic curves (exact enough for drawing). */
  ellipse(cx: number, cy: number, rx: number, ry: number): this {
    const k = 0.5523;
    this.M(cx + rx, cy);
    this.C(cx + rx, cy + ry * k, cx + rx * k, cy + ry, cx, cy + ry);
    this.C(cx - rx * k, cy + ry, cx - rx, cy + ry * k, cx - rx, cy);
    this.C(cx - rx, cy - ry * k, cx - rx * k, cy - ry, cx, cy - ry);
    this.C(cx + rx * k, cy - ry, cx + rx, cy - ry * k, cx + rx, cy);
    return this.Z();
  }

  circle(cx: number, cy: number, r: number): this {
    return this.ellipse(cx, cy, r, r);
  }

  rect(x: number, y: number, w: number, h: number): this {
    return this.poly([
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ]);
  }

  roundRect(x: number, y: number, w: number, h: number, r: number): this {
    const q = Math.min(r, w / 2, h / 2);
    this.M(x + q, y);
    this.L(x + w - q, y);
    this.Q(x + w, y, x + w, y + q);
    this.L(x + w, y + h - q);
    this.Q(x + w, y + h, x + w - q, y + h);
    this.L(x + q, y + h);
    this.Q(x, y + h, x, y + h - q);
    this.L(x, y + q);
    this.Q(x, y, x + q, y);
    return this.Z();
  }

  /**
   * A thick line as a filled shape (the style has no strokes): a quadrilateral from a to b, `w` wide, rounded
   * ends optional.
   */
  bar(ax: number, ay: number, bx: number, by: number, w: number, round = true): this {
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * (w / 2);
    const ny = (dx / len) * (w / 2);
    this.M(ax + nx, ay + ny);
    this.L(bx + nx, by + ny);
    if (round) this.Q(bx + nx + (dx / len) * w * 0.7, by + ny + (dy / len) * w * 0.7, bx - nx, by - ny);
    else this.L(bx - nx, by - ny);
    this.L(ax - nx, ay - ny);
    if (round) this.Q(ax - nx - (dx / len) * w * 0.7, ay - ny - (dy / len) * w * 0.7, ax + nx, ay + ny);
    return this.Z();
  }

  /**
   * A curved band (brow, lid, mouth): along the quadratic curve a → c → b, `w` thick in the middle and `wEnd` at
   * the ends, filled.
   */
  band(ax: number, ay: number, cx: number, cy: number, bx: number, by: number, w: number, wEnd = w * 0.35): this {
    const steps = 6;
    const top: [number, number][] = [];
    const bottom: [number, number][] = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const u = 1 - t;
      const x = u * u * ax + 2 * u * t * cx + t * t * bx;
      const y = u * u * ay + 2 * u * t * cy + t * t * by;
      const tx = 2 * u * (cx - ax) + 2 * t * (bx - cx);
      const ty = 2 * u * (cy - ay) + 2 * t * (by - cy);
      const l = Math.hypot(tx, ty) || 1;
      const half = (wEnd + (w - wEnd) * Math.sin(Math.PI * t)) / 2;
      top.push([x + (-ty / l) * half, y + (tx / l) * half]);
      bottom.push([x - (-ty / l) * half, y - (tx / l) * half]);
    }
    return this.poly([...top, ...bottom.reverse()]);
  }

  get d(): string {
    return this.parts.join('');
  }
}

export function path(): PathBuilder {
  return new PathBuilder();
}

// ---- colours ----------------------------------------------------------------------------------------------

function parseHex(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function toHex(r: number, g: number, b: number): string {
  const h = (c: number) => Math.round(Math.max(0, Math.min(255, c))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`.toUpperCase();
}

/** `a` mixed `t` of the way towards `b` (sRGB, enough for flat art). */
export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = parseHex(a);
  const [r2, g2, b2] = parseHex(b);
  return toHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

/** WCAG relative luminance (0 black … 1 white). */
export function luminance(hex: string): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = parseHex(hex);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
