/**
 * Belah Bubung (Kepulauan Riau), Phase 35, after docs/design/rumah-adat/kepulauan-riau/belah-bubung.jpg
 * (spec: lib/jelajah/rumah-adat/belah-bubung.ts).
 *
 * Local frame: front = +z, both ridges run along the front (local x). Parts: on land a raised base of dark wood with
 * cream masonry piers and cream infill panels (in the sea: dark stilts into the water); light-blue walls around a
 * recessed front veranda with a yellow balustrade and light-blue posts; yellow louvred shutters (pairs) with carved
 * panels above them on every side, a dark double door on the veranda; two parallel gable roofs side by side (each over
 * half the depth) with gold rake boards, crossed finials at the four gable apexes, upturned eave ends, gold fascia and
 * scalloped trim along the front and back eaves, dark-red gable triangles with a gold tie beam; a stair with red
 * treads between curved cream walls. Variants: fewer windows, plain finials; lite tier: fewer pieces again.
 */
import { Matrix4 } from 'three';
import { houseStairs } from '@/lib/jelajah/rumah-adat';
import { BELAH_BUBUNG_ROOF as R } from '@/lib/jelajah/rumah-adat/belah-bubung';
import { v } from '../mesh-builder';
import { gableRoof, gableWall, rakeBoards, type HouseContext } from './common';
import { balustrade, beam, crossedFinial, curledHorn, louvredShutter, scallops, stair, stairFrame, stiltGrid } from './parts';

