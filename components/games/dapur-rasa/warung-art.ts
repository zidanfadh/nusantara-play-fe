/**
 * The warung of Dapur Rasa (Phase 39), drawn in code on the STATIC canvas layer (redrawn only on resize, theme or
 * province change): the sky and a landscape cue of the province, its rumah adat silhouette (the Phase 35 styles, as on
 * the villages' 2d tier), the striped awning with the warung's name, the back wall, glass display cases, the counter,
 * the tray shelf with every tray's food and label, and the cooking appliances. Flat solid fills, no outlines. A generic
 * fallback look exists for any other province. Light theme = day, dark theme = dusk.
 */
import { METHOD_TEXTS } from '@/lib/games/dapur-rasa/texts';
import type { SceneLayout, Rect } from '@/lib/games/dapur-rasa/layout';
import type { CookMethod, MenuDef } from '@/lib/games/dapur-rasa/types';
import { drawFood, shadeOf, trayArt, type Ctx } from './food-art';

export type HouseStyle = 'krong-bade' | 'rumah-limas' | 'belah-bubung' | 'joglo' | 'bugis' | 'generic';
export type Landscape = 'hills' | 'river' | 'sea-islands' | 'volcano' | 'sea-boat';

export interface WarungLook {
  sky: string;
  skyDusk: string;
  far: string;
  mid: string;
  landscape: Landscape;
  house: HouseStyle;
  houseColor: string;
  roofColor: string;
  awning: readonly [string, string];
  wall: string;
  wood: string;
  woodDark: string;
}

export const WARUNG_LOOKS: Readonly<Record<string, WarungLook>> = {
  aceh: { sky: '#BFE0EA', skyDusk: '#3A3150', far: '#8DB38A', mid: '#6E9A5E', landscape: 'hills', house: 'krong-bade', houseColor: '#7A4A2A', roofColor: '#4A2E1E', awning: ['#2E7D4F', '#F3E6C8'], wall: '#E9D9BC', wood: '#9A6234', woodDark: '#6E4220' },
  'sumatera-selatan': { sky: '#C6E3EC', skyDusk: '#3B2F4C', far: '#7FAE7A', mid: '#5F8FA8', landscape: 'river', house: 'rumah-limas', houseColor: '#8A4E2A', roofColor: '#5A2E1A', awning: ['#A6302A', '#F2D27A'], wall: '#EEDCBF', wood: '#8E5A30', woodDark: '#653D1D' },
  'kepulauan-riau': { sky: '#BFE4F2', skyDusk: '#2F3552', far: '#5FA3C2', mid: '#7FB38A', landscape: 'sea-islands', house: 'belah-bubung', houseColor: '#E8DCC2', roofColor: '#2F6FA3', awning: ['#2F6FA3', '#F2EEE4'], wall: '#EFE6D3', wood: '#9C6A3C', woodDark: '#6E4824' },
  'jawa-tengah': { sky: '#CFE2E6', skyDusk: '#3D3048', far: '#8FA6A0', mid: '#7FAA5A', landscape: 'volcano', house: 'joglo', houseColor: '#7A4A26', roofColor: '#4A3020', awning: ['#7A4A26', '#E8D3A8'], wall: '#EAD8B8', wood: '#8A5A2E', woodDark: '#5E3C1C' },
  'sulawesi-selatan': { sky: '#C2E2EE', skyDusk: '#342F50', far: '#4F97B8', mid: '#E6CE9A', landscape: 'sea-boat', house: 'bugis', houseColor: '#8A5A34', roofColor: '#5A3A22', awning: ['#C7652A', '#F2E2C4'], wall: '#EEDDC0', wood: '#946238', woodDark: '#674020' },
};

/** Any other province (and an unknown slug): a plain warung on green hills. */
export const FALLBACK_LOOK: WarungLook = { sky: '#C8E2EA', skyDusk: '#383250', far: '#9AB894', mid: '#7FA46E', landscape: 'hills', house: 'generic', houseColor: '#8A5A34', roofColor: '#B4500F', awning: ['#B4500F', '#FEF3E2'], wall: '#EEDDC0', wood: '#8E5A30', woodDark: '#653D1D' };

