/**
 * The warung of Dapur Rasa (Phase 39), drawn in code on the STATIC canvas layer (redrawn only on resize, theme or
 * province change): the sky and a landscape cue of the province, its rumah adat silhouette (the Phase 35 styles, as on
 * the villages' 2d tier), the striped awning with the warung's name, the back wall, glass display cases, the counter,
 * the tray shelf with every tray's food and label, and the cooking appliances. Flat solid fills, no outlines. A generic
 * fallback look exists for any other province. Light theme = day, dark theme = dusk.
 */
import { METHOD_TEXTS } from '@/lib/games/dapur-rasa/texts';
import { stationKey, type SceneLayout, type Rect } from '@/lib/games/dapur-rasa/layout';
import type { CookMethod, MenuDef } from '@/lib/games/dapur-rasa/types';
import { FALLBACK_PROVINCE_LOOK, PROVINCE_LOOKS, box, drawHouse, drawLandscape, dusk, ellipse, shadeOf, type ProvinceLook } from '../shared/province-backdrop';
import { drawFood, trayArt, type Ctx } from './food-art';

export type { HouseStyle, Landscape } from '../shared/province-backdrop';

/** The province's backdrop (components/games/shared/province-backdrop.ts, Phase 40) plus the warung's own colours. */
export interface WarungLook extends ProvinceLook {
  awning: readonly [string, string];
  wall: string;
  wood: string;
  woodDark: string;
}

export const WARUNG_LOOKS: Readonly<Record<string, WarungLook>> = {
  aceh: { ...PROVINCE_LOOKS.aceh, awning: ['#2E7D4F', '#F3E6C8'], wall: '#E9D9BC', wood: '#9A6234', woodDark: '#6E4220' },
  'sumatera-selatan': { ...PROVINCE_LOOKS['sumatera-selatan'], awning: ['#A6302A', '#F2D27A'], wall: '#EEDCBF', wood: '#8E5A30', woodDark: '#653D1D' },
  'kepulauan-riau': { ...PROVINCE_LOOKS['kepulauan-riau'], awning: ['#2F6FA3', '#F2EEE4'], wall: '#EFE6D3', wood: '#9C6A3C', woodDark: '#6E4824' },
  'jawa-tengah': { ...PROVINCE_LOOKS['jawa-tengah'], awning: ['#7A4A26', '#E8D3A8'], wall: '#EAD8B8', wood: '#8A5A2E', woodDark: '#5E3C1C' },
  'sulawesi-selatan': { ...PROVINCE_LOOKS['sulawesi-selatan'], awning: ['#C7652A', '#F2E2C4'], wall: '#EEDDC0', wood: '#946238', woodDark: '#674020' },
};

/** Any other province (and an unknown slug): a plain warung on green hills. */
export const FALLBACK_LOOK: WarungLook = { ...FALLBACK_PROVINCE_LOOK, awning: ['#B4500F', '#FEF3E2'], wall: '#EEDDC0', wood: '#8E5A30', woodDark: '#653D1D' };

export function warungLook(province: string | null | undefined): WarungLook {
  return (province && WARUNG_LOOKS[province]) || FALLBACK_LOOK;
}

// ---- the warung ---------------------------------------------------------------------------------------------------------

