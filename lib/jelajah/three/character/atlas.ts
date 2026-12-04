/**
 * The costume patterns (Phase 37): ONE 512 px canvas texture of 4 × 4 tiles of 128 px, drawn in code (never the
 * reference images). A patterned part maps its UVs into its tile; plain parts sample the white tile, so the body needs
 * one material (vertex colour × atlas). Colours are the sampled reference colours passed through `albedoHex` for the
 * village's lights, like the vertex colours.
 */
import { CanvasTexture, LinearMipmapLinearFilter, SRGBColorSpace, type Texture } from 'three';
import { albedoHex } from '@/lib/jelajah/engine/display-color';
import type { VillageLights } from '@/lib/jelajah/engine/village-light';

export const TILE_IDS = [
  'plain',
  'parang',
  'parangSmall',
  'songket',
  'songketSkirt',
  'meukeutop',
  'tanjak',
  'sumselPanel',
  'sumselSkirt',
  'sumselTop',
  'lipaL',
  'lipaP',
  'kepriSarong',
  'acehBand',
] as const;
export type TileId = (typeof TILE_IDS)[number];

const GRID = 4;
const TILE = 128;
export const ATLAS_SIZE = GRID * TILE;
/** Texels kept clear at each tile's edge (no bleeding from the neighbour with mipmaps). */
const INSET = 3 / ATLAS_SIZE;

export function tileRect(id: TileId): { u0: number; u1: number; v0: number; v1: number } {
  const i = TILE_IDS.indexOf(id);
  const col = i % GRID;
  const row = Math.floor(i / GRID);
  return { u0: col / GRID + INSET, u1: (col + 1) / GRID - INSET, v0: 1 - (row + 1) / GRID + INSET, v1: 1 - row / GRID - INSET };
}

/** The sampled colours of every pattern (see docs/design/karakter/README.md). */
export const PATTERN_COLORS = {
  parang: { ground: '#4A2C1C', motif: '#F1E6D6', mid: '#8A5634' },
  songket: { ground: '#C9A04A', motif: '#8F6A26', light: '#E8C66E' },
  meukeutop: { red: '#B5262A', green: '#2F7A3A', yellow: '#E2B23A', gold: '#F0D48A' },
  tanjak: { ground: '#8C1F24', motif: '#D9AE55' },
  sumselPanel: { ground: '#8E1D22', dark: '#2A1A16', motif: '#D9AE55' },
  sumselSkirt: { ground: '#7C1A1E', motif: '#D8A94E' },
  sumselTop: { ground: '#DDAE36', motif: '#F2D57E' },
  lipa: { pink: '#D23A82', green: '#2E9A5C', line: '#E5B54C', dark: '#6E2A4A' },
  kepri: { ground: '#B4500F', light: '#F3E1C2' },
  acehBand: { ground: '#1E1A19', motif: '#CFA44A' },
} as const;

type Ctx = CanvasRenderingContext2D;
type C = (hex: string) => string;

