/**
 * Flat 2D characters (Phase 38): the face. Eyes, brows and mouth are flat filled shapes (no strokes) on the head
 * bone, after the references: thick black brows angled down towards the nose, half-closed eyes (a heavy lid over a
 * white lower half, a large black iris glancing to the side), a small sideways smirk; the girls add a lash flick at
 * the outer corners. The face is turned a little to the character's right like the references (features shifted to
 * −x). Expressions games can request: neutral (the confident look), happy, surprised, tired. Blinking uses the 3D
 * character's rhythm (lib/character/blink.ts): frame 0 open, 1 half, 2 closed. Nose and cheeks are static (body.ts).
 */
import type { FaceFrame } from '../blink';
import type { Gender } from '../types';
import { mix, path, type PathBuilder } from './path';
import type { Expression, Shape } from './types';

export const INK = '#1E1816';
export const EYE_WHITE = '#FBF7F2';

/** Face layout in model units (head bone, rest pose). */
export const FACE = {
  /** The face's centre line (turned to the character's right). */
  cx: -2,
  eyeY: -73,
  /** Eye centres relative to `cx`. */
  eyeL: 8.4,
  eyeR: -8.6,
  eyeW: 4.9,
  eyeH: 3.3,
  mouthX: 0.5,
  mouthY: -66.6,
} as const;

interface EyeLook {
  /** Visible part of the eye (0 closed … 1 wide open). */
  open: number;
  irisR: number;
  /** Lid tilt: the outer end this much lower (+) or higher (−). */
  tilt: number;
  /** Brow ends relative to the default (− = up). */
  browInner: number;
  browOuter: number;
  mouth: 'smirk' | 'smile' | 'o' | 'flat';
  happyEyes?: boolean;
  sweat?: boolean;
}

const LOOKS: Record<Expression, EyeLook> = {
  neutral: { open: 0.55, irisR: 2.7, tilt: 0, browInner: 0, browOuter: 0, mouth: 'smirk' },
  happy: { open: 0, irisR: 2.7, tilt: 0, browInner: -2.2, browOuter: -1.4, mouth: 'smile', happyEyes: true },
  surprised: { open: 1, irisR: 2.1, tilt: 0, browInner: -4.2, browOuter: -3.4, mouth: 'o' },
  tired: { open: 0.32, irisR: 2.5, tilt: 0.9, browInner: -2.6, browOuter: 1.4, mouth: 'flat', sweat: true },
};

/** How far each blink frame closes the eyes (frame 1 half, 2 shut). */
const BLINK_CLOSE: Record<FaceFrame, number> = { 0: 0, 1: 0.6, 2: 1 };

function shape(p: PathBuilder, fill: string): Shape {
  return { d: p.d, fill, box: { ...p.box } };
}

/** Points of the ellipse (cx, cy, rx, ry) from angle a0 to a1 (rad, screen: 0 = +x, π/2 = down). */
function arcPts(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, steps: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= steps; i += 1) {
    const a = a0 + ((a1 - a0) * i) / steps;
    out.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return out;
}

/**
 * One eye: the white below the lid, the iris (the part below the lid), the lid band, and for the girls the lash
 * flick. `side` +1 = the eye on the viewer's right (character's left), −1 the other. `look` = iris offset (−x).
 */