function drawAwning(ctx: Ctx, look: WarungLook, r: Rect, name: string, dark: boolean): void {
  const stripes = Math.max(6, Math.round(r.w / 34));
  const sw = r.w / stripes;
  for (let i = 0; i < stripes; i += 1) {
    box(ctx, { x: r.x + i * sw, y: r.y, w: Math.ceil(sw), h: r.h }, dusk(look.awning[i % 2], dark, 0.3));
    // scalloped valance: one half-ellipse per stripe
    ctx.fillStyle = dusk(look.awning[i % 2], dark, 0.3);
    ctx.beginPath();
    ctx.ellipse(r.x + i * sw + sw / 2, r.y + r.h, sw / 2, Math.min(10, r.h * 0.3), 0, 0, Math.PI);
    ctx.fill();
  }
  // name board
  const fs = Math.max(11, Math.min(18, r.h * 0.42));
  ctx.font = `700 ${fs}px Poppins, system-ui, sans-serif`;
  const tw = Math.min(r.w * 0.6, (ctx.measureText?.(name).width ?? name.length * fs * 0.55) + fs * 1.4);
  const bx = r.x + r.w / 2 - tw / 2;
  const bh = Math.min(r.h - 4, fs * 1.55);
  box(ctx, { x: bx, y: r.y + (r.h - bh) / 2, w: tw, h: bh }, '#2A1A0E');
  ctx.fillStyle = '#FEF3E2';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, r.x + r.w / 2, r.y + r.h / 2 + 1, tw - fs * 0.6);
}

function drawGlassCase(ctx: Ctx, x: number, y: number, w: number, h: number, look: WarungLook, dark: boolean): void {
  box(ctx, { x, y, w, h }, dusk(look.woodDark, dark, 0.25));
  box(ctx, { x: x + 3, y: y + 3, w: w - 6, h: h - 8 }, dark ? 'rgba(200,225,235,0.28)' : 'rgba(215,236,244,0.75)');
  // gorengan on two shelves
  const rows = 2;
  for (let r = 0; r < rows; r += 1) {
    const sy = y + 3 + ((h - 8) * (r + 1)) / (rows + 0.6);
    box(ctx, { x: x + 3, y: sy, w: w - 6, h: 2 }, 'rgba(255,255,255,0.6)');
    for (let i = 0; i < Math.max(1, Math.floor((w - 10) / 12)); i += 1) ellipse(ctx, x + 9 + i * 12, sy - 4, 5, 3.4, r ? '#C98A3A' : '#D9A441');
  }
  box(ctx, { x: x + 5, y: y + 5, w: 3, h: h - 14 }, 'rgba(255,255,255,0.5)');
}

const APPLIANCE: Readonly<Record<CookMethod, { body: string; top: string }>> = {
  goreng: { body: '#3A3A3E', top: '#55555C' },
  rebus: { body: '#8C9096', top: '#B6BAC0' },
  bakar: { body: '#3A2A22', top: '#6B4A3A' },
  kukus: { body: '#C9A46A', top: '#E2C590' },
};

