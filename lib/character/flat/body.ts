/**
 * Flat 2D characters (Phase 38): the body every costume shares, in the rest pose (model units, skeleton.ts): head
 * with ears, nose and rosy cheeks, neck, hands, bare shins, slippers or sandals, and the hair styles. Costumes add
 * the clothes (costumes/*.ts) with the helpers here. Pure: shapes only.
 */
import { BONES } from './skeleton';
import { FACE } from './face';
import { mix, path, type PathBuilder } from './path';
import type { BoneId, Layer, Paint, Part, Shape, Side } from './types';

export function shape(p: PathBuilder, fill: Paint): Shape {
  return { d: p.d, fill, box: { ...p.box } };
}

export function part(id: string, bone: BoneId, layer: Layer, ...shapes: Shape[]): Part {
  return { id, bone, layer, shapes };
}

/** x of a side's limbs in the rest pose (+x = the character's left). */
export function sx(side: Side): 1 | -1 {
  return side === 'L' ? 1 : -1;
}

const joint = (id: BoneId) => BONES.find((b) => b.id === id)!.joint;

export const HEAD = {
  top: -97.5,
  chin: -60.8,
  half: 17,
} as const;

/** Darker skin for the nose, the ears' inner side and the backs of limbs. */
export function skinShade(skin: string): string {
  return mix(skin, '#7A3A26', 0.22);
}

export function cheekColour(skin: string): string {
  return mix(skin, '#E2543E', 0.24);
}

/** The head's skin shape (a soft rounded box, a little wider at the cheeks). */
export function headPath(): PathBuilder {
  const t = HEAD.top;
  const c = HEAD.chin;
  const h = HEAD.half;
  return path()
    .M(-h + 1.5, t + 8)
    .Q(-h + 1, t, 0, t)
    .Q(h - 1, t, h - 1.5, t + 8)
    .L(h, c - 12)
    .Q(h, c - 1.2, 3, c)
    .L(-3, c)
    .Q(-h, c - 1.2, -h, c - 12)
    .Z();
}

/** Head skin, ears, nose and cheeks. */
export function headParts(skin: string, opts: { ears?: 'both' | 'far' | 'none' } = {}): Part[] {
  const shade = skinShade(skin);
  const ears = opts.ears ?? 'both';
  const earShapes: Shape[] = [];
  if (ears !== 'none') {
    // The far ear (character's left, viewer's right) is fully visible; the near one peeks out.
    earShapes.push(shape(path().ellipse(HEAD.half + 1.4, -72, 3.4, 4.3), skin), shape(path().ellipse(HEAD.half + 1.6, -71.6, 1.7, 2.4), shade));
    if (ears === 'both') earShapes.push(shape(path().ellipse(-HEAD.half - 0.8, -72, 2.6, 3.9), skin), shape(path().ellipse(-HEAD.half - 0.9, -71.7, 1.2, 2.2), shade));
  }
  const cx = FACE.cx;
  return [
    part('ears', 'head', 'head', ...earShapes),
    part(
      'headSkin',
      'head',
      'head',
      shape(headPath(), skin),
      shape(path().ellipse(cx - 11.6, -66.8, 3.8, 2.9), cheekColour(skin)),
      shape(path().ellipse(cx + 11.4, -66.8, 3.6, 2.8), cheekColour(skin)),
      // Small triangular nose pointing to the character's right (the face is turned that way).
      shape(path().M(cx - 0.2, -72.4).Q(cx - 3.4, -69.6, cx - 3.0, -69.0).Q(cx - 1.0, -68.4, cx + 0.6, -69.4).Z(), shade),
    ),
  ];
}

export function neckPart(skin: string): Part {
  return part('neck', 'torso', 'neck', shape(path().roundRect(-3.6, -62.5, 7.2, 6.5, 1.5), skinShade(skin)));
}

