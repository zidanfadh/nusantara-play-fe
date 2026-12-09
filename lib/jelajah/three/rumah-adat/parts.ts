/**
 * Shared building parts of the rumah adat houses and gates (Phase 35): stilts, plinths, stairs, ladders, balustrades,
 * scalloped eaves, gable ornaments, finials, curled horns, buds, arched windows, louvred shutters and roof frustums.
 * Every part is low-poly geometry appended to the village mesh builder (vertex colours, one draw call for the whole
 * village); no textures. Coordinates are in the house's local frame (front = +z, right = +x, ground = y 0) through the
 * house matrix `m`.
 *
 * Only imported by lib/jelajah/three/* (three.js isolation). Tests: tests/jelajah/rumah-adat-parts.test.ts.
 */
import { Color, Matrix4, OctahedronGeometry, Vector3 } from 'three';
import type { StairKind } from '@/lib/jelajah/rumah-adat/types';
import type { Builder } from '../mesh-builder';
import { v } from '../mesh-builder';

const UP = new Vector3(0, 1, 0);

/** Several tones of one colour (shade < 1 darker, > 1 lighter), as a new Color. */
export function tone(hex: string, shade = 1): Color {
  return new Color(hex).multiplyScalar(shade);
}

/**
 * A box from point `a` to point `c` (both local), `width` × `height` in cross section. The cross section's height is
 * aligned with `up` as far as the beam's direction allows (default: world up; vertical beams use +x).
 */
export function beam(b: Builder, m: Matrix4, a: Vector3, c: Vector3, width: number, height: number, color: Color, up: Vector3 = UP) {
  const dir = c.clone().sub(a);
  const len = dir.length();
  if (len < 1e-6) return;
  const z = dir.divideScalar(len);
  let u = up.clone();
  if (Math.abs(u.dot(z)) > 0.999) u = new Vector3(1, 0, 0);
  const x = u.cross(z).normalize();
  const y = z.clone().cross(x).normalize();
  const basis = new Matrix4().makeBasis(x, y, z).setPosition(a.clone().add(c).multiplyScalar(0.5));
  b.box(m.clone().multiply(basis), width, height, len, 0, 0, 0, color);
}

/** A flat quad visible from both sides. */
export function twoSided(b: Builder, m: Matrix4, p: readonly Vector3[], color: Color) {
  const n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).normalize();
  const mid = p[0].clone().add(p[2]).multiplyScalar(0.5);
  b.quad(m, p[0], p[1], p[2], p[3], mid.clone().sub(n), color);
  b.quad(m, p[0], p[1], p[2], p[3], mid.clone().add(n), color);
}

/** A grid of square stilts under a floor of `w` × `d`, from `bottom` (below 0 in the water) up to `top`. */
export function stiltGrid(
  b: Builder,
  m: Matrix4,
  o: { w: number; d: number; cols: number; rows: number; top: number; bottom?: number; size: number; inset?: number },
  color: Color,
) {
  const inset = o.inset ?? o.size / 2;
  const bottom = o.bottom ?? 0;
  for (let i = 0; i < o.cols; i += 1) {
    for (let j = 0; j < o.rows; j += 1) {
      const x = -o.w / 2 + inset + (i * (o.w - 2 * inset)) / Math.max(1, o.cols - 1);
      const z = -o.d / 2 + inset + (j * (o.d - 2 * inset)) / Math.max(1, o.rows - 1);
      b.box(m, o.size, o.top - bottom, o.size, x, (o.top + bottom) / 2, z, color);
    }
  }
}

/**
 * A masonry plinth of `w` × `d` and height `h` with a dark band along its top and at its foot and pilasters at the
 * corners and about every `every` metres; nothing reaches beyond `w` × `d` (the footprint).
 */
