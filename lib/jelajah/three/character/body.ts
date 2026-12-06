/**
 * The shared chibi body (Phase 37): head with the face texture, ears, nose, neck, torso, arms with hands, legs, feet
 * and the hair styles. The costume (lib/jelajah/three/character/costumes/) chooses the paints of the top, the sleeves,
 * the trousers and the footwear and adds everything else. Smooth low-poly primitives (no facets), like the vinyl
 * art-toy renders.
 */
import { SphereGeometry, Vector3 } from 'three';
import type { Gender } from '@/lib/character/types';
import { type Bind, type CharacterBuilder, type Paint } from './builder';
import { faceUv } from './face';
import { BODY, JOINTS, type BoneName } from './rig';

export const HAIR_COLOR = '#2A211D';

export type HairStyle = 'boy' | 'boyUnderHat' | 'bob' | 'bun' | 'sanggul' | 'none';

export interface BodyOptions {
  gender: Gender;
  /** The top (torso) and the sleeves. */
  torso: Paint;
  sleeve: Paint;
  /** A band at the end of each sleeve. */
  cuff?: string;
  /** Sleeves end at the wrist (long) or above the elbow (short). */
  sleeveLength?: 'long' | 'short';
  /** A stand collar in this colour. */
  collar?: string;
  /** Trousers (to `trouserHem` m above the ground) or bare legs ('skin'). */
  trousers: Paint;
  trouserHem?: number;
  /** A band at the trouser hem. */
  trouserTrim?: string;
  feet: { kind: 'slipper' | 'sandal'; hex: string };
  hair: HairStyle;
}

const V = (a: readonly [number, number, number]) => new Vector3(...a);
const at = (n: BoneName) => V(JOINTS[n].at);

/** Blends between the hips, spine and chest by height (the torso bends smoothly). */
export const torsoBind = (p: Vector3): [BoneName, number][] => {
  const y = p.y;
  if (y < 0.66) return [['hips', 1]];
  if (y < 0.76) {
    const t = (y - 0.66) / 0.1;
    return [['hips', 1 - t], ['spine', t]];
  }
  if (y < 0.88) {
    const t = (y - 0.76) / 0.12;
    return [['spine', 1 - t], ['chest', t]];
  }
  return [['chest', 1]];
};

/**
 * Skirts, sarongs and long coat hems: from the hips down they follow the nearer thigh more and more, so a stride never
 * pokes a leg through the cloth.
 */
export function skirtBind(top = 0.6, follow = 0.6): Bind {
  return (p) => {
    const t = Math.min(1, Math.max(0, (top - p.y) / 0.45));
    if (t <= 0) return torsoBind(p);
    const side: BoneName = p.x >= 0 ? 'thighL' : 'thighR';
    const near = Math.min(1, Math.abs(p.x) / 0.12);
    const w = t * follow * (0.4 + 0.6 * near);
    return [['hips', 1 - w], [side, w]];
  };
}

function head(b: CharacterBuilder) {
  const [cx, cy, cz] = BODY.head.centre;
  const [rx, ry, rz] = BODY.head.radius;
  const geo = new SphereGeometry(1, b.seg(24, 14), b.seg(16, 10));
  geo.scale(rx, ry, rz);
  // A slightly flatter, wider jaw: pull the lower back in a little (the renders' rounded-square head).
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    if (y < 0) pos.setX(i, pos.getX(i) * (1 + 0.06 * (y / ry)));
  }
  geo.translate(cx, cy, cz);
  geo.computeVertexNormals();
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < pos.count; i += 1) {
    const [u, v] = faceUv(pos.getX(i), pos.getY(i), pos.getZ(i));
    uv.setXY(i, u, v);
  }
  b.add(geo, null, 'skin', 'head', 1);
  // Ears and a small nose.
  for (const s of [1, -1]) b.sphere([s * (rx - 0.01), cy - 0.04, cz - 0.02], [0.05, 0.085, 0.065], 'skin', 'head', { w: b.seg(10, 6), h: b.seg(8, 5) });
  b.sphere([0, cy - 0.075, cz + rz - 0.01], [0.034, 0.03, 0.032], 'skin', 'head', { w: b.seg(8, 5), h: b.seg(6, 4) });
}

