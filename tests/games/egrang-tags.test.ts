import { describe, expect, it } from 'vitest';
import { computeView, finishBannerRect, toScreen } from '@/components/games/egrang/render';
import { overlapArea, placeTag } from '@/components/games/egrang/tag-place';
import { createWorld } from '@/lib/games/egrang/engine';

describe('egrang name tags keep off the banner and the HUD (Phase 39, from the Phase 38 report)', () => {
  it('a tag that is clear stays above the head', () => {
    const r = { x: 100, y: 100, w: 60, h: 18 };
    expect(placeTag(r, [{ x: 300, y: 0, w: 50, h: 50 }], 800, 400)).toEqual(r);
  });

  it('a tag over the HUD moves below it; over the banner, below or beside it', () => {
    const hud = { x: 6, y: 6, w: 832, h: 44 };
    const t = placeTag({ x: 400, y: 20, w: 72, h: 18 }, [hud], 844, 300);
    expect(overlapArea(t, hud)).toBe(0);
    expect(t.y).toBe(hud.y + hud.h + 3);
    const banner = { x: 380, y: 60, w: 120, h: 40 };
    const b = placeTag({ x: 410, y: 70, w: 60, h: 18 }, [banner, hud], 844, 300);
    expect(overlapArea(b, banner) + overlapArea(b, hud)).toBe(0);
  });

  it('stays inside the canvas', () => {
    const t = placeTag({ x: -20, y: -10, w: 60, h: 18 }, [], 300, 200);
    expect(t.x).toBeGreaterThanOrEqual(4);
    expect(t.y).toBeGreaterThanOrEqual(0);
  });

  it.each(['bambu', 'batok'] as const)('%s: at the finish, landscape phone and portrait, neither tag overlaps a banner or the HUD', (variant) => {
    const world = createWorld(variant, 1);
    for (const [w, h] of [
      [844, 260],
      [390, 560],
      [1440, 700],
    ]) {
      const view = computeView(w, h, variant);
      const hud = { x: 6, y: 6, w: w - 12, h: h <= 300 ? 34 : 44 };
      for (const dx of [-1.5, -0.5, 0, 0.6, 1.5]) {
        const cam = world.track.length + dx;
        const avoid = [finishBannerRect(view, world.track, cam, 0), finishBannerRect(view, world.track, cam, 1), hud];
        for (const row of [1, 4]) {
          const [x, y] = toScreen(view, cam, world.track.length + dx, row, 2, world.track);
          const t = placeTag({ x: x - 36, y: y - 18, w: 72, h: 18 }, avoid, w, h);
          const hit = avoid.reduce((s, a) => s + overlapArea(t, a), 0);
          expect(hit, `${w}x${h} dx ${dx} row ${row}`).toBe(0);
        }
      }
    }
  });
});
