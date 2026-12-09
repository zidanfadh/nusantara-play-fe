/**
 * Krong Bade (Aceh), Phase 35, after docs/design/rumah-adat/aceh/krong-bade.jpg (spec: lib/jelajah/rumah-adat/krong-bade.ts).
 *
 * Local frame: the entrance gable faces the front (+z), the ridge runs from the front to the back along the house's
 * depth. Parts: a grid of square dark stilts; the floor with a gold band and scalloped lower edge on the front and the
 * sides; dark wall panels between posts, a gold band at mid height, a strip of turned balusters above it (front and
 * sides), a gold band under the eaves; the front gable set back under the roof's overhang, filled with a carved gold
 * ornament, a small scalloped canopy above the door; a dark door with gold panels and a gold plaque; one long steep
 * gable roof (orange, the upper half of each slope a darker shade) with fascia boards; a steep ladder at the front right.
 * Smaller variants: fewer stilts, plain balusters, a simpler gable; lite tier: fewer pieces again (houseDetail).
 */
import { houseStairs } from '@/lib/jelajah/rumah-adat';
import { KRONG_BADE_ROOF } from '@/lib/jelajah/rumah-adat/krong-bade';
import { v } from '../mesh-builder';
import { gableRoof, gableWall, rakeBoards, type HouseContext } from './common';
import { balustrade, beam, gableOrnament, scallops, stair, stairFrame, stiltGrid } from './parts';

/** The walls stand this far inside the footprint (the floor band and the posts fill the rest). */
const INSET = KRONG_BADE_ROOF.wallInset;

