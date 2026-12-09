/**
 * Joglo (Jawa Tengah), Phase 35, after docs/design/rumah-adat/jawa-tengah/joglo-isometrik.jpg and the front view
 * joglo-depan.jpg (spec: lib/jelajah/rumah-adat/joglo.ts).
 *
 * Local frame: front = +z. Parts: a raised cream masonry plinth with pilasters and dark bands; a wide central masonry
 * stair between curved cream balustrade walls; a front veranda (inside the footprint) with brown posts, a beam and
 * railings, open in the middle for the stair; dark walls behind it with gold-framed arched windows (front, sides,
 * back) and a central double door; the joglo roof: a wide, low-pitched hip roof up to the foot of a high, steep,
 * short central pyramid (the brunjung, a very short ridge), gold on every hip line and eave, closed from below; the
 * crown (mustaka) on the ridge. Variants: fewer windows, a simpler crown; lite tier: fewer pieces again.
 */
import { houseStairs } from '@/lib/jelajah/rumah-adat';
import { JOGLO_ROOF as R } from '@/lib/jelajah/rumah-adat/joglo';
import { v } from '../mesh-builder';
import { soffit, type HouseContext } from './common';
import { archWindow, balustrade, beam, bud, curledHorn, frustumTrims, plinth, roofFrustum, stair, stairFrame } from './parts';

