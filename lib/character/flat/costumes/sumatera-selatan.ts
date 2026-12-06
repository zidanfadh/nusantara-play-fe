/**
 * Flat 2D costume, Sumatera Selatan (Phase 38), after docs/design/karakter/sumatera-selatan/*-2d.jpg.
 * Laki-laki: the tanjak (a tall pointed head cloth, red with a gold diamond grid and a gold band), a long red coat open
 * at the front with gold trim over a dark red inner top, a three-strand gold necklace, a round gold buckle, a red and
 * gold songket panel hanging in front, red trousers with gold hem bands, black slippers. Perempuan: the aesan gede (a
 * gold crown plate with flowers and a fan of gold flowers on stalks), black bob hair, small gold studs, a gold-yellow
 * top, a dark red collar cape with gold dots, layered gold necklaces, a gold belt with an oval buckle, gold bangles, a
 * skirt of red and gold zigzag bands to mid-calf, black slippers. Alt: silver.
 */
import { part, shape, topPath } from '../body';
import { path } from '../path';
import { songket, zigzagBands } from '../patterns';
import { GOLD, belt, chest, headGold, headwear, skirt, sleeves, trouserHems, trousers, type FlatCostume } from './kit';

const RED = '#8A262B';
const RED_DARK = '#5E1A1E';
const TROUSER = '#792025';
const YELLOW = '#E3AF3A';
const CAPE = '#722719';

