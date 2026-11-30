/**
 * Phase 30: on landscape phones (at most 500 px high, e.g. 844x390 and 740x360) the title card and the reward HUD
 * share one compact top row, the maps frame the archipelago below it, the section fits the viewport (no min-height)
 * and the legend is collapsible.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Map2D from '@/components/jelajah/Map2D';
import { parseProvinceGeo, shapesBounds } from '@/lib/jelajah/geo';
import { FRAME_GAP_PX, frameTopShare, isShortViewport, MAX_FRAME_TOP, SHORT_VIEWPORT_MAX_HEIGHT } from '@/lib/jelajah/map-layout';
import { PALETTES } from '@/lib/jelajah/palette';
import { FRAME_MARGIN, frameMap, screenBox, zoomLimits } from '@/lib/jelajah/paper-camera';
import { lowPolyShapes } from '@/lib/jelajah/paper-map';
import { KNOWN_PROVINCES } from '@/lib/jelajah/provinces';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (p: string) => readFileSync(`${root}${p}`, 'utf8');
const sourceShapes = parseProvinceGeo(JSON.parse(read('public/jelajah/geo/indonesia-provinces.json')), KNOWN_PROVINCES).shapes;
const bounds = shapesBounds(lowPolyShapes(sourceShapes));

describe('frameTopShare (Phase 30)', () => {
  it('short viewports only (the CSS variant `short:` uses the same 500 px)', () => {
    expect(SHORT_VIEWPORT_MAX_HEIGHT).toBe(500);
    expect(isShortViewport(390)).toBe(true);
    expect(isShortViewport(360)).toBe(true);
    expect(isShortViewport(844)).toBe(false);
    expect(read('app/globals.css')).toContain('@custom-variant short (@media (max-height: 500px));');
    expect(frameTopShare(844, { top: 64, height: 780 }, 300)).toBe(0);
  });

  it('keeps the overlay row (plus a gap) free, capped', () => {
    // 844x390: section from 64 to 390 (326 px), overlay row bottom at 64 + 8 + 70.
    expect(frameTopShare(390, { top: 64, height: 326 }, 142)).toBeCloseTo((78 + FRAME_GAP_PX) / 326);
    expect(frameTopShare(360, { top: 64, height: 296 }, 2000)).toBe(MAX_FRAME_TOP);
    expect(frameTopShare(360, { top: 64, height: 296 }, 0)).toBe(0);
  });
});

describe('framing below the overlays (Phase 30)', () => {
  it.each([
    ['844x390', 844, 390 - 64, 0.26],
    ['740x360', 740, 360 - 64, 0.29],
  ] as const)('%s: the whole archipelago fits in the free area below the reserved top, centred there', (_n, w, h, top) => {
    const aspect = w / h;
    const pose = frameMap(bounds, aspect, top);
    const box = screenBox(bounds, pose, aspect)!;
    const limit = 1 - FRAME_MARGIN + 1e-6;
    // NDC y of the overlay's bottom edge: 1 - 2 * top.
    expect(box.maxY).toBeLessThanOrEqual(1 - 2 * top - FRAME_MARGIN + 1e-6);
    expect(box.minY).toBeGreaterThanOrEqual(-limit);
    expect(box.minX).toBeGreaterThanOrEqual(-limit);
    expect(box.maxX).toBeLessThanOrEqual(limit);
    expect(Math.abs((box.maxY + box.minY) / 2 - -top)).toBeLessThan(0.02);
    // Not needlessly small: tight in one direction.
    const tight = box.maxX - box.minX > 2 * (1 - FRAME_MARGIN) - 0.03 || box.maxY - box.minY > 2 * (1 - FRAME_MARGIN) - 2 * top - 0.03;
    expect(tight).toBe(true);
    expect(zoomLimits(bounds, aspect, top).max).toBeGreaterThan(pose.distance);
  });

  it('reservedTop 0 is the Phase 28 framing (whole area, centred)', () => {
    const box = screenBox(bounds, frameMap(bounds, 1440 / 836, 0), 1440 / 836)!;
    expect(Math.abs(box.maxY + box.minY)).toBeLessThan(0.02);
  });

  it('Map2D grows its view upwards by the reserved share', () => {
    const props = {
      shapes: sourceShapes,
      summaryByKode: new Map(),
      hoveredKode: null,
      selectedKode: null,
      palette: PALETTES.light,
      onHover: () => {},
      onSelect: () => {},
    };
    const viewBox = (html: string) => html.match(/viewBox="([^"]+)"/)![1].split(' ').map(Number);
    const [, y0, , h0] = viewBox(renderToStaticMarkup(createElement(Map2D, props)));
    const [, y1, , h1] = viewBox(renderToStaticMarkup(createElement(Map2D, { ...props, frameTop: 0.25 })));
    expect(h1).toBeCloseTo(h0 / 0.75, 5);
    expect(y0 + h0).toBeCloseTo(y1 + h1, 5); // same bottom edge: the extra space is above the map
  });
});

describe('hub layout on short viewports (Phase 30)', () => {
  const src = read('components/jelajah/JelajahHub.tsx');

  it('the section fits the viewport (no min-height there)', () => {
    // No min-height there, and the sticky header is 65 px (64 + its 1 px border): 1 px less on EVERY viewport
    // (Phase 33; the tall-viewport overflow), so there is no unprefixed 100dvh-4rem height left.
    expect(src).toMatch(/h-\[calc\(100dvh-4rem-1px\)\] min-h-\[440px\][^"]*short:min-h-0/);
    expect(src).not.toMatch(/[" ]h-\[calc\(100dvh-4rem\)\]/);
  });

  it('the HUD is one compact row there (hub only; the province scene keeps its HUD)', () => {
    expect(src).toContain('<RewardHud quests={quests} compactOnShort />');
    const hud = read('components/jelajah/RewardHud.tsx');
    expect(hud).toContain("c('short:flex short:w-auto short:items-center");
    expect(hud).toContain('{SIMULATION_LABEL}'); // the simulation label stays visible in the compact row
    expect(read('components/jelajah/ProvinceExperience.tsx')).not.toContain('compactOnShort');
  });

  it('title card and HUD in one compact row that the maps keep free', () => {
    expect(src).toContain('short:flex-row');
    expect(src).toMatch(/ref=\{overlayRef\}/);
    expect(src).toContain('frameTopShare(window.innerHeight');
    expect(src).toMatch(/onSelect,\s+frameTop,/);
    expect(src).toContain('short:hidden">Pilih provinsi');
  });

  it('the legend is reachable through a "Legenda" toggle on short viewports', async () => {
    expect(src).toContain('aria-controls="jelajah-legend"');
    expect(src).toContain('aria-expanded={legendOpen}');
    const { JelajahHub } = await import('@/components/jelajah/JelajahHub');
    const html = renderToStaticMarkup(createElement(JelajahHub));
    expect(html).toContain('id="jelajah-legend"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('Legenda');
    expect(html).toMatch(/id="jelajah-legend" class="[^"]*short:hidden/);
  }, 20_000);
});