function hair(b: CharacterBuilder, style: HairStyle) {
  if (style === 'none') return;
  const paint: Paint = { hex: HAIR_COLOR };
  const [cx, cy, cz] = BODY.head.centre;
  const [rx, ry, rz] = BODY.head.radius;
  const grow = 1.045;
  // Top cap down to the hairline (front) and further at the back and sides; girls' hair starts lower on the forehead.
  const girl = style === 'bob' || style === 'bun' || style === 'sanggul';
  b.sphere([cx, cy + 0.01, cz - 0.01], [rx * grow, ry * grow, rz * grow], paint, 'head', { theta: [0, girl ? 1.12 : 1.08], euler: [girl ? -0.18 : -0.26, 0, 0] });
  const front = Math.PI / 2;
  if (style === 'boy' || style === 'boyUnderHat') {
    // Back and sides to just above the ears, leaving the face open, and down to the nape at the back.
    b.sphere([cx, cy, cz - 0.02], [rx * 1.035, ry * 1.035, rz * 1.04], paint, 'head', { theta: [0, 1.75], phi: [front + 1.05, Math.PI * 2 - 2.1] });
    b.sphere([cx, cy, cz - 0.02], [rx * 1.035, ry * 1.035, rz * 1.04], paint, 'head', { theta: [1.6, 0.62], phi: [front + Math.PI - 1.05, 2.1], h: b.seg(4, 3) });
    // Thick pointed locks hanging over the forehead and the temples (lying on the head, tips down).
    const locks: [number, number][] = [
      // [angle around the head from the front, length]
      [-0.42, 0.2],
      [-0.12, 0.23],
      [0.2, 0.22],
      [0.5, 0.18],
      [-0.82, 0.19],
      [0.85, 0.19],
    ];
    const n = b.lite ? 4 : locks.length;
    for (const [a, len] of locks.slice(0, n)) {
      const out = new Vector3(Math.sin(a), 0, Math.cos(a));
      // Under a hat the locks start lower (below the band) and are shorter.
      const hat = style === 'boyUnderHat';
      const base: [number, number, number] = [cx + out.x * rx * 0.95, cy + ry * (hat ? 0.42 : 0.7), cz + out.z * rz * 0.95];
      const dir = new Vector3(out.x * 0.22, -1, out.z * 0.22);
      b.cone(base, 0.085, hat ? len * 0.62 : len, paint, 'head', { dir, radial: b.seg(6, 4), scale: [1.6, 0.55], spin: a });
    }
    if (style === 'boy') {
      // Spikes on the crown, pointing up and back (hidden under a hat).
      for (const [a, len] of [[2.6, 0.2], [3.3, 0.22], [-2.6, 0.2]] as const) {
        const dir = new Vector3(Math.sin(a) * 0.7, 0.75, Math.cos(a) * 0.7);
        b.cone([cx + Math.sin(a) * rx * 0.6, cy + ry * 0.75, cz + Math.cos(a) * rz * 0.6], 0.07, len, paint, 'head', { dir, radial: b.seg(6, 4), scale: [1.4, 0.8] });
      }
    }
    return;
  }
  // Girls: hair over the back and the sides down to the jaw (bob) or shorter with a bun / sanggul.
  const down = style === 'bob' ? 2.25 : 1.95;
  b.sphere([cx, cy - 0.005, cz - 0.03], [rx * 1.06, ry * 1.05, rz * 1.06], paint, 'head', { theta: [0, down], phi: [front + 0.95, Math.PI * 2 - 1.9] });
  if (style === 'bun') b.sphere([cx, cy + 0.12, cz - rz - 0.05], [0.13, 0.12, 0.11], paint, 'head');
  if (style === 'sanggul') b.sphere([cx, cy - 0.06, cz - rz - 0.06], [0.2, 0.14, 0.13], paint, 'head');
}

function arm(b: CharacterBuilder, side: 1 | -1, o: BodyOptions) {
  const up = side === 1 ? 'upperArmL' : 'upperArmR';
  const fore = side === 1 ? 'foreArmL' : 'foreArmR';
  const shoulder = at(up);
  const elbow = at(fore);
  const wrist = new Vector3(elbow.x + side * 0.006, BODY.arm.handEnd + 0.07, 0);
  const sleeve = o.sleeve;
  const short = o.sleeveLength === 'short';
  b.capsule(shoulder.clone().add(new Vector3(-side * 0.01, -0.01, 0)), elbow, BODY.arm.upper, sleeve, up);
  b.capsule(elbow, wrist, BODY.arm.fore, short ? 'skin' : sleeve, fore);
  if (o.cuff) {
    const y = short ? elbow.y + 0.03 : wrist.y + 0.02;
    b.torus([elbow.x + side * 0.003, y, 0], BODY.arm.fore + 0.006, 0.012, { hex: o.cuff }, short ? up : fore, { tubular: b.seg(14, 8) });
  }
  // Hand: a soft mitten with a thumb.
  const hx = wrist.x + side * 0.004;
  b.sphere([hx, BODY.arm.handEnd + 0.01, 0.005], [0.06, 0.075, 0.05], 'skin', fore, { w: b.seg(10, 6), h: b.seg(8, 5) });
  b.capsule(new Vector3(hx - side * 0.012, BODY.arm.handEnd + 0.04, 0.035), new Vector3(hx - side * 0.025, BODY.arm.handEnd + 0.0, 0.06), 0.02, 'skin', fore, { radial: b.seg(6, 4) });
}

