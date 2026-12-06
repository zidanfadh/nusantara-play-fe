/**
 * Food drawn in code for Dapur Rasa (Phase 39): flat solid fills, no outlines or strokes (the art-style rule), readable
 * at phone size, never photos. Every component is DATA (`FoodArt` in the menu, texts.ts) drawn by a small vocabulary of
 * shapes; a dish is its components composed on their vessel (a bowl, rice on a plate, noodles, or a plain plate).
 * Scatter positions come from a hash of the art (no Math.random), so a frame always looks the same.
 *
 * Coordinates: (x, y) = the centre of the drawing, `size` = the side of its square box in canvas units.
 */
import type { ComponentDef, FoodArt, MenuDef } from '@/lib/games/dapur-rasa/types';

export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** An enamel warung plate with a blue rim (white rice stays visible on it). */
export const PLATE_COLOR = '#EEF2F4';
export const PLATE_RIM = '#3F6E9E';
const BOWL = '#EFE7DA';
const BOWL_SHADE = '#D6CBB8';
const LEAF = '#4E9A3A';

/** Small deterministic generator from a string (FNV-1a + xorshift), for scatter. */
function scatter(key: string): () => number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  let x = h >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return ((x >>> 0) % 10000) / 10000;
  };
}

function fillEllipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string, rot = 0): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2);
  ctx.fill();
}

function fillPoly(ctx: Ctx, pts: readonly (readonly [number, number])[], color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fill();
}

/** A rectangle with round ends along x (a capsule). */
function capsule(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, rot = 0): void {
  const r = h / 2;
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const hw = w / 2 - r;
  fillEllipse(ctx, x - c * hw, y - s * hw, r, r, color);
  fillEllipse(ctx, x + c * hw, y + s * hw, r, r, color);
  fillPoly(
    ctx,
    [
      [x - c * hw + s * r, y - s * hw - c * r],
      [x + c * hw + s * r, y + s * hw - c * r],
      [x + c * hw - s * r, y + s * hw + c * r],
      [x - c * hw - s * r, y - s * hw + c * r],
    ],
    color,
  );
}

function leafShape(ctx: Ctx, x: number, y: number, len: number, color: string, rot: number): void {
  fillEllipse(ctx, x, y, len / 2, len / 5, color, rot);
}

// ---- component drawings -----------------------------------------------------------------------------------------------

function drawRice(ctx: Ctx, a: Extract<FoodArt, { kind: 'rice' }>, x: number, y: number, s: number): void {
  if (a.leaf) leafShape(ctx, x, y + s * 0.12, s * 0.95, LEAF, -0.1);
  // a soft shadow under the mound, so white rice reads on any plate or tray
  fillEllipse(ctx, x, y + s * 0.13, s * 0.38, s * 0.16, '#CDBFA4');
  fillEllipse(ctx, x, y + s * 0.08, s * 0.36, s * 0.2, a.color);
  fillEllipse(ctx, x - s * 0.1, y - s * 0.02, s * 0.2, s * 0.16, a.color);
  fillEllipse(ctx, x + s * 0.1, y - s * 0.04, s * 0.2, s * 0.17, a.color);
  fillEllipse(ctx, x, y - s * 0.1, s * 0.15, s * 0.12, a.color);
  // a few grains in a slightly darker shade (flat, no outline)
  const rnd = scatter('rice' + a.color);
  for (let i = 0; i < 7; i += 1) fillEllipse(ctx, x + (rnd() - 0.5) * s * 0.5, y + (rnd() - 0.5) * s * 0.25, s * 0.03, s * 0.014, '#D8CCB4', rnd() * 3);
}

