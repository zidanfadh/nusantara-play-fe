/**
 * Flat 2D costume, Jawa Tengah (Phase 38), after docs/design/karakter/jawa-tengah/{laki-laki,perempuan}-2d.jpg.
 * Laki-laki: a brown batik (parang) blangkon with a knot at the back and a small pointed tip, a black beskap with gold
 * piping and buttons, a brown belt with a gold buckle, a keris with a gold sheath at the belt, a parang jarik to the
 * calf, black slippers. Perempuan: a sanggul with gold ornaments standing on top and jasmine strands, a black kebaya
 * with gold borders and a gold pendant, a gold slepe belt, long sleeves with a drape hanging on one side, the jarik.
 * The alt headwear (games' computer racer): an indigo batik blangkon / silver ornaments.
 */
import { part, shape, topPath } from '../body';
import { path } from '../path';
import { parang } from '../patterns';
import { CLOTH_BLACK, GOLD, belt, buttons, chest, headGold, headwear, skirt, sleeves, type FlatCostume } from './kit';

const BATIK_BROWN = '#5A3A2C';
const BATIK_INK = '#EDE1D0';
const BATIK_INDIGO = '#2E3A60';
const SLIPPER = '#262523';
const JASMINE = '#EEE8C6';

export const JAWA_TENGAH: FlatCostume = {
  build: (c) => {
    const alt = c.tint === 'alt';
    const jarik = parang('jt-jarik', BATIK_BROWN, BATIK_INK);
    const hg = headGold(c);
    if (c.gender === 'laki-laki') {
      const capPattern = alt ? parang('jt-blangkon-alt', BATIK_INDIGO, '#DCE2EE') : parang('jt-blangkon', '#6A4332', BATIK_INK);
      const capDark = alt ? '#232C4A' : '#4A2E22';
      return {
        patterns: [jarik, capPattern],
        hair: 'spiky',
        feet: { style: 'slipper', colour: SLIPPER },
        headwearTop: 8,
        dynamic: [skirt({ id: 'jarik', fill: { pattern: 'jt-jarik' }, hemY: -11, margin: 5.4, fold: { pattern: 'jt-jarik' }, hemBand: { fill: '#3E271D', h: 0.9 } })],
        parts: [
          part(
            'top',
            'torso',
            'torso',
            shape(topPath({ hemY: -31.5, hem: 13, waist: 11.6 }), CLOTH_BLACK),
            // Stand collar and the front edge in gold piping.
            shape(path().roundRect(-4.6, -61.2, 9.2, 2.4, 1), CLOTH_BLACK),
            shape(path().band(-4.4, -59.2, 0, -58.2, 4.4, -59.2, 0.7, 0.7), GOLD.base),
            shape(path().poly([[0.9, -58.6], [1.8, -58.6], [2.4, -31.8], [1.5, -31.8]]), GOLD.base),
          ),
          buttons('buttons', GOLD.light, -0.4, [-55.5, -51.5, -47.5]),
          ...sleeves(CLOTH_BLACK, { cuff: GOLD.base, cuffAt: 6.4 }),
          belt('belt', '#6E4A2C', -43.2, 2.8, 12.2, { fill: GOLD.base, w: 4.4, h: 3.4, x: -1.4 }),
          // Keris tucked in the belt on the character's left: a curved wooden hilt and a gold sheath.
          chest(
            'keris',
            shape(path().poly([[7.4, -42.6], [9.4, -43.4], [14.8, -29.6], [13.2, -28.8]]), GOLD.base),
            shape(path().poly([[8.6, -43], [9.6, -43.4], [14.2, -30.4], [13.6, -30.2]]), GOLD.light),
            shape(path().M(6.4, -43.6).Q(6.0, -48.2, 9.0, -48.6).Q(10.8, -47.6, 9.4, -46.2).Q(8.0, -46.2, 8.4, -43.4).Z(), '#7A4A24'),
          ),
          headwear(
            'blangkon',
            shape(path().smooth([[-10, -100.5], [1, -105.5], [13.5, -103.6], [20, -96.5], [20.8, -86.5], [17, -82.6], [7.5, -88.6], [-4, -95.5]]), { pattern: capPattern.id }),
            // The knot (mondolan) at the back and the tails.
            shape(path().ellipse(19.6, -88.4, 4.6, 4.8), { pattern: capPattern.id }),
            shape(path().band(16.2, -91.6, 19.6, -93.6, 23, -91.2, 0.9, 0.6), capDark),
            shape(path().poly([[16.6, -84.4], [21.6, -84.8], [23.4, -74.8], [19.4, -76.2]]), { pattern: capPattern.id }),
            // The small pointed tip at the top.
            shape(path().poly([[-1.2, -104.4], [2.2, -109.6], [5.6, -104.2]]), capDark),
          ),
        ],
      };
    }
    // Perempuan.
    // Gold ornaments standing up behind a jasmine band that arcs over the top of the head towards the bun.
    const arc = (t: number): [number, number] => [-6 + t * 26, -102.4 + Math.pow(t, 1.8) * 22];
    const ornaments = [0.08, 0.26, 0.44, 0.62, 0.8].map((t) => {
      const [x, y] = arc(t);
      return [shape(path().roundRect(x - 0.5, y - 4.4, 1, 4.6, 0.4), hg.dark), shape(path().smooth([[x - 2.1, y - 4.6], [x - 1, y - 7.8], [x + 1, y - 7.8], [x + 2.1, y - 4.6], [x, y - 3.4]]), hg.base)];
    });
    const band = Array.from({ length: 14 }, (_, i) => {
      const [x, y] = arc(i / 13);
      return shape(path().ellipse(x, y, 1.6, 1.4), JASMINE);
    });
    const jasmine = (x: number, y0: number, n: number) =>
      Array.from({ length: n }, (_, i) => shape(path().ellipse(x + (i % 2 ? 0.5 : -0.5), y0 + i * 2.2, 1.3, 1.25), JASMINE));
    return {
      patterns: [jarik],
      hair: 'bun',
      feet: { style: 'slipper', colour: SLIPPER },
      headwearTop: 12,
      dynamic: [
        skirt({ id: 'jarik', fill: { pattern: 'jt-jarik' }, hemY: -11, fold: { pattern: 'jt-jarik' }, hemBand: { fill: '#3E271D', h: 0.9 } }),
        // The long sleeve drape hanging from the left forearm (one side, as in the 2D reference); it always hangs down.
        {
          id: 'drapeL',
          bone: 'torso',
          layer: 'armWear',
          shapes: (p) => {
            const [ex, ey] = p.elbowL;
            const [wx, wy] = p.wristL;
            const bottom = Math.max(ey, wy) + 17;
            const cloth = path().M(ex + 0.6, ey + 1).L(wx + 1.2, wy + 1.4).L(wx + 2.8, bottom).Q((ex + wx) / 2 + 1, bottom + 1.6, ex - 1.2, bottom - 1).Z();
            const hem = path().M(ex - 1.2, bottom - 1).Q((ex + wx) / 2 + 1, bottom + 1.6, wx + 2.8, bottom).L(wx + 2.8, bottom - 1.2).Q((ex + wx) / 2 + 1, bottom + 0.4, ex - 1.1, bottom - 2.2).Z();
            return [shape(cloth, '#3A3834'), shape(hem, GOLD.base)];
          },
        },
      ],
      parts: [
        part(
          'top',
          'torso',
          'torso',
          shape(topPath({ hemY: -32.5, hem: 13.4, waist: 11.4 }), CLOTH_BLACK),
          // Kebaya borders: gold bands down both front edges.
          shape(path().poly([[-4.4, -60], [-2.8, -60], [-1.6, -32.8], [-3.2, -32.8]]), GOLD.base),
          shape(path().poly([[2.8, -60], [4.4, -60], [3.2, -32.8], [1.6, -32.8]]), GOLD.base),
        ),
        chest('pendant', shape(path().band(-2.6, -57.6, 0, -55.6, 2.6, -57.6, 0.6, 0.5), GOLD.dark), shape(path().smooth([[-1.6, -55.4], [0, -56.4], [1.6, -55.4], [0, -52.6]]), GOLD.base)),
        // Slepe: a wide gold belt with a diamond buckle.
        belt('slepe', GOLD.base, -45.4, 3.6, 12.2, { fill: GOLD.dark, w: 5.6, h: 4.2 }),
        ...sleeves(CLOTH_BLACK, { cuff: GOLD.base, cuffAt: 6.6, flare: 0.6 }),
        // The long sleeve drape hanging from the left forearm (one side, as in the 2D reference).
        headwear('sanggulOrnaments', ...ornaments.flat()),
        headwear('jasmine', ...band, ...jasmine(-18.6, -79, 8), ...jasmine(22.8, -79, 8)),
      ],
    };
  },
};
