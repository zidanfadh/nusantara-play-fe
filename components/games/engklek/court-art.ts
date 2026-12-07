/**
 * The court of Engklek (Phase 41), drawn in code on the STATIC canvas layer (redrawn on resize, theme and province):
 * the province's backdrop band (sky, landscape, rumah adat silhouette, components/games/shared/province-backdrop.ts),
 * the ground in the province's colours (the same earth as Galasin's court and the villages' courts) with a few props,
 * and the engklek court drawn by hand: chalk ("kapur") on packed earth, charcoal ("arang") on the sandy provinces'
 * light ground; the box numbers in the same chalk. Flat fills, no outlines; a generic look for any other province.
 * Light theme = day, dark theme = dusk. Both orientations of layout.ts (`up`, `right`).
 */
import { HEAD, ROWS, boxRect } from '@/lib/games/engklek/court';
import { surfaceOf } from '@/lib/games/engklek/rules';
import { toScreen, type CourtLayout } from '@/lib/games/engklek/layout';
import { isProvinceSlug } from '@/lib/games/engklek/texts';
import { groundLook } from '../galasin/court-art';
import { chalkLine, chalkPolyline } from '../shared/chalk';
import { box, drawHouse, drawLandscape, dusk, ellipse, provinceLook, shadeOf, type Ctx } from '../shared/province-backdrop';

/** The line colour: chalk on earth, charcoal on sand (never colour alone: the lines are the court). */
export function lineLook(province: string, dark: boolean): { ink: string; kind: 'kapur' | 'arang' } {
  const sand = isProvinceSlug(province) && surfaceOf(province) === 'pasir';
  if (sand) return { ink: dark ? 'rgba(40,32,28,0.78)' : 'rgba(52,42,36,0.86)', kind: 'arang' };
  return { ink: dark ? 'rgba(236,232,220,0.78)' : 'rgba(255,253,246,0.92)', kind: 'kapur' };
}

/** The court's lines as screen segments (each box drawn once: shared edges once). */
function courtSegments(L: CourtLayout): [number, number, number, number][] {
  const seg = (x0: number, y0: number, x1: number, y1: number): [number, number, number, number] => {
    const [a, b] = toScreen(L, x0, y0);
    const [c, d] = toScreen(L, x1, y1);
    return [a, b, c, d];
  };
  const out: [number, number, number, number][] = [];
  // horizontal lines: the base line and the top of every row up to the head's straight edge
  for (let y = 0; y <= 6; y += 1) {
    const below = ROWS[y - 1];
    const above = ROWS[y];
    const wide = (below && below.kind === 'double') || (above && above.kind === 'double');
    const half = wide || y === 6 ? 1 : 0.5;
    out.push(seg(-half, y, half, y));
  }
  // the sides of each row (and the middle line of the double rows)
  for (const r of ROWS) {
    if (r.kind === 'head') continue;
    const y0 = r.index - 1;
    if (r.kind === 'single') {
      out.push(seg(-0.5, y0, -0.5, y0 + 1), seg(0.5, y0, 0.5, y0 + 1));
    } else {
      out.push(seg(-1, y0, -1, y0 + 1), seg(0, y0, 0, y0 + 1), seg(1, y0, 1, y0 + 1));
    }
  }
  return out;
}

