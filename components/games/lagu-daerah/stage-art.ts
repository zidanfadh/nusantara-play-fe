/**
 * The static layer of Lagu Daerah (Phase 42), redrawn on resize, theme and song: the province's backdrop (the shared
 * sky, landscape and rumah adat, Phase 40), a pendopo (an open hall on a raised floor with four posts under a stepped
 * roof) as the stage, the gong stand, the lane highway and the instruments drawn in code under each lane (gambang,
 * bonang, saron, siter; the kendang in Mode dengar). Flat solid fills, no outlines, no image files.
 */
import { box, drawHouse, drawLandscape, dusk, ellipse, poly, provinceLook, shadeOf, type Ctx } from '@/components/games/shared/province-backdrop';
import type { StageLayout, Rect } from '@/lib/games/lagu-daerah/layout';
import type { InstrumentId } from '@/lib/games/lagu-daerah/sound';

/** Note and lane colours per instrument (the position and the instrument art carry the lane too, never colour alone). */
export const INSTRUMENT_COLOURS: Readonly<Record<InstrumentId, { note: string; dark: string; flash: string }>> = {
  gambang: { note: '#D59A5C', dark: '#7A4A26', flash: 'rgba(240,190,120,0.45)' },
  bonang: { note: '#E2B048', dark: '#7A5A1E', flash: 'rgba(250,210,110,0.45)' },
  saron: { note: '#F1D77A', dark: '#8A6E1E', flash: 'rgba(255,236,150,0.45)' },
  siter: { note: '#E39A86', dark: '#7A3A2A', flash: 'rgba(250,170,150,0.45)' },
  kendang: { note: '#D88A5E', dark: '#6A3A1E', flash: 'rgba(240,170,120,0.45)' },
};

/** Where the pendopo's floor is and how big (shared with the live layer: the player stands on it). */
export function pendopoFrame(L: StageLayout): { cx: number; floorY: number; width: number; roofY: number } {
  const s = L.stage;
  if (L.orient === 'wide') {
    // the pendopo stands to the left of the highway on wide screens
    const left = Math.max(s.x + 20, L.highway.x - Math.min(360, L.highway.x - 30));
    const width = Math.max(160, L.highway.x - left - 24);
    const floorY = s.y + s.h * 0.62;
    return { cx: left + width / 2, floorY, width, roofY: floorY - Math.min(width * 0.75, s.h * 0.42) };
  }
  const width = Math.min(s.w * 0.62, 420);
  const floorY = s.y + s.h * (L.orient === 'landscape' ? 0.62 : 0.8);
  return { cx: s.x + s.w / 2, floorY, width, roofY: floorY - Math.min(width * 0.62, s.h * (L.orient === 'landscape' ? 0.42 : 0.62)) };
}

/** The gong's centre and radius (the live layer swings it). */
export function gongFrame(L: StageLayout): { x: number; y: number; r: number } {
  const p = pendopoFrame(L);
  const r = Math.max(9, p.width * 0.07);
  return { x: p.cx - p.width / 2 + r * 1.4, y: p.floorY - r * 2.1, r };
}

export function drawStage(ctx: Ctx, L: StageLayout, province: string, dark: boolean, instruments: readonly InstrumentId[]): void {
  const look = provinceLook(province);
  const s = L.stage;
  ctx.save();
  ctx.beginPath();
  ctx.rect(s.x, s.y, s.w, s.h);
  ctx.clip();
  drawLandscape(ctx, look, s, dark);
  const p = pendopoFrame(L);
  // the rumah adat behind, to one side
  drawHouse(ctx, look, p.cx + p.width * 0.62, p.floorY - p.width * 0.05, Math.max(0.5, p.width / 260), dark);
  // ground in front
  box(ctx, { x: s.x, y: p.floorY, w: s.w, h: s.y + s.h - p.floorY }, dusk('#B88A55', dark, 0.4));
  drawPendopo(ctx, p, dark);
  drawGongStand(ctx, L, dark);
  ctx.restore();
  drawHighway(ctx, L, dark, instruments);
}

