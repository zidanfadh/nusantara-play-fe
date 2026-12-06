/**
 * Jawa Tengah (Phase 37), after docs/design/karakter/jawa-tengah/{laki-laki,perempuan}-3d.jpg.
 * Laki-laki: a brown batik iket / blangkon (a knot at the back, a pointed tip), spiky black hair, a black beskap (stand
 * collar, gold piping and buttons), a brown belt with a gold buckle, a keris with a gold sheath at the belt, a brown
 * batik jarik (parang), black slippers. Perempuan: hair in a sanggul with gold ornaments standing on top and jasmine
 * strands beside the face, a black kebaya with gold trim and long hanging sleeve drapes, a gold pendant, a gold belt,
 * a brown batik jarik, black slippers.
 */
import { Vector3 } from 'three';
import { skirtBind, torsoBind } from '../body';
import type { CharacterBuilder } from '../builder';
import { BODY, JOINTS } from '../rig';
import { band, buttons, disc, frontStrip, headRadiusAt, ring, skirt, TORSO_FRONT } from './kit';
import type { Costume } from './types';

export const JATENG_COLORS = {
  black: '#22201E',
  gold: '#C9A04A',
  goldLight: '#E1BD66',
  belt: '#6B4A2A',
  hilt: '#7A4E2A',
  jasmine: '#F4EEDC',
  jasmineBud: '#E4DDC4',
} as const;

const C = JATENG_COLORS;
const [, CY, CZ] = BODY.head.centre;

/** A string of jasmine buds hanging from `top` down `length` metres (full: buds; lite: one rounded strand). */
function jasmine(b: CharacterBuilder, top: Vector3, length: number) {
  if (b.lite) {
    b.capsule(top, top.clone().add(new Vector3(0, -length, 0.01)), 0.022, { hex: C.jasmine }, 'head', { radial: 5 });
    return;
  }
  const n = Math.round(length / 0.035);
  for (let i = 0; i < n; i += 1) {
    const p = top.clone().add(new Vector3(Math.sin(i * 1.7) * 0.008, -i * 0.035, 0.01));
    b.sphere([p.x, p.y, p.z], [0.022, 0.02, 0.022], { hex: i % 3 === 2 ? C.jasmineBud : C.jasmine }, 'head', { w: 5, h: 4 });
  }
  const tip = top.clone().add(new Vector3(0, -length - 0.02, 0.01));
  b.cone([tip.x, tip.y, tip.z], 0.016, 0.05, { hex: C.jasmine }, 'head', { dir: new Vector3(0, -1, 0), radial: 4 });
}

