/**
 * Flat 2D characters (Phase 38): what a costume is and the pieces costumes share (sleeves, a skirt whose hem follows
 * the legs, belts, gold colours with the "alt" headwear tint). One file per province in this folder, registered in
 * index.ts. Pure: shapes only.
 */
import type { Gender } from '../../types';
import { cuffBand, lowerSleeve, part, shape, trouserParts, upperSleeve, type HairStyle } from '../body';
import { mix, path } from '../path';
import type { DynamicPart, LegPoints, Paint, Part, PatternDef, Shape, Side } from '../types';

export interface CostumeContext {
  gender: Gender;
  skin: string;
  /** 'alt' = the headwear's second colour set (silver for gold, indigo for brown): games' computer racer. */
  tint: 'default' | 'alt';
}

export interface CostumeResult {
  parts: Part[];
  dynamic?: DynamicPart[];
  patterns?: PatternDef[];
  hair: HairStyle;
  ears?: 'both' | 'far' | 'none';
  feet: { style: 'slipper' | 'sandal'; colour: string };
  /** Bare thighs are drawn only when nothing covers them (no skirt reaching the knee, no trousers). */
  thighs?: boolean;
  /** How far the headwear reaches above the skull top (model units). */
  headwearTop: number;
}

export interface FlatCostume {
  /** The design team has not delivered this costume yet (Kepulauan Riau). */
  provisional?: boolean;
  build: (c: CostumeContext) => CostumeResult;
}

export const GOLD = { base: '#D9A441', dark: '#A9772E', light: '#F2CB6E' } as const;
export const SILVER = { base: '#C3C9D1', dark: '#8C949F', light: '#E6EAEF' } as const;
export const CLOTH_BLACK = '#2B2A27';

/** Gold for the headwear (silver with the alt tint). */
export function headGold(c: CostumeContext): { base: string; dark: string; light: string } {
  return c.tint === 'alt' ? SILVER : GOLD;
}

/** Sleeves on both arms (upper and lower), optionally with a cuff band. */
export function sleeves(fill: Paint, opts: { cuff?: string; cuffAt?: number; flare?: number; width?: number } = {}): Part[] {
  const out: Part[] = [];
  for (const side of ['L', 'R'] as const) {
    out.push(part(`sleeveUpper${side}`, side === 'L' ? 'upperArmL' : 'upperArmR', 'arm', shape(upperSleeve(side, opts.width ?? 6.8), fill)));
    const lower = [shape(lowerSleeve(side, (opts.width ?? 6.8) - 0.4, opts.flare ?? 0), fill)];
    if (opts.cuff) lower.push(shape(cuffBand(side, (opts.width ?? 6.8) - 0.2 + (opts.flare ?? 0) * 2, 1.3, opts.cuffAt ?? 6.6), opts.cuff));
    out.push(part(`sleeveLower${side}`, side === 'L' ? 'lowerArmL' : 'lowerArmR', 'arm', ...lower));
  }
  return out;
}

export function trousers(fill: Paint, hemY = -8.5, width = 8): Part[] {
  return [...trouserParts('L', fill, hemY, width), ...trouserParts('R', fill, hemY, width)];
}

/** Hem trim on both trouser legs (a band at the hem). */
export function trouserHems(fill: string, hemY = -8.5, width = 8, h = 1.4): Part[] {
  return (['L', 'R'] as const).map((side: Side) => {
    const x = side === 'L' ? 5.5 : -5.5;
    return part(`trouserHem${side}`, side === 'L' ? 'shinL' : 'shinR', 'legWear', shape(path().rect(x - width / 2 + 0.2, hemY - h, width - 0.4, h), fill));
  });
}

const HIP_Y = -35;
const KNEE_Y = -21;
const ANKLE_Y = -7;

/** A point of a leg (pelvis space, the pose applied) at rest height `y` along hip → knee → ankle. */
function legAt(hip: readonly [number, number], knee: readonly [number, number], ankle: readonly [number, number], y: number): [number, number] {
  if (y <= KNEE_Y) {
    const t = Math.max(0, (y - HIP_Y) / (KNEE_Y - HIP_Y));
    return [hip[0] + (knee[0] - hip[0]) * t, hip[1] + (knee[1] - hip[1]) * t];
  }
  const t = Math.min(1.2, (y - KNEE_Y) / (ANKLE_Y - KNEE_Y));
  return [knee[0] + (ankle[0] - knee[0]) * t, knee[1] + (ankle[1] - knee[1]) * t];
}

