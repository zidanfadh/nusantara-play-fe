/**
 * The face (Phase 37), drawn on a canvas after the design renders: thick black eyebrows angled down towards the nose,
 * half-closed confident eyes (a heavy upper lid, white below with a large black iris glancing to the side), a small
 * sideways smile, large rosy cheeks; eyelashes at the outer corners for the girls. Three frames side by side
 * (0 open, 1 half closed, 2 closed): blinking only moves the texture's offset (nothing is re-drawn or re-uploaded).
 * The canvas background is the skin colour (through `albedoHex`), so the face and the rest of the head match.
 *
 * The head's UVs are a planar projection of its front (`faceUv`); the back half maps to a plain skin texel.
 */
import { CanvasTexture, ClampToEdgeWrapping, LinearFilter, SRGBColorSpace, type Texture } from 'three';
import { albedoHex, hexToRgb, rgbToHex } from '@/lib/jelajah/engine/display-color';
import type { VillageLights } from '@/lib/jelajah/engine/village-light';
import type { Gender } from '@/lib/character/types';
import { BODY } from './rig';

export const FACE_FRAME = 256;
export const FACE_FRAMES = 3;

export const FACE_COLORS = { ink: '#1E1816', white: '#FFFFFF', mouth: '#6E3426', blush: '#E8806E', lash: '#1E1816' } as const;

/** UV of a head vertex (model space): front = planar projection, back = a plain skin texel. */
export function faceUv(x: number, y: number, z: number): [number, number] {
  const [cx, cy, cz] = BODY.head.centre;
  const [rx, ry] = BODY.head.radius;
  if (z - cz < -0.05) return [0.5, 0.02];
  const u = 0.5 + (x - cx) / (2 * rx * 1.02);
  const v = 0.5 + (y - cy) / (2 * ry * 1.02);
  return [Math.min(1, Math.max(0, u)), Math.min(1, Math.max(0, v))];
}

/** Canvas pixel (within a frame) of a point on the face (model x, y). */
function px(x: number, y: number): [number, number] {
  const [u, v] = faceUv(x, y, 1);
  return [u * FACE_FRAME, (1 - v) * FACE_FRAME];
}

function mixHex(a: string, b: string, t: number): string {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return rgbToHex([0, 1, 2].map((i) => A[i] + (B[i] - A[i]) * t) as [number, number, number]);
}

type Ctx = CanvasRenderingContext2D;