export function plinth(
  b: Builder,
  m: Matrix4,
  o: { w: number; d: number; h: number; every: number; band: number },
  c: { body: Color; band: Color; pilaster: Color },
) {
  const out = 0.07;
  const bw = o.w - 2 * out;
  const bd = o.d - 2 * out;
  b.box(m, bw, o.h, bd, 0, o.h / 2, 0, c.body);
  // Phase 44: the top band is a FRAME round the body (front and back full width, the sides between them), never a
  // slab over it: a slab's top face lay exactly in the floor's plane and z-fought with it (dark stripes on the cream
  // floor on some GPUs). The floor is the body's top face alone; the band shows as the dark line along its edge.
  const by = o.h - o.band / 2;
  for (const s of [-1, 1]) {
    b.box(m, o.w, o.band, out, 0, by, s * (o.d / 2 - out / 2), c.band);
    b.box(m, out, o.band, bd, s * (o.w / 2 - out / 2), by, 0, c.band);
  }
  b.box(m, bw + 0.04, o.band * 0.7, bd + 0.04, 0, (o.band * 0.7) / 2, 0, c.band);
  const ph = o.h - o.band - o.band * 0.7;
  const py = o.band * 0.7 + ph / 2;
  const pw = 0.32;
  const along = (len: number) => {
    const n = Math.max(1, Math.round(len / o.every));
    return Array.from({ length: n + 1 }, (_, i) => -len / 2 + pw / 2 + (i * (len - pw)) / n);
  };
  for (const x of along(o.w)) for (const z of [-o.d / 2 + out / 2, o.d / 2 - out / 2]) b.box(m, pw, ph, out, x, py, z, c.pilaster);
  for (const z of along(o.d).slice(1, -1)) for (const x of [-o.w / 2 + out / 2, o.w / 2 - out / 2]) b.box(m, out, ph, pw, x, py, z, c.pilaster);
}

/**
 * The local frame of a stair: origin at the top of the stair where it meets the wall (ground level), local +z pointing
 * away from the house (the way down), local x across the stair.
 */
export function stairFrame(m: Matrix4, house: { width: number; depth: number }, s: { side: 'front' | 'left' | 'right'; at: number }): Matrix4 {
  const { width: w, depth: d } = house;
  if (s.side === 'front') return m.clone().multiply(new Matrix4().makeTranslation(s.at * w, 0, d / 2));
  const sign = s.side === 'left' ? -1 : 1;
  return m.clone().multiply(new Matrix4().makeRotationY((sign * Math.PI) / 2).setPosition(sign * (w / 2), 0, s.at * d));
}

export interface StairLook {
  tread: Color;
  side: Color;
  rail?: Color;
  /** Baluster spacing of the railings (0 = solid panels). */
  baluster?: number;
  /** Top colour of each tread on a masonry stair (red treads). */
  treadTop?: Color;
}

/**
 * A stair in its stair frame (see stairFrame): `width` across (railings or side walls included), `run` out from the
 * wall, rising to `height`. Every piece stays inside width × run (the stair's collider).
 */
export function stair(b: Builder, f: Matrix4, kind: StairKind, o: { width: number; run: number; height: number }, look: StairLook) {
  if (kind === 'ladder') return ladder(b, f, o, look);
  if (kind === 'masonry') return masonryStair(b, f, o, look);
  return woodStair(b, f, o, look);
}

function ladder(b: Builder, f: Matrix4, o: { width: number; run: number; height: number }, look: StairLook) {
  const hx = o.width / 2 - 0.06;
  for (const s of [-1, 1]) beam(b, f, v(s * hx, o.height + 0.25, 0.08), v(s * hx, 0.1, o.run - 0.08), 0.1, 0.14, look.side);
  const rungs = Math.max(4, Math.round(o.height / 0.32));
  for (let i = 1; i <= rungs; i += 1) {
    const t = i / (rungs + 1);
    const y = o.height * (1 - t);
    const z = 0.08 + t * (o.run - 0.16);
    b.box(f, 2 * hx - 0.04, 0.06, 0.16, 0, y, z, look.tread);
  }
}