export function warungLook(province: string | null | undefined): WarungLook {
  return (province && WARUNG_LOOKS[province]) || FALLBACK_LOOK;
}

function box(ctx: Ctx, r: Rect, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(r.x, r.y, r.w, r.h);
}

function poly(ctx: Ctx, pts: readonly (readonly [number, number])[], color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fill();
}

function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Dusk: colours pulled towards a dark violet. */
function dusk(color: string, dark: boolean, amount = 0.45): string {
  return dark ? shadeOf(color, -amount) : color;
}

// ---- landscape and house -----------------------------------------------------------------------------------------------

function drawLandscape(ctx: Ctx, look: WarungLook, r: Rect, dark: boolean): void {
  const horizon = r.y + r.h * 0.55;
  box(ctx, { x: r.x, y: r.y, w: r.w, h: r.h }, dark ? look.skyDusk : look.sky);
  if (dark) for (let i = 0; i < 14; i += 1) ellipse(ctx, r.x + ((i * 97) % 100) / 100 * r.w, r.y + ((i * 41) % 60) / 100 * r.h * 0.5 + 6, 1.2, 1.2, '#F2E8C8');
  else ellipse(ctx, r.x + r.w * 0.82, r.y + r.h * 0.18, Math.min(18, r.h * 0.08), Math.min(18, r.h * 0.08), '#FFF2C2');
  const far = dusk(look.far, dark);
  const mid = dusk(look.mid, dark);
  switch (look.landscape) {
    case 'hills':
      ellipse(ctx, r.x + r.w * 0.2, horizon + r.h * 0.12, r.w * 0.45, r.h * 0.3, far);
      ellipse(ctx, r.x + r.w * 0.8, horizon + r.h * 0.1, r.w * 0.5, r.h * 0.32, far);
      box(ctx, { x: r.x, y: horizon + r.h * 0.1, w: r.w, h: r.h }, mid);
      break;
    case 'river':
      ellipse(ctx, r.x + r.w * 0.5, horizon + r.h * 0.1, r.w * 0.7, r.h * 0.22, far);
      box(ctx, { x: r.x, y: horizon + r.h * 0.12, w: r.w, h: r.h * 0.18 }, mid);
      box(ctx, { x: r.x, y: horizon + r.h * 0.3, w: r.w, h: r.h }, dusk('#7FAE6A', dark));
      break;
    case 'sea-islands':
      box(ctx, { x: r.x, y: horizon, w: r.w, h: r.h }, far);
      ellipse(ctx, r.x + r.w * 0.25, horizon + 2, r.w * 0.14, r.h * 0.08, mid);
      ellipse(ctx, r.x + r.w * 0.7, horizon + 2, r.w * 0.1, r.h * 0.06, mid);
      box(ctx, { x: r.x, y: horizon + r.h * 0.28, w: r.w, h: r.h }, dusk('#E8D7A8', dark));
      break;
    case 'volcano':
      poly(ctx, [[r.x + r.w * 0.3, horizon + r.h * 0.15], [r.x + r.w * 0.55, r.y + r.h * 0.2], [r.x + r.w * 0.62, r.y + r.h * 0.2], [r.x + r.w * 0.9, horizon + r.h * 0.15]], far);
      for (let k = 0; k < 3; k += 1) box(ctx, { x: r.x, y: horizon + r.h * (0.12 + k * 0.08), w: r.w, h: r.h * 0.08 }, dusk(shadeOf(look.mid, k * 0.08), dark));
      box(ctx, { x: r.x, y: horizon + r.h * 0.36, w: r.w, h: r.h }, mid);
      break;
    case 'sea-boat':
      box(ctx, { x: r.x, y: horizon, w: r.w, h: r.h }, far);
      {
        const bx = r.x + r.w * 0.2;
        const by = horizon + r.h * 0.05;
        const s = Math.min(r.w * 0.12, r.h * 0.4);
        poly(ctx, [[bx - s * 0.6, by], [bx + s * 0.6, by], [bx + s * 0.45, by + s * 0.16], [bx - s * 0.45, by + s * 0.16]], dusk('#6E4224', dark));
        poly(ctx, [[bx - s * 0.05, by - s * 0.05], [bx - s * 0.05, by - s * 0.7], [bx - s * 0.45, by - s * 0.05]], dusk('#F2EAD8', dark, 0.3));
        poly(ctx, [[bx + s * 0.05, by - s * 0.05], [bx + s * 0.05, by - s * 0.6], [bx + s * 0.4, by - s * 0.05]], dusk('#F2EAD8', dark, 0.3));
      }
      box(ctx, { x: r.x, y: horizon + r.h * 0.26, w: r.w, h: r.h }, mid);
      break;
  }
}

