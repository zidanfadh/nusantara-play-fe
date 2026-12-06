/**
 * Flat 2D costume, Sulawesi Selatan (Phase 38), after docs/design/karakter/sulawesi-selatan/*-2d.jpg.
 * Laki-laki: a black songkok with a wide gold band and a thin gold line, a black jacket (stand collar with a gold
 * scroll, gold buttons, gold cuff bands), a black and gold striped sash, a lipa' sabbe (magenta-pink and green check
 * with thin gold lines) to above the knee over black trousers, brown slippers. Perempuan: a gold tiara (a band with a
 * fan of leaves), black hair combed back, gold dangling earrings, a loose turquoise baju bodo with a column of nine
 * gold discs, the checked sarong to mid-calf, brown sandals. Alt headwear: silver.
 */
import { part, shape, topPath } from '../body';
import { path } from '../path';
import { lipaCheck } from '../patterns';
import { CLOTH_BLACK, GOLD, belt, buttons, chest, headGold, headwear, skirt, sleeves, trousers, type FlatCostume } from './kit';

const PINK = '#E5336F';
const GREEN = '#2E9A5E';
const BROWN = '#5D3A24';
const BODO = '#3FC9CB';
const BODO_SHADE = '#2FB2B5';

export const SULAWESI_SELATAN: FlatCostume = {
  build: (c) => {
    const hg = headGold(c);
    const lipa = lipaCheck('ss-lipa', PINK, GREEN, '#F2C14E', '#8E1F46');
    if (c.gender === 'laki-laki') {
      return {
        patterns: [lipa],
        hair: 'fringe',
        feet: { style: 'slipper', colour: BROWN },
        headwearTop: 9,
        dynamic: [skirt({ id: 'lipa', fill: { pattern: 'ss-lipa' }, waistY: -41, hemY: -22.5, margin: 4.6, fold: { pattern: 'ss-lipa' }, hemBand: { fill: '#B8235A', h: 0.7 } })],
        parts: [
          part(
            'top',
            'torso',
            'torso',
            shape(topPath({ hemY: -35, hem: 12.4 }), CLOTH_BLACK),
            shape(path().roundRect(-4.6, -61.4, 9.2, 2.6, 1), CLOTH_BLACK),
            // A small gold scroll on the collar.
            shape(path().band(-3.6, -60.2, -1.8, -61.6, 0, -60.2, 0.6, 0.5), GOLD.base),
            shape(path().band(0, -60.2, 1.8, -61.6, 3.6, -60.2, 0.6, 0.5), GOLD.base),
          ),
          buttons('buttons', GOLD.light, 0, [-56, -52, -48]),
          ...sleeves(CLOTH_BLACK, { cuff: GOLD.base, cuffAt: 5.4 }),
          part('cuffLine', 'lowerArmL', 'armWear', shape(path().rect(8.3, -40.6, 6.4, 0.7), GOLD.base)),
          part('cuffLineR', 'lowerArmR', 'armWear', shape(path().rect(-14.7, -40.6, 6.4, 0.7), GOLD.base)),
          ...trousers(CLOTH_BLACK, -8.6, 8.2),
          // The striped sash at the waist.
          belt('sash', CLOTH_BLACK, -43.4, 4.4, 12.4),
          part('sashStripes', 'torso', 'torsoWear', shape(path().rect(-12.4, -42.6, 24.8, 0.8), GOLD.base), shape(path().rect(-12.4, -40.8, 24.8, 0.8), GOLD.base)),
          headwear(
            'songkok',
            shape(path().M(-18.8, -86).L(-18.4, -104.4).Q(0, -107.6, 18.4, -104.4).L(18.8, -86).Q(0, -84.4, -18.8, -86).Z(), '#262524'),
            shape(path().M(-18.7, -93.2).Q(0, -91.6, 18.7, -93.2).L(18.7, -86.4).Q(0, -84.8, -18.7, -86.4).Z(), hg.base),
            shape(path().M(-18.6, -97.4).Q(0, -96, 18.6, -97.4).L(18.6, -96.4).Q(0, -95, -18.6, -96.4).Z(), hg.base),
            shape(path().M(-18.5, -101.2).Q(0, -99.8, 18.5, -101.2).L(18.5, -100.6).Q(0, -99.2, -18.5, -100.6).Z(), hg.dark),
          ),
        ],
      };
    }
    // Perempuan.
    const discs: [number, number][] = [
      [-2.6, -54.6],
      [2.6, -54.6],
      [-5, -50.2],
      [0, -50.2],
      [5, -50.2],
      [-5, -45.8],
      [0, -45.8],
      [5, -45.8],
      [0, -41.4],
    ];
    // The tiara: a band over the hair (a quadratic curve) and a fan of leaves standing on it, pointing outwards.
    const B0: [number, number] = [-18.6, -82.8];
    const BC: [number, number] = [0, -121.6];
    const B1: [number, number] = [18.6, -82.8];
    const onBand = (t: number): [number, number] => {
      const u = 1 - t;
      return [u * u * B0[0] + 2 * u * t * BC[0] + t * t * B1[0], u * u * B0[1] + 2 * u * t * BC[1] + t * t * B1[1]];
    };
    const leaves = Array.from({ length: 11 }, (_, i) => {
      const t = 0.07 + (i / 10) * 0.86;
      const [cx, cy] = onBand(t);
      const d = Math.hypot(cx, cy + 78) || 1;
      const ux = cx / d;
      const uy = (cy + 78) / d;
      const len = 8.2;
      const w = 3.1;
      const tip: [number, number] = [cx + ux * len, cy + uy * len];
      const left: [number, number] = [cx + ux * len * 0.4 - uy * w, cy + uy * len * 0.4 + ux * w];
      const right: [number, number] = [cx + ux * len * 0.4 + uy * w, cy + uy * len * 0.4 - ux * w];
      return [
        shape(path().smooth([[cx - ux, cy - uy], left, tip, right]), hg.base),
        shape(path().smooth([[cx + ux * 1.2, cy + uy * 1.2], [cx + ux * len * 0.45 - uy * 0.9, cy + uy * len * 0.45 + ux * 0.9], [cx + ux * len * 0.8, cy + uy * len * 0.8], [cx + ux * len * 0.45 + uy * 0.9, cy + uy * len * 0.45 - ux * 0.9]]), hg.light),
      ];
    });
    const earring = (x: number) => [
      shape(path().circle(x, -66.4, 1.2), hg.base),
      shape(path().roundRect(x - 2, -65.2, 4, 1.6, 0.6), hg.base),
      ...[-1.4, 0, 1.4].map((dx) => shape(path().poly([[x + dx - 0.5, -63.6], [x + dx + 0.5, -63.6], [x + dx, -59.8]]), hg.dark)),
    ];
    return {
      patterns: [lipa],
      hair: 'tucked',
      feet: { style: 'sandal', colour: BROWN },
      headwearTop: 13,
      dynamic: [skirt({ id: 'sarong', fill: { pattern: 'ss-lipa' }, waistY: -40, hemY: -12, margin: 5, hemBand: { fill: '#B8235A', h: 0.8 } })],
      parts: [
        // A loose baju bodo: wide, to the hips, the sleeves loose.
        part('top', 'torso', 'torso', shape(topPath({ shoulder: 13.2, waist: 13, hem: 14.6, hemY: -30.5, neckY: -60.2 }), BODO), shape(path().poly([[-0.4, -59], [0.4, -59], [0.6, -30.8], [-0.6, -30.8]]), BODO_SHADE)),
        ...sleeves(BODO, { width: 7.6, flare: 0.8 }),
        chest('discs', ...discs.flatMap(([x, y]) => [shape(path().circle(x, y, 2.3), GOLD.base), shape(path().circle(x, y, 1.45), GOLD.light)]), shape(path().band(-4.6, -58.6, 0, -55.6, 4.6, -58.6, 0.5, 0.5), GOLD.dark)),
        headwear('tiara', ...leaves.flat(), shape(path().band(B0[0], B0[1], BC[0], BC[1], B1[0], B1[1], 1.9, 1.5), hg.dark)),
        part('earrings', 'head', 'headwear', ...earring(19.4), ...earring(-18.4)),
      ],
    };
  },
};
