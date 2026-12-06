/**
 * Sumatera Selatan (Phase 37), after docs/design/karakter/sumatera-selatan/{laki-laki,perempuan}-3d.jpg.
 * Laki-laki: a tanjak (tall pointed head cloth, red with a gold diamond grid and a gold band), a long red coat open at
 * the front with gold trim over a red inner top, a three-strand gold necklace, a gold buckle, a red/black/gold songket
 * panel, red trousers with gold hems, black slippers. Perempuan: the aesan gede crown (a gold plate with flowers and a
 * fan of gold flowers on stalks), black bob hair, a gold-yellow songket top with a red and gold collar cape, layered
 * necklaces, a gold belt with an oval buckle, gold bangles, a red and gold zigzag songket skirt, black slippers.
 */
import { Vector3 } from 'three';
import { skirtBind, torsoBind } from '../body';
import { BODY } from '../rig';
import { band, disc, frontStrip, headBand, headLathe, headRadiusAt, necklace, ring, skirt, TORSO_FRONT } from './kit';
import type { Costume } from './types';

export const SUMSEL_COLORS = {
  red: '#8C1C22',
  redDark: '#6E1418',
  gold: '#D3A64C',
  goldLight: '#E8C66E',
  yellow: '#DDAE36',
  black: '#211C1A',
} as const;

const C = SUMSEL_COLORS;
const [, , CZ] = BODY.head.centre;
const DEPTH = BODY.head.radius[2] / BODY.head.radius[0];

export const SUMATERA_SELATAN: Costume = {
  'laki-laki': {
    body: {
      torso: { hex: C.red },
      sleeve: { hex: C.red },
      cuff: C.gold,
      collar: C.red,
      trousers: { hex: C.red },
      trouserHem: 0.13,
      trouserTrim: C.gold,
      feet: { kind: 'slipper', hex: C.black },
      hair: 'boyUnderHat',
    },
    add(b) {
      // The long coat: down to above the knee, gold edges down the front and along the hem.
      skirt(b, { top: 0.63, hem: 0.37, r0: 0.215, r1: 0.25, paint: { hex: C.red } });
      ring(b, 0.372, 0.25, 0.009, C.gold);
      for (const x of [-0.075, 0.075]) frontStrip(b, x, 0.6, 1.0, 0.02, { hex: C.gold }, TORSO_FRONT + 0.003);
      // The songket panel in front, under a gold buckle.
      b.box([0, 0.5, 0.212], [0.13, 0.26, 0.012], { tile: 'sumselPanel' }, skirtBind(0.6, 0.3));
      b.box([0, 0.64, TORSO_FRONT + 0.012], [0.09, 0.05, 0.02], { hex: C.goldLight }, torsoBind);
      b.torus([0, 1.063, 0.004], 0.084, 0.008, { hex: C.gold }, 'chest', { scale: [1, 0.9, 1] });
      necklace(b, 0.93, C.gold, 0.009, 0.09);
      if (!b.lite) {
        necklace(b, 0.89, C.goldLight, 0.009, 0.1);
        necklace(b, 0.85, C.gold, 0.01, 0.11);
      }
      // Tanjak: a tall pointed cloth, red with a gold grid, a gold band at the bottom.
      headBand(b, 1.56, 1.66, { tile: 'tanjak' }, 0.06);
      const r0 = headRadiusAt(1.65, 0.055);
      headLathe(b, [[r0, 1.65], [r0 - 0.05, 1.8], [r0 - 0.15, 1.98], [0.1, 2.12], [0.02, 2.2], [0.001, 2.205]], { tile: 'tanjak' }, { radial: b.seg(10, 6), depthScale: 0.92 });
      ring(b, 1.565, headRadiusAt(1.565, 0.062), 0.012, C.gold, 'head', DEPTH, CZ);
    },
  },
  perempuan: {
    body: {
      torso: { tile: 'sumselTop' },
      sleeve: { tile: 'sumselTop' },
      cuff: C.goldLight,
      trousers: 'skin',
      feet: { kind: 'slipper', hex: C.black },
      hair: 'bob',
    },
    add(b) {
      // The collar cape: red with gold dots, over the shoulders.
      // (profile bottom to top, so the faces point outwards)
      b.lathe([[0.258, 0.922], [0.255, 0.94], [0.17, 1.0], [0.09, 1.045]], { hex: C.red }, 'chest', { depth: 0.8, radial: b.seg(16, 10) });
      ring(b, 0.928, 0.255, 0.008, C.gold, 'chest', 0.8);
      if (!b.lite) for (let i = 0; i < 7; i += 1) {
        const a = -1.1 + (2.2 * i) / 6;
        b.sphere([Math.sin(a) * 0.19, 0.965, Math.cos(a) * 0.19 * 0.8 + 0.01], [0.012, 0.012, 0.008], { hex: C.gold }, 'chest', { w: 5, h: 4 });
      }
      necklace(b, 0.88, C.gold, 0.009, 0.085);
      if (!b.lite) necklace(b, 0.83, C.goldLight, 0.01, 0.1);
      // Belt with an oval buckle; the top's hem with a red and gold trim; bangles.
      band(b, 0.7, 0.04, 0.208, { hex: C.goldLight });
      disc(b, [0, 0.7, 0.172], 0.045, C.gold, 'chest', 0.015);
      skirt(b, { top: 0.63, hem: 0.55, r0: 0.214, r1: 0.235, paint: { tile: 'sumselTop' } });
      ring(b, 0.552, 0.235, 0.01, C.red);
      // The zigzag songket skirt to mid-calf.
      skirt(b, { top: 0.58, hem: 0.18, r0: 0.225, r1: 0.26, paint: { tile: 'sumselSkirt' } });
      ring(b, 0.183, 0.26, 0.008, C.gold);
      // Aesan gede: a gold crown plate with flowers and a fan of flowers on stalks.
      const y0 = 1.63;
      const zf = CZ + headRadiusAt(y0 + 0.05, 0.05) * DEPTH;
      b.lathe([[headRadiusAt(y0, 0.05), y0], [headRadiusAt(y0 + 0.07, 0.06), y0 + 0.07], [headRadiusAt(y0 + 0.13, 0.07), y0 + 0.13]], { hex: C.gold }, 'head', { at: [0, 0, CZ], depth: DEPTH, phi: [-1.25, 2.5], radial: b.seg(12, 7) });
      b.sphere([0, y0 + 0.1, zf + 0.005], [0.2, 0.11, 0.012], { hex: C.goldLight }, 'head', { w: b.seg(12, 7), h: b.seg(5, 4) });
      const stalks = b.lite ? 5 : 9;
      for (let i = 0; i < stalks; i += 1) {
        const t = -1.25 + (2.5 * i) / (stalks - 1);
        const base = new Vector3(Math.sin(t) * 0.18, y0 + 0.08 + Math.cos(t) * 0.1, zf - (1 - Math.cos(t)) * 0.22);
        const dir = new Vector3(Math.sin(t), Math.cos(t), 0.05);
        const tip = base.clone().addScaledVector(dir, 0.15);
        b.tube(base, tip, 0.008, 0.008, { hex: C.gold }, 'head', { radial: 4 });
        // A flower: a flat disc with a raised centre.
        b.sphere([tip.x, tip.y, tip.z], [0.045, 0.045, 0.014], { hex: C.goldLight }, 'head', { w: b.seg(8, 6), h: b.seg(4, 3) });
        if (!b.lite) b.sphere([tip.x, tip.y, tip.z + 0.012], [0.014, 0.014, 0.01], { hex: C.gold }, 'head', { w: 5, h: 3 });
      }
    },
  },
};
