import { describe, expect, it } from 'vitest';
import { composePlate, drawDish, drawFood, drawPlate, shadeOf, trayArt } from '@/components/games/dapur-rasa/food-art';
import { FALLBACK_LOOK, WARUNG_LOOKS, drawWarung, warungLook } from '@/components/games/dapur-rasa/warung-art';
import { MIN_TAP, computeLayout, overlaps, type Rect } from '@/lib/games/dapur-rasa/layout';
import { MENUS, PROVINCES } from '@/lib/games/dapur-rasa/texts';

/** Records the canvas calls (node has no canvas). Any stroke call is an outline: forbidden by the art style. */
function fakeCtx() {
  const calls: Record<string, number> = {};
  const fills: string[] = [];
  const count = (n: string) => () => {
    calls[n] = (calls[n] ?? 0) + 1;
  };
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save: count('save'),
    restore: count('restore'),
    beginPath: count('beginPath'),
    moveTo: count('moveTo'),
    lineTo: count('lineTo'),
    quadraticCurveTo: count('quadraticCurveTo'),
    closePath: count('closePath'),
    ellipse: (...a: number[]) => {
      count('ellipse')();
      for (const v of a) if (!Number.isFinite(v)) throw new Error('non-finite ellipse argument');
      if (a[2] < 0 || a[3] < 0) throw new Error('negative radius');
    },
    fillRect: count('fillRect'),
    fill: () => {
      count('fill')();
      fills.push(String(ctx.fillStyle));
    },
    stroke: count('stroke'),
    strokeRect: count('strokeRect'),
    fillText: count('fillText'),
    measureText: (t: string) => ({ width: t.length * 7 }),
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls, fills };
}

describe('Dapur Rasa food art (Phase 39)', () => {
  it.each(PROVINCES)('%s: every component, tray and dish draws in flat fills (no stroke)', (slug) => {
    const menu = MENUS[slug];
    for (const c of menu.components) {
      const { ctx, calls } = fakeCtx();
      drawFood(ctx, c.art, 50, 50, 40);
      expect(calls.fill, c.id).toBeGreaterThan(2);
      expect(calls.stroke ?? 0, c.id).toBe(0);
    }
    menu.trays.forEach((t, i) => {
      const art = trayArt(menu, i);
      expect(art, t.label).toBeTruthy();
      const { ctx, calls } = fakeCtx();
      drawFood(ctx, art!, 50, 50, 40);
      expect(calls.fill).toBeGreaterThan(2);
      expect(calls.stroke ?? 0).toBe(0);
    });
    for (const d of menu.dishes) {
      const { ctx, calls, fills } = fakeCtx();
      drawDish(ctx, menu, d.id, 60, 60, 80);
      expect(calls.fill, d.id).toBeGreaterThan(8);
      expect(calls.stroke ?? 0, d.id).toBe(0);
      expect(new Set(fills).size, d.id).toBeGreaterThan(3);
    }
  });

  it.each(PROVINCES)('%s: every dish composes inside its box, one placed item per component', (slug) => {
    const menu = MENUS[slug];
    for (const d of menu.dishes) {
      const order = [...d.components].sort((a, b) => (menu.components.find((c) => c.id === a)?.role === 'base' ? -1 : 0) - (menu.components.find((c) => c.id === b)?.role === 'base' ? -1 : 0));
      const { placed } = composePlate(menu, order);
      expect(placed).toHaveLength(d.components.length);
      for (const p of placed) {
        expect(Math.abs(p.x) + p.size / 2, `${d.id}`).toBeLessThanOrEqual(0.62);
        expect(Math.abs(p.y) + p.size / 2, `${d.id}`).toBeLessThanOrEqual(0.62);
      }
    }
  });

  it('an empty plate and partial plates draw', () => {
    const menu = MENUS['jawa-tengah'];
    const { ctx, calls } = fakeCtx();
    drawPlate(ctx, menu, [], 50, 50, 80);
    expect(calls.fill).toBeGreaterThan(1);
    drawPlate(ctx, menu, ['nasi'], 50, 50, 80);
    drawPlate(ctx, menu, ['bumbu-kacang', 'bumbu-kacang', 'bumbu-kacang', 'bumbu-kacang'], 50, 50, 80);
    expect(calls.stroke ?? 0).toBe(0);
  });

  it('shadeOf lightens and darkens hex colours', () => {
    expect(shadeOf('#808080', 0.5)).toBe('#c0c0c0');
    expect(shadeOf('#808080', -0.5)).toBe('#404040');
    expect(shadeOf('rgba(0,0,0,0.5)', 0.3)).toBe('rgba(0,0,0,0.5)');
  });
});