function drawBowl(ctx: Ctx, a: Extract<FoodArt, { kind: 'bowl' }>, x: number, y: number, s: number): void {
  const bowl = a.bowl ?? BOWL;
  // body: a lower half-ellipse
  ctx.fillStyle = BOWL_SHADE;
  ctx.beginPath();
  ctx.ellipse(x, y + s * 0.02, s * 0.44, s * 0.36, 0, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = bowl;
  ctx.beginPath();
  ctx.ellipse(x, y, s * 0.44, s * 0.34, 0, 0, Math.PI);
  ctx.fill();
  fillEllipse(ctx, x, y + s * 0.37, s * 0.16, s * 0.04, BOWL_SHADE);
  fillEllipse(ctx, x, y, s * 0.44, s * 0.13, bowl);
  fillEllipse(ctx, x, y + s * 0.005, s * 0.39, s * 0.1, a.broth);
  const rnd = scatter('bowl' + a.broth + a.bits.join());
  a.bits.forEach((c, i) => {
    for (let k = 0; k < 3; k += 1) {
      const px = x + (rnd() - 0.5) * s * 0.55;
      const py = y + (rnd() - 0.5) * s * 0.1;
      fillEllipse(ctx, px, py, s * (0.035 + 0.02 * ((i + k) % 2)), s * 0.022, c, rnd() * 3);
    }
  });
}

function drawSauce(ctx: Ctx, a: Extract<FoodArt, { kind: 'sauce' }>, x: number, y: number, s: number): void {
  fillEllipse(ctx, x, y + s * 0.06, s * 0.36, s * 0.2, BOWL_SHADE);
  fillEllipse(ctx, x, y + s * 0.03, s * 0.36, s * 0.18, a.dish ?? BOWL);
  fillEllipse(ctx, x, y + s * 0.03, s * 0.28, s * 0.13, a.color);
  if (a.seeds) {
    const rnd = scatter('sauce' + a.color);
    for (let i = 0; i < 6; i += 1) fillEllipse(ctx, x + (rnd() - 0.5) * s * 0.36, y + s * 0.03 + (rnd() - 0.5) * s * 0.14, s * 0.022, s * 0.016, a.seeds);
  }
  fillEllipse(ctx, x - s * 0.1, y - s * 0.01, s * 0.07, s * 0.025, 'rgba(255,255,255,0.28)');
}

function drawNoodles(ctx: Ctx, a: Extract<FoodArt, { kind: 'noodles' }>, x: number, y: number, s: number): void {
  const shade = shadeOf(a.color, -0.18);
  fillEllipse(ctx, x, y + s * 0.06, s * 0.38, s * 0.2, shade);
  fillEllipse(ctx, x, y + s * 0.02, s * 0.36, s * 0.19, a.color);
  // strands: thin rotated ellipses in two shades
  const rnd = scatter('noodle' + a.color);
  for (let i = 0; i < 14; i += 1) {
    const px = x + (rnd() - 0.5) * s * 0.56;
    const py = y + (rnd() - 0.5) * s * 0.24;
    fillEllipse(ctx, px, py, s * 0.13, s * 0.014, i % 2 ? shade : shadeOf(a.color, 0.15), rnd() * Math.PI);
  }
  (a.bits ?? []).forEach((c, i) => {
    for (let k = 0; k < 3; k += 1) fillEllipse(ctx, x + (rnd() - 0.5) * s * 0.44, y + (rnd() - 0.5) * s * 0.18, s * 0.035, s * 0.024, c, i + k);
  });
}

function drawPieceOne(ctx: Ctx, a: Extract<FoodArt, { kind: 'piece' }>, x: number, y: number, s: number, i: number): void {
  const { color, dark } = a;
  switch (a.shape) {
    case 'oval':
      fillEllipse(ctx, x, y + s * 0.04, s * 0.32, s * 0.17, dark);
      fillEllipse(ctx, x, y, s * 0.31, s * 0.15, color);
      fillEllipse(ctx, x - s * 0.08, y - s * 0.05, s * 0.1, s * 0.035, shadeOf(color, 0.18));
      return;
    case 'roll':
      capsule(ctx, x, y + s * 0.03, s * 0.74, s * 0.24, dark, -0.15);
      capsule(ctx, x, y, s * 0.72, s * 0.22, color, -0.15);
      for (let k = -1; k <= 1; k += 1) fillEllipse(ctx, x + k * s * 0.17, y - k * s * 0.025, s * 0.035, s * 0.1, dark, -0.15);
      return;
    case 'cube':
      fillPoly(ctx, [[x - s * 0.24, y - s * 0.08], [x + s * 0.12, y - s * 0.08], [x + s * 0.12, y + s * 0.22], [x - s * 0.24, y + s * 0.22]], color);
      fillPoly(ctx, [[x + s * 0.12, y - s * 0.08], [x + s * 0.26, y - s * 0.18], [x + s * 0.26, y + s * 0.12], [x + s * 0.12, y + s * 0.22]], dark);
      fillPoly(ctx, [[x - s * 0.24, y - s * 0.08], [x - s * 0.1, y - s * 0.18], [x + s * 0.26, y - s * 0.18], [x + s * 0.12, y - s * 0.08]], shadeOf(color, 0.16));
      return;
    case 'round':
      fillEllipse(ctx, x, y + s * 0.02, s * 0.17, s * 0.16, dark);
      fillEllipse(ctx, x, y, s * 0.16, s * 0.15, color);
      fillEllipse(ctx, x - s * 0.05, y - s * 0.05, s * 0.05, s * 0.035, shadeOf(color, 0.2));
      return;
    case 'drumstick':
      capsule(ctx, x + s * 0.2, y - s * 0.12, s * 0.26, s * 0.07, '#F1E6D2', -0.6);
      fillEllipse(ctx, x + s * 0.3, y - s * 0.2, s * 0.05, s * 0.05, '#F1E6D2');
      fillEllipse(ctx, x + s * 0.33, y - s * 0.16, s * 0.05, s * 0.05, '#F1E6D2');
      fillEllipse(ctx, x - s * 0.04, y + s * 0.06, s * 0.27, s * 0.2, dark, -0.6);
      fillEllipse(ctx, x - s * 0.05, y + s * 0.04, s * 0.25, s * 0.18, color, -0.6);
      fillEllipse(ctx, x - s * 0.12, y + s * 0.0, s * 0.08, s * 0.04, shadeOf(color, 0.15), -0.6);
      return;
    case 'rib':
      for (const dy of [-0.13, 0.13]) capsule(ctx, x, y + s * dy, s * 0.88, s * 0.07, '#EFE4CF', 0.05);
      fillPoly(ctx, [[x - s * 0.36, y - s * 0.2], [x + s * 0.36, y - s * 0.17], [x + s * 0.34, y + s * 0.2], [x - s * 0.34, y + s * 0.18]], color);
      for (let k = -2; k <= 2; k += 1) fillPoly(ctx, [[x + k * s * 0.13 - s * 0.02, y - s * 0.18], [x + k * s * 0.13 + s * 0.02, y - s * 0.18], [x + k * s * 0.13 + s * 0.05, y + s * 0.18], [x + k * s * 0.13 + s * 0.01, y + s * 0.18]], dark);
      return;
    case 'bun':
      fillEllipse(ctx, x, y + s * 0.1, s * 0.3, s * 0.07, dark);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x, y + s * 0.1, s * 0.3, s * 0.28, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      fillEllipse(ctx, x - s * 0.1, y - s * 0.06, s * 0.1, s * 0.05, shadeOf(color, 0.18), -0.4);
      return;
    case 'banana':
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(x - s * 0.38, y - s * 0.02);
      ctx.quadraticCurveTo(x, y + s * 0.36, x + s * 0.4, y - s * 0.04);
      ctx.quadraticCurveTo(x, y + s * 0.14, x - s * 0.38, y - s * 0.02);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x - s * 0.38, y - s * 0.06);
      ctx.quadraticCurveTo(x, y + s * 0.3, x + s * 0.4, y - s * 0.08);
      ctx.quadraticCurveTo(x, y + s * 0.04, x - s * 0.38, y - s * 0.06);
      ctx.fill();
      fillEllipse(ctx, x + s * 0.39, y - s * 0.07, s * 0.04, s * 0.025, '#4A3A1E', -0.4);
      if (a.drizzle) for (let k = -1; k <= 1; k += 1) fillEllipse(ctx, x + k * s * 0.14, y + s * 0.08 - Math.abs(k) * s * 0.04, s * 0.08, s * 0.03, a.drizzle, k * 0.3);
      return;
    case 'snail':
      fillEllipse(ctx, x + s * 0.03, y + s * 0.05, s * 0.2, s * 0.15, dark, 0.4);
      fillEllipse(ctx, x, y, s * 0.18, s * 0.14, color, 0.4);
      fillEllipse(ctx, x - s * 0.05, y - s * 0.03, s * 0.1, s * 0.08, dark, 0.4);
      fillEllipse(ctx, x - s * 0.08, y - s * 0.05, s * 0.05, s * 0.04, color, 0.4);
      fillEllipse(ctx, x + s * 0.17, y + s * 0.08, s * 0.08, s * 0.05, '#EFE2C8', 0.6);
      return;
    case 'disc': {
      const rnd = scatter('disc' + color + i);
      for (let k = 0; k < 7; k += 1) {
        const an = (k / 7) * Math.PI * 2;
        fillEllipse(ctx, x + Math.cos(an) * s * 0.2, y + Math.sin(an) * s * 0.14 + s * 0.02, s * 0.12, s * 0.09, dark);
      }
      fillEllipse(ctx, x, y, s * 0.3, s * 0.2, color);
      for (let k = 0; k < 4; k += 1) fillEllipse(ctx, x + (rnd() - 0.5) * s * 0.3, y + (rnd() - 0.5) * s * 0.18, s * 0.05, s * 0.03, '#E0784A', rnd() * 3);
      return;
    }
    case 'fish':
      fillPoly(ctx, [[x + s * 0.24, y], [x + s * 0.42, y - s * 0.14], [x + s * 0.42, y + s * 0.14]], dark);
      fillEllipse(ctx, x - s * 0.04, y + s * 0.02, s * 0.32, s * 0.15, dark);
      fillEllipse(ctx, x - s * 0.04, y, s * 0.31, s * 0.13, color);
      fillEllipse(ctx, x - s * 0.24, y - s * 0.03, s * 0.03, s * 0.03, '#2A1A0E');
      return;
  }
}

