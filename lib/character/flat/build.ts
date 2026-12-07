/**
 * Flat 2D characters (Phase 38): `buildFlatCharacter(spec)` puts the body and the province's costume together. The
 * result is plain data (parts of path strings), so it can be rendered as SVG (render-svg.ts) or on a canvas
 * (render-canvas.ts), compared in tests, and cached by games (build once per racer, pose every frame).
 */
import { skinHex } from '../types';
import type { FaceFrame } from '../blink';
import { footPart, hairParts, handPart, headParts, lowerSleeve, neckPart, part, shape, shinPart, thighPart, upperSleeve } from './body';
import { costumeLoaded, flatCostume } from './costumes';
import { faceShapes } from './face';
import { unionBox } from './path';
import type { Expression, FlatCharacter, FlatCharacterSpec, Part, Shape } from './types';

/** Consecutive shapes with the same paint drawn as one (one fill instead of several; the order is unchanged). */
export function mergeShapes(shapes: readonly Shape[]): Shape[] {
  const out: Shape[] = [];
  const same = (a: Shape['fill'], b: Shape['fill']) => (typeof a === 'string' || typeof b === 'string' ? a === b : a.pattern === b.pattern);
  for (const s of shapes) {
    const last = out[out.length - 1];
    if (last && same(last.fill, s.fill)) out[out.length - 1] = { d: last.d + s.d, fill: last.fill, box: unionBox(last.box, s.box) };
    else out.push(s);
  }
  return out;
}

export function buildFlatCharacter(spec: FlatCharacterSpec): FlatCharacter {
  const skin = skinHex(spec.skinTone);
  const costume = flatCostume(spec.province);
  const c = costume.build({ gender: spec.gender, skin, tint: spec.headwearTint ?? 'default' });
  const ids = new Set(c.parts.map((p) => p.id));
  const parts: Part[] = [];
  parts.push(...hairParts(c.hair));
  parts.push(...headParts(skin, { ears: c.ears }));
  parts.push(neckPart(skin));
  for (const side of ['L', 'R'] as const) {
    // Skin where no sleeve covers the arm.
    if (!ids.has(`sleeveUpper${side}`)) parts.push(part(`armUpper${side}`, side === 'L' ? 'upperArmL' : 'upperArmR', 'arm', shape(upperSleeve(side, 5.2), skin)));
    if (!ids.has(`sleeveLower${side}`)) parts.push(part(`armLower${side}`, side === 'L' ? 'lowerArmL' : 'lowerArmR', 'arm', shape(lowerSleeve(side, 4.8), skin)));
    parts.push(handPart(side, skin));
    if (c.thighs) parts.push(thighPart(side, skin));
    parts.push(shinPart(side, skin));
    parts.push(footPart(side, skin, c.feet.style, c.feet.colour));
  }
  parts.push(...c.parts);
  for (const p of parts) p.shapes = mergeShapes(p.shapes);
  const cache = new Map<string, Shape[]>();
  return {
    spec,
    provisional: !!costume.provisional,
    placeholder: !costumeLoaded(spec.province),
    skin,
    parts,
    dynamic: c.dynamic ?? [],
    patterns: c.patterns ?? [],
    headwearTop: c.headwearTop,
    face: (expression: Expression, frame: FaceFrame) => {
      const key = `${expression}:${frame}`;
      let shapes = cache.get(key);
      if (!shapes) {
        shapes = mergeShapes(faceShapes(expression, frame, skin, spec.gender));
        cache.set(key, shapes);
      }
      return shapes;
    },
  };
}

/**
 * Phase 41: a character built before its costume arrived (`placeholder`, in the plain outfit) is built again once the
 * costume is there; otherwise the same object. Games call it per frame for their figures (a boolean check) and drop the
 * figure's caches when a new object comes back.
 */
export function refreshFlatCharacter(ch: FlatCharacter): FlatCharacter {
  return ch.placeholder && costumeLoaded(ch.spec.province) ? buildFlatCharacter(ch.spec) : ch;
}
