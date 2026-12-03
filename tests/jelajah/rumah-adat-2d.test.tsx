/**
 * Phase 35: the 2d tier's header illustration shows each province's new house silhouette (never three.js).
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ProvinceScene2D } from '@/components/jelajah/ProvinceScene2D';
import { illustrationLook } from '@/lib/jelajah/engine/illustration';
import { findScene } from '@/lib/jelajah/scenes';

const CASES = [
  ['aceh', 'krong-bade', 'M -62 -36 L 0 -114 L 62 -36 Z'],
  ['sumatera-selatan', 'rumah-limas', 'M -44 -56 L 44 -56 L 24 -104 L -24 -104 Z'],
  ['jawa-tengah', 'joglo', 'M -30 -56 L 30 -56 L 9 -110 L -9 -110 Z'],
  ['kepulauan-riau', 'belah-bubung', 'M -62 -42 L -31 -98 L 0 -42 Z M 0 -42 L 31 -98 L 62 -42 Z'],
  ['sulawesi-selatan', 'bugis', 'M -56 -46 L 56 -46 L 0 -104 Z'],
] as const;

describe.each(CASES)('%s', (slug, roof, path) => {
  it(`draws the ${roof} silhouette`, () => {
    const scene = findScene(slug)!;
    expect(illustrationLook(scene).roof).toBe(roof);
    const html = renderToStaticMarkup(<ProvinceScene2D nama={scene.nama} stands={[]} onOpen={() => {}} scene={scene} />);
    expect(html).toContain(`d="${path}"`);
  });
});