function drawPendopo(ctx: Ctx, p: { cx: number; floorY: number; width: number; roofY: number }, dark: boolean): void {
  const wood = dusk('#6E3F22', dark, 0.35);
  const woodLight = dusk('#8A5230', dark, 0.35);
  const stone = dusk('#C9B38C', dark, 0.4);
  const roof = dusk('#4E3424', dark, 0.3);
  const roofTop = dusk('#3A2618', dark, 0.3);
  const w = p.width;
  const h = p.floorY - p.roofY;
  // raised floor (stone base + timber edge)
  box(ctx, { x: p.cx - w / 2, y: p.floorY - h * 0.06, w, h: h * 0.08 }, stone);
  box(ctx, { x: p.cx - w / 2, y: p.floorY - h * 0.075, w, h: h * 0.02 }, shadeOf(stone, 0.2));
  // steps
  box(ctx, { x: p.cx - w * 0.12, y: p.floorY + h * 0.02, w: w * 0.24, h: h * 0.04 }, shadeOf(stone, -0.12));
  // four posts (soko)
  const postTop = p.roofY + h * 0.42;
  for (const fx of [-0.42, -0.16, 0.16, 0.42]) box(ctx, { x: p.cx + fx * w - w * 0.018, y: postTop, w: w * 0.036, h: p.floorY - h * 0.06 - postTop }, fx === -0.42 || fx === 0.42 ? wood : woodLight);
  // the stepped roof (a joglo-like silhouette): lower wide skirt, then the steep top
  poly(ctx, [[p.cx - w * 0.6, postTop + h * 0.02], [p.cx + w * 0.6, postTop + h * 0.02], [p.cx + w * 0.36, p.roofY + h * 0.22], [p.cx - w * 0.36, p.roofY + h * 0.22]], roof);
  poly(ctx, [[p.cx - w * 0.36, p.roofY + h * 0.24], [p.cx + w * 0.36, p.roofY + h * 0.24], [p.cx + w * 0.16, p.roofY], [p.cx - w * 0.16, p.roofY]], roofTop);
  box(ctx, { x: p.cx - w * 0.2, y: p.roofY - h * 0.015, w: w * 0.4, h: h * 0.03 }, shadeOf(roofTop, -0.2));
  // the beam under the roof
  box(ctx, { x: p.cx - w * 0.46, y: postTop - h * 0.01, w: w * 0.92, h: h * 0.03 }, wood);
}

function drawGongStand(ctx: Ctx, L: StageLayout, dark: boolean): void {
  const g = gongFrame(L);
  const wood = dusk('#5A3420', dark, 0.3);
  const top = g.y - g.r * 1.45;
  box(ctx, { x: g.x - g.r * 1.35, y: top, w: g.r * 0.18, h: g.r * 3.2 }, wood);
  box(ctx, { x: g.x + g.r * 1.17, y: top, w: g.r * 0.18, h: g.r * 3.2 }, wood);
  box(ctx, { x: g.x - g.r * 1.5, y: top - g.r * 0.1, w: g.r * 3, h: g.r * 0.22 }, wood);
}

/** The highway: a dark panel, lane guides, the hit line and each lane's instrument in the pad zone. */
function drawHighway(ctx: Ctx, L: StageLayout, dark: boolean, instruments: readonly InstrumentId[]): void {
  const hw = L.highway;
  ctx.save();
  ctx.fillStyle = dark ? 'rgba(14,9,5,0.82)' : 'rgba(42,26,14,0.78)';
  roundRect(ctx, hw.x, hw.y, hw.w, hw.h, 14);
  ctx.fill();
  // lane guides
  for (let i = 1; i < L.lanes; i += 1) box(ctx, { x: Math.round(L.laneX[i]) - 1, y: hw.y + 8, w: 2, h: L.hitY - hw.y - 8 }, 'rgba(254,243,226,0.12)');
  // the hit line: a cream band with an amber core (shape + colour)
  box(ctx, { x: hw.x + 6, y: L.hitY - 3, w: hw.w - 12, h: 6 }, '#FEF3E2');
  box(ctx, { x: hw.x + 6, y: L.hitY - 1, w: hw.w - 12, h: 2 }, '#D4621A');
  // the instruments
  for (let i = 0; i < L.lanes; i += 1) {
    const r: Rect = { x: L.laneX[i] + 4, y: L.hitY + 6, w: L.laneW - 8, h: L.padH - 10 };
    drawInstrument(ctx, instruments[i] ?? 'saron', r, dark);
  }
  ctx.restore();
}