/** A rounded open hand with a thumb on the hand bone (fingers together, flat; the references' small palms). */
export function handPart(side: Side, skin: string): Part {
  const [x, y] = joint(side === 'L' ? 'handL' : 'handR');
  const s = sx(side);
  const p = path()
    .M(x - 3.1, y - 0.8)
    .Q(x - 3.9, y + 5.6, x - 0.2, y + 6.6)
    .Q(x + 3.7, y + 6.4, x + 3.4, y + 1.6)
    .L(x + 3.1, y - 0.9)
    .Q(x, y - 2.1, x - 3.1, y - 0.8)
    .Z();
  // Thumb towards the body's front (inside), same colour: it shows as the hand's outline.
  const thumb = path().ellipse(x - s * 3.2, y + 1.9, 1.6, 2.6);
  return part(`hand${side}`, side === 'L' ? 'handL' : 'handR', 'hand', shape(thumb, skin), shape(p, skin));
}

/** A bare shin (skin) from the knee to the ankle. */
export function shinPart(side: Side, skin: string): Part {
  const [x, y] = joint(side === 'L' ? 'shinL' : 'shinR');
  return part(`shin${side}`, side === 'L' ? 'shinL' : 'shinR', 'leg', shape(path().roundRect(x - 2.6, y - 1, 5.2, 15.6, 2.4), skin));
}

/** The thigh (skin; covered by the skirt or the trousers). */
export function thighPart(side: Side, skin: string): Part {
  const [x, y] = joint(side === 'L' ? 'thighL' : 'thighR');
  return part(`thigh${side}`, side === 'L' ? 'thighL' : 'thighR', 'leg', shape(path().roundRect(x - 3.1, y - 1.5, 6.2, 16.5, 2.8), skin));
}

/** Slip-on slippers (closed toe) or sandals (a strap over the bare foot). */
export function footPart(side: Side, skin: string, style: 'slipper' | 'sandal', colour: string): Part {
  const [x, y] = joint(side === 'L' ? 'footL' : 'footR');
  const s = sx(side);
  // The feet point a little outwards.
  const fx = x + s * 1.2;
  const shapes: Shape[] = [];
  shapes.push(shape(path().roundRect(x - 2.4, y - 1, 4.8, 3.6, 1.5), skin));
  if (style === 'slipper') {
    shapes.push(shape(path().M(fx - 5.2, 0).Q(fx - 5.6, y + 1.2, fx, y + 1).Q(fx + 5.6, y + 1.2, fx + 5.2, 0).Z(), colour));
  } else {
    shapes.push(shape(path().roundRect(fx - 5.4, -1.6, 10.8, 1.8, 0.9), colour));
    shapes.push(shape(path().ellipse(fx, y + 4.2, 4.2, 2.6), skin));
    shapes.push(shape(path().roundRect(fx - 4.4, y + 2.6, 8.8, 2.2, 1.1), colour));
  }
  return part(`foot${side}`, side === 'L' ? 'footL' : 'footR', 'leg', ...shapes);
}

// ---- clothes helpers (used by the costumes) ------------------------------------------------------------------

/**
 * A top on the torso: shoulders `shoulder` wide (half), the hem at `hemY`, `hem` half wide; a stand collar.
 */
export function topPath(opts: { shoulder?: number; waist?: number; hem?: number; hemY?: number; neckY?: number } = {}): PathBuilder {
  const sh = opts.shoulder ?? 12.6;
  const wa = opts.waist ?? 11.2;
  const he = opts.hem ?? 12.4;
  const hy = opts.hemY ?? -34;
  const ny = opts.neckY ?? -60.2;
  return path()
    .M(-4.4, ny)
    .Q(-sh + 1, ny + 0.6, -sh, ny + 3.6)
    .Q(-wa - 0.6, -46, -wa, -43)
    .L(-he, hy)
    .Q(0, hy + 1.2, he, hy)
    .L(wa, -43)
    .Q(wa + 0.6, -46, sh, ny + 3.6)
    .Q(sh - 1, ny + 0.6, 4.4, ny)
    .Q(0, ny + 1.6, -4.4, ny)
    .Z();
}

/** A sleeve on the upper arm (shoulder to elbow), `w` wide. */
export function upperSleeve(side: Side, w = 6.8): PathBuilder {
  const [x, y] = joint(side === 'L' ? 'upperArmL' : 'upperArmR');
  return path().roundRect(x - w / 2, y - 2.2, w, 11.2, 2.6);
}

