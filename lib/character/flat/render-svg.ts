/**
 * Flat 2D characters (Phase 38): a posed character as a static SVG string (UI badges, the character page's still
 * picture, the dev gallery). No DOM needed (server rendering and tests). Every pattern id carries `uid`, so several
 * characters can share a page.
 */
import { n, type Box } from './path';
import { drawList } from './scene';
import type { FlatCharacter, FlatPose, Paint } from './types';

export interface SvgOptions {
  /** Prefix for the pattern ids (unique per SVG on a page). */
  uid?: string;
  /** The visible area in model units; default = the whole figure with its headwear. */
  viewBox?: Box;
  /** Mirror (face to the other side). */
  flip?: boolean;
  /** Accessible name; without it the SVG is aria-hidden. */
  label?: string;
  className?: string;
  width?: number | string;
  height?: number | string;
}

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

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fillOf(paint: Paint, uid: string): string {
  return typeof paint === 'string' ? paint : `url(#${uid}-${paint.pattern})`;
}

export interface SvgModel {
  viewBox: string;
  /** Wrap the groups in a mirror (`scale(-1 1)`). */
  flip: boolean;
  patterns: { id: string; w: string; h: string; bg: string; transform?: string; shapes: { d: string; fill: string }[] }[];
  groups: { transform: string; paths: { d: string; fill: string }[] }[];
}

/** The posed character as plain SVG data (the string renderer and the React component both use it). */
export function flatSvgModel(ch: FlatCharacter, pose: FlatPose = {}, o: SvgOptions = {}): SvgModel {
  const uid = (o.uid ?? 'fc').replace(/[^A-Za-z0-9_-]/g, '');
  const box = o.viewBox ?? figureBox(ch);
  const x0 = o.flip ? -box.x1 : box.x0;
  const items = drawList(ch, pose);
  const used = new Set<string>();
  for (const it of items) for (const s of it.shapes) if (typeof s.fill !== 'string') used.add(s.fill.pattern);
  return {
    viewBox: `${n(x0)} ${n(box.y0)} ${n(box.x1 - box.x0)} ${n(box.y1 - box.y0)}`,
    flip: !!o.flip,
    patterns: ch.patterns
      .filter((p) => used.has(p.id))
      .map((p) => ({ id: `${uid}-${p.id}`, w: n(p.w), h: n(p.h), bg: p.bg, transform: p.scale ? `scale(${n(p.scale)})` : undefined, shapes: p.shapes })),
    groups: items.map((it) => ({
      transform: `matrix(${it.mat.map(n).join(' ')})`,
      paths: it.shapes.map((s) => ({ d: s.d, fill: fillOf(s.fill, uid) })),
    })),
  };
}

/** The SVG markup of a posed character. */
export function flatCharacterSvg(ch: FlatCharacter, pose: FlatPose = {}, o: SvgOptions = {}): string {
  const m = flatSvgModel(ch, pose, o);
  const defs = m.patterns
    .map((p) => `<pattern id="${p.id}" patternUnits="userSpaceOnUse" width="${p.w}" height="${p.h}"${p.transform ? ` patternTransform="${p.transform}"` : ''}><rect width="${p.w}" height="${p.h}" fill="${p.bg}"/>${p.shapes.map((s) => `<path d="${s.d}" fill="${s.fill}"/>`).join('')}</pattern>`)
    .join('');
  const body = m.groups.map((g) => `<g transform="${g.transform}">${g.paths.map((p) => `<path d="${p.d}" fill="${p.fill}"/>`).join('')}</g>`).join('');
  const a11y = o.label ? `role="img" aria-label="${esc(o.label)}"` : 'aria-hidden="true"';
  const size = `${o.width !== undefined ? ` width="${o.width}"` : ''}${o.height !== undefined ? ` height="${o.height}"` : ''}`;
  const cls = o.className ? ` class="${esc(o.className)}"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${m.viewBox}"${size}${cls} ${a11y} focusable="false">${defs ? `<defs>${defs}</defs>` : ''}<g${m.flip ? ' transform="scale(-1 1)"' : ''}>${body}</g></svg>`;
}