function woodStair(b: Builder, f: Matrix4, o: { width: number; run: number; height: number }, look: StairLook) {
  const n = Math.max(4, Math.round(o.height / 0.24));
  const sw = 0.1;
  const hx = o.width / 2 - sw / 2;
  for (let j = 0; j < n; j += 1) {
    const y = (o.height * (n - j)) / (n + 1);
    const depth = o.run / n;
    b.box(f, o.width - 2 * sw, 0.07, depth + 0.03, 0, y - 0.035, (j + 0.5) * depth, look.tread);
  }
  for (const s of [-1, 1]) beam(b, f, v(s * hx, o.height - 0.08, 0.04), v(s * hx, 0.12, o.run - 0.04), sw, 0.24, look.side);
  if (!look.rail) return;
  const rail = look.rail;
  const railH = 0.85;
  for (const s of [-1, 1]) {
    const top0 = v(s * hx, o.height + railH, 0.05);
    const top1 = v(s * hx, railH * 0.9, o.run - 0.05);
    beam(b, f, top0, top1, 0.08, 0.08, rail);
    // (Phase 44: the newel posts are 0.11 wide, 5 mm proud of the 0.1 stringers on the same line: never coplanar.)
    b.box(f, 0.11, railH, 0.11, s * hx, o.height + railH / 2, 0.05, rail);
    b.box(f, 0.11, railH * 0.9 + 0.05, 0.11, s * hx, (railH * 0.9 + 0.05) / 2, o.run - 0.05, rail);
    const spacing = look.baluster ?? 0;
    if (spacing <= 0) {
      const p = [v(s * hx, o.height + 0.15, 0.1), v(s * hx, 0.22, o.run - 0.1), v(s * hx, railH * 0.8, o.run - 0.1), v(s * hx, o.height + railH - 0.1, 0.1)];
      twoSided(b, f, p, rail.clone().multiplyScalar(0.85));
      continue;
    }
    const len = Math.hypot(o.run, o.height);
    const count = Math.max(1, Math.floor(len / spacing) - 1);
    for (let i = 1; i <= count; i += 1) {
      const t = i / (count + 1);
      const z = 0.05 + t * (o.run - 0.1);
      const yLow = o.height - 0.05 - t * (o.height - 0.15);
      const yTop = o.height + railH - t * (o.height + railH * 0.1);
      b.box(f, 0.05, yTop - yLow, 0.05, s * hx, (yTop + yLow) / 2, z, rail);
    }
  }
}

function masonryStair(b: Builder, f: Matrix4, o: { width: number; run: number; height: number }, look: StairLook) {
  const wall = 0.26;
  const flare = Math.min(0.35, o.width * 0.12);
  const inner = o.width / 2 - wall - flare;
  const n = Math.max(3, Math.round(o.height / 0.18));
  for (let j = 0; j < n; j += 1) {
    const y = (o.height * (n - j)) / n;
    const depth = o.run / n;
    const w = 2 * inner + 0.02;
    b.box(f, w, y, depth, 0, y / 2, (j + 0.5) * depth, look.tread);
    if (look.treadTop) b.box(f, w - 0.02, 0.04, depth * 0.92, 0, y + 0.02, (j + 0.5) * depth, look.treadTop);
  }
  // Curved side walls: sweep outward towards the foot, the top slopes down from above the floor to a low scroll.
  const K = 6;
  const xAt = (t: number) => inner + wall / 2 + flare * t * t;
  const hAt = (t: number) => o.height + 0.55 - t * (o.height + 0.55 - 0.75);
  for (const s of [-1, 1]) {
    for (let k = 0; k < K; k += 1) {
      const t0 = k / K;
      const t1 = (k + 1) / K;
      const h = (hAt(t0) + hAt(t1)) / 2;
      beam(b, f, v(s * xAt(t0), h / 2, t0 * o.run + 0.01), v(s * xAt(t1), h / 2, t1 * o.run - (k === K - 1 ? wall / 2 : -0.01)), wall, h, look.side);
    }
    // The scroll at the foot (Phase 44: 0.9, at least 4 cm above the last wall segment; 0.85 was 1.7 cm above it).
    b.box(f, wall + 0.04, 0.9, wall + 0.04, s * xAt(1), 0.45, o.run - wall / 2 - 0.02, look.side.clone().multiplyScalar(0.94));
  }
}

