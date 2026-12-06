/**
 * Aceh (Phase 37), after docs/design/karakter/aceh/{laki-laki,perempuan}-3d.jpg (reading in the README there).
 * Laki-laki: meukeutop (a tall crown woven in red, green and yellow with gold studs and a gold crest, a black band with
 * gold scrolls and a round gold medallion), a black top with gold embroidered bands, buttons and diamond motifs, a gold
 * songket waist cloth, black trousers, black slippers. Perempuan: a gold crown of leaves with tassels over a light gold
 * hijab, a maroon top with gold borders and layered necklaces, a gold songket skirt over maroon trousers, maroon sandals.
 */
import { Vector3 } from 'three';
import { BODY } from '../rig';
import { band, buttons, diamond, disc, frontStrip, headBand, headLathe, headRadiusAt, leaf, necklace, ring, skirt, TORSO_FRONT } from './kit';
import type { Costume } from './types';

export const ACEH_COLORS = {
  black: '#1E1A19',
  gold: '#CFA44A',
  goldLight: '#E6C46A',
  pearl: '#F3EBDD',
  maroon: '#6B1A1E',
  hijab: '#E9D39A',
  hijabShade: '#D8BE7E',
} as const;

const C = ACEH_COLORS;
const [, CY, CZ] = BODY.head.centre;

