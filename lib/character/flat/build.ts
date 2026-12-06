/**
 * Flat 2D characters (Phase 38): `buildFlatCharacter(spec)` puts the body and the province's costume together. The
 * result is plain data (parts of path strings), so it can be rendered as SVG (render-svg.ts) or on a canvas
 * (render-canvas.ts), compared in tests, and cached by games (build once per racer, pose every frame).
 */
import { skinHex } from '../types';
import type { FaceFrame } from '../blink';
import { footPart, hairParts, handPart, headParts, lowerSleeve, neckPart, part, shape, shinPart, thighPart, upperSleeve } from './body';
import { flatCostume } from './costumes';
import { faceShapes } from './face';
import type { Expression, FlatCharacter, FlatCharacterSpec, Part, Shape } from './types';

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
  const cache = new Map<string, Shape[]>();
  return {
    spec,
    provisional: !!costume.provisional,
    skin,
    parts,
    dynamic: c.dynamic ?? [],
    patterns: c.patterns ?? [],
    headwearTop: c.headwearTop,
    face: (expression: Expression, frame: FaceFrame) => {
      const key = `${expression}:${frame}`;
      let shapes = cache.get(key);
      if (!shapes) {
        shapes = faceShapes(expression, frame, skin, spec.gender);
        cache.set(key, shapes);
      }
      return shapes;
    },
  };
}