/**
 * A balustrade from `a` to `c` (local [x, z]) standing on `y0`: a top and a bottom rail and balusters every `spacing`
 * metres (turned = a thicker middle), or one plain panel when `spacing` is 0.
 */
export function balustrade(
  b: Builder,
  m: Matrix4,
  o: { a: readonly [number, number]; c: readonly [number, number]; y0: number; height: number; spacing: number; turned?: boolean },
  look: { rail: Color; baluster: Color },
) {
  const [ax, az] = o.a;
  const [cx, cz] = o.c;
  const len = Math.hypot(cx - ax, cz - az);
  beam(b, m, v(ax, o.y0 + o.height, az), v(cx, o.y0 + o.height, cz), 0.09, 0.08, look.rail);
  beam(b, m, v(ax, o.y0 + 0.06, az), v(cx, o.y0 + 0.06, cz), 0.08, 0.08, look.rail);
  if (o.spacing <= 0) {
    const h = o.height - 0.1;
    // (Phase 44: the panel stops 1 cm short of both ends, so its end faces never share a plane with the rails'.)
    const ux = ((cx - ax) / len) * 0.01;
    const uz = ((cz - az) / len) * 0.01;
    beam(b, m, v(ax + ux, o.y0 + 0.05 + h / 2, az + uz), v(cx - ux, o.y0 + 0.05 + h / 2, cz - uz), 0.05, h, look.baluster);
    return;
  }
  const count = Math.max(1, Math.floor(len / o.spacing));
  const h = o.height - 0.12;
  for (let i = 0; i < count; i += 1) {
    const t = (i + 0.5) / count;
    const x = ax + (cx - ax) * t;
    const z = az + (cz - az) * t;
    b.box(m, 0.06, h, 0.06, x, o.y0 + 0.1 + h / 2, z, look.baluster);
    if (o.turned) b.box(m, 0.09, h * 0.34, 0.09, x, o.y0 + 0.1 + h / 2, z, look.baluster);
  }
}

/** Number of scallops along an edge of `length` at `spacing` (0 = none, a plain strip instead). */
export function scallopCount(length: number, spacing: number): number {
  return spacing > 0 ? Math.max(1, Math.round(length / spacing)) : 0;
}

/**
 * Scalloped trim hanging below the edge from `a` to `c`: one rounded tab per `spacing` metres (a fan of 4 triangles,
 * visible from both sides), or a plain strip when `spacing` is 0. `out` = the horizontal direction the trim faces.
 */
export function scallops(b: Builder, m: Matrix4, a: Vector3, c: Vector3, o: { spacing: number; depth: number; out: Vector3 }, color: Color) {
  const n = scallopCount(a.distanceTo(c), o.spacing);
  if (n === 0) {
    beam(b, m, a.clone().add(v(0, -o.depth * 0.3, 0)), c.clone().add(v(0, -o.depth * 0.3, 0)), 0.04, o.depth * 0.6, color);
    return;
  }
  const step = c.clone().sub(a).divideScalar(n);
  const t = step.clone().multiplyScalar(0.5);
  for (let i = 0; i < n; i += 1) {
    const p = a.clone().add(step.clone().multiplyScalar(i + 0.5));
    const pts = [0, 45, 90, 135, 180].map((deg) => {
      const r = (deg * Math.PI) / 180;
      return p.clone().add(t.clone().multiplyScalar(-Math.cos(r))).add(v(0, -o.depth * Math.sin(r), 0));
    });
    for (const side of [1, -1]) {
      const inside = p.clone().sub(o.out.clone().multiplyScalar(side));
      for (let k = 0; k < 4; k += 1) b.tri(m, p, pts[k], pts[k + 1], inside, color);
    }
  }
}

/**
 * A carved gable ornament on the gable plane: nested triangles (and for `full` a fan of rays and a round medallion),
 * standing on `base` (bottom centre), `halfWidth` wide each way, `height` high, facing the horizontal `out`.
 */