function drawPiece(ctx: Ctx, a: Extract<FoodArt, { kind: 'piece' }>, x: number, y: number, s: number): void {
  const n = Math.max(1, a.count ?? 1);
  const offsets = n === 1 ? [[0, 0]] : n === 2 ? [[-0.16, 0.05], [0.16, -0.05]] : [[-0.2, 0.08], [0.2, 0.08], [0, -0.1]];
  const ps = n === 1 ? s : s * 0.72;
  offsets.forEach(([dx, dy], i) => drawPieceOne(ctx, a, x + dx * s, y + dy * s, ps, i));
  if (a.leaves) {
    const rnd = scatter('leaves' + a.leaves);
    for (let k = 0; k < 6; k += 1) leafShape(ctx, x + (rnd() - 0.5) * s * 0.6, y - s * 0.12 + (rnd() - 0.5) * s * 0.2, s * 0.16, k % 2 ? a.leaves : shadeOf(a.leaves, 0.2), rnd() * 3);
  }
}

function drawParcel(ctx: Ctx, a: Extract<FoodArt, { kind: 'parcel' }>, x: number, y: number, s: number): void {
  const leafDark = shadeOf(a.leaf, -0.2);
  capsule(ctx, x, y + s * 0.04, s * 0.78, s * 0.3, leafDark, 0);
  capsule(ctx, x, y, s * 0.76, s * 0.27, a.leaf, 0);
  fillPoly(ctx, [[x - s * 0.38, y], [x - s * 0.2, y - s * 0.12], [x - s * 0.2, y + s * 0.12]], leafDark);
  fillPoly(ctx, [[x + s * 0.38, y], [x + s * 0.2, y - s * 0.12], [x + s * 0.2, y + s * 0.12]], leafDark);
  fillEllipse(ctx, x, y, s * 0.16, s * 0.07, a.filling);
  if (a.grill) for (let k = -2; k <= 2; k += 1) fillPoly(ctx, [[x + k * s * 0.12 - s * 0.015, y - s * 0.12], [x + k * s * 0.12 + s * 0.015, y - s * 0.12], [x + k * s * 0.12 + s * 0.045, y + s * 0.12], [x + k * s * 0.12 + s * 0.015, y + s * 0.12]], '#3A2A14');
}