function draw(id: TileId, g: Ctx, c: C) {
  const S = TILE;
  const fill = (hex: string) => {
    g.fillStyle = c(hex);
    g.fillRect(0, 0, S, S);
  };
  switch (id) {
    case 'plain':
      g.fillStyle = '#FFFFFF';
      g.fillRect(0, 0, S, S);
      return;
    case 'parang':
    case 'parangSmall': {
      // Parang: diagonal rows of white S-shaped hooks with dots on a dark brown ground.
      const P = PATTERN_COLORS.parang;
      fill(P.ground);
      const n = id === 'parang' ? 7 : 10;
      const step = S / n;
      g.lineCap = 'round';
      for (let k = -n; k < 2 * n; k += 1) {
        const x0 = k * step;
        g.strokeStyle = c(P.mid);
        g.lineWidth = step * 0.16;
        g.beginPath();
        g.moveTo(x0 - 2, S + 2);
        g.lineTo(x0 + S + 2, -2);
        g.stroke();
        g.strokeStyle = c(P.motif);
        g.lineWidth = step * 0.12;
        for (let j = 0; j < n + 1; j += 1) {
          const cx = x0 + j * step + step * 0.5;
          const cy = S - j * step - step * 0.5;
          g.beginPath();
          g.moveTo(cx - step * 0.28, cy + step * 0.18);
          g.bezierCurveTo(cx - step * 0.38, cy - step * 0.25, cx + step * 0.05, cy - step * 0.3, cx, cy);
          g.bezierCurveTo(cx - step * 0.05, cy + step * 0.3, cx + step * 0.38, cy + step * 0.25, cx + step * 0.28, cy - step * 0.18);
          g.stroke();
          g.fillStyle = c(P.motif);
          g.beginPath();
          g.arc(cx + step * 0.42, cy + step * 0.38, step * 0.06, 0, Math.PI * 2);
          g.fill();
        }
      }
      return;
    }
    case 'songket':
    case 'songketSkirt': {
      // Gold songket: a diamond lattice in darker gold; the skirt adds bands and a row of large diamonds.
      const P = PATTERN_COLORS.songket;
      fill(P.ground);
      g.strokeStyle = c(P.motif);
      g.lineWidth = 2;
      const d = id === 'songket' ? S / 10 : S / 7;
      for (let k = -8; k < 16; k += 1) {
        g.beginPath();
        g.moveTo(k * d, 0);
        g.lineTo(k * d + S, S);
        g.moveTo(k * d, S);
        g.lineTo(k * d + S, 0);
        g.stroke();
      }
      g.fillStyle = c(P.motif);
      for (let y = 0; y < S; y += d) for (let x = 0; x < S; x += d) {
        g.beginPath();
        g.moveTo(x + d / 2, y + d * 0.3);
        g.lineTo(x + d * 0.7, y + d / 2);
        g.lineTo(x + d / 2, y + d * 0.7);
        g.lineTo(x + d * 0.3, y + d / 2);
        g.fill();
      }
      g.fillStyle = c(P.light);
      g.fillRect(0, S * 0.9, S, S * 0.04);
      g.fillRect(0, S * 0.04, S, S * 0.04);
      if (id === 'songketSkirt') {
        g.fillStyle = c(P.motif);
        g.fillRect(0, S * 0.82, S, S * 0.05);
        g.fillRect(0, S * 0.12, S, S * 0.05);
      }
      return;
    }
    case 'meukeutop': {
      // Woven crown: red, green and yellow bands with small checks and gold studs.
      const P = PATTERN_COLORS.meukeutop;
      const bands = [P.red, P.yellow, P.green, P.red, P.yellow, P.green, P.red, P.yellow];
      const h = S / bands.length;
      bands.forEach((b, i) => {
        g.fillStyle = c(b);
        g.fillRect(0, i * h, S, h);
        g.fillStyle = c(bands[(i + 2) % bands.length]);
        for (let x = (i % 2) * 8; x < S; x += 16) g.fillRect(x, i * h + h * 0.3, 8, h * 0.4);
      });
      g.fillStyle = c(P.gold);
      for (let y = h / 2; y < S; y += h * 2) for (let x = 8; x < S; x += 21) {
        g.beginPath();
        g.arc(x + ((y / h) % 4) * 5, y, 4, 0, Math.PI * 2);
        g.fill();
      }
      return;
    }
    case 'tanjak': {
      const P = PATTERN_COLORS.tanjak;
      fill(P.ground);
      g.fillStyle = c(P.motif);
      const d = S / 14;
      for (let y = 0; y < S; y += d) for (let x = 0; x < S; x += d) {
        const o = (Math.round(y / d) % 2) * d * 0.5;
        g.beginPath();
        g.moveTo(x + o + d / 2, y + d * 0.12);
        g.lineTo(x + o + d * 0.88, y + d / 2);
        g.lineTo(x + o + d / 2, y + d * 0.88);
        g.lineTo(x + o + d * 0.12, y + d / 2);
        g.fill();
        g.fillStyle = c(P.ground);
        g.fillRect(x + o + d * 0.42, y + d * 0.42, d * 0.16, d * 0.16);
        g.fillStyle = c(P.motif);
      }
      return;
    }
    case 'sumselPanel': {
      const P = PATTERN_COLORS.sumselPanel;
      fill(P.ground);
      g.fillStyle = c(P.dark);
      g.fillRect(S * 0.18, 0, S * 0.64, S);
      g.fillStyle = c(P.motif);
      for (let y = 6; y < S; y += 22) {
        g.beginPath();
        g.moveTo(S / 2, y);
        g.lineTo(S * 0.72, y + 9);
        g.lineTo(S / 2, y + 18);
        g.lineTo(S * 0.28, y + 9);
        g.fill();
      }
      g.fillRect(S * 0.15, 0, S * 0.04, S);
      g.fillRect(S * 0.81, 0, S * 0.04, S);
      return;
    }
    case 'sumselSkirt': {
      // Red ground with gold zigzag bands (the songket skirt of the aesan gede).
      const P = PATTERN_COLORS.sumselSkirt;
      fill(P.ground);
      g.strokeStyle = c(P.motif);
      g.lineWidth = 4;
      for (let y = 6; y < S; y += 16) {
        g.beginPath();
        for (let x = 0; x <= S; x += 8) g.lineTo(x, y + ((x / 8) % 2) * 6);
        g.stroke();
        g.fillStyle = c(P.motif);
        g.fillRect(0, y + 12, S, 3);
      }
      return;
    }
    case 'sumselTop': {
      const P = PATTERN_COLORS.sumselTop;
      fill(P.ground);
      g.fillStyle = c(P.motif);
      for (let y = 8; y < S; y += 21) for (let x = (y % 2) * 10 + 6; x < S; x += 21) {
        for (let a = 0; a < 4; a += 1) {
          g.beginPath();
          g.ellipse(x + Math.cos((a * Math.PI) / 2) * 3, y + Math.sin((a * Math.PI) / 2) * 3, 3, 1.6, (a * Math.PI) / 2, 0, Math.PI * 2);
          g.fill();
        }
      }
      return;
    }
    case 'lipaL':
    case 'lipaP': {
      // Lipa' sabbe: magenta-pink and green checks with thin gold lines (the girl's sarong is a finer plaid).
      const P = PATTERN_COLORS.lipa;
      const n = id === 'lipaL' ? 14 : 12;
      const d = S / n;
      for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) {
        g.fillStyle = c((x + y) % 2 === 0 ? P.pink : id === 'lipaL' ? P.green : P.pink);
        g.fillRect(x * d, y * d, d, d);
        if (id === 'lipaP' && x % 3 === 1 && y % 3 === 1) {
          g.fillStyle = c(P.green);
          g.fillRect(x * d + d * 0.15, y * d + d * 0.15, d * 0.7, d * 0.7);
        }
      }
      g.strokeStyle = c(P.line);
      g.lineWidth = 1.5;
      for (let k = 0; k <= n; k += 1) {
        g.beginPath();
        g.moveTo(k * d, 0);
        g.lineTo(k * d, S);
        g.moveTo(0, k * d);
        g.lineTo(S, k * d);
        g.stroke();
      }
      if (id === 'lipaP') {
        g.strokeStyle = c(P.dark);
        g.lineWidth = 1;
        for (let k = 0; k < n; k += 1) {
          g.beginPath();
          g.moveTo(k * d + d / 2, 0);
          g.lineTo(k * d + d / 2, S);
          g.stroke();
        }
      }
      return;
    }
    case 'acehBand': {
      // The meukeutop's black band: gold edges and gold scrolls.
      const P = PATTERN_COLORS.acehBand;
      fill(P.ground);
      g.fillStyle = c(P.motif);
      g.fillRect(0, 4, S, 6);
      g.fillRect(0, S - 10, S, 6);
      g.strokeStyle = c(P.motif);
      g.lineWidth = 4;
      for (let x = 0; x < S; x += 32) {
        g.beginPath();
        g.arc(x + 12, S / 2, 10, Math.PI * 0.2, Math.PI * 1.6);
        g.stroke();
        g.beginPath();
        g.arc(x + 28, S / 2, 7, Math.PI * 1.2, Math.PI * 2.6);
        g.stroke();
      }
      return;
    }
    case 'kepriSarong': {
      // PROVISIONAL (no design yet): a plain check in the site palette.
      const P = PATTERN_COLORS.kepri;
      fill(P.ground);
      g.fillStyle = c(P.light);
      for (let k = 0; k < S; k += 16) {
        g.fillRect(k + 2, 0, 4, S);
        g.fillRect(0, k + 2, S, 4);
      }
      return;
    }
  }
}

/** Draws the whole atlas for `lights` into a canvas (any 2D context target; tests pass a fake). */
export function drawAtlas(g: Ctx, lights: VillageLights): void {
  const cache = new Map<string, string>();
  const c: C = (hex) => {
    let v = cache.get(hex);
    if (!v) {
      v = albedoHex(hex, lights);
      cache.set(hex, v);
    }
    return v;
  };
  TILE_IDS.forEach((id, i) => {
    g.save();
    g.translate((i % GRID) * TILE, Math.floor(i / GRID) * TILE);
    g.beginPath();
    g.rect(0, 0, TILE, TILE);
    g.clip();
    draw(id, g, c);
    g.restore();
  });
}

export function createAtlasTexture(lights: VillageLights): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const g = canvas.getContext('2d');
  if (g) drawAtlas(g, lights);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.anisotropy = 4;
  return tex;
}
