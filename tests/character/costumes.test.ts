/**
 * Phase 37, step 4: the province costumes (lib/jelajah/three/character/costumes/). Every costume registered, for both
 * genders and both tiers: within the triangle budget (6k full, 3k lite; lite always smaller), valid skin weights, on
 * the ground, below the headwear's height limit, built quickly (switching province never stalls a frame for long).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Box3, type BufferAttribute } from 'three';
import { CHARACTER_PROVINCES } from '@/lib/character/provinces';
import { ENTERABLE_PROVINCES } from '@/lib/jelajah/provinces';
import { PREVIEW_LIGHT_COLORS, villageLights } from '@/lib/jelajah/engine/village-light';
import { buildCharacterGeometry } from '@/lib/jelajah/three/character/build';
import { COSTUMES, costumeFor } from '@/lib/jelajah/three/character/costumes';
import { BASE_COSTUME } from '@/lib/jelajah/three/character/costumes/base';

const LIGHTS = villageLights(PREVIEW_LIGHT_COLORS);
export const BUDGET = { full: 6000, lite: 3000 } as const;

describe.each(Object.keys(COSTUMES))('%s costume', (slug) => {
  for (const gender of ['laki-laki', 'perempuan'] as const) {
    it(`${gender}: within budget on both tiers, valid weights, standing on the ground`, () => {
      const full = buildCharacterGeometry({ province: slug, gender, lite: false, lights: LIGHTS });
      const lite = buildCharacterGeometry({ province: slug, gender, lite: true, lights: LIGHTS });
      expect(full.triangles).toBeLessThanOrEqual(BUDGET.full);
      expect(lite.triangles).toBeLessThanOrEqual(BUDGET.lite);
      expect(lite.triangles).toBeLessThan(full.triangles * 0.6);
      for (const g of [full.geometry, lite.geometry]) {
        const sw = g.getAttribute('skinWeight') as BufferAttribute;
        for (let i = 0; i < sw.count; i += 1) expect(Math.abs(sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i) - 1)).toBeLessThan(1e-5);
        const box = new Box3().setFromBufferAttribute(g.getAttribute('position') as BufferAttribute);
        expect(box.min.y).toBeGreaterThanOrEqual(-0.001);
        expect(box.max.y).toBeLessThan(2.4);
        // Headwear included, no wider than 1.2 m (the head is 0.84 m; the player's collider radius stays 0.35 m:
        // like the Kenney character, the head and a crown may overlap a wall a little, never the body).
        expect(box.max.x - box.min.x).toBeLessThan(1.2);
      }
    });
  }

  it('builds fast enough to switch on a province load or an arrow press', () => {
    const t0 = performance.now();
    for (let i = 0; i < 4; i += 1) buildCharacterGeometry({ province: slug, gender: i % 2 ? 'perempuan' : 'laki-laki', lite: false, lights: LIGHTS });
    expect((performance.now() - t0) / 4).toBeLessThan(120);
  });
});

describe('costume registry', () => {
  it('has a costume for every province the character page and the villages show', () => {
    expect(new Set(CHARACTER_PROVINCES.map((p) => p.slug))).toEqual(new Set(ENTERABLE_PROVINCES.map((p) => p.slug)));
    for (const p of CHARACTER_PROVINCES) expect(costumeFor(p.slug)).not.toBe(BASE_COSTUME);
    expect(costumeFor(null)).toBe(BASE_COSTUME);
    expect(costumeFor('jawa-barat')).toBe(BASE_COSTUME);
  });

  it('marks Kepulauan Riau as provisional (no design yet), and only it', () => {
    expect(CHARACTER_PROVINCES.filter((p) => p.provisional).map((p) => p.slug)).toEqual(['kepulauan-riau']);
    expect(readFileSync('lib/jelajah/three/character/costumes/kepulauan-riau.ts', 'utf8')).toContain('PROVISIONAL');
  });

  it('never uses the reference images (no image file is loaded by the character code)', () => {
    const dir = 'lib/jelajah/three/character';
    const files = readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith('.ts'));
    for (const f of files) {
      const src = readFileSync(join(dir, f), 'utf8');
      expect(src).not.toMatch(/\.(jpe?g|png|webp)['"]/);
      expect(src).not.toMatch(/TextureLoader|ImageLoader/);
    }
  });
});
