/**
 * Sulawesi Selatan (Phase 37), after docs/design/karakter/sulawesi-selatan/{laki-laki,perempuan}-3d.jpg.
 * Laki-laki: a black songkok with two gold bands, a black jacket (embroidered stand collar, gold buttons, gold cuff
 * bands), a black and gold striped sash, a lipa' sabbe sarong checked in magenta-pink and green with gold lines to the
 * knee, black trousers, brown slippers. Perempuan: a gold leaf tiara, black hair in a bun, gold dangling earrings, a
 * turquoise baju bodo with a cluster of nine gold discs, a magenta and green checked sarong, brown sandals.
 */
import { Vector3 } from 'three';
import { BODY } from '../rig';
import { band, buttons, disc, headLathe, headRadiusAt, leaf, ring, skirt, TORSO_FRONT } from './kit';
import type { Costume } from './types';

export const SULSEL_COLORS = {
  black: '#1F1C1B',
  gold: '#D3A64C',
  goldLight: '#E9C873',
  brown: '#6B4430',
  turquoise: '#3EC3C9',
} as const;

const C = SULSEL_COLORS;
const [, CY, CZ] = BODY.head.centre;
const DEPTH = BODY.head.radius[2] / BODY.head.radius[0];

export const SULAWESI_SELATAN: Costume = {
  'laki-laki': {
    body: {
      torso: { hex: C.black },
      sleeve: { hex: C.black },
      cuff: C.gold,
      collar: C.black,
      trousers: { hex: C.black },
      trouserHem: 0.13,
      feet: { kind: 'slipper', hex: C.brown },
      hair: 'boyUnderHat',
    },
    add(b) {
      buttons(b, 0, [0.76, 0.84, 0.92], C.goldLight);
      b.torus([0, 1.063, 0.004], 0.084, 0.007, { hex: C.gold }, 'chest', { scale: [1, 0.9, 1] });
      // The lipa' sabbe to the knee, the striped sash over its top.
      skirt(b, { top: 0.62, hem: 0.35, r0: 0.222, r1: 0.252, paint: { tile: 'lipaL' } });
      band(b, 0.635, 0.06, 0.226, { hex: C.black });
      for (const y of [0.615, 0.635, 0.655]) ring(b, y, 0.228, 0.005, C.gold, 'chest', 0.78);
      // Songkok: a flat-topped black cap with two gold bands.
      const r0 = headRadiusAt(1.6, 0.05);
      headLathe(b, [[r0, 1.58], [r0 - 0.005, 1.7], [r0 - 0.01, 1.84], [r0 - 0.03, 1.86], [0.001, 1.87]], { hex: C.black }, { radial: b.seg(18, 10) });
      for (const [y, t] of [[1.64, 0.018], [1.75, 0.009]] as const) ring(b, y, r0 - 0.004 + 0.008, t, C.gold, 'head', DEPTH, CZ);
    },
  },
  perempuan: {
    body: {
      torso: { hex: C.turquoise },
      sleeve: { hex: C.turquoise },
      trousers: 'skin',
      feet: { kind: 'sandal', hex: C.brown },
      hair: 'bun',
    },
    add(b) {
      // Baju bodo: loose, below the hips, with nine gold discs on the front.
      skirt(b, { top: 0.66, hem: 0.5, r0: 0.218, r1: 0.25, paint: { hex: C.turquoise } });
      skirt(b, { top: 0.6, hem: 0.2, r0: 0.22, r1: 0.255, paint: { tile: 'lipaP' } });
      const discs: [number, number][] = [[0, 0.98], [-0.055, 0.95], [0.055, 0.95], [0, 0.9], [-0.06, 0.88], [0.06, 0.88], [0, 0.83], [-0.05, 0.8], [0.05, 0.8]];
      for (const [x, y] of b.lite ? discs.filter((_, i) => i % 2 === 0) : discs) disc(b, [x, y, TORSO_FRONT + 0.01], 0.03, C.gold, 'chest', 0.012);
      // Gold leaf tiara: a band arching over the head from ear to ear (tilted back), a fan of leaves on it.
      const R = BODY.head.radius[0] + 0.035;
      const tilt = -0.42;
      const centre = new Vector3(0, CY - 0.02, CZ - 0.02);
      const onArc = (u: number, r: number) =>
        new Vector3(Math.cos(u) * r, Math.sin(u) * r * Math.cos(tilt), Math.sin(u) * r * Math.sin(tilt)).add(centre);
      b.torus([centre.x, centre.y, centre.z], R, 0.013, { hex: C.gold }, 'head', { euler: [tilt, 0, 0], arc: Math.PI, scale: [1, 1.02, 1], tubular: b.seg(18, 10) });
      const leaves = b.lite ? 7 : 11;
      for (let i = 0; i < leaves; i += 1) {
        const u = 0.3 + ((Math.PI - 0.6) * i) / (leaves - 1);
        const h = 0.075;
        const p = onArc(u, R + h * 0.9);
        leaf(b, [p.x, p.y, p.z], [0.042, h, 0.016], C.goldLight, [tilt, 0, u - Math.PI / 2]);
      }
      // Dangling gold earrings.
      for (const s of [1, -1]) {
        const x = s * (BODY.head.radius[0] + 0.005);
        const top = new Vector3(x, CY - 0.13, CZ - 0.01);
        b.sphere([top.x, top.y, top.z], [0.018, 0.018, 0.018], { hex: C.gold }, 'head', { w: 5, h: 4 });
        if (!b.lite) {
          b.box([x, CY - 0.17, CZ - 0.01], [0.006, 0.04, 0.04], { hex: C.gold }, 'head');
          for (const dz of [-0.015, 0, 0.015]) b.tube(new Vector3(x, CY - 0.19, CZ - 0.01 + dz), new Vector3(x, CY - 0.24, CZ - 0.01 + dz), 0.004, 0.004, { hex: C.goldLight }, 'head', { radial: 3 });
        }
      }
    },
  },
};