export function addJoglo(ctx: HouseContext) {
  const { b, m, h, detail: D, c } = ctx;
  const { width: w, depth: d, floorHeight: fh, wallHeight: wh, roofHeight: rh } = h;
  const main = D.level === 'main';
  const y0 = fh + wh;
  const stairs = houseStairs(h);

  // The plinth (its top is the floor of the veranda and the house).
  plinth(b, m, { w, d, h: fh, every: main ? 2.4 : 3, band: 0.12 }, { body: c.base, band: c.accent, pilaster: c.baseShade });

  // Walls behind the veranda.
  const hw = w / 2 - R.wallInset;
  const zf = d / 2 - R.veranda;
  const zb = -d / 2 + R.wallInset;
  const wallD = zf - zb;
  b.box(m, 2 * hw, wh - 0.05, wallD, 0, fh + (wh - 0.05) / 2, (zf + zb) / 2, c.wall);
  // Phase 44: the corner posts reach 2 cm below and above the wall box (equal ends = coplanar faces of two colours)
  for (const x of [-hw, hw]) for (const z of [zf, zb]) b.box(m, 0.2, wh - 0.01, 0.2, x, fh + (wh - 0.05) / 2, z, c.wood);

  // The double door and the arched windows (gold frames).
  b.box(m, 1.5, 2.3, 0.05, 0, fh + 1.15, zf + 0.03, c.accent2);
  b.box(m, 0.05, 2.25, 0.07, 0, fh + 1.15, zf + 0.05, c.wall);
  for (const s of [-1, 1]) b.box(m, 0.1, 2.4, 0.08, s * 0.8, fh + 1.2, zf + 0.05, c.trimDeep);
  b.box(m, 1.7, 0.1, 0.08, 0, fh + 2.4, zf + 0.05, c.trimDeep);
  const win = main ? { w: 0.86, h: 1.0 } : { w: 0.74, h: 0.86 };
  const wy = fh + 0.75;
  const frontWins = main ? [-0.33, -0.18, 0.18, 0.33] : [-0.26, 0.26];
  for (const f of frontWins) archWindow(b, m, { base: v(f * w, wy, zf), out: v(0, 0, 1), ...win }, { frame: c.trim, fill: c.woodDark });
  for (const s of [-1, 1]) {
    for (const f of main ? [-0.25, 0.2] : [0]) archWindow(b, m, { base: v(s * hw, wy, (zf + zb) / 2 + f * wallD), out: v(s, 0, 0), ...win }, { frame: c.trim, fill: c.woodDark });
  }
  for (const f of main ? [-0.25, 0.25] : [0]) archWindow(b, m, { base: v(f * w, wy, zb), out: v(0, 0, -1), ...win }, { frame: c.trim, fill: c.woodDark });

  // The veranda: brown posts on the front edge, a beam, railings (open where the stair arrives).
  const front = stairs.find((s) => s.side === 'front');
  const gap = front ? front.width / 2 - 0.25 : 0.8;
  const zp = d / 2 - 0.16;
  const xp = w / 2 - 0.16;
  const postX = main ? [-xp, -(xp + gap) / 2, -gap, gap, (xp + gap) / 2, xp] : [-xp, -gap, gap, xp];
  const postTop = y0 - R.eaveDrop;
  for (const x of postX) b.box(m, 0.2, postTop - fh, 0.2, x, fh + (postTop - fh) / 2, zp, c.wood);
  for (const s of [-1, 1]) b.box(m, 0.2, postTop - fh, 0.2, s * xp, fh + (postTop - fh) / 2, zf + 0.1, c.wood);
  beam(b, m, v(-xp, postTop - 0.1, zp), v(xp, postTop - 0.1, zp), 0.16, 0.18, c.wood);
  for (const s of [-1, 1]) beam(b, m, v(s * xp, postTop - 0.1, zp), v(s * xp, postTop - 0.1, zf), 0.16, 0.18, c.wood);
  const look = { rail: c.wood, baluster: c.wood };
  const spacing = D.baluster > 0 ? D.baluster * 0.9 : 0;
  for (const s of [-1, 1]) {
    balustrade(b, m, { a: [s * gap, zp], c: [s * xp, zp], y0: fh, height: 0.75, spacing }, look);
    balustrade(b, m, { a: [s * xp, zp], c: [s * xp, zf + 0.1], y0: fh, height: 0.75, spacing }, look);
  }

  // The joglo roof: a low hip roof, then the steep brunjung with a very short ridge; gold hips and eaves.
  const eave = { hw: w / 2 + R.overhang, hd: d / 2 + R.overhang, y: y0 - R.eaveDrop };
  const base = { hw: w * R.brunjung, hd: d * R.brunjung, y: eave.y + rh * R.lowerShare };
  const top = y0 + rh;
  const lower = roofFrustum(b, m, eave, base, { ns: c.roof, ew: c.roofShade });
  frustumTrims(b, m, lower, { hips: true, eaves: true, size: 0.15 }, c.trim);
  const upper = roofFrustum(b, m, base, { hw: w * R.ridge, hd: 0, y: top }, { ns: c.roof, ew: c.roofShade });
  frustumTrims(b, m, upper, { hips: true, eaves: true, size: 0.15 }, c.trim);
  beam(b, m, v(-w * R.ridge - 0.12, top + 0.04, 0), v(w * R.ridge + 0.12, top + 0.04, 0), 0.22, 0.16, c.trim);
  soffit(b, m, eave.hw, eave.hd, eave.y - 0.03, c.roofUnder);

  // The crown (mustaka): a gold block with two outward curls and a pointed centre.
  const crownY = top + 0.1;
  b.box(m, main ? 0.75 : 0.55, 0.22, 0.42, 0, crownY + 0.11, 0, c.trim);
  if (D.carving !== 'none') {
    for (const s of [-1, 1]) curledHorn(b, m, { base: v(s * 0.3, crownY + 0.2, 0), out: v(s, 0, 0), size: main ? 0.42 : 0.32, thickness: 0.11 }, c.trim);
  }
  bud(b, m, v(0, crownY + 0.2, 0), main ? 0.42 : 0.32, c.trimDeep);

  // The central stair between curved cream walls.
  for (const s of stairs) {
    stair(b, stairFrame(m, h, s), s.kind, { width: s.width, run: s.run, height: fh }, { tread: c.base, side: c.baseShade });
  }
}
