/**
 * Phase 34: the concept film's final scene (scene 8 "mulai") shows the wordmark in solid cream #FEF3E2 (no gradient),
 * also on its reduced-motion still; its contrast on the scene's backdrop is tested. Scene 3, the bumper and the site
 * keep their wordmarks.
 */
import { readFileSync } from 'node:fs';
import { motionValue } from 'framer-motion';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MulaiScene } from '@/components/jelajah/concept/scenes/MulaiScene';
import { SITE_NAME } from '@/lib/brand';
import { CONCEPT_SCENES } from '@/lib/jelajah/concept/script';
import { backdropAtGlyphEdge, blendHex, FINAL_WORDMARK, lightestBackdrop, MULAI_BACKDROP } from '@/lib/jelajah/concept/wordmark';
import { contrastRatio } from '@/lib/theme/tokens';

const SCENE = CONCEPT_SCENES.find((s) => s.id === 'mulai')!;

function render(still: boolean, layout: 'portrait' | 'landscape' | 'desktop' = 'desktop') {
  return renderToStaticMarkup(<MulaiScene lt={motionValue(SCENE.duration / 2)} layout={layout} still={still} canvas={false} onStart={() => {}} />);
}

describe('scene 8 wordmark', () => {
  it.each([false, true])('is solid cream without a gradient (still = %s), in every layout', (still) => {
    for (const layout of ['portrait', 'landscape', 'desktop'] as const) {
      const html = render(still, layout);
      expect(html).toContain('data-logotype="cream"');
      expect(html).toContain('nl-logotype-cream');
      expect(html).not.toContain('nl-logotype-gradient');
      expect(html).toContain(SITE_NAME);
      expect(html).toContain('text-shadow:0 0 18px rgba(42, 26, 14, 0.55)');
    }
  });

  it('the CSS class is solid brand cream (#FEF3E2), no background-clip gradient', () => {
    const css = readFileSync('app/globals.css', 'utf8');
    expect(css).toMatch(/--nl-brand-cream: #FEF3E2;/);
    expect(css).toMatch(/\.nl-logotype-cream \{ color: var\(--nl-brand-cream\); \}/);
    expect(css).not.toMatch(/nl-logotype-cream[^{]*\{[^}]*background/);
    expect(FINAL_WORDMARK.color).toBe('#FEF3E2');
  });

  it('the backdrop numbers are the ones MulaiScene.tsx and the kawung pattern really use', () => {
    const scene = readFileSync('components/jelajah/concept/scenes/MulaiScene.tsx', 'utf8');
    expect(scene).toContain('radial-gradient(90% 75% at 50% 42%, #D4621A 0%');
    expect(scene).toContain('rgba(255,230,168,0.55)');
    expect(scene).toMatch(/opacity-25/);
    expect(scene).toContain('fill="url(#cv-kawung-cream)" opacity="0.1"');
    const kit = readFileSync('components/jelajah/concept/scene-kit.tsx', 'utf8');
    expect(kit).toContain("kawung('cv-kawung-cream', '#FBEFD5', 0.5)");
    expect(MULAI_BACKDROP.rays.alpha).toBeCloseTo(0.1375, 9);
    expect(MULAI_BACKDROP.kawung.alpha).toBeCloseTo(0.05, 9);
  });

  it('contrast: at least 3:1 (large text) at every glyph edge on the lightest backdrop, thanks to the halo', () => {
    const centre = contrastRatio(FINAL_WORDMARK.color, MULAI_BACKDROP.centre);
    const worst = contrastRatio(FINAL_WORDMARK.color, lightestBackdrop());
    const withHalo = contrastRatio(FINAL_WORDMARK.color, backdropAtGlyphEdge());
    // Recorded for the report: the plain centre passes, a ray over it does not, the halo fixes it.
    expect(centre).toBeGreaterThan(3);
    expect(worst).toBeLessThan(3);
    expect(withHalo).toBeGreaterThanOrEqual(3);
    expect({ centre: +centre.toFixed(2), worst: +worst.toFixed(2), withHalo: +withHalo.toFixed(2) }).toMatchInlineSnapshot(`
      {
        "centre": 3.44,
        "withHalo": 4.31,
        "worst": 2.78,
      }
    `);
  });

  it('blendHex composites like the browser', () => {
    expect(blendHex('#000000', '#FFFFFF', 0.5)).toBe('#808080');
    expect(blendHex('#D4621A', '#2A1A0E', 0)).toBe('#D4621A');
  });
});

describe('the other wordmarks are unchanged', () => {
  it('scene 3 keeps its letters in the terracotta → amber gradient', () => {
    const src = readFileSync('components/jelajah/concept/scenes/NusantaraScene.tsx', 'utf8');
    expect(src).toContain("backgroundImage: 'linear-gradient(180deg, #D4621A 18%, #F4AE52 88%)'");
  });

  it('the bumper and the site use their own variants; only scene 8 uses `cream`', () => {
    const bumper = readFileSync('components/jelajah/bumper/BrandScene.tsx', 'utf8');
    expect(bumper).toContain('<Logotype />');
    const css = readFileSync('app/globals.css', 'utf8');
    expect(css).toContain('linear-gradient(to bottom, var(--nl-brand-terracotta), var(--nl-brand-amber))');
  });
});
