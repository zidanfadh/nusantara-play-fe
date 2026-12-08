/** Phase 43: the map flags with province names never overlap each other or the HUD, and are never hidden. */
import { describe, expect, it } from 'vitest';
import { flagRect, layoutMarkers, overlaps, type MarkerInput } from '@/lib/jelajah/marker-layout';

const M = { flagHeight: 16, pole: 20, left: -1, gap: 3 };
const marker = (kode: string, x: number, y: number, full = 100, short = 50): MarkerInput => ({
  kode,
  x,
  y,
  visible: true,
  fullWidth: full,
  shortWidth: short,
});

function assertClear(markers: MarkerInput[], avoid = [] as Parameters<typeof layoutMarkers>[2]) {
  const layout = layoutMarkers(markers, M, avoid);
  const rects = layout.flatMap((p, i) => (markers[i].visible ? [flagRect(markers[i], M, p.form, p.lift)] : []));
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) expect(overlaps(rects[i], rects[j]), `${i}/${j}`).toBe(false);
  }
  return layout;
}

describe('layoutMarkers', () => {
  it('keeps full names when nothing collides', () => {
    const layout = assertClear([marker('a', 0, 100), marker('b', 300, 100)]);
    expect(layout.map((p) => [p.form, p.lift])).toEqual([
      ['full', 0],
      ['full', 0],
    ]);
  });

  it('shortens only as many colliding flags as needed (in order), never the free ones', () => {
    const layout = assertClear([marker('a', 0, 100), marker('b', 70, 100), marker('c', 500, 100)]);
    expect(layout.map((p) => p.form)).toEqual(['short', 'full', 'full']);
    const both = assertClear([marker('a', 0, 100), marker('b', 30, 100)]);
    expect(both.map((p) => p.form)).toEqual(['short', 'short']);
    expect(layout.every((p) => p.lift === 0)).toBe(true);
  });

  it('raises the higher pole when the short forms still collide', () => {
    const layout = assertClear([marker('a', 0, 100), marker('b', 10, 110)]);
    expect(layout[0].form).toBe('short');
    expect(layout[0].lift).toBeGreaterThan(0);
    expect(layout[1].lift).toBe(0);
  });

  it('a name without a short form keeps it and the other flag adapts', () => {
    const layout = assertClear([marker('aceh', 0, 100, 40, 40), marker('b', 30, 100)]);
    expect(layout[0].form).toBe('full');
  });

  it('shortens a flag under the HUD and ignores hidden markers', () => {
    const hud = [{ left: 0, top: 0, right: 200, bottom: 70 }];
    const layout = assertClear([marker('a', 120, 100), { ...marker('b', 120, 100), visible: false }], hud);
    expect(layout[0].form).toBe('short');
    expect(layout[1].form).toBe('full');
  });
});