function drawPile(ctx: Ctx, a: Extract<FoodArt, { kind: 'pile' }>, x: number, y: number, s: number): void {
  const rnd = scatter('pile' + a.colors.join() + a.grain);
  const n = a.grain === 'disc' ? 7 : a.grain === 'ring' ? 8 : 18;
  for (let i = 0; i < n; i += 1) {
    const px = x + (rnd() - 0.5) * s * (a.grain === 'disc' ? 0.5 : 0.56);
    const py = y + (rnd() - 0.5) * s * 0.28 + s * 0.04;
    const c = a.colors[i % a.colors.length];
    switch (a.grain) {
      case 'strand':
        fillEllipse(ctx, px, py, s * 0.08, s * 0.016, c, rnd() * Math.PI);
        break;
      case 'flake':
        fillEllipse(ctx, px, py, s * 0.045, s * 0.03, c, rnd() * Math.PI);
        break;
      case 'dice':
        fillPoly(ctx, [[px - s * 0.035, py - s * 0.035], [px + s * 0.035, py - s * 0.035], [px + s * 0.035, py + s * 0.035], [px - s * 0.035, py + s * 0.035]], c);
        break;
      case 'disc':
        fillEllipse(ctx, px, py + s * 0.01, s * 0.14, s * 0.09, shadeOf(c, -0.15));
        fillEllipse(ctx, px, py, s * 0.14, s * 0.09, c);
        break;
      case 'ring':
        fillEllipse(ctx, px, py, s * 0.07, s * 0.06, c);
        fillEllipse(ctx, px, py, s * 0.035, s * 0.03, shadeOf(c, 0.35));
        break;
    }
  }
}