export function gableOrnament(
  b: Builder,
  m: Matrix4,
  o: { base: Vector3; halfWidth: number; height: number; out: Vector3; carving: 'full' | 'simple' | 'none' },
  c: { gold: Color; deep: Color; dark: Color },
) {
  const across = UP.clone().cross(o.out).normalize();
  const at = (k: number, wScale: number, hScale: number, lift = 0) => {
    const base = o.base.clone().add(o.out.clone().multiplyScalar(0.02 + k * 0.02)).add(v(0, lift, 0));
    return [
      base.clone().add(across.clone().multiplyScalar(o.halfWidth * wScale)),
      base.clone().add(across.clone().multiplyScalar(-o.halfWidth * wScale)),
      base.clone().add(v(0, o.height * hScale, 0)),
    ];
  };
  const face = (p: Vector3[], color: Color) => b.tri(m, p[0], p[1], p[2], p[0].clone().add(p[1]).multiplyScalar(0.5).sub(o.out), color);
  const layers: [number, number, number, Color][] =
    o.carving === 'none'
      ? [[1, 1, 0, c.deep]]
      : o.carving === 'simple'
        ? [
            [1, 1, 0, c.gold],
            [0.6, 0.62, o.height * 0.12, c.dark],
          ]
        : [
            [1, 1, 0, c.gold],
            [0.78, 0.8, o.height * 0.07, c.deep],
            [0.56, 0.6, o.height * 0.14, c.dark],
            [0.32, 0.36, o.height * 0.2, c.gold],
          ];
  layers.forEach(([ws, hs, lift, color], k) => face(at(k, ws, hs, lift), color));
  if (o.carving !== 'full') return;
  // A fan of rays from the bottom centre and a medallion.
  const front = o.base.clone().add(o.out.clone().multiplyScalar(0.11));
  for (const deg of [-50, -25, 0, 25, 50]) {
    const r = (deg * Math.PI) / 180;
    const tip = front.clone().add(across.clone().multiplyScalar(Math.sin(r) * o.halfWidth * 0.55)).add(v(0, Math.cos(r) * o.height * 0.5, 0));
    beam(b, m, front.clone().add(v(0, 0.06, 0)), tip, 0.05, 0.03, c.gold, o.out);
  }
  const centre = front.clone().add(v(0, o.height * 0.42, 0)).add(o.out.clone().multiplyScalar(0.02));
  const r = Math.min(o.halfWidth, o.height) * 0.14;
  const seg = 8;
  for (let i = 0; i < seg; i += 1) {
    const a0 = (i / seg) * Math.PI * 2;
    const a1 = ((i + 1) / seg) * Math.PI * 2;
    const p0 = centre.clone().add(across.clone().multiplyScalar(Math.cos(a0) * r)).add(v(0, Math.sin(a0) * r, 0));
    const p1 = centre.clone().add(across.clone().multiplyScalar(Math.cos(a1) * r)).add(v(0, Math.sin(a1) * r, 0));
    b.tri(m, centre, p0, p1, centre.clone().sub(o.out), i % 2 ? c.gold : c.deep);
  }
}

/**
 * Crossed finial at a gable apex: two sticks crossing at `apex` in the gable plane (perpendicular to the horizontal
 * ridge direction `along`), each leaning `spread` radians from vertical; `curl` adds a short outward hook at each tip.
 */
export function crossedFinial(
  b: Builder,
  m: Matrix4,
  o: { apex: Vector3; along: Vector3; length: number; spread: number; curl?: boolean; thickness?: number },
  color: Color,
) {
  const across = UP.clone().cross(o.along).normalize();
  const th = o.thickness ?? 0.1;
  for (const s of [-1, 1]) {
    const dir = UP.clone().multiplyScalar(Math.cos(o.spread)).add(across.clone().multiplyScalar(s * Math.sin(o.spread)));
    const from = o.apex.clone().sub(dir.clone().multiplyScalar(o.length * 0.2));
    const tip = o.apex.clone().add(dir.clone().multiplyScalar(o.length * 0.8));
    beam(b, m, from, tip, th, th, color, o.along);
    if (o.curl) {
      const hook = tip.clone().add(across.clone().multiplyScalar(s * o.length * 0.22)).add(v(0, -o.length * 0.06, 0));
      beam(b, m, tip, hook, th * 0.85, th * 0.85, color, o.along);
    }
  }
}