export function addBelahBubung(ctx: HouseContext) {
  const { b, m, h, detail: D, c } = ctx;
  const { width: w, depth: d, floorHeight: fh, wallHeight: wh, roofHeight: rh } = h;
  const main = D.level === 'main';
  const y0 = fh + wh;
  const hw = w / 2 - R.wallInset;
  const hd = d / 2 - R.wallInset;
  const stairs = houseStairs(h);

  // The base: on land dark wood with cream piers and infill panels; in the sea dark stilts into the water.
  if (h.stiltDepth) {
    stiltGrid(b, m, { w, d, cols: main ? 5 : 4, rows: 3, top: fh - 0.1, bottom: -h.stiltDepth, size: 0.26, inset: 0.2 }, c.woodDark);
    b.box(m, w, 0.3, d, 0, fh - 0.25, 0, c.woodDark);
  } else {
    // (Phase 44: the piers stop at the floor slab's underside, fh − 0.08 (their sides were coplanar with the slab's); the
    // body reaches 2 cm into the slab, so its top never shares the piers' top plane.)
    const bh = fh - 0.08;
    b.box(m, w - 0.16, bh + 0.02, d - 0.16, 0, (bh + 0.02) / 2, 0, c.woodDark);
    const pier = 0.42;
    const along = (len: number) => {
      const n = Math.max(2, Math.round(len / (main ? 1.8 : 2.2)));
      return Array.from({ length: n + 1 }, (_, i) => -len / 2 + pier / 2 + (i * (len - pier)) / n);
    };
    const xs = along(w);
    const zs = along(d);
    for (const x of xs) for (const s of [-1, 1]) b.box(m, pier, bh, 0.16, x, bh / 2, s * (d / 2 - 0.08), c.baseShade);
    for (const z of zs.slice(1, -1)) for (const s of [-1, 1]) b.box(m, 0.16, bh, pier, s * (w / 2 - 0.08), bh / 2, z, c.baseShade);
    if (D.carving !== 'none') {
      for (let i = 0; i < xs.length - 1; i += 1) {
        const x = (xs[i] + xs[i + 1]) / 2;
        const pw = xs[i + 1] - xs[i] - pier - 0.24;
        for (const s of [-1, 1]) b.box(m, pw, fh * 0.6, 0.05, x, fh * 0.48, s * (d / 2 - 0.1), c.base);
      }
      for (let i = 0; i < zs.length - 1; i += 1) {
        const z = (zs[i] + zs[i + 1]) / 2;
        const pd = zs[i + 1] - zs[i] - pier - 0.24;
        for (const s of [-1, 1]) b.box(m, 0.05, fh * 0.6, pd, s * (w / 2 - 0.1), fh * 0.48, z, c.base);
      }
    }
  }
  b.box(m, w, 0.18, d, 0, fh + 0.01, 0, c.wood);

  // Walls around the recessed veranda (front middle).
  const vx0 = (-0.06 - R.verandaShare / 2) * w;
  const vx1 = (-0.06 + R.verandaShare / 2) * w;
  const zv = hd - R.veranda;
  const block = (x0: number, x1: number, z0: number, z1: number) => b.box(m, x1 - x0, wh - 0.05, z1 - z0, (x0 + x1) / 2, fh + (wh - 0.05) / 2, (z0 + z1) / 2, c.wall);
  block(-hw, hw, -hd, zv);
  block(-hw, vx0, zv, hd);
  block(vx1, hw, zv, hd);
  const post = c.wall.clone().multiplyScalar(0.82);
  for (const [x, z] of [
    [-hw, hd],
    [hw, hd],
    [-hw, -hd],
    [hw, -hd],
  ]) b.box(m, 0.16, wh - 0.01, 0.16, x, fh + (wh - 0.05) / 2, z, post); // (Phase 44: 2 cm beyond both ends of the walls)

  // Windows: pairs of louvred shutters with a carved panel above.
  const slats = D.lite ? 0 : main ? 4 : 3;
  const window = (cx: number, cz: number, out: ReturnType<typeof v>) => {
    const across = v(-out.z, 0, out.x);
    for (const s of [-0.24, 0.24]) {
      const base = v(cx, fh + 0.7, cz).add(across.clone().multiplyScalar(s));
      louvredShutter(b, m, { base, out, w: 0.44, h: 1.25, slats }, { panel: c.accent.clone().multiplyScalar(0.8), slat: c.accent });
    }
    if (D.carving !== 'none') {
      const p = v(cx, fh + 2.1, cz).add(out.clone().multiplyScalar(0.04));
      const along = across.clone().multiplyScalar(0.46);
      beam(b, m, p.clone().sub(along), p.clone().add(along), 0.05, 0.32, c.trimDeep, out);
      if (D.carving === 'full') for (const t of [-0.6, 0, 0.6]) b.box(m, 0.06, 0.2, 0.06, p.x + along.x * t, p.y, p.z + along.z * t + out.z * 0.03, c.accent);
    }
  };
  const f = (x: number) => x * w;
  for (const x of main ? [(-hw + vx0) / 2, (vx1 + hw) / 2] : []) window(x, hd, v(0, 0, 1));
  for (const x of main ? [-0.32, 0, 0.32] : [-0.2, 0.2]) window(f(x), -hd, v(0, 0, -1));
  for (const s of [-1, 1]) for (const z of main ? [-0.25, 0.15] : [-0.1]) window(s * hw, z * d, v(s, 0, 0));
  // The veranda's back wall: a dark double door and a window.
  const doorX = (vx0 + vx1) / 2 + 0.6;
  b.box(m, 1.3, 2.1, 0.05, doorX, fh + 1.05, zv + 0.025, c.woodDark); // (Phase 44: on the wall face, not in its frame's back plane)
  for (const s of [-1, 1]) b.box(m, 0.08, 2.15, 0.07, doorX + s * 0.68, fh + 1.07, zv + 0.04, c.accent);
  if (main) window((vx0 + doorX - 0.7) / 2, zv, v(0, 0, 1));

  // The veranda: light-blue posts, a yellow balustrade (open where the stair arrives).
  const stairFront = stairs.find((s) => s.side === 'front');
  const gx0 = stairFront ? stairFront.at * w - stairFront.width / 2 + 0.3 : 0;
  const gx1 = stairFront ? stairFront.at * w + stairFront.width / 2 - 0.3 : 0;
  const zr = d / 2 - 0.08;
  const look = { rail: c.accent, baluster: c.accent };
  const spacing = D.baluster > 0 ? D.baluster * 0.8 : 0;
  const runs: [number, number][] = stairFront ? [[vx0 + 0.1, gx0], [gx1, vx1 - 0.1]] : [[vx0 + 0.1, vx1 - 0.1]];
  for (const [a0, a1] of runs) if (a1 - a0 > 0.25) balustrade(b, m, { a: [a0, zr], c: [a1, zr], y0: fh + 0.1, height: 0.8, spacing }, look);
  const postXs = [vx0 + 0.1, vx1 - 0.1, ...(stairFront ? [gx0, gx1] : [])];
  // (Phase 44: the posts stand on the floor slab (fh + 0.1); their fronts were coplanar with the slab's front edge.)
  for (const x of postXs) b.box(m, 0.16, wh - 0.15, 0.16, x, fh + 0.1 + (wh - 0.15) / 2, zr, c.wall);
  beam(b, m, v(vx0, y0 - 0.2, zr), v(vx1, y0 - 0.2, zr), 0.14, 0.18, c.wall);

  // Two parallel gable roofs (ridges along x at z = ±d/4).
  for (const side of [1, -1]) {
    const mr = m.clone().multiply(new Matrix4().makeTranslation(0, 0, (side * d) / 4));
    const roof = gableRoof(
      b,
      mr,
      { axis: 'x', halfAlong: hw, wallHalf: d / 4, wallY: y0, top: y0 + rh, overhang: R.side, endOverhang: R.end },
      { roof: c.roof, roofUpper: c.roofShade, under: c.roofUnder },
    );
    for (const a of [hw, -hw]) {
      // (Phase 44: from the walls' top, y0 − 0.05; from y0 − 0.1 its foot lay in the end walls' plane.)
      gableWall(b, mr, roof.P, { a, halfWidth: d / 4, y0: y0 - 0.05, top: y0 + rh - 0.1 }, c.accent2.clone().multiplyScalar(0.55));
      const tie = (1 - 0.42) * (d / 4) - 0.15; // inside the gable (the slopes are 0.1 m above the gable wall)
      beam(b, mr, roof.P(a * 1.005, y0 + rh * 0.42 - 0.1, -tie), roof.P(a * 1.005, y0 + rh * 0.42 - 0.1, tie), 0.08, 0.1, c.trim);
    }
    for (const a of [roof.AE, -roof.AE]) {
      const rake = roof.rake(a);
      rakeBoards(b, mr, rake, { width: 0.14, height: 0.16 }, c.trim);
      const outA = v(Math.sign(a), 0, 0);
      crossedFinial(b, mr, { apex: rake[1].clone().add(v(0, 0.05, 0)), along: outA, length: main ? 1.1 : 0.85, spread: 0.42, curl: D.carving === 'full' }, c.trim);
      // The upturned eave end at the rake's outer lower corner (the inner one meets the other roof).
      for (const k of side > 0 ? [2] : [0]) {
        const corner = rake[k];
        const out = v(Math.sign(a) * 0.55, 0, side * 0.83).normalize();
        if (D.lite) beam(b, mr, corner, corner.clone().add(out.clone().multiplyScalar(0.3)).add(v(0, 0.3, 0)), 0.1, 0.1, c.trim);
        else curledHorn(b, mr, { base: corner.clone().add(v(0, 0.02, 0)), out, size: main ? 0.5 : 0.4, thickness: 0.1 }, c.trim);
      }
    }
    // Fascia and scallops along this roof's outer eave (the front of the front roof, the back of the back roof).
    const ez = side * roof.CE;
    beam(b, mr, v(-roof.AE, roof.eaveY - 0.05, ez), v(roof.AE, roof.eaveY - 0.05, ez), 0.1, 0.14, c.trim);
    scallops(b, mr, v(-roof.AE, roof.eaveY - 0.12, ez + side * 0.06), v(roof.AE, roof.eaveY - 0.12, ez + side * 0.06), { spacing: D.scallop, depth: R.scallop, out: v(0, 0, side) }, c.trim);
    // (Phase 44: 8 cm beyond the gables, not 5: the finials' outer faces are 5 cm out.)
    beam(b, mr, v(-roof.AE - 0.08, y0 + rh + 0.05, 0), v(roof.AE + 0.08, y0 + rh + 0.05, 0), 0.18, 0.12, c.roofShade);
  }

  // The stair: red treads between curved cream walls.
  for (const s of stairs) {
    stair(b, stairFrame(m, h, s), s.kind, { width: s.width, run: s.run, height: fh + 0.1 }, { tread: c.base, side: c.baseShade, treadTop: c.accent2 });
  }
}
