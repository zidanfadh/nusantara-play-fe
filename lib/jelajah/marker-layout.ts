/**
 * Phase 43 (boss): the map flags carry the province names ("★ Jawa Tengah"), which are longer than the old
 * "★ Desa". Pure layout rule, used by both maps and by the tests: every flag starts with the full name; a flag that
 * overlaps another flag, another marker's pole or an avoided rectangle (the HUD) switches to its short form
 * ("★ Jateng"); two flags that still overlap are separated by raising the pole of the higher one. Never hidden.
 *
 * Coordinates are screen pixels of the map's container. A marker's anchor (x, y) is the foot of its pole; the flag
 * hangs right of the pole: left = x + `left`, its bottom `foot + pole + lift` above the anchor.
 */

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface MarkerInput {
  kode: string;
  x: number;
  y: number;
  visible: boolean;
  /** Flag widths in px at full length and in the short form (equal when there is no short form). */
  fullWidth: number;
  shortWidth: number;
}

export interface MarkerMetrics {
  /** Flag height, px. */
  flagHeight: number;
  /** Pole height and the dot under it, px (the flag's bottom sits this far above the anchor). */
  pole: number;
  /** Flag left edge relative to the anchor, px. */
  left: number;
  /** Minimum free space between flags, px. */
  gap: number;
}

export interface MarkerPlacement {
  kode: string;
  form: 'full' | 'short';
  /** Extra pole height, px (0 = the normal pole). */
  lift: number;
}

export function flagRect(m: MarkerInput, metrics: MarkerMetrics, form: 'full' | 'short', lift: number): Rect {
  const width = form === 'short' ? m.shortWidth : m.fullWidth;
  const bottom = m.y - metrics.pole - lift;
  return { left: m.x + metrics.left, right: m.x + metrics.left + width, top: bottom - metrics.flagHeight, bottom };
}

/** The pole (and the dot at its foot) of a marker: from the flag's bottom down to the anchor, 2 px wide. */
export function poleRect(m: MarkerInput, metrics: MarkerMetrics, lift: number): Rect {
  return { left: m.x - 2, right: m.x + 2, top: m.y - metrics.pole - lift, bottom: m.y };
}

export function overlaps(a: Rect, b: Rect, gap = 0): boolean {
  return a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap;
}

const MAX_PASSES = 8;

export function layoutMarkers(
  markers: readonly MarkerInput[],
  metrics: MarkerMetrics,
  avoid: readonly Rect[] = [],
): MarkerPlacement[] {
  const form = markers.map((): 'full' | 'short' => 'full');
  const lift = markers.map(() => 0);
  const rect = (i: number) => flagRect(markers[i], metrics, form[i], lift[i]);
  const live = markers.map((m, i) => (m.visible ? i : -1)).filter((i) => i >= 0);

  const pole = (i: number) => poleRect(markers[i], metrics, lift[i]);

  // 1. Shorten every flag that collides (with a flag, another marker's pole or an avoided rectangle) and has a
  //    shorter form.
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    let changed = false;
    for (const i of live) {
      if (form[i] === 'short' || markers[i].shortWidth >= markers[i].fullWidth) continue;
      const r = rect(i);
      const hit =
        avoid.some((a) => overlaps(r, a)) ||
        live.some((j) => j !== i && (overlaps(r, rect(j), metrics.gap) || overlaps(r, pole(j))));
      if (hit) {
        form[i] = 'short';
        changed = true;
      }
    }
    if (!changed) break;
  }

  // 2. Flags that still overlap: raise the higher one (smaller anchor y) above the other, top to bottom. A flag still
  //    across another marker's pole is raised above that marker's flag (its own pole then stays left of that flag).
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    let changed = false;
    for (const i of live) {
      for (const j of live) {
        if (i === j) continue;
        const a = rect(i);
        const b = rect(j);
        if (!overlaps(a, b, metrics.gap)) {
          if (overlaps(a, pole(j))) {
            lift[i] += a.bottom - b.top + metrics.gap;
            changed = true;
          }
          continue;
        }
        // The higher anchor goes up; ties by input order.
        const upper = markers[i].y < markers[j].y || (markers[i].y === markers[j].y && i < j) ? i : j;
        const other = upper === i ? b : a;
        const own = upper === i ? a : b;
        lift[upper] += own.bottom - other.top + metrics.gap;
        changed = true;
      }
    }
    if (!changed) break;
  }

  return markers.map((m, i) => ({ kode: m.kode, form: form[i], lift: Math.round(lift[i]) }));
}
