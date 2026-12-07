/**
 * Flat 2D characters: the figure's boxes in model units (Phase 41: moved out of render-svg.ts so the canvas renderer
 * does not pull the SVG renderer into the games' bundles; render-svg.ts re-exports them).
 */
import type { Box } from './path';
import type { FlatCharacter } from './types';

/** The whole figure: feet to the headwear's top, with a little room for raised arms. */
export function figureBox(ch: FlatCharacter): Box {
  return { x0: -32, y0: -103 - ch.headwearTop, x1: 32, y1: 1.5 };
}

/** Head and shoulders (badges). */
export function bustBox(ch: FlatCharacter): Box {
  // At least 10 units above the skull for hair (spiky locks, a bun) when there is no headwear.
  const top = -103 - Math.max(ch.headwearTop, 10);
  const h = -48 - top;
  return { x0: -h / 2, y0: top, x1: h / 2, y1: top + h };
}