/** A stove with its pan, pot, grill or steamer (static; the food and the ring are drawn on the live layer). */
export function drawAppliance(ctx: Ctx, method: CookMethod, r: Rect, dark: boolean): void {
  const a = APPLIANCE[method];
  const cx = r.x + r.w / 2;
  const base = r.y + r.h * 0.94;
  // stove block
  box(ctx, { x: r.x + r.w * 0.12, y: r.y + r.h * 0.62, w: r.w * 0.76, h: r.h * 0.32 }, dusk('#6B6B70', dark, 0.25));
  box(ctx, { x: r.x + r.w * 0.12, y: r.y + r.h * 0.62, w: r.w * 0.76, h: r.h * 0.05 }, dusk('#88888E', dark, 0.25));
  ellipse(ctx, cx, base - r.h * 0.12, r.w * 0.08, r.h * 0.04, '#E8642A');
  switch (method) {
    case 'goreng':
      ellipse(ctx, cx, r.y + r.h * 0.6, r.w * 0.42, r.h * 0.13, a.body);
      ellipse(ctx, cx, r.y + r.h * 0.56, r.w * 0.38, r.h * 0.1, a.top);
      box(ctx, { x: cx + r.w * 0.36, y: r.y + r.h * 0.53, w: r.w * 0.14, h: r.h * 0.04 }, a.body);
      break;
    case 'rebus':
      box(ctx, { x: cx - r.w * 0.34, y: r.y + r.h * 0.4, w: r.w * 0.68, h: r.h * 0.24 }, a.body);
      ellipse(ctx, cx, r.y + r.h * 0.4, r.w * 0.34, r.h * 0.08, a.top);
      ellipse(ctx, cx, r.y + r.h * 0.4, r.w * 0.29, r.h * 0.06, dark ? '#6E8EA0' : '#9CC3D6');
      break;
    case 'bakar':
      box(ctx, { x: cx - r.w * 0.4, y: r.y + r.h * 0.5, w: r.w * 0.8, h: r.h * 0.12 }, a.body);
      for (let i = 0; i < 6; i += 1) box(ctx, { x: cx - r.w * 0.38 + i * r.w * 0.15, y: r.y + r.h * 0.46, w: r.w * 0.04, h: r.h * 0.05 }, a.top);
      ellipse(ctx, cx - r.w * 0.2, r.y + r.h * 0.56, r.w * 0.06, r.h * 0.02, '#E8642A');
      ellipse(ctx, cx + r.w * 0.18, r.y + r.h * 0.56, r.w * 0.06, r.h * 0.02, '#F2A23A');
      break;
    case 'kukus':
      box(ctx, { x: cx - r.w * 0.32, y: r.y + r.h * 0.34, w: r.w * 0.64, h: r.h * 0.28 }, a.body);
      for (let i = 0; i < 3; i += 1) box(ctx, { x: cx - r.w * 0.32, y: r.y + r.h * (0.38 + i * 0.08), w: r.w * 0.64, h: r.h * 0.015 }, shadeOf(a.body, -0.25));
      ellipse(ctx, cx, r.y + r.h * 0.34, r.w * 0.32, r.h * 0.07, a.top);
      break;
  }
}

/** A flame mark (cooking trays): a shape, so the cue is not colour alone. */
export function drawFlame(ctx: Ctx, x: number, y: number, s: number): void {
  ctx.fillStyle = '#E8642A';
  ctx.beginPath();
  ctx.moveTo(x, y - s * 0.55);
  ctx.quadraticCurveTo(x + s * 0.45, y - s * 0.05, x + s * 0.28, y + s * 0.3);
  ctx.quadraticCurveTo(x, y + s * 0.5, x - s * 0.28, y + s * 0.3);
  ctx.quadraticCurveTo(x - s * 0.45, y - s * 0.05, x, y - s * 0.55);
  ctx.fill();
  ellipse(ctx, x, y + s * 0.18, s * 0.13, s * 0.16, '#F7C948');
}