function eye(g: Ctx, cx: number, cy: number, side: 1 | -1, frame: 0 | 1 | 2, gender: Gender, c: (h: string) => string) {
  // side: +1 = the character's left eye (viewer's right). Measurements in canvas pixels.
  const w = 32;
  const h = 25;
  const lidY = cy - (frame === 0 ? 2 : frame === 1 ? -9 : -18);
  g.save();
  if (frame < 2) {
    // White: the lower part of an ellipse, cut by the upper lid.
    g.beginPath();
    g.ellipse(cx, cy, w, h, 0, 0, Math.PI * 2);
    g.save();
    g.clip();
    g.fillStyle = c(FACE_COLORS.white);
    g.fillRect(cx - w, lidY, 2 * w, h * 2);
    // The iris glances to the character's right (viewer's left), low in the eye.
    g.fillStyle = c(FACE_COLORS.ink);
    g.beginPath();
    g.arc(cx - 7, cy + 5, 16, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  // The heavy upper lid: a thick line, slightly lower towards the nose (confident look).
  g.strokeStyle = c(FACE_COLORS.ink);
  g.lineCap = 'round';
  g.lineWidth = frame === 2 ? 5 : 6;
  g.beginPath();
  if (frame === 2) {
    g.moveTo(cx - w, cy - 3);
    g.quadraticCurveTo(cx, cy + 6, cx + w, cy - 3);
  } else {
    g.moveTo(cx - w - 1, lidY - side * 1.5);
    g.lineTo(cx + w + 1, lidY + side * 1.5);
  }
  g.stroke();
  if (gender === 'perempuan') {
    // Two lashes at the outer corner.
    const ox = cx + side * (w + 1);
    const oy = frame === 2 ? cy - 3 : lidY + side * 1.5;
    g.lineWidth = 3;
    for (const k of [0, 1]) {
      g.beginPath();
      g.moveTo(ox - side * k * 5, oy - k);
      g.lineTo(ox + side * (6 - k), oy - 7 - k * 3);
      g.stroke();
    }
  }
  g.restore();
}

/** Draws the three frames for `skin` (canvas 768 × 256). */
export function drawFace(g: Ctx, skin: string, gender: Gender, lights: VillageLights): void {
  const cache = new Map<string, string>();
  const c = (hex: string) => {
    let v = cache.get(hex);
    if (!v) {
      v = albedoHex(hex, lights);
      cache.set(hex, v);
    }
    return v;
  };
  const blush = mixHex(skin, FACE_COLORS.blush, 0.55);
  for (let f = 0; f < FACE_FRAMES; f += 1) {
    g.save();
    g.translate(f * FACE_FRAME, 0);
    g.fillStyle = c(skin);
    g.fillRect(0, 0, FACE_FRAME, FACE_FRAME);
    // Cheeks: soft round blush.
    for (const side of [1, -1] as const) {
      const [bx, by] = px(side * 0.25, 1.31);
      const grad = g.createRadialGradient(bx, by, 2, bx, by, 27);
      grad.addColorStop(0, c(blush));
      grad.addColorStop(0.6, c(mixHex(skin, blush, 0.6)));
      grad.addColorStop(1, c(skin));
      g.fillStyle = grad;
      g.beginPath();
      g.arc(bx, by, 27, 0, Math.PI * 2);
      g.fill();
    }
    for (const side of [1, -1] as const) {
      const [ex, ey] = px(side * 0.165, 1.37);
      eye(g, ex, ey, side, f as 0 | 1 | 2, gender, c);
      // Eyebrow: thick, angled down towards the nose.
      const [ix, iy] = px(side * 0.05, 1.455);
      const [ox, oy] = px(side * 0.26, 1.505);
      g.fillStyle = c(FACE_COLORS.ink);
      g.beginPath();
      g.moveTo(ix, iy);
      g.lineTo(ox, oy - 2);
      g.lineTo(ox - side * 3, oy + 6);
      g.lineTo(ix, iy + 9);
      g.closePath();
      g.fill();
    }
    // A small sideways smile, the right end (viewer's) lifted.
    const [m0x, m0y] = px(-0.04, 1.255);
    const [m1x, m1y] = px(0.055, 1.266);
    g.strokeStyle = c(FACE_COLORS.mouth);
    g.lineWidth = 3;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(m0x, m0y);
    g.quadraticCurveTo((m0x + m1x) / 2, m0y + 5, m1x, m1y - 3);
    g.stroke();
    g.restore();
  }
}

export interface FaceTexture {
  texture: Texture;
  /** Shows frame 0, 1 or 2 (no upload). */
  setFrame(frame: 0 | 1 | 2): void;
  /** Redraws for a new skin tone (one upload). */
  redraw(skin: string): void;
}

export function createFaceTexture(skin: string, gender: Gender, lights: VillageLights): FaceTexture {
  const canvas = document.createElement('canvas');
  canvas.width = FACE_FRAME * FACE_FRAMES;
  canvas.height = FACE_FRAME;
  const g = canvas.getContext('2d');
  if (g) drawFace(g, skin, gender, lights);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.repeat.set(1 / FACE_FRAMES, 1);
  let current = -1;
  const api: FaceTexture = {
    texture,
    setFrame(frame) {
      if (frame === current) return;
      current = frame;
      texture.offset.x = frame / FACE_FRAMES;
    },
    redraw(skin2) {
      if (g) drawFace(g, skin2, gender, lights);
      texture.needsUpdate = true;
    },
  };
  api.setFrame(0);
  return api;
}