function drawKetupat(ctx: Ctx, a: Extract<FoodArt, { kind: 'ketupat' }>, x: number, y: number, s: number): void {
  const d = s * 0.3;
  const dark = shadeOf(a.color, -0.22);
  fillPoly(ctx, [[x, y - d], [x + d, y], [x, y + d], [x - d, y]], dark);
  // woven checks: the four quarter diamonds alternate light and dark
  fillPoly(ctx, [[x, y - d], [x + d / 2, y - d / 2], [x, y], [x - d / 2, y - d / 2]], a.color);
  fillPoly(ctx, [[x, y + d], [x + d / 2, y + d / 2], [x, y], [x - d / 2, y + d / 2]], a.color);
  fillPoly(ctx, [[x + d, y], [x + d / 2, y + d / 2], [x + d / 4, y + d / 4], [x + d * 0.75, y - d / 4]], shadeOf(a.color, 0.12));
  capsule(ctx, x + d * 0.85, y - d * 0.9, s * 0.2, s * 0.04, dark, -0.8);
}

function drawEgg(ctx: Ctx, x: number, y: number, s: number): void {
  fillEllipse(ctx, x, y + s * 0.03, s * 0.24, s * 0.17, '#E6DDCB');
  fillEllipse(ctx, x, y, s * 0.23, s * 0.16, '#FBF8F1');
  fillEllipse(ctx, x, y, s * 0.1, s * 0.09, '#F2B632');
}

/** Draws one food item centred at (x, y) in a `size` box. */
export function drawFood(ctx: Ctx, art: FoodArt, x: number, y: number, size: number): void {
  switch (art.kind) {
    case 'rice':
      return drawRice(ctx, art, x, y, size);
    case 'bowl':
      return drawBowl(ctx, art, x, y, size);
    case 'sauce':
      return drawSauce(ctx, art, x, y, size);
    case 'noodles':
      return drawNoodles(ctx, art, x, y, size);
    case 'piece':
      return drawPiece(ctx, art, x, y, size);
    case 'parcel':
      return drawParcel(ctx, art, x, y, size);
    case 'pile':
      return drawPile(ctx, art, x, y, size);
    case 'ketupat':
      return drawKetupat(ctx, art, x, y, size);
    case 'egg':
      return drawEgg(ctx, x, y, size);
  }
}

// ---- composition ------------------------------------------------------------------------------------------------------

export interface Placed {
  art: FoodArt;
  x: number;
  y: number;
  size: number;
}

/**
 * Where the items of a plate (or a dish) go, relative to the box centre, in box units (pure; tests check every dish).
 * A bowl base holds the rest floating on its broth; rice / noodles sit on the plate's left with the rest around; no
 * base = a plate with the items side by side. Side bowls and sauce dishes stand beside the plate.
 */