/** The rumah adat silhouette (the 2d tier's shapes, scaled: the house is about 140 units wide, roof up to -122). */
function drawHouse(ctx: Ctx, look: WarungLook, cx: number, groundY: number, scale: number, dark: boolean): void {
  const P = (x: number, y: number): [number, number] => [cx + x * scale, groundY + y * scale];
  const roof = dusk(look.roofColor, dark, 0.35);
  const accent = dusk(shadeOf(look.roofColor, 0.45), dark, 0.35);
  const body = dusk(look.houseColor, dark, 0.35);
  // stilts / body
  poly(ctx, [P(-50, -38), P(50, -38), P(50, -12), P(-50, -12)], body);
  for (const x of [-46, -16, 16, 42]) poly(ctx, [P(x, -12), P(x + 4, -12), P(x + 4, 0), P(x, 0)], body);
  switch (look.house) {
    case 'krong-bade':
      poly(ctx, [P(-62, -36), P(0, -114), P(62, -36)], roof);
      poly(ctx, [P(-38, -48), P(0, -96), P(38, -48)], accent);
      break;
    case 'rumah-limas':
      poly(ctx, [P(-70, -38), P(70, -38), P(48, -56), P(-48, -56)], roof);
      poly(ctx, [P(-44, -56), P(44, -56), P(24, -104), P(-24, -104)], roof);
      for (const bx of [-12, 0, 12]) ellipse(ctx, cx + bx * scale, groundY - 110 * scale, 4 * scale, 4 * scale, accent);
      break;
    case 'joglo':
      poly(ctx, [P(-72, -40), P(72, -40), P(30, -56), P(-30, -56)], roof);
      poly(ctx, [P(-30, -56), P(30, -56), P(9, -110), P(-9, -110)], roof);
      poly(ctx, [P(-8, -118), P(8, -118), P(8, -110), P(-8, -110)], accent);
      break;
    case 'belah-bubung':
      poly(ctx, [P(-62, -42), P(-31, -98), P(0, -42)], roof);
      poly(ctx, [P(0, -42), P(31, -98), P(62, -42)], roof);
      for (const sx of [-31, 31]) {
        poly(ctx, [P(sx - 10, -112), P(sx - 7, -112), P(sx + 10, -92), P(sx + 7, -92)], accent);
        poly(ctx, [P(sx + 7, -112), P(sx + 10, -112), P(sx - 7, -92), P(sx - 10, -92)], accent);
      }
      break;
    case 'bugis':
      poly(ctx, [P(-56, -46), P(56, -46), P(0, -104)], roof);
      for (const [hw, y] of [[34, -60], [22, -74], [11, -87]] as const) poly(ctx, [P(-hw, y - 2), P(hw, y - 2), P(hw, y + 2), P(-hw, y + 2)], accent);
      break;
    case 'generic':
      poly(ctx, [P(-58, -38), P(58, -38), P(0, -88)], roof);
      break;
  }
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
export function drawWarung(ctx: Ctx, menu: MenuDef | null, L: SceneLayout, dark: boolean, province?: string): void {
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
    menu.stations.forEach((m, j) => {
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
      ctx.fillText(`${menu.trays.length + j + 1} · ${METHOD_TEXTS[m].verb}`, r.x + r.w / 2, r.y + r.h - fs * 0.7, r.w - 8);
    });
  }
  ctx.restore();
}
