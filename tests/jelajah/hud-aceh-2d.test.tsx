/**
 * Phase 31: on the 2d tier at desktop size (1440x900) the stacked title card + reward HUD covered the Aceh flag
 * (Phase 30 cleanup list). The 2d tier now keeps the overlay's height free from desktop width (frameTop, the Phase 30
 * mechanism): the flag lands below the overlay, and the map keeps its scale (it is width-limited there).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Map2D from '@/components/jelajah/Map2D';
import type { ProvinceSummary } from '@/lib/jelajah/data';
import { parseProvinceGeo } from '@/lib/jelajah/geo';
import { DESKTOP_MIN_WIDTH, frameTopShare, reservesFrameTop } from '@/lib/jelajah/map-layout';
import { PALETTES } from '@/lib/jelajah/palette';
import { KNOWN_PROVINCES } from '@/lib/jelajah/provinces';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (p: string) => readFileSync(`${root}${p}`, 'utf8');
const shapes = parseProvinceGeo(JSON.parse(read('public/jelajah/geo/indonesia-provinces.json')), KNOWN_PROVINCES).shapes;
const summaryByKode = new Map<string, ProvinceSummary>(
  KNOWN_PROVINCES.map((p) => [p.kode, { kode: p.kode, nama: p.nama, slug: p.kode, protCount: 0, prots: [] }]),
);

/** 1440x900 with the 64 px sticky header: the map section. */
const SECTION = { top: 64, width: 1440, height: 836 };

function render(frameTop: number) {
  return renderToStaticMarkup(
    createElement(Map2D, {
      shapes,
      summaryByKode,
      hoveredKode: null,
      selectedKode: null,
      palette: PALETTES.light,
      onHover: () => {},
      onSelect: () => {},
      frameTop,
    }),
  );
}

/** Screen position (px from the section top) of the top of the Aceh flag and the map scale (px per unit), "meet". */
function acehFlag(html: string) {
  const [vx, vy, vw, vh] = html.match(/viewBox="([^"]+)"/)![1].split(' ').map(Number);
  const scale = Math.min(SECTION.width / vw, SECTION.height / vh);
  const offY = (SECTION.height - vh * scale) / 2;
  const offX = (SECTION.width - vw * scale) / 2;
  const m = html.match(/<g transform="translate\(([-\d.e]+) ([-\d.e]+)\) scale\(([-\d.e]+)\)"[^>]*data-marker2d="11"/)!;
  const [x, y, s] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const flagTopUnits = y - 2.65 * s; // the flag rect starts at y = -2.65 (Map2D)
  const flagRightUnits = x + 3.7 * s;
  return {
    top: offY + (flagTopUnits - vy) * scale,
    left: offX + (x - vx) * scale,
    right: offX + (flagRightUnits - vx) * scale,
    scale,
  };
}

describe('2d tier: the reward HUD no longer covers the Aceh flag (Phase 31)', () => {
  it('reserves the overlay height on the 2d tier from desktop width only', () => {
    expect(reservesFrameTop(900, { innerWidth: 1440, tier: '2d' })).toBe(true);
    expect(reservesFrameTop(900, { innerWidth: DESKTOP_MIN_WIDTH, tier: '2d' })).toBe(true);
    expect(reservesFrameTop(844, { innerWidth: 390, tier: '2d' })).toBe(false); // portrait phone: unchanged
    expect(reservesFrameTop(900, { innerWidth: 1440, tier: 'full' })).toBe(false); // 3D tiers: unchanged
    expect(reservesFrameTop(900, { innerWidth: 1440, tier: 'lite' })).toBe(false);
    expect(reservesFrameTop(390, { innerWidth: 844, tier: 'full' })).toBe(true); // Phase 30 short viewports
    expect(frameTopShare(900, SECTION, 300, { innerWidth: 1440, tier: 'full' })).toBe(0);
  });

  // Overlay bottoms from a compact HUD to a tall one (title card ~60 px + gap + HUD with Paspor and Misi).
  it.each([220, 260, 300, 340])('overlay bottom at %i px: the flag is below it, the map keeps (almost) its size', (overlayBottom) => {
    const before = acehFlag(render(0));
    const share = frameTopShare(900, SECTION, overlayBottom, { innerWidth: 1440, tier: '2d' });
    expect(share).toBeGreaterThan(0);
    const after = acehFlag(render(share));
    const overlayInSection = overlayBottom - SECTION.top;
    expect(after.top).toBeGreaterThan(overlayInSection);
    // Width-limited up to ~300 px: same scale, only moved down; a taller overlay costs at most 5 % of the size.
    if (overlayBottom <= 300) expect(after.scale).toBeCloseTo(before.scale, 6);
    expect(after.scale).toBeGreaterThan(before.scale * 0.95);
  });

  it('the bug it fixes: without the reservation the flag sat under a tall overlay', () => {
    const before = acehFlag(render(0));
    expect(before.top).toBeLessThan(340 - SECTION.top);
    expect(before.left).toBeLessThan(400); // the overlay column is on the left, where Aceh is
  });

  it('the hub passes the tier and the width to frameTopShare and measures again when the tier changes', () => {
    const src = read('components/jelajah/JelajahHub.tsx');
    expect(src).toMatch(/frameTopShare\(window\.innerHeight, [\s\S]*?innerWidth: window\.innerWidth,\s*tier,/);
    expect(src).toMatch(/window\.removeEventListener\('resize', measure\);\s*};\s*}, \[tier\]\);/);
  });
});