/**
 * A curled horn: rises from `base` outwards along the horizontal `out` and curls up and back in (4 tapering segments).
 * Used for the Limas ridge ends, its curled roof corners and the upturned eave ends.
 */
export function curledHorn(b: Builder, m: Matrix4, o: { base: Vector3; out: Vector3; size: number; thickness: number }, color: Color) {
  const s = o.size;
  const p0 = o.base;
  const p1 = p0.clone().add(o.out.clone().multiplyScalar(0.42 * s)).add(v(0, 0.12 * s, 0));
  const p2 = p1.clone().add(o.out.clone().multiplyScalar(0.28 * s)).add(v(0, 0.36 * s, 0));
  const p3 = p2.clone().add(o.out.clone().multiplyScalar(0.04 * s)).add(v(0, 0.36 * s, 0));
  const p4 = p3.clone().add(o.out.clone().multiplyScalar(-0.16 * s)).add(v(0, 0.12 * s, 0));
  const pts = [p0, p1, p2, p3, p4];
  for (let i = 0; i < 4; i += 1) {
    const th = o.thickness * (1 - i * 0.18);
    beam(b, m, pts[i], pts[i + 1], th, th, color);
  }
}

/** A bud (a slim octahedron) standing on `at`. */
export function bud(b: Builder, m: Matrix4, at: Vector3, size: number, color: Color) {
  const g = new OctahedronGeometry(1, 0);
  const local = new Matrix4().makeScale(size * 0.5, size * 0.62, size * 0.5).setPosition(at.x, at.y + size * 0.62, at.z);
  b.addGeometry(g, m.clone().multiply(local), color);
}

/**
 * An arched window on a wall: a rectangle `w` × `h` with a semicircular top, standing on `base` (bottom centre, on the
 * wall plane) facing the horizontal `out`; a frame (and a mullion) in `frame`, the panes in `fill`.
 */
export function archWindow(b: Builder, m: Matrix4, o: { base: Vector3; out: Vector3; w: number; h: number }, c: { frame: Color; fill: Color }) {
  const across = UP.clone().cross(o.out).normalize();
  const p = (x: number, y: number, k = 0.015) => o.base.clone().add(across.clone().multiplyScalar(x)).add(v(0, y, 0)).add(o.out.clone().multiplyScalar(k));
  const r = o.w / 2;
  const inside = o.base.clone().sub(o.out);
  b.quad(m, p(-r, 0), p(r, 0), p(r, o.h), p(-r, o.h), inside, c.fill);
  const seg = 6;
  const arc = Array.from({ length: seg + 1 }, (_, i) => {
    const a = (i / seg) * Math.PI;
    return [Math.cos(a) * r, o.h + Math.sin(a) * r] as const;
  });
  for (let i = 0; i < seg; i += 1) b.tri(m, p(0, o.h), p(arc[i][0], arc[i][1]), p(arc[i + 1][0], arc[i + 1][1]), inside, c.fill);
  const t = 0.07;
  const k = 0.05;
  beam(b, m, p(-r, 0, k), p(-r, o.h, k), t, t, c.frame, o.out);
  beam(b, m, p(r, 0, k), p(r, o.h, k), t, t, c.frame, o.out);
  beam(b, m, p(-r - t / 2, 0, k), p(r + t / 2, 0, k), t, t, c.frame, o.out);
  for (let i = 0; i < seg; i += 1) beam(b, m, p(arc[i][0], arc[i][1], k), p(arc[i + 1][0], arc[i + 1][1], k), t, t, c.frame, o.out);
  beam(b, m, p(0, 0, k), p(0, o.h + r, k), t * 0.7, t * 0.7, c.frame, o.out);
}