export function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** One instrument in a pad rectangle (the upper ~70 %; the DOM label sits at the bottom). */
export function drawInstrument(ctx: Ctx, inst: InstrumentId, r: Rect, dark: boolean): void {
  const c = INSTRUMENT_COLOURS[inst];
  const art = { x: r.x + r.w * 0.06, y: r.y + 2, w: r.w * 0.88, h: Math.max(14, r.h * 0.58) };
  const frame = dark ? shadeOf(c.dark, 0.08) : c.dark;
  switch (inst) {
    case 'gambang': {
      // a boat-shaped wooden frame with wooden bars getting shorter to the right
      poly(ctx, [[art.x, art.y + art.h * 0.35], [art.x + art.w, art.y + art.h * 0.45], [art.x + art.w * 0.92, art.y + art.h], [art.x + art.w * 0.08, art.y + art.h]], frame);
      const n = 6;
      for (let k = 0; k < n; k += 1) {
        const bw = (art.w * 0.84) / n;
        const bx = art.x + art.w * 0.08 + k * bw;
        const bh = art.h * (0.62 - k * 0.04);
        box(ctx, { x: bx + 1, y: art.y + art.h * 0.18, w: bw - 2, h: bh }, k % 2 ? '#E8C28A' : '#D9AE72');
      }
      break;
    }
    case 'bonang': {
      box(ctx, { x: art.x, y: art.y + art.h * 0.55, w: art.w, h: art.h * 0.4 }, frame);
      const n = 3;
      for (let k = 0; k < n; k += 1) {
        const cx = art.x + art.w * (0.2 + 0.3 * k);
        const rr = Math.min(art.w * 0.13, art.h * 0.36);
        ellipse(ctx, cx, art.y + art.h * 0.52, rr, rr * 0.62, '#C9952E');
        ellipse(ctx, cx, art.y + art.h * 0.44, rr * 0.38, rr * 0.3, '#F0CC6A');
      }
      break;
    }
    case 'saron': {
      box(ctx, { x: art.x, y: art.y + art.h * 0.5, w: art.w, h: art.h * 0.5 }, frame);
      const n = 6;
      for (let k = 0; k < n; k += 1) {
        const bw = (art.w * 0.9) / n;
        box(ctx, { x: art.x + art.w * 0.05 + k * bw + 1, y: art.y + art.h * 0.22, w: bw - 2, h: art.h * 0.42 }, k % 2 ? '#E8C55A' : '#D8B048');
      }
      break;
    }
    case 'siter': {
      poly(ctx, [[art.x + art.w * 0.1, art.y + art.h * 0.15], [art.x + art.w * 0.9, art.y + art.h * 0.3], [art.x + art.w, art.y + art.h], [art.x, art.y + art.h]], frame);
      for (let k = 0; k < 6; k += 1) box(ctx, { x: art.x + art.w * 0.08, y: art.y + art.h * (0.35 + k * 0.1), w: art.w * 0.84, h: 1 }, '#F4E2C0');
      break;
    }
    case 'kendang': {
      const cy = art.y + art.h * 0.55;
      const rx = art.w * 0.42;
      const ry = art.h * 0.42;
      ellipse(ctx, art.x + art.w / 2, cy, rx, ry, frame);
      ellipse(ctx, art.x + art.w / 2 - rx * 0.92, cy, rx * 0.16, ry * 0.92, '#E9D3A8');
      ellipse(ctx, art.x + art.w / 2 + rx * 0.92, cy, rx * 0.12, ry * 0.75, '#E9D3A8');
      for (let k = -2; k <= 2; k += 1) box(ctx, { x: art.x + art.w / 2 + k * rx * 0.3, y: cy - ry * 0.8, w: 1.5, h: ry * 1.6 }, 'rgba(254,243,226,0.5)');
      break;
    }
  }
}