/** A sleeve on the lower arm (elbow to wrist), `w` wide at the cuff. */
export function lowerSleeve(side: Side, w = 6.4, flare = 0): PathBuilder {
  const [x, y] = joint(side === 'L' ? 'lowerArmL' : 'lowerArmR');
  const half = w / 2;
  return path()
    .M(x - half + 0.3, y - 1.2)
    .L(x + half - 0.3, y - 1.2)
    .L(x + half + flare, y + 8.4)
    .Q(x, y + 9.2, x - half - flare, y + 8.4)
    .Z();
}

/** A band across the lower sleeve at the cuff (gold trim). */
export function cuffBand(side: Side, w = 6.6, h = 1.3, at = 6.6): PathBuilder {
  const [x, y] = joint(side === 'L' ? 'lowerArmL' : 'lowerArmR');
  return path().rect(x - w / 2, y + at, w, h);
}

/** Trousers on one leg: thigh piece and shin piece down to `hemY` (rest, model units). */
export function trouserParts(side: Side, fill: Paint, hemY = -8.5, width = 8): Part[] {
  const [tx, ty] = joint(side === 'L' ? 'thighL' : 'thighR');
  const [, sy] = joint(side === 'L' ? 'shinL' : 'shinR');
  const thigh = path().roundRect(tx - width / 2, ty - 2.5, width, sy - ty + 4.5, 2.8);
  const shin = path().roundRect(tx - width / 2 + 0.2, sy - 1.5, width - 0.4, hemY - sy + 1.5, 1.5);
  return [
    part(`trouserThigh${side}`, side === 'L' ? 'thighL' : 'thighR', 'legWear', shape(thigh, fill)),
    part(`trouserShin${side}`, side === 'L' ? 'shinL' : 'shinR', 'legWear', shape(shin, fill)),
  ];
}

// ---- hair -------------------------------------------------------------------------------------------------------

export const HAIR = '#262422';

export type HairStyle = 'spiky' | 'fringe' | 'bun' | 'bob' | 'tucked' | 'none';

/**
 * Hair parts. `spiky` = the boys' short hair with thick pointed locks (and two spikes standing up when bare-headed);
 * `fringe` = only the locks under a cap or head cloth; `bun` = smooth hair with a side parting and a bun at the
 * back (sanggul); `bob` = black hair framing the face to the jaw.
 */