/** A louvred shutter on a wall: a panel `w` × `h` on `base` (bottom centre) facing `out`, with a frame and `slats`. */
export function louvredShutter(b: Builder, m: Matrix4, o: { base: Vector3; out: Vector3; w: number; h: number; slats: number }, c: { panel: Color; slat: Color }) {
  const across = UP.clone().cross(o.out).normalize();
  const p = (x: number, y: number, k = 0.02) => o.base.clone().add(across.clone().multiplyScalar(x)).add(v(0, y, 0)).add(o.out.clone().multiplyScalar(k));
  const hw = o.w / 2;
  b.quad(m, p(-hw, 0), p(hw, 0), p(hw, o.h), p(-hw, o.h), o.base.clone().sub(o.out), c.panel);
  const t = 0.06;
  beam(b, m, p(-hw, 0, 0.04), p(-hw, o.h, 0.04), t, t, c.slat, o.out);
  beam(b, m, p(hw, 0, 0.04), p(hw, o.h, 0.04), t, t, c.slat, o.out);
  if (o.slats === 0) return; // lite: the panel and its sides only
  beam(b, m, p(-hw, o.h, 0.04), p(hw, o.h, 0.04), t, t, c.slat, o.out);
  beam(b, m, p(-hw, 0, 0.04), p(hw, 0, 0.04), t, t, c.slat, o.out);
  for (let i = 1; i <= o.slats; i += 1) {
    const y = (i * o.h) / (o.slats + 1);
    beam(b, m, p(-hw + t / 2, y, 0.035), p(hw - t / 2, y, 0.035), 0.05, 0.035, c.slat, o.out);
  }
}

/**
 * A roof band between a lower rectangle (half sizes at height `y0`) and an upper one (`y1`; a half size of 0 closes it
 * to a ridge or an apex): the four sloped faces, front/back in `ns`, the sides in `ew`. Returns the eight corners
 * (lower: front-left, front-right, back-right, back-left; then the upper ones) for trims.
 */
export function roofFrustum(
  b: Builder,
  m: Matrix4,
  lower: { hw: number; hd: number; y: number },
  upper: { hw: number; hd: number; y: number },
  c: { ns: Color; ew: Color },
): Vector3[] {
  const L = [v(-lower.hw, lower.y, lower.hd), v(lower.hw, lower.y, lower.hd), v(lower.hw, lower.y, -lower.hd), v(-lower.hw, lower.y, -lower.hd)];
  const U = [v(-upper.hw, upper.y, upper.hd), v(upper.hw, upper.y, upper.hd), v(upper.hw, upper.y, -upper.hd), v(-upper.hw, upper.y, -upper.hd)];
  const inside = v(0, Math.min(lower.y, upper.y) - 1, 0);
  const face = (i: number, color: Color) => {
    const j = (i + 1) % 4;
    if (U[i].distanceTo(U[j]) < 1e-6) b.tri(m, L[i], L[j], U[i], inside, color);
    else b.quad(m, L[i], L[j], U[j], U[i], inside, color);
  };
  face(0, c.ns);
  face(1, c.ew);
  face(2, c.ns);
  face(3, c.ew);
  return [...L, ...U];
}

/** Trim beams along the four hip lines and the four eaves of a frustum's corners (from roofFrustum). */
export function frustumTrims(b: Builder, m: Matrix4, corners: readonly Vector3[], o: { hips: boolean; eaves: boolean; size: number }, color: Color) {
  const [L0, L1, L2, L3, U0, U1, U2, U3] = corners;
  const L = [L0, L1, L2, L3];
  const U = [U0, U1, U2, U3];
  for (let i = 0; i < 4; i += 1) {
    if (o.hips) beam(b, m, L[i], U[i], o.size, o.size, color);
    if (o.eaves) beam(b, m, L[i], L[(i + 1) % 4], o.size, o.size * 1.3, color);
  }
}