export function addKrongBade(ctx: HouseContext) {
  const { b, m, h, detail: D, c } = ctx;
  const { width: w, depth: d, floorHeight: fh, wallHeight: wh, roofHeight: rh } = h;
  const main = D.level === 'main';
  const y0 = fh + wh;
  const hw = w / 2 - INSET;
  const hd = d / 2 - INSET;

  // Stilts (a grid of several rows), the floor and its gold band with a scalloped lower edge.
  stiltGrid(b, m, { w, d, cols: main ? 4 : 3, rows: main ? 7 : 5, top: fh - 0.1, bottom: -(h.stiltDepth ?? 0), size: main ? 0.3 : 0.26, inset: 0.22 }, c.woodDark);
  b.box(m, w, 0.22, d, 0, fh - 0.11, 0, c.wood);
  b.box(m, w, 0.18, d, 0, fh - 0.31, 0, c.trimDeep);
  const sc = { spacing: D.scallop, depth: 0.14, out: v(0, 0, 1) };
  scallops(b, m, v(-w / 2, fh - 0.4, d / 2 + 0.005), v(w / 2, fh - 0.4, d / 2 + 0.005), sc, c.trim);
  for (const s of [-1, 1]) scallops(b, m, v(s * (w / 2 + 0.005), fh - 0.4, -d / 2), v(s * (w / 2 + 0.005), fh - 0.4, d / 2), { ...sc, out: v(s, 0, 0) }, c.trim);

  // Walls, posts between the panels, gold bands at mid height and under the eaves.
  // (The walls stop just under the roof; posts and bands on their outside stop lower, under the slope.)
  b.box(m, 2 * hw, wh - 0.04, 2 * hd, 0, fh + (wh - 0.04) / 2, 0, c.wall);
  const mid = fh + wh * 0.52;
  // (The top band sits below where the roof meets the wall plane, so it never pokes through the slopes.)
  for (const y of [mid, y0 - 0.42]) b.box(m, 2 * hw + 0.08, 0.12, 2 * hd + 0.08, 0, y, 0, c.trimDeep);
  const postEvery = main ? 1.15 : 1.6;
  const posts = (len: number) => {
    const n = Math.max(2, Math.round(len / postEvery));
    return Array.from({ length: n + 1 }, (_, i) => -len / 2 + (i * len) / n);
  };
  const ph = wh - 0.42;
  for (const z of posts(2 * hd)) for (const s of [-1, 1]) b.box(m, 0.06, ph, 0.12, s * (hw + 0.03), fh + ph / 2, z, c.wood);
  for (const x of posts(2 * hw)) {
    // The corner posts stop under the slope like the side posts (the roof meets the wall plane at the corners).
    const h = Math.abs(x) > hw - 0.3 ? ph : wh;
    for (const s of [-1, 1]) {
      // (Phase 44: in front of the door frame a post starts above it; it shared the frame's and door's faces.)
      const y = s > 0 && Math.abs(x) < 0.71 ? fh + 2.1 : fh;
      b.box(m, 0.12, fh + h - y, 0.06, x, (y + fh + h) / 2, s * (hd + 0.03), c.wood);
    }
  }

  // The baluster strip between the mid band and the top band (front and both sides; the back plain).
  const stripY = mid + 0.06;
  const stripH = y0 - 0.5 - stripY;
  const look = { rail: c.trim, baluster: c.accent };
  const doorHalf = 0.62;
  for (const [a, cc] of [
    [[-hw, hd + 0.05], [-doorHalf, hd + 0.05]],
    [[doorHalf, hd + 0.05], [hw, hd + 0.05]],
  ] as const) {
    balustrade(b, m, { a, c: cc, y0: stripY, height: stripH, spacing: D.baluster, turned: main && !D.lite }, look);
  }
  for (const s of [-1, 1]) balustrade(b, m, { a: [s * (hw + 0.05), -hd], c: [s * (hw + 0.05), hd], y0: stripY, height: stripH, spacing: D.baluster * (main ? 1.4 : 1), turned: false }, look);

  // The door (gold panels, a gold plaque below it) and its frame.
  const fz = hd + 0.02;
  b.box(m, 1.05, 2.0, 0.05, 0, fh + 1.0, fz + 0.005, c.accent2.clone().multiplyScalar(0.22)); // (Phase 44: 5 mm in front of the bands)
  b.box(m, 1.2, 0.1, 0.06, 0, fh + 2.05, fz + 0.01, c.trim);
  for (const s of [-1, 1]) b.box(m, 0.08, 2.0, 0.06, s * 0.6, fh + 1.0, fz + 0.01, c.trim);
  if (D.carving !== 'none') {
    for (const y of [fh + 1.45, fh + 0.85]) b.box(m, 0.36, 0.3, 0.03, 0, y, fz + 0.03, c.accent2);
    b.box(m, 0.8, 0.36, 0.05, 0, fh + 0.3, fz + 0.03, c.trim);
  }

  // Roof: one long steep gable along the depth, the upper half of each slope a darker shade.
  const roof = gableRoof(
    b,
    m,
    { axis: 'z', halfAlong: hd, wallHalf: hw, wallY: y0, top: y0 + rh, overhang: KRONG_BADE_ROOF.side, endOverhang: KRONG_BADE_ROOF.end, upperShare: 0.5 },
    { roof: c.roof, roofUpper: c.roofShade, under: c.roofUnder },
  );
  const gableTop = y0 + rh;
  // (The gable walls sit 0.1 m under the roof plane, so their edges never show through the slopes.)
  // (Phase 44: 1 cm behind the wall plane, where the front and back posts' inner faces lie.)
  for (const a of [hd - 0.01, -(hd - 0.01)]) gableWall(b, m, roof.P, { a, halfWidth: hw, y0: y0 - 0.1, top: gableTop - 0.1 }, c.wall);
  for (const a of [roof.AE, -roof.AE]) rakeBoards(b, m, roof.rake(a), { width: 0.14, height: 0.16 }, c.trim);
  for (const s of [-1, 1]) beam(b, m, v(s * roof.CE, roof.eaveY - 0.04, -roof.AE), v(s * roof.CE, roof.eaveY - 0.04, roof.AE), 0.1, 0.16, c.trim);
  beam(b, m, v(0, gableTop + 0.06, -roof.AE - 0.05), v(0, gableTop + 0.06, roof.AE + 0.05), 0.2, 0.14, c.roofShade);

  // The carved front gable (and a plainer one at the back), a scalloped canopy above the door.
  gableOrnament(b, m, { base: v(0, y0 + 0.08, hd), halfWidth: hw * 0.9, height: rh * 0.86, out: v(0, 0, 1), carving: D.carving }, { gold: c.trim, deep: c.trimDeep, dark: c.wall });
  gableOrnament(b, m, { base: v(0, y0 + 0.08, -hd), halfWidth: hw * 0.9, height: rh * 0.86, out: v(0, 0, -1), carving: D.carving === 'full' ? 'simple' : 'none' }, { gold: c.trim, deep: c.trimDeep, dark: c.wall });
  if (D.carving !== 'none') {
    const cw = hw * 0.78;
    beam(b, m, v(-cw, y0 + 0.12, hd + 0.3), v(cw, y0 + 0.12, hd + 0.3), 0.5, 0.1, c.trim);
    scallops(b, m, v(-cw, y0 + 0.07, hd + 0.56), v(cw, y0 + 0.07, hd + 0.56), { spacing: D.scallop * 0.8, depth: 0.16, out: v(0, 0, 1) }, c.trim);
  }

  // The ladder at the front right.
  for (const s of houseStairs(h)) {
    stair(b, stairFrame(m, h, s), s.kind, { width: s.width, run: s.run, height: fh }, { tread: c.wood, side: c.woodDark });
  }
}