describe('Dapur Rasa warung art (Phase 39)', () => {
  it('one look per province with a distinct awning and house, and a generic fallback', () => {
    for (const slug of PROVINCES) expect(WARUNG_LOOKS[slug], slug).toBeTruthy();
    expect(new Set(PROVINCES.map((p) => WARUNG_LOOKS[p].awning.join())).size).toBe(PROVINCES.length);
    expect(new Set(PROVINCES.map((p) => WARUNG_LOOKS[p].house)).size).toBe(PROVINCES.length);
    expect(warungLook('jawa-barat')).toBe(FALLBACK_LOOK);
    expect(warungLook(null)).toBe(FALLBACK_LOOK);
  });

  it.each([
    [390, 700],
    [844, 300],
    [1440, 760],
  ])('every warung (and the fallback) draws at %ix%i in both themes without outlines', (w, h) => {
    for (const slug of [...PROVINCES, null]) {
      const menu = slug ? MENUS[slug] : null;
      const L = computeLayout(w, h, menu?.trays.length ?? 7, menu?.stations.length ?? 2);
      for (const dark of [false, true]) {
        const { ctx, calls } = fakeCtx();
        drawWarung(ctx, menu, L, dark, slug ?? 'jawa-barat');
        expect(calls.fill + calls.fillRect).toBeGreaterThan(40);
        expect(calls.stroke ?? 0).toBe(0);
        expect(calls.strokeRect ?? 0).toBe(0);
        if (menu) expect(calls.fillText).toBeGreaterThanOrEqual(menu.trays.length + menu.stations.length + 1);
      }
    }
  });
});

describe('Dapur Rasa layout (Phase 39)', () => {
  const inside = (r: Rect, w: number, h: number) => r.x >= 0 && r.y >= 0 && r.x + r.w <= w + 0.5 && r.y + r.h <= h + 0.5;

  it.each([
    ['portrait phone', 390, 680],
    ['small phone', 360, 600],
    ['landscape phone', 844, 300],
    ['desktop', 1440, 760],
  ] as const)('%s: targets at least 44 px, nothing overlaps, everything on screen', (_, w, h) => {
    for (const slug of PROVINCES) {
      const m = MENUS[slug];
      for (const [stoves, plates] of [[m.stations.length, 1], [m.stations.length + 1, 2]]) {
        const L = computeLayout(w, h, m.trays.length, stoves, plates);
        const targets = [...L.trays, ...L.stations, L.trash, ...L.plates];
        expect(L.trays).toHaveLength(m.trays.length);
        expect(L.stations).toHaveLength(stoves);
        expect(L.plates).toHaveLength(plates);
        for (const r of targets) {
          expect(inside(r, w, h), `${slug} ${plates} ${JSON.stringify(r)}`).toBe(true);
          expect(Math.min(r.w, r.h), `${slug} ${plates} ${JSON.stringify(r)}`).toBeGreaterThanOrEqual(MIN_TAP);
        }
        for (let i = 0; i < targets.length; i += 1) for (let j = i + 1; j < targets.length; j += 1) expect(overlaps(targets[i], targets[j]), `${slug} ${plates} ${i} ${j}`).toBe(false);
        for (const s of L.seats) {
          expect(inside(s.bubble, w, h)).toBe(true);
          expect(s.bubble.y + s.bubble.h).toBeLessThan(L.counter.y);
          for (const t of targets) expect(overlaps(s.hit, t)).toBe(false);
        }
        expect(L.portrait).toBe(w / h < 0.85);
      }
    }
  });

  it('portrait: two tray rows with the bin in the free slot; landscape: one row', () => {
    const p = computeLayout(390, 680, 7, 2);
    expect(new Set(p.trays.map((t) => t.y)).size).toBe(2);
    expect(p.trash.y).toBeGreaterThan(p.shelf.y);
    const l = computeLayout(844, 300, 7, 2);
    expect(new Set(l.trays.map((t) => t.y)).size).toBe(1);
    expect(l.trash.y).toBeLessThan(l.shelf.y);
  });
});
