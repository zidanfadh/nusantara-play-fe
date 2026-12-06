/**
 * Flat 2D costume, Aceh (Phase 38), after docs/design/karakter/aceh/*-2d.jpg.
 * Laki-laki: the meukeutop (a tall rounded crown woven in red, green and gold with light studs and a gold crest, over
 * a wide black band with gold scroll ends and a round gold medallion), a black top to the thigh with gold borders down
 * the front, gold buttons, gold diamond motifs and cuff borders, a gold songket waist cloth, black trousers, black
 * slippers. Perempuan: a gold crown of pointed leaves with tassel dangles at the temples over a light gold hijab that
 * covers the hair, the ears and the neck, a maroon top open at the front with gold borders and cuffs, gold crescent
 * necklaces, a gold songket skirt below the knee over maroon trousers with gold hems, maroon sandals. Alt: silver.
 */
import { part, shape, topPath } from '../body';
import { path } from '../path';
import { songket, weave } from '../patterns';
import { CLOTH_BLACK, GOLD, buttons, chest, headGold, headwear, skirt, sleeves, trouserHems, trousers, type FlatCostume } from './kit';

const MAROON = '#6D2526';
const HIJAB = '#F1D18E';
const HIJAB_SHADE = '#E2BE74';
const SILVER_MID = '#AEB6C2';

