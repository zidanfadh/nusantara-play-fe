/**
 * Rumah Limas (Sumatera Selatan), Phase 35, after docs/design/rumah-adat/sumatera-selatan/rumah-limas.jpg
 * (spec: lib/jelajah/rumah-adat/rumah-limas.ts).
 *
 * Local frame: front = +z, the ridge runs along the front (local x). Parts: a grid of dark stilts; the floor; dark walls
 * with posts, doors and windows set back behind a front balcony (inside the footprint) with gold turned balustrades
 * and posts; a wide hipped skirt roof whose four corners curl up like horns, gold eaves with scalloped trim; a tall
 * steep upper roof with trapezoid front and back slopes and inclined dark-wood gables at the sides, framed in gold;
 * on the ridge two curled horns and five buds; a small canopy roof over the main stair; three wooden stairs with gold
 * railings (left side, front under the canopy, front right). Variants: one front stair, three buds, no canopy.
 */
import { houseStairs } from '@/lib/jelajah/rumah-adat';
import { RUMAH_LIMAS_ROOF as R } from '@/lib/jelajah/rumah-adat/rumah-limas';
import { v } from '../mesh-builder';
import { soffit, type HouseContext } from './common';
import { balustrade, beam, bud, curledHorn, frustumTrims, roofFrustum, scallops, stair, stairFrame, stiltGrid } from './parts';

