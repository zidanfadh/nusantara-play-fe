/**
 * What every rumah adat builder shares (Phase 35): the build context (builder, house matrix, house, spec, detail level,
 * colours) and the roof shapes used by more than one style. Only imported by lib/jelajah/three/* (three.js isolation).
 */
import { Color, LinearSRGBColorSpace, type Matrix4, type Vector3 } from 'three';
import { albedoLinear, DEFAULT_LIGHTS } from '@/lib/jelajah/engine/display-color';
import type { VillageLights } from '@/lib/jelajah/engine/village-light';
import { houseDetail, rumahAdatSpec, type HouseDetail, type RumahAdatSpec } from '@/lib/jelajah/rumah-adat';
import type { HouseDef } from '@/lib/jelajah/scenes/types';
import { Builder, placement, v } from '../mesh-builder';
import { beam } from './parts';

/**
 * The vertex colour that the village lights show as `hex` (a colour sampled from a reference render), clamped where
 * the lights cannot reach it. Phase 37: from the display model (lib/jelajah/engine/display-color.ts: Lambert, the
 * Neutral tone mapping, sRGB) under the village's own lights (`villageLights(scene.colors)`), replacing the Phase 35
 * measured curve of Aceh's warm ACES lights. The palettes in lib/jelajah/rumah-adat keep the colours as sampled; the
 * builders convert them here.
 */
export function albedo(hex: string, lights: VillageLights = DEFAULT_LIGHTS): Color {
  const [r, g, b] = albedoLinear(hex, lights);
  return new Color().setRGB(r, g, b, LinearSRGBColorSpace);
}

export interface HouseContext {
  b: Builder;
  m: Matrix4;
  h: HouseDef;
  spec: RumahAdatSpec;
  detail: HouseDetail;
  /** The style's palette as colours, plus a few derived tones. */
  c: Record<keyof RumahAdatSpec['palette'], Color> & { roofUnder: Color; trimShade: Color };
}

export function houseContext(b: Builder, h: HouseDef, lite: boolean, lights: VillageLights = DEFAULT_LIGHTS): HouseContext {
  const spec = rumahAdatSpec(h);
  const p = spec.palette;
  const c = Object.fromEntries(Object.entries(p).map(([k, hex]) => [k, albedo(hex, lights)])) as HouseContext['c'];
  c.roofUnder = albedo(p.roof, lights).multiplyScalar(0.62);
  c.trimShade = albedo(p.trim, lights).multiplyScalar(0.82);
  return { b, m: placement(h.x, h.z, h.rotation), h, spec, detail: houseDetail(h, lite), c };
}

/**
 * A gable roof in the house frame. The ridge runs along local z (`axis: 'z'`, gables at the front and back) or local x
 * (gables at the sides), at height `top`; the slopes pass through the wall tops (`wallY` at the walls' half width
 * `wallHalf` across the ridge) and continue `overhang` metres beyond them; the gables overhang the end walls by
 * `endOverhang`. Each slope is split into a lower band (`roof`) and an upper band (`roofUpper`, from `upperShare` of the
 * way up). The underside follows the slopes (sloped soffits, facing down), so a low camera sees the gables under the
 * overhang. Returns the eave height and the corner points for trims.
 */
export function gableRoof(
  b: Builder,
  m: Matrix4,
  o: { axis: 'x' | 'z'; halfAlong: number; wallHalf: number; wallY: number; top: number; overhang: number; endOverhang: number; upperShare?: number },
  c: { roof: Color; roofUpper: Color; under: Color },
) {
  const slope = (o.top - o.wallY) / o.wallHalf;
  const CE = o.wallHalf + o.overhang;
  const eaveY = o.wallY - o.overhang * slope;
  const AE = o.halfAlong + o.endOverhang;
  const P = (a: number, y: number, cc: number): Vector3 => (o.axis === 'z' ? v(cc, y, a) : v(a, y, cc));
  const share = o.upperShare ?? 1;
  const midC = CE * share;
  const midY = o.top - midC * slope;
  const above = P(0, o.top + 5, 0);
  const below = P(0, eaveY - 5, 0);
  for (const s of [-1, 1]) {
    // Outer faces: lower band and upper band.
    if (share < 1) {
      b.quad(m, P(-AE, eaveY, s * CE), P(AE, eaveY, s * CE), P(AE, midY, s * midC), P(-AE, midY, s * midC), below, c.roof);
      b.quad(m, P(-AE, midY, s * midC), P(AE, midY, s * midC), P(AE, o.top, 0), P(-AE, o.top, 0), below, c.roofUpper);
    } else {
      b.quad(m, P(-AE, eaveY, s * CE), P(AE, eaveY, s * CE), P(AE, o.top, 0), P(-AE, o.top, 0), below, s > 0 ? c.roof : c.roofUpper);
    }
    // Sloped underside (facing down), 0.12 m below the outer face.
    b.quad(m, P(-AE, eaveY - 0.12, s * CE), P(AE, eaveY - 0.12, s * CE), P(AE, o.top - 0.12, 0), P(-AE, o.top - 0.12, 0), above, c.under);
  }
  return {
    eaveY,
    slope,
    CE,
    AE,
    P,
    /** Rake (gable edge) points of the end at `a`: left eave, ridge, right eave. */
    rake: (a: number) => [P(a, eaveY, -CE), P(a, o.top, 0), P(a, eaveY, CE)] as const,
  };
}

/** A flat roof underside `2·hw` × `2·hd` at height `y`, facing down (invisible from above). */
export function soffit(b: Builder, m: Matrix4, hw: number, hd: number, y: number, color: Color) {
  b.quad(m, v(-hw, y, -hd), v(hw, y, -hd), v(hw, y, hd), v(-hw, y, hd), v(0, y + 1, 0), color);
}

/** Boards along both rakes of a gable end (the roof's edge at the front or back), outside the roof faces. */
export function rakeBoards(b: Builder, m: Matrix4, rake: readonly [Vector3, Vector3, Vector3], o: { width: number; height: number; lift?: number }, color: Color) {
  const lift = v(0, o.lift ?? 0.04, 0);
  beam(b, m, rake[0].clone().add(lift), rake[1].clone().add(lift), o.width, o.height, color);
  beam(b, m, rake[1].clone().add(lift), rake[2].clone().add(lift), o.width, o.height, color);
}

/** The triangular wall closing a gable under the roof, at `a` along the ridge (both faces). */
export function gableWall(b: Builder, m: Matrix4, P: (a: number, y: number, c: number) => Vector3, o: { a: number; halfWidth: number; y0: number; top: number }, color: Color) {
  const t = [P(o.a, o.y0, -o.halfWidth), P(o.a, o.y0, o.halfWidth), P(o.a, o.top, 0)];
  b.tri(m, t[0], t[1], t[2], P(0, o.y0, 0), color);
  b.tri(m, t[0], t[1], t[2], P(o.a * 2, o.y0, 0), color);
}