export function hairParts(style: HairStyle, colour = HAIR): Part[] {
  const t = HEAD.top;
  const h = HEAD.half;
  switch (style) {
    case 'spiky': {
      const back = path().smooth([
        [-h - 3, -74],
        [-h - 4.5, -88],
        [-h + 2, t - 3],
        [0, t - 5],
        [h - 2, t - 3.5],
        [h + 2.6, -88],
        [h + 1.6, -76],
        [h - 1, -84],
        [0, -89],
        [-h + 1, -84],
      ]);
      // Locks over the forehead and the right side (viewer's left), pointed.
      const front = path()
        .M(-h - 2, -86)
        .Q(-h - 1, t - 2, -4, t - 3)
        .Q(h - 2, t - 3, h + 1.6, -86)
        .L(h + 0.4, -80.5)
        .L(h - 3.4, -85.4)
        .L(h - 5.6, -79.6)
        .L(h - 9.2, -85.6)
        .L(4, -80.8)
        .L(1.2, -86.6)
        .L(-3.8, -78.8)
        .L(-5.4, -85.8)
        .L(-10.8, -80.2)
        .L(-11.6, -86)
        .L(-h + 1.2, -76.4)
        .L(-h - 0.6, -82)
        .L(-h - 3.4, -77)
        .Z();
      // Two spikes standing up on top, swept to the right side.
      const spikes = path()
        .M(-12, t + 1)
        .Q(-16, t - 6.5, -24.5, t - 6.6)
        .Q(-17.5, t - 8.5, -7.6, t - 4.6)
        .Q(-6, t - 11.5, -0.6, t - 12.6)
        .Q(-2.2, t - 7.6, 2, t - 3.2)
        .Z();
      return [part('hairBack', 'head', 'hairBack', shape(back, colour)), part('hairFront', 'head', 'hairFront', shape(front, colour), shape(spikes, colour))];
    }
    case 'fringe': {
      const front = path()
        .M(-h - 0.6, -88)
        .Q(0, t - 4.5, h + 0.6, -88)
        .L(h, -81.5)
        .L(h - 3.6, -86)
        .L(h - 6.2, -80.4)
        .L(h - 9.8, -86)
        .L(3.2, -80)
        .L(0.4, -86.4)
        .L(-4.4, -79.4)
        .L(-6.2, -86)
        .L(-11.4, -80.6)
        .L(-12.6, -86.2)
        .L(-h + 0.6, -77.4)
        .L(-h - 1, -81)
        .Z();
      return [part('hairFront', 'head', 'hairFront', shape(front, colour))];
    }
    case 'bun': {
      const back = path().smooth([
        [-h - 2.4, -66],
        [-h - 3.6, -86],
        [-h + 1, t - 3.4],
        [0, t - 5],
        [h - 1, t - 3.4],
        [h + 3.6, -86],
        [h + 2.6, -66],
        [0, -72],
      ]);
      // The bun (sanggul) at the back of the head, seen beside it on the character's left.
      const bun = path().ellipse(h + 3.8, -77, 6.4, 8.4);
      const front = path().smooth([
        [-h - 2.2, -70],
        [-h - 3.4, -88],
        [-h + 1.4, t - 2.2],
        [-5, t - 5.2],
        [6, t - 5.2],
        [h - 1.2, t - 2.4],
        [h + 3.2, -88],
        [h + 2.4, -74],
        [h - 1.6, -81],
        [9, -87.4],
        [-1, -88.8],
        [-9.6, -86.6],
        [-h + 0.4, -80],
        [-h + 0.2, -70],
      ]);
      return [part('hairBack', 'head', 'hairBack', shape(back, colour), shape(bun, colour)), part('hairFront', 'head', 'hairFront', shape(front, colour))];
    }
    case 'bob': {
      const back = path().smooth([
        [-h - 3.8, -62],
        [-h - 4.6, -82],
        [-h - 2.4, t + 1],
        [-h + 4, t - 4.6],
        [0, t - 5.6],
        [h - 4, t - 4.6],
        [h + 2.4, t + 1],
        [h + 4.6, -82],
        [h + 3.8, -62],
        [0, -64],
      ]);
      // The fringe: covers the skull, a curved hairline from the left temple sweeping to the right.
      const front = path()
        .M(-h - 2.8, -64)
        .C(-h - 4.4, -82, -h - 3.2, t - 6.4, 0, t - 5.4)
        .C(h + 3.2, t - 6.4, h + 4.4, -82, h + 2.8, -64)
        .L(h + 0.6, -64)
        .C(h + 0.4, -78, h - 2, -86.4, 3, -88.4)
        .C(-6, -86.8, -h + 0.6, -82, -h + 0.4, -64)
        .Z();
      return [part('hairBack', 'head', 'hairBack', shape(back, colour)), part('hairFront', 'head', 'hairFront', shape(front, colour))];
    }
    case 'tucked': {
      // Hair combed back behind the ears (the ears and earrings show), a soft parting at the front.
      const back = path().smooth([
        [-h - 2.6, -70],
        [-h - 3.6, -86],
        [-h + 1, t - 3.6],
        [0, t - 4.6],
        [h - 1, t - 3.6],
        [h + 3.6, -86],
        [h + 2.6, -70],
        [0, -76],
      ]);
      const front = path()
        .M(-h - 1.8, -76)
        .C(-h - 3, -90, -h + 2, t - 4.4, 0, t - 4)
        .C(h - 2, t - 4.4, h + 3, -90, h + 1.8, -76)
        .C(h - 1, -84, h - 6, -88.6, 1, -88.8)
        .C(-7, -88.6, -h + 1, -84, -h - 1.8, -76)
        .Z();
      return [part('hairBack', 'head', 'hairBack', shape(back, colour)), part('hairFront', 'head', 'hairFront', shape(front, colour))];
    }
    case 'none':
      return [];
  }
}
