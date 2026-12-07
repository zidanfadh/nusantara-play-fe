/**
 * The court of Galasin (Phase 40), drawn in code on the STATIC canvas layer (redrawn on resize, theme, province and at
 * each new lap, when a line may become a wide pair line): the province's backdrop band (sky, landscape and rumah adat
 * silhouette from components/games/shared/province-backdrop.ts), the ground around the court in the province's
 * colours with a few props, and the court itself, drawn in chalk on packed earth: the outer frame, the middle line,
 * the guard lines (a wide pair line is drawn double), "AWAL" at the home line and "UJUNG" at the far end. Flat fills,
 * no outlines; a generic look for any other province. Light theme = day, dark theme = dusk.
 */
import { ZONE_DEPTH } from '@/lib/games/galasin/rules';
import { lineScreenY, type CourtLayout } from '@/lib/games/galasin/layout';
import type { LineState } from '@/lib/games/galasin/types';
import { box, drawHouse, drawLandscape, dusk, ellipse, provinceLook, shadeOf, type Ctx } from '../shared/province-backdrop';

export interface GroundLook {
  /** Grass or sand around the court. */
  ground: string;
  /** The court's packed earth. */
  earth: string;
  /** Props around the court. */
  props: 'stones' | 'shells' | 'bamboo';
}

export const GROUND_LOOKS: Readonly<Record<string, GroundLook>> = {
  aceh: { ground: '#8FAE62', earth: '#C9A875', props: 'stones' },
  'sumatera-selatan': { ground: '#7FAE6A', earth: '#BE9466', props: 'stones' },
  'kepulauan-riau': { ground: '#E3D4A8', earth: '#D8BD8A', props: 'shells' },
  'jawa-tengah': { ground: '#86A85A', earth: '#B98D5C', props: 'bamboo' },
  'sulawesi-selatan': { ground: '#E6CE9A', earth: '#D2AE78', props: 'shells' },
};

export const FALLBACK_GROUND: GroundLook = { ground: '#8FAE70', earth: '#C4A070', props: 'stones' };

export function groundLook(province: string | null | undefined): GroundLook {
  return (province && GROUND_LOOKS[province]) || FALLBACK_GROUND;
}

/** A deterministic wobble (the chalk line is drawn by hand). */
function wobble(i: number): number {
  return Math.sin(i * 12.9898) * 0.5 + Math.sin(i * 4.1414) * 0.5;
}

function chalkLine(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, width: number, color: string, seed: number): void {
  const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 18));
  const nx = -(y1 - y0);
  const ny = x1 - x0;
  const len = Math.hypot(nx, ny) || 1;
  ctx.fillStyle = color;
  ctx.beginPath();
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i += 1) {
    const t = i / n;
    const off = wobble(seed * 31 + i) * width * 0.35;
    pts.push([x0 + (x1 - x0) * t + (nx / len) * off, y0 + (y1 - y0) * t + (ny / len) * off]);
  }
  for (let i = 0; i < pts.length; i += 1) {
    const [x, y] = pts[i];
    const w = (width / 2) * (0.85 + 0.15 * wobble(seed + i * 7));
    if (i === 0) ctx.moveTo(x + (nx / len) * w, y + (ny / len) * w);
    else ctx.lineTo(x + (nx / len) * w, y + (ny / len) * w);
  }
  for (let i = pts.length - 1; i >= 0; i -= 1) {
    const [x, y] = pts[i];
    const w = (width / 2) * (0.85 + 0.15 * wobble(seed + i * 5 + 3));
    ctx.lineTo(x - (nx / len) * w, y - (ny / len) * w);
  }
  ctx.closePath();
  ctx.fill();
}