export const SUMATERA_SELATAN: FlatCostume = {
  build: (c) => {
    const hg = headGold(c);
    const alt = c.tint === 'alt';
    if (c.gender === 'laki-laki') {
      const tanjak = songket(alt ? 'sumsel-tanjak-alt' : 'sumsel-tanjak', alt ? '#2E3A60' : '#8C1F24', hg.base, 4.2);
      const panel = songket('sumsel-panel', '#B3262C', GOLD.base, 3.4);
      return {
        patterns: [tanjak, panel],
        hair: 'fringe',
        feet: { style: 'slipper', colour: '#262523' },
        headwearTop: 20,
        parts: [
          part(
            'top',
            'torso',
            'torso',
            // The long coat (to the thighs) and the inner top in the front opening.
            shape(topPath({ hemY: -25.5, hem: 14.6, waist: 12.2 }), RED),
            shape(path().poly([[-4.2, -60], [4.2, -60], [3.6, -26], [-3.6, -26]]), RED_DARK),
            shape(path().roundRect(-4.4, -61.6, 8.8, 2.6, 1), RED_DARK),
            // Gold trim along both front edges and the hem.
            shape(path().poly([[-5.2, -59.6], [-3.8, -59.6], [-3.2, -25.8], [-4.6, -25.8]]), GOLD.base),
            shape(path().poly([[3.8, -59.6], [5.2, -59.6], [4.6, -25.8], [3.2, -25.8]]), GOLD.base),
            shape(path().M(-14.6, -27.2).Q(-9, -25.8, -4.6, -26.8).L(-4.6, -25.6).Q(-9, -24.6, -14.6, -25.8).Z(), GOLD.base),
            shape(path().M(14.6, -27.2).Q(9, -25.8, 4.6, -26.8).L(4.6, -25.6).Q(9, -24.6, 14.6, -25.8).Z(), GOLD.base),
          ),
          // The songket panel hanging in front, from the buckle to below the coat.
          part('panel', 'torso', 'torsoWear', shape(path().rect(-3.4, -42, 6.8, 19.4), { pattern: panel.id }), shape(path().rect(-3.4, -24.2, 6.8, 1.6), GOLD.base)),
          chest('necklace', ...[0, 1, 2].map((i) => shape(path().band(-4.4 - i * 0.8, -58.4 + i * 0.4, 0, -55.6 + i * 2.3, 4.4 + i * 0.8, -58.4 + i * 0.4, 0.9, 0.6), GOLD.base)), shape(path().circle(0, -42.6, 2.6), GOLD.base), shape(path().circle(0, -42.6, 1.4), GOLD.dark)),
          ...sleeves(RED, { cuff: GOLD.base, cuffAt: 5.6 }),
          ...trousers(TROUSER, -8.6, 8.6),
          ...trouserHems(GOLD.base, -8.6, 8.6, 1.5),
          headwear(
            'tanjak',
            shape(path().M(-18.6, -86).L(-15.4, -100.6).L(-3, -119.6).L(16.6, -97.6).L(18.6, -86).Q(0, -88.8, -18.6, -86).Z(), { pattern: tanjak.id }),
            // The gold band at the bottom and a gold edge up the fold.
            shape(path().M(-18.8, -90.2).Q(0, -93, 18.8, -90.2).L(18.6, -86).Q(0, -88.8, -18.6, -86).Z(), hg.base),
            shape(path().poly([[-3, -119.6], [-2.2, -119.8], [16.8, -97.6], [16.2, -97.2]]), hg.dark),
          ),
        ],
      };
    }
    // Perempuan.
    const skirtBands = zigzagBands('sumsel-skirt', '#8A1F1E', GOLD.base);
    const flower = (x: number, y: number, r: number, petal: string = hg.base, heart: string = hg.dark) => [
      ...Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2;
        return shape(path().circle(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.48), petal);
      }),
      shape(path().circle(x, y, r * 0.42), heart),
    ];
    const stalks = [-62, -44, -24, 0, 24, 44, 62].map((deg) => {
      const a = (deg * Math.PI) / 180;
      const x = Math.sin(a) * 22.5;
      const y = -84 - Math.cos(a) * 22.5;
      const bx = Math.sin(a) * 12;
      const by = -84 - Math.cos(a) * 12;
      return [shape(path().bar(bx, by, x, y, 0.8, false), hg.dark), ...flower(x, y, 3.2)];
    });
    return {
      patterns: [skirtBands],
      hair: 'bob',
      feet: { style: 'slipper', colour: '#262523' },
      headwearTop: 14,
      dynamic: [skirt({ id: 'skirt', fill: { pattern: 'sumsel-skirt' }, waistY: -41, hemY: -12.5, margin: 4.8, hemBand: { fill: GOLD.base, h: 1.2 } })],
      parts: [
        part('top', 'torso', 'torso', shape(topPath({ hemY: -34, hem: 13.6, waist: 12 }), YELLOW), shape(path().rect(-13.6, -35.6, 27.2, 1.6), '#9E2A20')),
        // The collar cape over the shoulders, with gold dots.
        chest(
          'cape',
          shape(path().M(-12.8, -57.4).Q(-12, -61.8, -4.4, -61.6).L(4.4, -61.6).Q(12, -61.8, 12.8, -57.4).Q(10.4, -49.2, 0, -48.2).Q(-10.4, -49.2, -12.8, -57.4).Z(), CAPE),
          ...[[-9, -55.6], [-6, -52.2], [6, -52.2], [9, -55.6], [-2.6, -50], [2.6, -50]].map(([x, y]) => shape(path().circle(x, y, 0.7), GOLD.base)),
          ...[0, 1].map((i) => shape(path().band(-4.4 - i, -59.6 + i * 0.4, 0, -55.4 + i * 2.6, 4.4 + i, -59.6 + i * 0.4, 1.1, 0.6), GOLD.base)),
        ),
        belt('belt', GOLD.dark, -44.4, 2.8, 12.4, { fill: GOLD.light, w: 5.6, h: 3.8 }),
        ...sleeves(YELLOW, { cuff: '#9E2A20', cuffAt: 4.6 }),
        part('bangleL', 'lowerArmL', 'armWear', shape(path().rect(8.2, -41.6, 6.6, 1.4), GOLD.base)),
        part('bangleR', 'lowerArmR', 'armWear', shape(path().rect(-14.8, -41.6, 6.6, 1.4), GOLD.base)),
        headwear(
          'aesanGede',
          ...stalks.flat(),
          // The crown plate: a scalloped gold plate over the forehead with small flowers.
          shape(path().M(-15.6, -86.4).Q(-15.8, -95.6, -9.4, -97.4).Q(-6, -103.6, 0, -103.4).Q(6, -103.6, 9.4, -97.4).Q(15.8, -95.6, 15.6, -86.4).Q(0, -89.6, -15.6, -86.4).Z(), hg.base),
          ...[[-8, -91.4], [0, -94.4], [8, -91.4], [-4, -98], [4, -98]].flatMap(([x, y]) => flower(x, y, 1.9, hg.dark, hg.light)),
        ),
        part('studs', 'head', 'headwear', shape(path().circle(19.2, -67.4, 1), hg.base), shape(path().circle(-18.2, -67.4, 0.9), hg.base)),
      ],
    };
  },
};