export const ACEH: Costume = {
  'laki-laki': {
    body: {
      torso: { hex: C.black },
      sleeve: { hex: C.black },
      cuff: C.gold,
      collar: C.black,
      trousers: { hex: C.black },
      trouserHem: 0.13,
      feet: { kind: 'slipper', hex: C.black },
      hair: 'boyUnderHat',
    },
    add(b) {
      // The top ends at the hips; the gold songket waist cloth shows below it, over the trousers.
      skirt(b, { top: 0.63, hem: 0.58, r0: 0.212, r1: 0.226, paint: { hex: C.black } });
      skirt(b, { top: 0.6, hem: 0.43, r0: 0.226, r1: 0.25, paint: { tile: 'songket' }, follow: 0.5 });
      ring(b, 0.43, 0.25, 0.008, C.goldLight);
      // Gold embroidered bands, buttons, cuffs, collar trim and diamond motifs.
      for (const x of [-0.045, 0.045]) frontStrip(b, x, 0.6, 0.99, 0.022, { hex: C.gold });
      buttons(b, 0, [0.66, 0.73, 0.8, 0.87, 0.94], C.goldLight);
      b.torus([0, 1.063, 0.004], 0.084, 0.008, { hex: C.gold }, 'chest', { scale: [1, 0.9, 1] });
      if (!b.lite) {
        for (const [x, y] of [[0.12, 0.9], [-0.12, 0.9], [0.13, 0.7], [-0.13, 0.7]] as const) diamond(b, x, y, 0.04, C.gold);
      }
      // Meukeutop: the black band with gold edges, the woven crown, the crest and the medallion.
      // A wide wrapped band (thicker than the hair) round the upper head, the woven crown on it.
      const bandGrow = 0.085;
      headBand(b, 1.55, 1.75, { tile: 'acehBand' }, bandGrow);
      const r0 = headRadiusAt(1.74, bandGrow - 0.02);
      headLathe(b, [[r0, 1.74], [r0 + 0.02, 1.84], [r0 - 0.02, 1.97], [r0 - 0.12, 2.07], [0.08, 2.12], [0.001, 2.13]], { tile: 'meukeutop' }, { radial: b.seg(18, 10) });
      // Gold crest on the top.
      b.cone([0, 2.1, CZ], 0.09, 0.12, { hex: C.goldLight }, 'head', { radial: b.seg(6, 4) });
      if (!b.lite) for (const a of [0, 2.1, 4.2]) b.cone([Math.sin(a) * 0.06, 2.09, CZ + Math.cos(a) * 0.05], 0.035, 0.09, { hex: C.gold }, 'head', { dir: new Vector3(Math.sin(a) * 0.5, 1, Math.cos(a) * 0.5), radial: 4 });
      // The round medallion at the front of the band, a pearl rim on the full tier.
      const front = CZ + headRadiusAt(1.655, bandGrow) * (BODY.head.radius[2] / BODY.head.radius[0]) + 0.006;
      disc(b, [0, 1.655, front], 0.075, C.goldLight, 'head', 0.02);
      disc(b, [0, 1.655, front + 0.012], 0.03, C.pearl, 'head', 0.012);
      if (!b.lite) for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * Math.PI * 2;
        b.sphere([Math.cos(a) * 0.062, 1.655 + Math.sin(a) * 0.062, front + 0.012], [0.011, 0.011, 0.009], { hex: C.pearl }, 'head', { w: 5, h: 4 });
      }
    },
  },
  perempuan: {
    body: {
      torso: { hex: C.maroon },
      sleeve: { hex: C.maroon },
      cuff: C.gold,
      trousers: { hex: C.maroon },
      trouserHem: 0.12,
      trouserTrim: C.gold,
      feet: { kind: 'sandal', hex: C.maroon },
      hair: 'none',
    },
    add(b) {
      // The hijab: over the head and the sides, framing the face, wrapped round the neck.
      const [rx, ry, rz] = BODY.head.radius;
      b.sphere([0, CY + 0.01, CZ - 0.015], [rx * 1.07, ry * 1.06, rz * 1.08], { hex: C.hijab }, 'head', { theta: [0, Math.PI * 0.86], phi: [Math.PI / 2 + 0.8, Math.PI * 2 - 1.6], w: b.seg(14, 9), h: b.seg(10, 6) });
      b.sphere([0, CY + 0.01, CZ - 0.01], [rx * 1.07, ry * 1.06, rz * 1.07], { hex: C.hijab }, 'head', { theta: [0, 1.12], w: b.seg(16, 9), h: b.seg(5, 4), euler: [0.04, 0, 0] });
      b.lathe([[0.13, 0.96], [0.17, 1.0], [0.16, 1.06], [0.12, 1.12]], { hex: C.hijabShade }, 'chest', { depth: 0.85 });
      // Top: open front with gold borders, hem at the hips; layered gold necklaces.
      skirt(b, { top: 0.63, hem: 0.55, r0: 0.212, r1: 0.232, paint: { hex: C.maroon } });
      ring(b, 0.552, 0.232, 0.008, C.gold);
      for (const x of [-0.05, 0.05]) frontStrip(b, x, 0.56, 1.0, 0.024, { hex: C.gold }, TORSO_FRONT + 0.004);
      necklace(b, 0.9, C.gold, 0.01);
      if (!b.lite) {
        necklace(b, 0.84, C.goldLight, 0.009);
        necklace(b, 0.78, C.gold, 0.012);
      }
      // Gold songket skirt to below the knee, over the maroon trousers.
      skirt(b, { top: 0.6, hem: 0.27, r0: 0.215, r1: 0.27, paint: { tile: 'songketSkirt' } });
      // The crown: a gold band with a fan of pointed leaves, tassels at the temples.
      // A gold plate on the forehead of the hijab and a fan of wide pointed leaves radiating from it (a sunburst).
      const y0 = 1.62;
      const grow = 0.045;
      const depth = BODY.head.radius[2] / BODY.head.radius[0];
      // Lathe angles start at the front (+z).
      b.lathe([[headRadiusAt(y0, grow), y0], [headRadiusAt(y0 + 0.06, grow + 0.01), y0 + 0.06], [headRadiusAt(y0 + 0.11, grow + 0.015), y0 + 0.11]], { hex: C.gold }, 'head', { at: [0, 0, CZ], depth, phi: [-1.3, 2.6], radial: b.seg(12, 7) });
      ring(b, y0, headRadiusAt(y0, grow + 0.004), 0.014, C.goldLight, 'head', depth, CZ);
      const zf = CZ + headRadiusAt(y0 + 0.05, grow) * depth;
      const leaves = b.lite ? 7 : 11;
      for (let i = 0; i < leaves; i += 1) {
        const t = -1.3 + (2.6 * i) / (leaves - 1);
        const h = 0.13 - 0.025 * Math.abs(t);
        const bx = Math.sin(t) * 0.2;
        const by = y0 + 0.05 + Math.cos(t) * 0.15;
        const bz = zf - (1 - Math.cos(t)) * 0.2;
        leaf(b, [bx + Math.sin(t) * h * 0.7, by + Math.cos(t) * h * 0.7, bz], [0.06, h, 0.02], C.gold, [-0.35, -t * 0.45, -t]);
      }
      // The crown's front plate.
      b.sphere([0, y0 + 0.1, zf + 0.005], [0.17, 0.1, 0.03], { hex: C.goldLight }, 'head', { w: b.seg(12, 7), h: b.seg(6, 4) });
      for (const s of [1, -1]) {
        const x = s * headRadiusAt(1.58, 0.06);
        b.tube(new Vector3(x, 1.66, CZ + 0.05), new Vector3(x, 1.5, CZ + 0.05), 0.022, 0.03, { hex: C.goldLight }, 'head', { radial: 6 });
        if (!b.lite) for (const dx of [-0.02, 0.02]) b.tube(new Vector3(x + dx, 1.5, CZ + 0.05), new Vector3(x + dx, 1.4, CZ + 0.05), 0.007, 0.007, { hex: C.gold }, 'head', { radial: 4 });
      }
      band(b, 0.62, 0.02, 0.214, { hex: C.maroon });
    },
  },
};