export function addRumahLimas(ctx: HouseContext) {
  const { b, m, h, detail: D, c } = ctx;
  const { width: w, depth: d, floorHeight: fh, wallHeight: wh, roofHeight: rh } = h;
  const main = D.level === 'main';
  const y0 = fh + wh;
  const stairs = houseStairs(h);

  // Stilts and floor.
  stiltGrid(b, m, { w, d, cols: main ? 5 : 4, rows: main ? 4 : 3, top: fh - 0.1, bottom: -(h.stiltDepth ?? 0), size: 0.28, inset: 0.2 }, c.woodDark);
  b.box(m, w, 0.22, d, 0, fh - 0.11, 0, c.wood);

  // Walls behind the balcony (the balcony is the front `R.balcony` of the footprint).
  const zf = d / 2 - R.balcony;
  const zb = -d / 2 + R.wallInset;
  const hw = w / 2 - R.wallInset;
  const wallD = zf - zb;
  b.box(m, 2 * hw, wh, wallD, 0, fh + wh / 2, (zf + zb) / 2, c.wall);
  const postsAlong = (len: number, every: number) => {
    const n = Math.max(2, Math.round(len / every));
    return Array.from({ length: n + 1 }, (_, i) => -len / 2 + (i * len) / n);
  };
  for (const x of postsAlong(2 * hw, main ? 1.5 : 2)) {
    b.box(m, 0.14, wh, 0.05, x, fh + wh / 2, zf + 0.025, c.wood);
    b.box(m, 0.14, wh, 0.05, x, fh + wh / 2, zb - 0.025, c.wood);
  }
  for (const z of postsAlong(wallD, main ? 1.5 : 2)) for (const s of [-1, 1]) b.box(m, 0.05, wh, 0.14, s * (hw + 0.025), fh + wh / 2, (zf + zb) / 2 + z, c.wood);

  // Doors on the front wall (behind each front stair, or one in the middle), windows on the sides and the back.
  const frontStairs = stairs.filter((s) => s.side === 'front');
  const doorXs = frontStairs.length ? frontStairs.map((s) => s.at * w) : [0];
  for (const x of doorXs) {
    b.box(m, 1.0, 2.0, 0.04, x, fh + 1.01, zf + 0.05, c.woodDark.clone().multiplyScalar(0.7)); // (Phase 44: 1 cm above the posts' feet)
    for (const s of [-1, 1]) b.box(m, 0.08, 2.05, 0.06, x + s * 0.54, fh + 1.02, zf + 0.06, c.trimDeep);
    b.box(m, 1.16, 0.08, 0.06, x, fh + 2.06, zf + 0.06, c.trimDeep);
  }
  const windowAt = (x: number, z: number, axis: 'x' | 'z') => {
    const [wx, wz] = axis === 'x' ? [0.8, 0.05] : [0.05, 0.8];
    b.box(m, wx, 1.0, wz, x, fh + 1.45, z, c.woodDark.clone().multiplyScalar(0.7));
    b.box(m, axis === 'x' ? 0.96 : 0.07, 0.08, axis === 'x' ? 0.07 : 0.96, x, fh + 2.0, z, c.trimDeep);
    b.box(m, axis === 'x' ? 0.96 : 0.07, 0.08, axis === 'x' ? 0.07 : 0.96, x, fh + 0.9, z, c.trimDeep);
  };
  for (const x of main ? [-w * 0.3, 0, w * 0.3] : [-w * 0.22, w * 0.22]) windowAt(x, zb - 0.03, 'x');
  for (const s of [-1, 1]) for (const z of main ? [-0.25, 0.15] : [-0.05]) windowAt(s * (hw + 0.03), (zf + zb) / 2 + z * wallD, 'z');

  // The balcony: posts carrying the skirt roof and gold balustrades with gaps for the stairs.
  const railY = fh;
  const look = { rail: c.trim, baluster: c.accent };
  const zr = d / 2 - 0.06;
  const xr = w / 2 - 0.06;
  const gaps = frontStairs.map((s) => [s.at * w - s.width / 2, s.at * w + s.width / 2] as const).sort((a, b2) => a[0] - b2[0]);
  let from = -xr;
  for (const [g0, g1] of gaps) {
    if (g0 > from + 0.2) balustrade(b, m, { a: [from, zr], c: [g0, zr], y0: railY, height: 0.85, spacing: D.baluster, turned: main && !D.lite }, look);
    from = g1;
  }
  if (xr > from + 0.2) balustrade(b, m, { a: [from, zr], c: [xr, zr], y0: railY, height: 0.85, spacing: D.baluster, turned: main && !D.lite }, look);
  for (const s of [-1, 1]) {
    const side = stairs.find((st) => st.side === (s < 0 ? 'left' : 'right'));
    if (side) {
      const z0 = side.at * d - side.width / 2;
      const z1 = side.at * d + side.width / 2;
      // (Phase 44: the side balustrades start in front of the wall posts, zf + 0.05; at zf their rails' ends lay in the posts' back faces.)
      if (z0 > zf + 0.25) balustrade(b, m, { a: [s * xr, zf + 0.05], c: [s * xr, z0], y0: railY, height: 0.85, spacing: D.baluster, turned: false }, look);
      if (zr > z1 + 0.2) balustrade(b, m, { a: [s * xr, z1], c: [s * xr, zr], y0: railY, height: 0.85, spacing: D.baluster, turned: false }, look);
    } else {
      balustrade(b, m, { a: [s * xr, zf + 0.05], c: [s * xr, zr], y0: railY, height: 0.85, spacing: D.baluster, turned: false }, look);
    }
  }
  const postY = y0 - R.skirtDrop;
  for (const x of [-xr, ...doorXs.map((x) => x - 0.75), ...doorXs.map((x) => x + 0.75), xr]) {
    if (Math.abs(x) <= xr + 1e-6) b.box(m, 0.14, postY - fh, 0.14, x, fh + (postY - fh) / 2, zr, c.wood);
  }

  // The skirt roof: hipped, from the eaves `R.skirt` beyond the footprint up to the foot of the upper roof.
  const lower = { hw: w / 2 + R.skirt, hd: d / 2 + R.skirt, y: y0 - R.skirtDrop };
  const upperBase = { hw: hw + R.upperOut, hd: d / 2 - R.balcony * 0.45, y: y0 + R.skirtRise };
  const skirt = roofFrustum(b, m, lower, upperBase, { ns: c.roof, ew: c.roofShade });
  frustumTrims(b, m, skirt, { hips: false, eaves: true, size: 0.13 }, c.trim);
  soffit(b, m, lower.hw, lower.hd, lower.y - 0.02, c.roofUnder);
  const L = skirt.slice(0, 4);
  const sides = [v(0, 0, 1), v(1, 0, 0), v(0, 0, -1), v(-1, 0, 0)];
  for (let i = 0; i < 4; i += 1) {
    const a = L[i].clone().add(v(0, -0.07, 0));
    const e = L[(i + 1) % 4].clone().add(v(0, -0.07, 0));
    scallops(b, m, a.clone().add(sides[i].clone().multiplyScalar(0.07)), e.clone().add(sides[i].clone().multiplyScalar(0.07)), { spacing: D.scallop, depth: R.scallop, out: sides[i] }, c.trim);
  }
  // The four corners curl up like horns.
  for (const p of L) {
    const out = v(Math.sign(p.x), 0, Math.sign(p.z)).normalize();
    curledHorn(b, m, { base: p.clone().add(out.clone().multiplyScalar(-0.15)), out, size: main ? 0.75 : 0.6, thickness: 0.14 }, c.trim);
  }

  // The tall upper roof: trapezoid slopes front and back, inclined dark gables at the sides, gold frames.
  const top = y0 + rh;
  const ridgeHalf = upperBase.hw * 0.6;
  const upper = roofFrustum(b, m, upperBase, { hw: ridgeHalf, hd: 0, y: top }, { ns: c.roof, ew: c.woodDark });
  frustumTrims(b, m, upper, { hips: true, eaves: true, size: 0.16 }, c.trim);
  beam(b, m, v(-ridgeHalf - 0.1, top + 0.06, 0), v(ridgeHalf + 0.1, top + 0.06, 0), 0.2, 0.16, c.trim);

  // The ridge crown: two curled horns at the ends, buds in between (five on the rumah utama).
  if (D.carving !== 'none' || main) {
    for (const s of [-1, 1]) curledHorn(b, m, { base: v(s * (ridgeHalf - 0.15), top + 0.1, 0), out: v(s, 0, 0), size: main ? 1.25 : 0.85, thickness: 0.18 }, c.trim);
  }
  const buds = D.carving === 'full' ? [0.34, 0.4, 0.52, 0.4, 0.34] : D.carving === 'simple' ? [0.36, 0.48, 0.36] : [];
  buds.forEach((size, i) => {
    const x = buds.length > 1 ? -ridgeHalf * 0.55 + (i * ridgeHalf * 1.1) / (buds.length - 1) : 0;
    bud(b, m, v(x, top + 0.12, 0), size * (main ? 1.35 : 1), c.trim);
  });

  // The canopy over the main stair (the rumah utama's widest front stair).
  const mainStair = main && D.carving !== 'none' ? [...frontStairs].sort((a, b2) => b2.width - a.width)[0] : undefined;
  if (mainStair) {
    const x = mainStair.at * w;
    const cw = mainStair.width / 2 - 0.02; // inside the stair's footprint (its camera solid reaches up to the roof)
    const z0 = d / 2 - 0.1;
    const z1 = d / 2 + 1.5;
    const yHigh = y0 - R.skirtDrop - 0.45;
    const yLow = yHigh - 0.55;
    const slope = [v(x - cw, yHigh, z0), v(x + cw, yHigh, z0), v(x + cw, yLow, z1), v(x - cw, yLow, z1)];
    b.quad(m, slope[0], slope[1], slope[2], slope[3], v(x, yLow - 1, (z0 + z1) / 2), c.roof);
    b.quad(m, slope[0], slope[1], slope[2], slope[3], v(x, yHigh + 1, (z0 + z1) / 2), c.roofUnder);
    beam(b, m, slope[3], slope[2], 0.1, 0.12, c.trim);
    for (const [a, e] of [
      [slope[0], slope[3]],
      [slope[1], slope[2]],
    ]) beam(b, m, a, e, 0.1, 0.12, c.trim);
    scallops(b, m, slope[3].clone().add(v(0, -0.06, 0.05)), slope[2].clone().add(v(0, -0.06, 0.05)), { spacing: D.scallop, depth: 0.13, out: v(0, 0, 1) }, c.trim);
  }

  // Stairs with gold railings.
  for (const s of stairs) {
    stair(b, stairFrame(m, h, s), s.kind, { width: s.width, run: s.run, height: fh }, { tread: c.accent2, side: c.woodDark, rail: c.trim, baluster: D.baluster * 1.4 });
  }
}