function drawTray(ctx: Ctx, menu: MenuDef, i: number, r: Rect, look: WarungLook, dark: boolean): void {
  const tray = menu.trays[i];
  box(ctx, { x: r.x, y: r.y + 3, w: r.w, h: r.h - 3 }, dusk(look.woodDark, dark, 0.2));
  box(ctx, { x: r.x, y: r.y, w: r.w, h: r.h - 4 }, dark ? '#4A3524' : '#FBF3E4');
  const labelH = Math.max(14, Math.min(20, r.h * 0.26));
  const art = trayArt(menu, i);
  const size = Math.min(r.w * 0.8, r.h - labelH - 8);
  if (art) drawFood(ctx, art, r.x + r.w / 2, r.y + (r.h - labelH) / 2 + 1, size);
  // key number and the cooking mark
  const ks = Math.max(14, Math.min(18, r.h * 0.22));
  box(ctx, { x: r.x + 3, y: r.y + 3, w: ks, h: ks }, '#2A1A0E');
  ctx.fillStyle = '#FEF3E2';
  ctx.font = `700 ${Math.round(ks * 0.7)}px Poppins, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(i + 1), r.x + 3 + ks / 2, r.y + 3 + ks / 2 + 1);
  if (tray.cook) drawFlame(ctx, r.x + r.w - ks / 2 - 4, r.y + ks / 2 + 4, ks);
  // label
  ctx.fillStyle = dark ? '#FEF3E2' : '#2A1A0E';
  const fs = Math.max(10, Math.min(13, labelH * 0.68));
  ctx.font = `600 ${fs}px Poppins, system-ui, sans-serif`;
  ctx.fillText(tray.label, r.x + r.w / 2, r.y + r.h - labelH / 2 - 3, r.w - 6);
}

/** Everything that never moves: backdrop, awning, wall, counter, shelf, trays, appliances, the bin. */
export function drawWarung(ctx: Ctx, menu: MenuDef | null, L: SceneLayout, dark: boolean, province?: string, stations?: readonly CookMethod[]): void {
  const look = warungLook(province ?? menu?.province);
  ctx.save();
  // backdrop through the warung's open front (a frame of posts around it)
  drawLandscape(ctx, look, L.back, dark);
  const groundY = L.back.y + L.back.h * 0.78;
  const hs = Math.max(0.35, Math.min(L.portrait ? 1.1 : 1.7, L.back.h / 210));
  drawHouse(ctx, look, L.w * (L.portrait ? 0.5 : 0.62), groundY, hs, dark);
  // posts and the back beam
  const post = Math.max(8, L.w * 0.018);
  box(ctx, { x: 0, y: L.back.y, w: post, h: L.back.h }, dusk(look.wood, dark, 0.3));
  box(ctx, { x: L.w - post, y: L.back.y, w: post, h: L.back.h }, dusk(look.wood, dark, 0.3));
  // glass display cases at the ends of the counter
  if (!L.portrait) {
    const gw = Math.min(110, L.w * 0.1);
    drawGlassCase(ctx, L.w - post - gw - 6, L.counter.y - L.counter.h * 0.45, gw, L.counter.h * 0.5, look, dark);
  } else {
    const gw = Math.min(70, L.w * 0.16);
    drawGlassCase(ctx, post + 2, L.counter.y - L.back.h * 0.22, gw, L.back.h * 0.22, look, dark);
    drawGlassCase(ctx, L.w - post - gw - 2, L.counter.y - L.back.h * 0.22, gw, L.back.h * 0.22, look, dark);
  }
  drawAwning(ctx, look, L.awning, menu?.warungName ?? 'Warung', dark);
  // counter: top board + front planks
  box(ctx, L.counter, dusk(look.wood, dark, 0.3));
  box(ctx, { x: 0, y: L.counter.y, w: L.w, h: Math.max(6, L.counter.h * 0.08) }, dusk(shadeOf(look.wood, 0.2), dark, 0.3));
  for (let x = 0; x < L.w; x += 46) box(ctx, { x, y: L.counter.y + L.counter.h * 0.08, w: 2, h: L.counter.h }, dusk(look.woodDark, dark, 0.3));
  // shelf
  box(ctx, L.shelf, dusk(look.woodDark, dark, 0.3));
  if (menu) {
    menu.trays.forEach((_, i) => L.trays[i] && drawTray(ctx, menu, i, L.trays[i], look, dark));
    (stations ?? menu.stations).forEach((m, j) => {
      const r = L.stations[j];
      if (!r) return;
      drawAppliance(ctx, m, r, dark);
      ctx.fillStyle = '#FEF3E2';
      const fs = Math.max(10, Math.min(13, r.h * 0.11));
      ctx.font = `700 ${fs}px Poppins, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      box(ctx, { x: r.x + 2, y: r.y + r.h - fs * 1.4, w: r.w - 4, h: fs * 1.4 }, 'rgba(42,26,14,0.82)');
      ctx.fillStyle = '#FEF3E2';
      ctx.fillText(`${stationKey(menu.trays.length, j)} · ${METHOD_TEXTS[m].verb}`, r.x + r.w / 2, r.y + r.h - fs * 0.7, r.w - 8);
    });
  }
  ctx.restore();
}