function drawProps(ctx: Ctx, L: CourtLayout, province: string, dark: boolean): void {
  const g = groundLook(province);
  const r = Math.max(3, L.scale * 0.07);
  // a few deterministic spots beside the court
  for (let i = 0; i < 12; i += 1) {
    const side = i % 2 ? 1 : -1;
    const cx = side * (1.35 + ((i * 37) % 30) / 100);
    const cy = -0.8 + ((i * 53) % 97) / 100 * 7.5;
    const [x, y] = toScreen(L, cx, cy);
    if (x < 6 || x > L.w - 6 || y < L.back.h + 4 || y > L.h - 4) continue;
    switch (g.props) {
      case 'stones':
        ellipse(ctx, x, y, r * 1.4, r, dusk(i % 2 ? '#9A9488' : '#B3AC9E', dark, 0.4));
        break;
      case 'shells':
        ellipse(ctx, x, y, r, r * 0.8, dusk(i % 2 ? '#F2E6D6' : '#E8C9B0', dark, 0.4));
        ellipse(ctx, x + r * 0.2, y - r * 0.15, r * 0.4, r * 0.3, dusk('#D9B79C', dark, 0.4));
        break;
      case 'bamboo':
        if (i % 3 === 0) {
          ctx.fillStyle = dusk('#8DA84E', dark, 0.4);
          ctx.fillRect(x - r * 0.4, y - r * 6, r * 0.8, r * 6);
          ctx.fillStyle = dusk('#6E8A3A', dark, 0.4);
          for (let k = 1; k < 3; k += 1) ctx.fillRect(x - r * 0.5, y - r * 2 * k, r, r * 0.35);
        } else ellipse(ctx, x, y, r * 1.3, r * 0.9, dusk('#9A9488', dark, 0.4));
        break;
    }
  }
  // grass tufts on earth (not on sand)
  if (g.props !== 'shells') {
    for (let i = 0; i < 18; i += 1) {
      const x = ((i * 89) % 100) / 100 * L.w;
      const y = L.back.h + ((i * 41) % 100) / 100 * (L.h - L.back.h);
      const [cx] = L.orient === 'up' ? [(x - L.ox) / L.scale] : [(y - L.oy) / L.scale];
      if (Math.abs(cx) < 1.4) continue;
      ctx.fillStyle = dusk(shadeOf(g.ground, -0.18), dark, 0.4);
      ctx.beginPath();
      ctx.moveTo(x - 5, y);
      ctx.lineTo(x - 1, y - 9);
      ctx.lineTo(x + 1, y);
      ctx.lineTo(x + 3, y - 7);
      ctx.lineTo(x + 6, y);
      ctx.closePath();
      ctx.fill();
    }
  }
}

/** The earth patch under the court and home (a rounded slab, a little larger than the lines). */
function drawEarth(ctx: Ctx, L: CourtLayout, earth: string): void {
  const pts: [number, number][] = [];
  const pad = 0.22;
  // around: bottom-left → up the left side → over the head → down the right side
  pts.push(toScreen(L, -1 - pad, -1.1), toScreen(L, -1 - pad, 6));
  for (let i = 0; i <= 16; i += 1) {
    const a = Math.PI - (i / 16) * Math.PI;
    pts.push(toScreen(L, HEAD.x + Math.cos(a) * (HEAD.r + pad), HEAD.y + Math.sin(a) * (HEAD.r + pad)));
  }
  pts.push(toScreen(L, 1 + pad, 6), toScreen(L, 1 + pad, -1.1));
  ctx.fillStyle = earth;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

/** Everything that does not move. */
export function drawCourt(ctx: Ctx, L: CourtLayout, province: string, dark: boolean): void {
  const look = provinceLook(province);
  const g = groundLook(province);
  ctx.save();
  drawLandscape(ctx, look, L.back, dark);
  const hs = Math.max(0.22, Math.min(1.1, L.back.h / 150));
  // the rumah adat beside the band's edge, never behind the court's head (the player stands there)
  const [headX] = toScreen(L, 0, 6.5);
  const hx = L.orient === 'up' ? (headX > L.w * 0.5 ? Math.max(70 * hs, headX - 2.4 * L.scale) : L.w * 0.18) : L.w * 0.08 + 60 * hs;
  if (L.back.h > 30) drawHouse(ctx, look, hx, L.back.y + L.back.h, hs, dark);
  box(ctx, { x: 0, y: L.back.y + L.back.h, w: L.w, h: L.h - L.back.h }, dusk(g.ground, dark, 0.4));
  drawProps(ctx, L, province, dark);
  drawEarth(ctx, L, dusk(g.earth, dark, 0.4));

  const ink = lineLook(province, dark).ink;
  const lw = Math.max(2, L.scale * 0.055);
  let seed = 1;
  for (const [x0, y0, x1, y1] of courtSegments(L)) chalkLine(ctx, x0, y0, x1, y1, lw, ink, (seed += 3));
  // the head: a half circle on top of row 6
  const arc: [number, number][] = [];
  for (let i = 0; i <= 18; i += 1) {
    const a = (i / 18) * Math.PI;
    arc.push(toScreen(L, HEAD.x + Math.cos(a) * HEAD.r, HEAD.y + Math.sin(a) * HEAD.r));
  }
  chalkPolyline(ctx, arc, lw, ink, 90);
  // the box numbers, in the same chalk, near each box's lower left corner
  const fs = Math.max(10, Math.min(22, L.scale * 0.3));
  ctx.font = `700 ${fs}px Poppins, system-ui, sans-serif`;
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let b = 1; b <= 9; b += 1) {
    const r = boxRect(b);
    const [x, y] = b === 9 ? toScreen(L, 0, 6.72) : toScreen(L, r.x0 + 0.2, r.y0 + 0.22);
    ctx.fillText(String(b), x, y);
  }
  ctx.restore();
}
