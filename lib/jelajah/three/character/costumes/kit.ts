/**
 * Costume parts shared by the provinces (Phase 37): bands and caps that hug the head, waist cloths, skirts and coat hems
 * that follow the thighs, belts, trims, buttons and necklaces. Every size in metres on the shared body (rig.ts BODY).
 */
import { Vector3 } from 'three';
import { skirtBind, torsoBind } from '../body';
import type { CharacterBuilder, Paint } from '../builder';
import { BODY } from '../rig';

/** The head's radius (x) at height `y` on its ellipse, plus `grow` metres. */
export function headRadiusAt(y: number, grow = 0): number {
  const [, cy] = BODY.head.centre;
  const [rx, ry] = BODY.head.radius;
  const t = Math.min(1, Math.abs(y - cy) / ry);
  return rx * Math.sqrt(Math.max(0, 1 - t * t)) + grow;
}

/** The torso's half width at the front (z) at chest height, used for trims lying on it. */
export const TORSO_FRONT = 0.158;

/** A band round the head from `y0` to `y1` (a short frustum hugging the head + `grow`). */
export function headBand(b: CharacterBuilder, y0: number, y1: number, paint: Paint, grow = 0.04): void {
  const [, , cz] = BODY.head.centre;
  const depth = BODY.head.radius[2] / BODY.head.radius[0];
  b.lathe(
    [
      [headRadiusAt(y0, grow), y0],
      [headRadiusAt((y0 + y1) / 2, grow), (y0 + y1) / 2],
      [headRadiusAt(y1, grow), y1],
    ],
    paint,
    'head',
    { at: [0, 0, cz], depth },
  );
}

/** A lathe on the head (headwear), its profile in [radius, y], centred on the head axis. */
export function headLathe(b: CharacterBuilder, profile: readonly (readonly [number, number])[], paint: Paint, o: { radial?: number; depthScale?: number; tilt?: number } = {}): void {
  const [, , cz] = BODY.head.centre;
  const depth = (BODY.head.radius[2] / BODY.head.radius[0]) * (o.depthScale ?? 1);
  b.lathe(profile, paint, 'head', { at: [0, 0, cz], depth, radial: o.radial });
}

/** A waist cloth / skirt / coat hem from `top` down to `hem`, flaring from `r0` to `r1`; follows the thighs. */
export function skirt(b: CharacterBuilder, o: { top: number; hem: number; r0: number; r1: number; paint: Paint; follow?: number; closed?: boolean }): void {
  const mid = (o.top + o.hem) / 2;
  const profile: [number, number][] = [
    [o.r1, o.hem],
    [o.r0 + (o.r1 - o.r0) * 0.6, mid],
    [o.r0, o.top],
  ];
  if (o.closed !== false) profile.push([0.12, o.top + 0.015]);
  b.lathe(profile, o.paint, skirtBind(Math.min(0.6, o.top), o.follow ?? 0.6), { depth: 0.8, radial: b.seg(14, 9) });
}

/** A band round the torso at height `y` (a belt, a trim at a hem). */
export function band(b: CharacterBuilder, y: number, height: number, radius: number, paint: Paint): void {
  b.lathe(
    [
      [radius, y - height / 2],
      [radius + 0.004, y],
      [radius, y + height / 2],
    ],
    paint,
    y < 0.6 ? skirtBind(0.6) : torsoBind,
    { depth: 0.78, radial: b.seg(16, 9) },
  );
}

/** A ring (thin torus) round a skirt hem or a hat at height `y`. */
export function ring(b: CharacterBuilder, y: number, radius: number, tube: number, hex: string, bind: 'hips' | 'head' | 'chest' = 'hips', depth = 0.8, z = 0): void {
  // The torus lies in its local xy plane and is turned flat (x by 90°): its local y becomes the depth.
  b.torus([0, y, z], radius, tube, { hex }, bind === 'hips' && y < 0.6 ? skirtBind(0.6) : bind, { scale: [1, depth, 1] });
}

/** A strip lying on the torso front from `y0` to `y1` at `x` (embroidery bands, coat edges, piping). */
export function frontStrip(b: CharacterBuilder, x: number, y0: number, y1: number, width: number, paint: Paint, z = TORSO_FRONT): void {
  b.box([x, (y0 + y1) / 2, z], [width, y1 - y0, 0.012], paint, torsoBind);
}

/** Buttons down the front. */
export function buttons(b: CharacterBuilder, x: number, ys: readonly number[], hex: string, z = TORSO_FRONT + 0.008): void {
  for (const y of ys) b.sphere([x, y, z], [0.014, 0.014, 0.01], { hex }, torsoBind, { w: 6, h: 4 });
}

/** A necklace strand: a U hanging on the chest from the collar (y 1.0) down to `drop`, `width` wide. */
export function necklace(b: CharacterBuilder, drop: number, hex: string, tube = 0.008, width = 0.115): void {
  const top = 1.0;
  b.torus([0, top, TORSO_FRONT + 0.012], width, tube, { hex }, torsoBind, { euler: [-0.18, 0, Math.PI], scale: [1, (top - drop) / width, 1], arc: Math.PI, tubular: b.seg(14, 8), radial: 4 });
}

/** A gold disc / medallion facing +z at `at`. */
export function disc(b: CharacterBuilder, at: readonly [number, number, number], radius: number, hex: string, bind: 'head' | 'chest' = 'chest', thickness = 0.012): void {
  b.tube(new Vector3(at[0], at[1], at[2] - thickness / 2), new Vector3(at[0], at[1], at[2] + thickness / 2), radius, radius, { hex }, bind === 'chest' ? torsoBind : bind, { radial: b.seg(14, 8) });
}

/** A leaf / petal shape (a flattened sphere) standing at `at`, leaning outwards by `lean` towards `dir`. */
export function leaf(b: CharacterBuilder, at: readonly [number, number, number], size: readonly [number, number, number], hex: string, euler: readonly [number, number, number], bind: 'head' = 'head'): void {
  b.sphere(at, size, { hex }, bind, { w: b.seg(7, 5), h: b.seg(5, 4), euler });
}

/** A small diamond motif lying on the torso front (rotated square). */
export function diamond(b: CharacterBuilder, x: number, y: number, size: number, hex: string): void {
  b.box([x, y, TORSO_FRONT + 0.004], [size, size, 0.008], { hex }, torsoBind, [0, 0, Math.PI / 4]);
}