export const JAWA_TENGAH: Costume = {
  'laki-laki': {
    body: {
      torso: { hex: C.black },
      sleeve: { hex: C.black },
      cuff: C.gold,
      collar: C.black,
      trousers: 'skin',
      feet: { kind: 'slipper', hex: C.black },
      hair: 'boyUnderHat',
    },
    add(b) {
      // Beskap: gold piping down the (off-centre) front, buttons, collar piping; the hem just below the waist.
      frontStrip(b, -0.035, 0.6, 1.0, 0.012, { hex: C.gold }, TORSO_FRONT + 0.003);
      buttons(b, -0.06, [0.78, 0.86, 0.94], C.goldLight);
      b.torus([0, 1.063, 0.004], 0.084, 0.007, { hex: C.gold }, 'chest', { scale: [1, 0.9, 1] });
      // Brown batik jarik to the calf, then the beskap's hem over it.
      skirt(b, { top: 0.62, hem: 0.2, r0: 0.218, r1: 0.26, paint: { tile: 'parang' } });
      skirt(b, { top: 0.66, hem: 0.52, r0: 0.215, r1: 0.238, paint: { hex: C.black } });
      ring(b, 0.522, 0.238, 0.006, C.gold);
      band(b, 0.64, 0.035, 0.226, { hex: C.belt });
      b.box([0, 0.64, 0.188], [0.07, 0.045, 0.02], { hex: C.goldLight }, torsoBind);
      // The keris at the belt (the character's left): a carved hilt and a long gold sheath.
      b.capsule(new Vector3(0.1, 0.66, 0.2), new Vector3(0.07, 0.76, 0.21), 0.018, { hex: C.hilt }, torsoBind, { radial: 5 });
      b.box([0.12, 0.62, 0.205], [0.1, 0.035, 0.03], { hex: C.gold }, torsoBind, [0, 0, -0.3]);
      b.box([0.17, 0.48, 0.215], [0.028, 0.26, 0.018], { hex: C.gold }, skirtBind(0.6, 0.3), [0, 0, 0.32]);
      // Iket / blangkon: a batik cap on the head, the knot at the back, the pointed tip on top.
      const [rx, ry, rz] = BODY.head.radius;
      b.sphere([0, CY + 0.02, CZ - 0.01], [rx * 1.08, ry * 1.07, rz * 1.09], { tile: 'parangSmall' }, 'head', { theta: [0, 1.15], euler: [-0.35, 0, 0.12], w: b.seg(16, 10), h: b.seg(6, 4) });
      b.sphere([0.06, CY + 0.08, CZ - rz - 0.07], [0.12, 0.1, 0.09], { tile: 'parangSmall' }, 'head', { w: b.seg(10, 6), h: b.seg(6, 4) });
      b.cone([0.05, CY + 0.08, CZ - rz - 0.12], 0.06, 0.18, { tile: 'parangSmall' }, 'head', { dir: new Vector3(0.2, -1, -0.35), radial: b.seg(6, 4), scale: [1.6, 0.5] });
      b.cone([-0.1, CY + ry * 0.92, CZ - 0.05], 0.06, 0.12, { hex: '#2E1F16' }, 'head', { dir: new Vector3(-0.3, 1, -0.2), radial: b.seg(6, 4) });
    },
  },
  perempuan: {
    body: {
      torso: { hex: C.black },
      sleeve: { hex: C.black },
      cuff: C.gold,
      trousers: 'skin',
      feet: { kind: 'slipper', hex: C.black },
      hair: 'sanggul',
    },
    add(b) {
      // Kebaya: open front with gold borders, a gold pendant, a gold belt (slepe), the hem below the hips.
      for (const x of [-0.055, 0.055]) frontStrip(b, x, 0.5, 1.0, 0.024, { hex: C.gold }, TORSO_FRONT + 0.004);
      disc(b, [0, 0.93, TORSO_FRONT + 0.012], 0.025, C.goldLight, 'chest', 0.012);
      skirt(b, { top: 0.62, hem: 0.2, r0: 0.215, r1: 0.25, paint: { tile: 'parang' } });
      skirt(b, { top: 0.66, hem: 0.5, r0: 0.215, r1: 0.245, paint: { hex: C.black } });
      ring(b, 0.502, 0.245, 0.007, C.gold);
      band(b, 0.69, 0.045, 0.212, { hex: C.gold });
      disc(b, [0, 0.69, 0.172], 0.05, C.goldLight, 'chest', 0.016);
      // Long hanging drapes under each sleeve (bound to the forearm, so they swing with it).
      for (const s of [1, -1] as const) {
        const elbow = JOINTS[s === 1 ? 'foreArmL' : 'foreArmR'].at;
        b.box([elbow[0] + s * 0.02, 0.6, -0.01], [0.02, b.lite ? 0.3 : 0.36, 0.13], { hex: C.black }, s === 1 ? 'foreArmL' : 'foreArmR');
        b.box([elbow[0] + s * 0.02, b.lite ? 0.455 : 0.425, -0.01], [0.024, 0.02, 0.13], { hex: C.gold }, s === 1 ? 'foreArmL' : 'foreArmR');
      }
      // Sanggul ornaments: gold ornaments on stalks along the top of the head.
      const orn = b.lite ? 5 : 9;
      for (let i = 0; i < orn; i += 1) {
        const a = -1.3 + (2.6 * i) / (orn - 1);
        const base = new Vector3(Math.sin(a) * 0.3, CY + 0.3 + Math.cos(a) * 0.03, CZ + Math.cos(a) * 0.12 - 0.05);
        const tip = base.clone().add(new Vector3(Math.sin(a) * 0.05, 0.12, 0));
        b.tube(base, tip, 0.006, 0.006, { hex: C.gold }, 'head', { radial: 4 });
        b.sphere([tip.x, tip.y, tip.z], [0.03, 0.03, 0.03], { hex: C.goldLight }, 'head', { w: b.seg(6, 5), h: b.seg(5, 4) });
      }
      // Jasmine strands beside the face and along the sanggul.
      for (const s of [1, -1]) jasmine(b, new Vector3(s * (headRadiusAt(1.38) + 0.02), 1.38, CZ + 0.02), 0.26);
      if (!b.lite) jasmine(b, new Vector3(0.12, CY - 0.02, CZ - BODY.head.radius[2] - 0.12), 0.16);
    },
  },
};
