/**
 * Flat 2D characters (Phase 38): the small flat patterns (tiles in model units, repeated). Simplified repeats drawn in
 * code after the references, at a scale that still reads on a phone: batik parang (white S-shaped diagonals and
 * dots on brown), songket (gold diamonds on a ground colour), the Sumatera Selatan skirt's zigzag bands, the lipa'
 * sabbe check (magenta-pink and green with thin gold lines), the meukeutop weave and the provisional check. Pure.
 */
import { path } from './path';
import type { PatternDef } from './types';

function d(p: ReturnType<typeof path>): string {
  return p.d;
}

/** Batik parang: diagonal rows of white S-curves with small dots between, on `bg` (brown; indigo for the alt tint). */
export function parang(id: string, bg: string, ink: string, scale = 0.62): PatternDef {
  const w = 7;
  const h = 7;
  const s = path()
    .M(-1, 8.2)
    .Q(0.6, 4.4, 3.2, 4.6)
    .Q(5.4, 4.8, 6.2, 1.2)
    .L(8, -1.2)
    .Q(7.6, 3.8, 4.2, 6.2)
    .Q(1.6, 6.4, 0.8, 9.4)
    .Z();
  return {
    id,
    w,
    h,
    bg,
    scale,
    shapes: [
      { d: d(s), fill: ink },
      { d: d(path().circle(1.6, 1.6, 0.75)), fill: ink },
      { d: d(path().circle(5.6, 5.9, 0.55)), fill: ink },
    ],
  };
}

/** Songket: gold diamonds (a diamond with a dot) on `bg`. */
export function songket(id: string, bg: string, gold: string, size = 6): PatternDef {
  const s = size;
  return {
    id,
    w: s,
    h: s,
    bg,
    shapes: [
      { d: d(path().poly([[s / 2, 0.5], [s - 0.5, s / 2], [s / 2, s - 0.5], [0.5, s / 2]])), fill: gold },
      { d: d(path().poly([[s / 2, s * 0.3], [s * 0.7, s / 2], [s / 2, s * 0.7], [s * 0.3, s / 2]])), fill: bg },
      { d: d(path().circle(s / 2, s / 2, s * 0.08)), fill: gold },
      { d: d(path().circle(0, 0, s * 0.09)), fill: gold },
      { d: d(path().circle(s, 0, s * 0.09)), fill: gold },
      { d: d(path().circle(0, s, s * 0.09)), fill: gold },
      { d: d(path().circle(s, s, s * 0.09)), fill: gold },
    ],
  };
}

/** Horizontal zigzag bands (the Sumatera Selatan girl's skirt): a gold zigzag between thin gold lines on red. */
export function zigzagBands(id: string, bg: string, gold: string): PatternDef {
  const w = 4;
  const h = 6;
  return {
    id,
    w,
    h,
    bg,
    shapes: [
      { d: d(path().rect(0, 0, w, 0.5)), fill: gold },
      { d: d(path().poly([[0, 3.6], [1, 2.2], [2, 3.6], [3, 2.2], [4, 3.6], [4, 4.5], [3, 3.1], [2, 4.5], [1, 3.1], [0, 4.5]])), fill: gold },
    ],
  };
}

/** The lipa' sabbe check: magenta-pink ground, green squares, thin gold and dark lines. */
export function lipaCheck(id: string, pink: string, green: string, gold: string, dark: string): PatternDef {
  const w = 9;
  const h = 9;
  return {
    id,
    w,
    h,
    bg: pink,
    shapes: [
      { d: d(path().rect(0, 0, 4, 9)), fill: mixOver(pink, green) },
      { d: d(path().rect(0, 0, 9, 4)), fill: mixOver(pink, green) },
      { d: d(path().rect(0, 0, 4, 4)), fill: green },
      { d: d(path().rect(6, 0, 0.5, 9)), fill: gold },
      { d: d(path().rect(0, 6, 9, 0.5)), fill: gold },
      { d: d(path().rect(7.6, 0, 0.35, 9)), fill: dark },
      { d: d(path().rect(0, 7.6, 9, 0.35)), fill: dark },
    ],
  };
}

/** Where a pink and a green band cross: a darker mixed tone. */
function mixOver(a: string, b: string): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [r1, g1, b1] = p(a);
  const [r2, g2, b2] = p(b);
  const h2 = (v: number) => Math.round(v).toString(16).padStart(2, '0');
  return `#${h2((r1 + r2) / 2 * 0.86)}${h2((g1 + g2) / 2 * 0.86)}${h2((b1 + b2) / 2 * 0.86)}`.toUpperCase();
}

/** Woven stripes (the meukeutop): red, green and yellow bands with small light studs. */
export function weave(id: string, colours: readonly string[], stud: string, scale = 0.7): PatternDef {
  const band = 2.2;
  const h = band * colours.length;
  return {
    id,
    w: 6,
    h,
    bg: colours[0],
    scale,
    shapes: [
      ...colours.slice(1).map((c, i) => ({ d: d(path().rect(0, band * (i + 1), 6, band)), fill: c })),
      { d: d(path().circle(1.5, band * 0.5, 0.6)), fill: stud },
      { d: d(path().circle(4.5, band * 1.5, 0.6)), fill: stud },
    ],
  };
}

/** A simple two-tone check (Kepulauan Riau's provisional sarong). */
export function check(id: string, bg: string, line: string, scale = 0.7): PatternDef {
  return {
    id,
    w: 7,
    h: 7,
    bg,
    scale,
    shapes: [
      { d: d(path().rect(0, 2.5, 7, 1.6)), fill: line },
      { d: d(path().rect(2.5, 0, 1.6, 7)), fill: line },
    ],
  };
}