export function composePlate(menu: MenuDef, items: readonly string[]): { vessel: 'bowl' | 'plate'; placed: Placed[] } {
  const defs = items.map((id) => menu.components.find((c) => c.id === id)).filter((c): c is ComponentDef => !!c);
  const base = defs[0]?.role === 'base' ? defs[0] : null;
  const rest = base ? defs.slice(1) : defs;
  const placed: Placed[] = [];
  if (base && base.art.kind === 'bowl') {
    placed.push({ art: base.art, x: 0, y: 0.08, size: 0.86 });
    const n = rest.length;
    rest.forEach((c, i) => {
      const dx = n === 1 ? 0 : (i / (n - 1) - 0.5) * 0.36;
      placed.push({ art: c.art, x: dx, y: -0.02 - (i % 2) * 0.04, size: c.art.kind === 'bowl' || c.art.kind === 'sauce' ? 0.34 : 0.4 });
    });
    return { vessel: 'bowl', placed };
  }
  // On a plate: the base on the left, the others around it (a sauce dish / side bowl to the front right).
  const spots: readonly (readonly [number, number])[] = base
    ? [[-0.16, -0.02], [0.2, -0.08], [0.16, 0.14], [-0.02, 0.18]]
    : rest.length <= 1
      ? [[0, 0]]
      : rest.length === 2
        ? [[-0.18, 0], [0.18, 0]]
        : rest.length === 3
          ? [[-0.2, -0.04], [0.18, -0.06], [0, 0.14]]
          : [[-0.2, -0.06], [0.2, -0.06], [-0.18, 0.14], [0.18, 0.14]];
  if (base) placed.push({ art: base.art, x: spots[0][0], y: spots[0][1], size: 0.62 });
  rest.forEach((c, i) => {
    const [x, y] = base ? spots[Math.min(i + 1, spots.length - 1)] : spots[Math.min(i, spots.length - 1)];
    const big = !base && rest.length <= 2;
    placed.push({ art: c.art, x, y, size: c.art.kind === 'bowl' || c.art.kind === 'sauce' ? 0.4 : big ? 0.56 : 0.46 });
  });
  return { vessel: 'plate', placed };
}

/** The plate (or a bowl) with its items, centred at (x, y) in a box `size` wide. */
export function drawPlate(ctx: Ctx, menu: MenuDef, items: readonly string[], x: number, y: number, size: number): void {
  const { vessel, placed } = composePlate(menu, items);
  if (vessel === 'plate' || items.length === 0) {
    fillEllipse(ctx, x, y + size * 0.07, size * 0.49, size * 0.31, shadeOf(PLATE_RIM, -0.25));
    fillEllipse(ctx, x, y + size * 0.05, size * 0.49, size * 0.3, PLATE_RIM);
    fillEllipse(ctx, x, y + size * 0.05, size * 0.46, size * 0.275, PLATE_COLOR);
    fillEllipse(ctx, x, y + size * 0.06, size * 0.33, size * 0.18, shadeOf(PLATE_COLOR, -0.05));
  }
  for (const p of placed) drawFood(ctx, p.art, x + p.x * size, y + p.y * size, p.size * size);
}

/** A whole dish (the order ticket's picture, the end screen's cards). */
export function drawDish(ctx: Ctx, menu: MenuDef, dishId: string, x: number, y: number, size: number): void {
  const dish = menu.dishes.find((d) => d.id === dishId);
  if (!dish) return;
  const ordered = [...dish.components].sort((a, b) => roleOrder(menu, a) - roleOrder(menu, b));
  drawPlate(ctx, menu, ordered, x, y, size);
}

function roleOrder(menu: MenuDef, id: string): number {
  const role = menu.components.find((c) => c.id === id)?.role;
  return role === 'base' ? 0 : role === 'main' ? 1 : role === 'side' ? 2 : role === 'sauce' ? 3 : 4;
}

/** A tray's picture: the raw item for cooking trays, otherwise the component. */
export function trayArt(menu: MenuDef, index: number): FoodArt | null {
  const t = menu.trays[index];
  if (!t) return null;
  if (t.rawArt) return t.rawArt;
  return menu.components.find((c) => c.id === t.component)?.art ?? null;
}

/** #rrggbb lightened (amount > 0) or darkened (< 0); other colour strings unchanged. */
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