function leg(b: CharacterBuilder, side: 1 | -1, o: BodyOptions) {
  const thigh = side === 1 ? 'thighL' : 'thighR';
  const shin = side === 1 ? 'shinL' : 'shinR';
  const hip = at(thigh);
  const knee = at(shin);
  const ankle = new Vector3(knee.x, BODY.leg.ankle + 0.02, 0);
  const hem = o.trouserHem ?? 0.13;
  const trousers = o.trousers;
  // Trouser legs are slightly wide tubes; bare legs are capsules.
  if (trousers === 'skin') {
    b.capsule(hip, knee, BODY.leg.thigh, 'skin', thigh);
    b.capsule(knee, ankle, BODY.leg.shin, 'skin', shin);
  } else {
    b.tube(hip.clone().add(new Vector3(0, 0.05, 0)), knee, 0.098, 0.096, trousers, thigh);
    const hemPoint = new Vector3(knee.x, Math.max(hem, ankle.y), 0);
    b.tube(knee.clone().add(new Vector3(0, 0.04, 0)), hemPoint, 0.096, 0.1, trousers, shin);
    if (o.trouserTrim) b.torus([knee.x, hemPoint.y + 0.012, 0], 0.099, 0.011, { hex: o.trouserTrim }, shin, { tubular: b.seg(14, 8) });
    if (hemPoint.y > ankle.y + 0.02) b.capsule(hemPoint, ankle, BODY.leg.shin, 'skin', shin);
    else b.capsule(new Vector3(knee.x, 0.18, 0), ankle, BODY.leg.shin * 0.9, 'skin', shin);
  }
  // Feet: a slip-on slipper, or a sandal (sole + strap) with the bare foot.
  const F = BODY.foot;
  const fx = knee.x + side * 0.008;
  if (o.feet.kind === 'slipper') {
    b.sphere([fx, F.height / 2, F.forward], [F.width / 2, F.height / 2, F.length / 2], { hex: o.feet.hex }, shin, { theta: [0, Math.PI * 0.62], w: b.seg(12, 7), h: b.seg(6, 4) });
    b.sphere([fx, 0.018, F.forward], [F.width / 2, 0.018, F.length / 2], { hex: o.feet.hex }, shin, { w: b.seg(12, 7), h: b.seg(4, 3) });
    b.sphere([fx, 0.06, F.forward - 0.02], [F.width / 2 - 0.01, 0.045, F.length / 2 - 0.03], 'skin', shin, { w: b.seg(10, 6), h: b.seg(6, 4) });
  } else {
    b.sphere([fx, 0.045, F.forward], [F.width / 2 - 0.006, 0.042, F.length / 2 - 0.01], 'skin', shin, { w: b.seg(12, 7), h: b.seg(6, 4) });
    b.box([fx, 0.01, F.forward], [F.width + 0.01, 0.02, F.length + 0.01], { hex: o.feet.hex }, shin);
    b.box([fx, 0.06, F.forward + 0.05], [F.width + 0.012, 0.03, 0.05], { hex: o.feet.hex }, shin);
  }
}

function torso(b: CharacterBuilder, o: BodyOptions) {
  const T = BODY.torso;
  const profile: [number, number][] = [
    [0, T.bottom],
    [0.17, T.bottom],
    [0.205, 0.6],
    [0.21, 0.68],
    [0.2, 0.76],
    [0.212, 0.88],
    [0.218, 0.95],
    [0.19, 0.995],
    [0.13, 1.022],
    [0.07, 1.035],
  ];
  b.lathe(profile, o.torso, torsoBind, { depth: T.depthScale, radial: b.seg(14, 9) });
  // Neck (mostly hidden by the head) and an optional stand collar.
  b.capsule(new Vector3(0, 0.98, -0.005), new Vector3(0, 1.1, 0), BODY.neck.radius, 'skin', 'chest', { radial: b.seg(8, 5) });
  if (o.collar) b.tube(new Vector3(0, 1.0, 0), new Vector3(0, 1.065, 0.004), 0.09, 0.083, { hex: o.collar }, 'chest', { scale: [1, 0.9] });
}

/** The whole shared body for `o` (head, hair, torso, arms, legs, feet). */
export function addBody(b: CharacterBuilder, o: BodyOptions): void {
  head(b);
  hair(b, o.hair);
  torso(b, o);
  arm(b, 1, o);
  arm(b, -1, o);
  leg(b, 1, o);
  leg(b, -1, o);
}