function drawProps(ctx: Ctx, look: GroundLook, L: CourtLayout, dark: boolean): void {
  const c = L.court;
  const s = L.scale;
  const spots: [number, number][] = [];
  // a few spots left and right of the court, deterministic
  for (let i = 0; i < 10; i += 1) {
    const side = i % 2 ? 1 : -1;
    const gap = (0.08 + ((i * 37) % 23) / 100) * s;
    const x = side < 0 ? c.x - gap : c.x + c.w + gap;
    const y = c.y + ((i * 53) % 97) / 100 * c.h;
    if (x > 6 && x < L.w - 6) spots.push([x, y]);
  }
  spots.forEach(([x, y], i) => {
    const r = Math.max(3, s * 0.018);
    switch (look.props) {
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
  });
  // tufts of grass on the ground (not on sand)
  if (look.props !== 'shells') {
    for (let i = 0; i < 16; i += 1) {
      const x = ((i * 89) % 100) / 100 * L.w;
      const y = L.back.h + ((i * 41) % 100) / 100 * (L.h - L.back.h);
      if (x > c.x - 6 && x < c.x + c.w + 6) continue;
      ctx.fillStyle = dusk(shadeOf(look.ground, -0.18), dark, 0.4);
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

/** A flat tree (trunk and three round crowns) or a bush, standing at its ground point. */
function tree(ctx: Ctx, x: number, y: number, size: number, leaf: string, trunk: string, bush: boolean): void {
  if (!bush) box(ctx, { x: x - size * 0.06, y: y - size * 0.55, w: size * 0.12, h: size * 0.55 }, trunk);
  const cy = bush ? y - size * 0.18 : y - size * 0.75;
  const r = bush ? size * 0.22 : size * 0.3;
  ellipse(ctx, x - r * 0.7, cy + r * 0.2, r, r * 0.9, leaf);
  ellipse(ctx, x + r * 0.7, cy + r * 0.2, r, r * 0.9, leaf);
  ellipse(ctx, x, cy - r * 0.35, r * 1.1, r, shadeOf(leaf, 0.08));
}

/** Trees, bushes and a second house in the space beside the court (wide screens), deterministic. */
function drawSides(ctx: Ctx, L: CourtLayout, province: string, dark: boolean): void {
  const c = L.court;
  const left = c.x - 20;
  const right = L.w - (c.x + c.w) - 20;
  if (left < 70 && right < 70) return;
  const look = provinceLook(province);
  const sandy = groundLook(province).props === 'shells';
  const leaf = dusk(sandy ? '#5E9A5A' : '#4F8A46', dark, 0.45);
  const trunk = dusk('#6E4A2A', dark, 0.45);
  const size = Math.max(40, Math.min(120, L.scale * 0.3));
  const top = L.back.y + L.back.h;
  const rows = Math.max(2, Math.floor((L.h - top) / (size * 1.1)));
  for (const side of [-1, 1] as const) {
    const room = side < 0 ? left : right;
    if (room < 70) continue;
    for (let r = 0; r < rows; r += 1) {
      const k = r * 2 + (side > 0 ? 1 : 0);
      const fx = 0.25 + ((k * 37) % 50) / 100;
      const x = side < 0 ? left * fx : c.x + c.w + 20 + room * fx;
      const y = top + size * 0.95 + r * size * 1.1 + ((k * 13) % 20);
      if (y > L.h - 4) continue;
      // palms are hinted by the sandy provinces' lighter leaves; every third one a bush
      tree(ctx, x, y, size, leaf, trunk, k % 3 === 2);
    }
  }
  // a second, smaller house beside the court on the right
  if (right > 160) drawHouse(ctx, look, c.x + c.w + right * 0.55, top + size * 0.4, Math.max(0.3, Math.min(1, size / 110)), dark);
}

/** Everything that does not move. */
export function drawCourt(ctx: Ctx, L: CourtLayout, province: string, lines: readonly LineState[], dark: boolean): void {
  const look = provinceLook(province);
  const g = groundLook(province);
  ctx.save();
  // the backdrop band, then the ground
  drawLandscape(ctx, look, L.back, dark);
  const hs = Math.max(0.25, Math.min(1.2, L.back.h / 150));
  // the rumah adat stands beside the court's far end (never behind the court's middle, where the far zone's figures stand)
  const hx = L.portrait ? L.w * 0.18 : Math.max(L.court.x - 90 * hs, 80 * hs);
  drawHouse(ctx, look, hx, L.back.y + L.back.h, hs, dark);
  box(ctx, { x: 0, y: L.back.y + L.back.h, w: L.w, h: L.h - L.back.h }, dusk(g.ground, dark, 0.4));
  drawProps(ctx, g, L, dark);
  drawSides(ctx, L, province, dark);

  const c = L.court;
  // the court's packed earth, a little larger than the chalk frame
  const pad = Math.max(4, L.scale * 0.03);
  box(ctx, { x: c.x - pad, y: c.y - pad, w: c.w + pad * 2, h: c.h + pad * 2 }, dusk(g.earth, dark, 0.4));
  const chalk = dark ? 'rgba(236,232,220,0.78)' : 'rgba(255,253,246,0.92)';
  const lw = Math.max(2, L.scale * 0.012);
  // frame and the middle line
  chalkLine(ctx, c.x, c.y, c.x + c.w, c.y, lw, chalk, 1);
  chalkLine(ctx, c.x, c.y + c.h, c.x + c.w, c.y + c.h, lw * 1.4, chalk, 2);
  chalkLine(ctx, c.x, c.y, c.x, c.y + c.h, lw, chalk, 3);
  chalkLine(ctx, c.x + c.w, c.y, c.x + c.w, c.y + c.h, lw, chalk, 4);
  chalkLine(ctx, c.x + c.w / 2, c.y, c.x + c.w / 2, c.y + c.h, lw * 0.8, chalk, 5);
  // the guard lines
  for (const line of lines) {
    const y = lineScreenY(L, line.index);
    if (line.pattern === 'pair') {
      const gap = Math.max(3, L.scale * ZONE_DEPTH * 0.06);
      chalkLine(ctx, c.x, y - gap, c.x + c.w, y - gap, lw, chalk, 10 + line.index);
      chalkLine(ctx, c.x, y + gap, c.x + c.w, y + gap, lw, chalk, 20 + line.index);
    } else {
      chalkLine(ctx, c.x, y, c.x + c.w, y, lw * 1.15, chalk, 10 + line.index);
    }
  }
  // AWAL / UJUNG in chalk letters
  const fs = Math.max(10, Math.min(16, L.scale * 0.045));
  ctx.font = `700 ${fs}px Poppins, system-ui, sans-serif`;
  ctx.fillStyle = chalk;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText('AWAL', c.x + lw * 2 + 2, c.y + c.h - lw * 2);
  ctx.textBaseline = 'top';
  ctx.fillText('UJUNG', c.x + lw * 2 + 2, c.y + lw * 2);
  ctx.restore();
}