function eye(ex: number, ey: number, side: 1 | -1, look: EyeLook, close: number, girl: boolean, out: Shape[]) {
  const w = FACE.eyeW;
  const ry = FACE.eyeH;
  const open = look.open * (1 - close);
  const tilt = look.tilt * side;
  if (look.happyEyes) {
    // ∩ closed smiling eyes.
    out.push(shape(path().band(ex - w, ey + 1.2, ex, ey - 3.4, ex + w, ey + 1.2, 1.9, 1.1), INK));
    return;
  }
  // The lid line: from the top of the eye (open 1) down to just below the centre (closed).
  const yTop = ey - ry;
  const yLid = yTop + (1 - open) * (ry * 2 - 0.6);
  if (open > 0.04) {
    const t = Math.max(-1, Math.min(1, (yLid - ey) / ry));
    const a = Math.asin(t);
    // White: the ellipse below the lid line (lid end points on the ellipse), closed along the line.
    const white = arcPts(ex, ey, w, ry, a, Math.PI - a, 10);
    out.push(shape(path().poly(white), EYE_WHITE));
    // Iris: a circle glancing to −x, cut by the lid line and kept inside the eye.
    const ir = look.irisR;
    const ix = ex - 1.3 - (side === 1 ? 0.4 : 0);
    const iy = ey + 0.35;
    const pts = arcPts(ix, iy, ir, ir, 0, Math.PI * 2, 18).map(([x, y]): [number, number] => {
      const yy = Math.max(y, yLid);
      // Inside the eye ellipse vertically.
      const lim = ey + ry * Math.sqrt(Math.max(0, 1 - ((x - ex) / w) ** 2)) - 0.15;
      return [x, Math.min(yy, lim)];
    });
    out.push(shape(path().poly(pts), INK));
  }
  // Lid band (heavy upper lid). Its outer end follows the tilt.
  const outer = ex + side * (w + 0.9);
  const inner = ex - side * (w + 0.2);
  const lidY = open > 0.04 ? yLid : ey + 0.9;
  const sag = open > 0.04 ? -0.5 : 1.3;
  out.push(shape(path().band(inner, lidY + 0.15, ex, lidY + sag - 0.4, outer, lidY - 0.5 + tilt, 1.9, 1.0), INK));
  if (girl) {
    // Lash flick at the outer corner.
    out.push(
      shape(
        path().poly([
          [outer - side * 0.6, lidY - 0.9 + tilt],
          [outer + side * 2.0, lidY - 2.6 + tilt],
          [outer + side * 0.7, lidY + 0.2 + tilt],
        ]),
        INK,
      ),
    );
  }
}

/** The face shapes for an expression and blink frame (the head bone, model units). Pure. */
export function faceShapes(expression: Expression, frame: FaceFrame, skin: string, gender: Gender): Shape[] {
  const look = LOOKS[expression];
  const close = BLINK_CLOSE[frame];
  const girl = gender === 'perempuan';
  const out: Shape[] = [];
  const cx = FACE.cx;
  const ey = FACE.eyeY;
  eye(cx + FACE.eyeR, ey, -1, look, close, girl, out);
  eye(cx + FACE.eyeL, ey, 1, look, close, girl, out);
  // Brows: thick, angled down towards the nose (the confident look), moved by the expression.
  const bi = look.browInner;
  const bo = look.browOuter;
  out.push(shape(path().band(cx - 15.2, ey - 7.6 + bo, cx - 9.5, ey - 7.6 + (bi + bo) / 2 - 0.3, cx - 3.6, ey - 4.6 + bi, 2.5, 1.5), INK));
  out.push(shape(path().band(cx + 15.0, ey - 8.0 + bo, cx + 9.4, ey - 7.8 + (bi + bo) / 2 - 0.3, cx + 3.4, ey - 4.7 + bi, 2.5, 1.5), INK));
  // Mouth.
  const mx = cx + FACE.mouthX;
  const my = FACE.mouthY;
  const lip = mix(skin, '#5A1E14', 0.62);
  switch (look.mouth) {
    case 'smirk':
      out.push(shape(path().band(mx - 3.6, my + 0.1, mx - 0.2, my + 1.4, mx + 3.4, my - 1.0, 1.15, 0.6), lip));
      break;
    case 'smile': {
      const p = path().M(mx - 4.2, my - 1.2).Q(mx, my - 0.4, mx + 4.2, my - 1.4).Q(mx + 3.4, my + 4.2, mx, my + 4.0).Q(mx - 3.6, my + 4.0, mx - 4.2, my - 1.2).Z();
      out.push(shape(p, '#6E1F1A'));
      out.push(shape(path().ellipse(mx + 0.2, my + 2.6, 2.1, 1.1), '#E2705F'));
      break;
    }
    case 'o':
      out.push(shape(path().ellipse(mx, my + 0.6, 1.7, 2.1), '#6E1F1A'));
      break;
    case 'flat':
      out.push(shape(path().band(mx - 3.2, my + 0.6, mx, my - 0.6, mx + 3.0, my + 0.7, 1.0, 0.6), lip));
      break;
  }
  if (look.sweat) {
    // A sweat drop at the temple (tired).
    out.push(shape(path().M(cx + 17.6, ey - 11).Q(cx + 19.6, ey - 6.6, cx + 17.6, ey - 5.6).Q(cx + 15.6, ey - 6.6, cx + 17.6, ey - 11).Z(), '#8FCDEB'));
  }
  return out;
}
