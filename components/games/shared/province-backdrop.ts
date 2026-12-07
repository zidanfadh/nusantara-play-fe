/**
 * The province backdrops shared by the 2D mini games (Phase 40; moved here from Dapur Rasa's warung-art.ts, Phase 39):
 * the sky and a landscape cue per province and its rumah adat silhouette (the Phase 35 styles, as on the villages' 2d
 * tier). Flat solid fills, no outlines. Light theme = day, dark theme = dusk. Dapur Rasa's warung and Galasin's court
 * draw them; a generic fallback exists for any other province.
 */
export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type HouseStyle = 'krong-bade' | 'rumah-limas' | 'belah-bubung' | 'joglo' | 'bugis' | 'generic';
export type Landscape = 'hills' | 'river' | 'sea-islands' | 'volcano' | 'sea-boat';

export interface ProvinceLook {
  sky: string;
  skyDusk: string;
  far: string;
  mid: string;
  landscape: Landscape;
  house: HouseStyle;
  houseColor: string;
  roofColor: string;
}

export const PROVINCE_LOOKS: Readonly<Record<string, ProvinceLook>> = {
  aceh: { sky: '#BFE0EA', skyDusk: '#3A3150', far: '#8DB38A', mid: '#6E9A5E', landscape: 'hills', house: 'krong-bade', houseColor: '#7A4A2A', roofColor: '#4A2E1E' },
  'sumatera-selatan': { sky: '#C6E3EC', skyDusk: '#3B2F4C', far: '#7FAE7A', mid: '#5F8FA8', landscape: 'river', house: 'rumah-limas', houseColor: '#8A4E2A', roofColor: '#5A2E1A' },
  'kepulauan-riau': { sky: '#BFE4F2', skyDusk: '#2F3552', far: '#5FA3C2', mid: '#7FB38A', landscape: 'sea-islands', house: 'belah-bubung', houseColor: '#E8DCC2', roofColor: '#2F6FA3' },
  'jawa-tengah': { sky: '#CFE2E6', skyDusk: '#3D3048', far: '#8FA6A0', mid: '#7FAA5A', landscape: 'volcano', house: 'joglo', houseColor: '#7A4A26', roofColor: '#4A3020' },
  'sulawesi-selatan': { sky: '#C2E2EE', skyDusk: '#342F50', far: '#4F97B8', mid: '#E6CE9A', landscape: 'sea-boat', house: 'bugis', houseColor: '#8A5A34', roofColor: '#5A3A22' },
};

export const FALLBACK_PROVINCE_LOOK: ProvinceLook = { sky: '#C8E2EA', skyDusk: '#383250', far: '#9AB894', mid: '#7FA46E', landscape: 'hills', house: 'generic', houseColor: '#8A5A34', roofColor: '#B4500F' };

export function provinceLook(province: string | null | undefined): ProvinceLook {
  return (province && PROVINCE_LOOKS[province]) || FALLBACK_PROVINCE_LOOK;
}

/** A colour lighter (amount > 0, towards white) or darker (amount < 0, towards black); anything but #rrggbb unchanged. */
export function shadeOf(hex: string, amount: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = (v: number) => Math.round(Math.max(0, Math.min(255, amount >= 0 ? v + (255 - v) * amount : v * (1 + amount))));
  const r = ch((n >> 16) & 255);
  const g = ch((n >> 8) & 255);
  const b = ch(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

export function box(ctx: Ctx, r: Rect, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(r.x, r.y, r.w, r.h);
}

export function poly(ctx: Ctx, pts: readonly (readonly [number, number])[], color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fill();
}

export function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Dusk: colours pulled towards a dark violet. */
export function dusk(color: string, dark: boolean, amount = 0.45): string {
  return dark ? shadeOf(color, -amount) : color;
}

// ---- landscape and house -----------------------------------------------------------------------------------------------

export function drawLandscape(ctx: Ctx, look: ProvinceLook, r: Rect, dark: boolean): void {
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
export function drawHouse(ctx: Ctx, look: ProvinceLook, cx: number, groundY: number, scale: number, dark: boolean): void {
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