export interface SkirtOptions {
  id: string;
  fill: Paint;
  /** Waist height and half width (rest). */
  waistY?: number;
  waist?: number;
  /** Hem height (rest) and how far it reaches past the legs. */
  hemY: number;
  margin?: number;
  /** Extra shapes drawn over the skirt with the same outline: a hem band (`hemBand` units high) and a front fold. */
  hemBand?: { fill: string; h: number };
  fold?: Paint;
  layer?: 'bottom' | 'legWear';
}

/**
 * A skirt / sarong / jarik on the pelvis whose hem follows the legs: the corners sit `margin` outside the legs at the
 * hem's rest height, so a stride widens it and a fall swings it. Flat: one shape (plus optional band and fold).
 */
export function skirt(o: SkirtOptions): DynamicPart {
  const waistY = o.waistY ?? -42;
  const waist = o.waist ?? 11.6;
  const margin = o.margin ?? 4.2;
  return {
    id: o.id,
    bone: 'pelvis',
    layer: o.layer ?? 'bottom',
    shapes: (legs: LegPoints) => {
      const hipL: [number, number] = [5.5, HIP_Y];
      const hipR: [number, number] = [-5.5, HIP_Y];
      const pL = legAt(hipL, legs.kneeL, legs.ankleL, o.hemY);
      const pR = legAt(hipR, legs.kneeR, legs.ankleR, o.hemY);
      const left = Math.min(pR[0], pL[0]) - margin;
      const right = Math.max(pR[0], pL[0]) + margin;
      const yl = pR[0] <= pL[0] ? pR[1] : pL[1];
      const yr = pR[0] <= pL[0] ? pL[1] : pR[1];
      const midY = Math.max(yl, yr) + 0.6;
      const outline = path()
        .M(-waist, waistY)
        .L(waist, waistY)
        .Q(waist + 0.8, (waistY + yr) / 2, right, yr)
        .Q((left + right) / 2, midY, left, yl)
        .Q(-waist - 0.8, (waistY + yl) / 2, -waist, waistY)
        .Z();
      const shapes = [shape(outline, o.fill)];
      if (o.fold) {
        // The front fold of a wrapped cloth: a narrow panel from the waist to the hem, a little to the right.
        const fx = (left + right) / 2 - 2;
        shapes.push(shape(path().poly([[fx - 1.6, waistY], [fx + 1.8, waistY], [fx + 2.8, midY - 0.4], [fx - 0.8, midY - 0.2]]), o.fold));
      }
      if (o.hemBand) {
        const h = o.hemBand.h;
        const p = path()
          .M(left + 0.5, yl - h)
          .Q((left + right) / 2, midY - h, right - 0.5, yr - h)
          .L(right, yr)
          .Q((left + right) / 2, midY, left, yl)
          .Z();
        shapes.push(shape(p, o.hemBand.fill));
      }
      return shapes;
    },
  };
}

/** A belt / waist band across the torso at `y` (rest), `h` high; optional buckle. */
export function belt(id: string, fill: Paint, y: number, h: number, half = 11.8, buckle?: { fill: string; w: number; h: number; x?: number }): Part {
  const shapes = [shape(path().roundRect(-half, y, half * 2, h, 0.8), fill)];
  if (buckle) shapes.push(shape(path().roundRect((buckle.x ?? 0) - buckle.w / 2, y + h / 2 - buckle.h / 2, buckle.w, buckle.h, 0.8), buckle.fill));
  return part(id, 'torso', 'torsoWear', ...shapes);
}

/** A column of small round buttons down the front. */
export function buttons(id: string, fill: string, x: number, ys: readonly number[], r = 0.75): Part {
  return part(id, 'torso', 'torsoWear', ...ys.map((y) => shape(path().circle(x, y, r), fill)));
}

/** A headwear part (head bone, drawn over the hair and the face). */
export function headwear(id: string, ...shapes: Shape[]): Part {
  return part(id, 'head', 'headwear', ...shapes);
}

/** Something worn on the chest over the clothes and the arms' upper ends (necklaces, discs). */
export function chest(id: string, ...shapes: Shape[]): Part {
  return part(id, 'torso', 'front', ...shapes);
}

/** Lighter / darker variants for flat two-tone details. */
export function tone(hex: string, t: number): string {
  return t >= 0 ? mix(hex, '#FFFFFF', t) : mix(hex, '#000000', -t);
}