export const ACEH: FlatCostume = {
  build: (c) => {
    const hg = headGold(c);
    const alt = c.tint === 'alt';
    const songketGold = songket('aceh-songket', '#D9A13C', '#A8742B', 5);
    if (c.gender === 'laki-laki') {
      const crown = weave(alt ? 'aceh-weave-alt' : 'aceh-weave', alt ? ['#2C5E9E', '#2F8A7A', SILVER_MID] : ['#C0302E', '#2F8A44', '#E2AE3A'], '#F7EDD8');
      const diamond = (x: number, y: number, r = 1.3) => shape(path().poly([[x, y - r], [x + r, y], [x, y + r], [x - r, y]]), GOLD.base);
      return {
        patterns: [songketGold, crown],
        hair: 'fringe',
        feet: { style: 'slipper', colour: '#262523' },
        headwearTop: 17,
        dynamic: [skirt({ id: 'waistCloth', fill: { pattern: 'aceh-songket' }, waistY: -40, hemY: -25, margin: 3.6, layer: 'legWear', hemBand: { fill: GOLD.dark, h: 0.8 } })],
        parts: [
          part(
            'top',
            'torso',
            'torso',
            shape(topPath({ hemY: -30.5, hem: 13.2, waist: 11.6 }), CLOTH_BLACK),
            shape(path().roundRect(-4.6, -61.4, 9.2, 2.6, 1), CLOTH_BLACK),
            // Two gold borders down the front and around the collar.
            shape(path().poly([[-3.6, -59], [-1.8, -59], [-1.4, -30.8], [-3.2, -30.8]]), GOLD.base),
            shape(path().poly([[1.8, -59], [3.6, -59], [3.2, -30.8], [1.4, -30.8]]), GOLD.base),
            shape(path().band(-4.4, -59.6, 0, -58.4, 4.4, -59.6, 0.7, 0.7), GOLD.base),
            diamond(-7.6, -53.6),
            diamond(7.6, -53.6),
            diamond(-8.2, -37.6),
            diamond(8.2, -37.6),
          ),
          buttons('buttons', GOLD.light, 0, [-56, -52, -48, -44, -40]),
          ...sleeves(CLOTH_BLACK, { cuff: GOLD.base, cuffAt: 5.6 }),
          ...trousers(CLOTH_BLACK, -8.6, 8.6),
          headwear(
            'meukeutop',
            // The woven crown.
            shape(path().M(-16.4, -91).C(-17.6, -105, -10, -113.2, 0, -113.2).C(10, -113.2, 17.6, -105, 16.4, -91).Z(), { pattern: crown.id }),
            // Gold crest on top.
            shape(path().smooth([[-5.4, -111.4], [-3, -117.4], [0, -114.8], [3, -117.4], [5.4, -111.4], [0, -109.8]]), hg.base),
            // The black band with gold scroll ends and the medallion.
            shape(path().M(-19.8, -95).Q(0, -98.6, 19.8, -95).L(20.4, -85.6).Q(0, -88.4, -20.4, -85.6).Z(), CLOTH_BLACK),
            shape(path().poly([[-19.6, -94], [-11.6, -91], [-19.8, -87.4]]), hg.base),
            shape(path().poly([[19.6, -94], [11.6, -91], [19.8, -87.4]]), hg.base),
            shape(path().circle(-2.2, -90.6, 4.6), hg.base),
            shape(path().circle(-2.2, -90.6, 2.6), hg.dark),
            shape(path().circle(-2.2, -90.6, 1.5), '#F7EDD8'),
          ),
        ],
      };
    }
    // Perempuan.
    // A pointed leaf standing on the crown band, tilted outwards; a lighter inner leaf (flat two-tone).
    const leaf = (x: number, h: number, tilt: number, w = 3.2) => {
      const s = Math.sin(tilt);
      const k = Math.cos(tilt);
      const at = (along: number, side: number): [number, number] => [x + s * along + k * side, -90.6 - k * along + s * side];
      const outer = path().M(...at(0, -w)).Q(...at(h * 0.55, -w * 1.25), ...at(h, 0)).Q(...at(h * 0.55, w * 1.25), ...at(0, w)).Z();
      const inner = path().M(...at(1, -w * 0.45)).Q(...at(h * 0.5, -w * 0.6), ...at(h * 0.78, 0)).Q(...at(h * 0.5, w * 0.6), ...at(1, w * 0.45)).Z();
      return [shape(outer, hg.base), shape(inner, hg.light)];
    };
    const crownLeaves = [
      ...leaf(-14, 8.6, -0.78),
      ...leaf(14, 8.6, 0.78),
      ...leaf(-10.8, 11.4, -0.5),
      ...leaf(10.8, 11.4, 0.5),
      ...leaf(-7, 13.6, -0.28),
      ...leaf(7, 13.6, 0.28),
      ...leaf(-3.4, 15.2, -0.1),
      ...leaf(3.4, 15.2, 0.1),
      ...leaf(0, 16.4, 0, 3.6),
    ];
    const tassel = (x: number) => [
      shape(path().roundRect(x - 1.8, -89.4, 3.6, 2.6, 0.8), hg.dark),
      ...[-1.2, 0, 1.2].map((dx) => shape(path().roundRect(x + dx - 0.45, -87.4, 0.9, 9 - Math.abs(dx) * 1.6, 0.4), hg.base)),
    ];
    return {
      patterns: [songketGold],
      hair: 'none',
      ears: 'none',
      feet: { style: 'sandal', colour: '#7A2228' },
      headwearTop: 16,
      dynamic: [skirt({ id: 'songketSkirt', fill: { pattern: 'aceh-songket' }, waistY: -41, hemY: -17, margin: 4.4, hemBand: { fill: GOLD.dark, h: 1.4 } })],
      parts: [
        // The hijab behind the head (frames the face, covers the ears, reaches the shoulders).
        part('hijabBack', 'head', 'hairBack', shape(path().smooth([[-21.6, -60], [-23, -84], [-18, -100.6], [0, -104.2], [18, -100.6], [23, -84], [21.6, -60], [0, -55]]), HIJAB)),
        // Across the forehead (under the crown) and wrapped around the neck.
        headwear('hijabFront', shape(path().M(-17.6, -86).Q(-17.8, -100.4, 0, -100.6).Q(17.8, -100.4, 17.6, -86).Q(0, -90.6, -17.6, -86).Z(), HIJAB)),
        part('hijabNeck', 'torso', 'front', shape(path().M(-10.4, -60.8).Q(0, -63, 10.4, -60.8).Q(9.4, -54.6, 0, -54).Q(-9.4, -54.6, -10.4, -60.8).Z(), HIJAB), shape(path().band(-8.6, -57.6, 0, -55.4, 8.6, -57.6, 0.8, 0.5), HIJAB_SHADE)),
        part(
          'top',
          'torso',
          'torso',
          shape(topPath({ hemY: -32.4, hem: 13.4, waist: 11.8 }), MAROON),
          // The open front with gold borders (the inner top shows maroon too).
          shape(path().poly([[-4.6, -58], [-2.8, -58], [-1.8, -32.6], [-3.6, -32.6]]), GOLD.base),
          shape(path().poly([[2.8, -58], [4.6, -58], [3.6, -32.6], [1.8, -32.6]]), GOLD.base),
          shape(path().rect(-12.8, -34.6, 25.6, 1.4), GOLD.base),
        ),
        chest('necklaces', shape(path().band(-6.2, -54.4, 0, -48.6, 6.2, -54.4, 1.4, 0.6), GOLD.base), shape(path().band(-5, -51.6, 0, -45.4, 5, -51.6, 1.3, 0.5), GOLD.dark)),
        ...sleeves(MAROON, { cuff: GOLD.base, cuffAt: 5.4 }),
        ...trousers(MAROON, -8.8, 8.2),
        ...trouserHems(GOLD.base, -8.8, 8.2, 1.4),
        headwear('crown', ...crownLeaves, shape(path().M(-15.2, -91.4).Q(0, -94.4, 15.2, -91.4).L(15.6, -88).Q(0, -91, -15.6, -88).Z(), hg.dark), ...tassel(-16.4), ...tassel(16.4)),
      ],
    };
  },
};
