import { describe, expect, it } from 'vitest';
import { CHARACTER_PROVINCES } from '@/lib/character/provinces';
import { GENDERS, SKIN_TONES } from '@/lib/character/types';
import { FLAT_COSTUMES } from '@/lib/character/flat/costumes/all';
import { EXPRESSIONS, buildFlatCharacter, cheerPose, drawList, flatCharacterSvg, referencePose, walkPose } from '@/lib/character/flat';

const PROVINCES = Object.keys(FLAT_COSTUMES).filter((p) => p !== 'plain');

describe('flat 2D costumes (Phase 38)', () => {
  it.each(PROVINCES)('%s: every gender and skin tone renders, flat (no strokes, no gradients), with its own skin', (province) => {
    for (const g of GENDERS) {
      for (const t of SKIN_TONES) {
        const ch = buildFlatCharacter({ province, gender: g.id, skinTone: t.id });
        for (const pose of [referencePose(), walkPose(0.3), cheerPose(0.4)]) {
          const svg = flatCharacterSvg(ch, pose, { uid: 'x' });
          expect(svg).not.toMatch(/stroke|Gradient|filter|NaN|undefined/);
          expect(svg).toContain(t.hex);
        }
      }
    }
  });

  it.each(PROVINCES)('%s: part counts, unique ids, every pattern used is defined, headwear room', (province) => {
    for (const g of GENDERS) {
      const ch = buildFlatCharacter({ province, gender: g.id, skinTone: 3 });
      expect(new Set(ch.parts.map((p) => p.id)).size).toBe(ch.parts.length);
      // Body (hair, head, neck, arms, hands, legs, feet) plus at least the costume's top.
      expect(ch.parts.length).toBeGreaterThanOrEqual(16);
      expect(ch.parts.some((p) => p.id === 'top')).toBe(true);
      const defined = new Set(ch.patterns.map((p) => p.id));
      for (const it of drawList(ch, walkPose(0.6))) {
        for (const s of it.shapes) if (typeof s.fill !== 'string') expect(defined.has(s.fill.pattern), `${province} ${g.id} ${s.fill.pattern}`).toBe(true);
      }
      expect(ch.headwearTop).toBeGreaterThanOrEqual(0);
      for (const e of EXPRESSIONS) expect(ch.face(e, 0).length).toBeGreaterThan(0);
    }
  });

  it.each(PROVINCES)('%s: the alt headwear tint changes the headwear (the computer racer) and nothing else of the body', (province) => {
    for (const g of GENDERS) {
      const a = buildFlatCharacter({ province, gender: g.id, skinTone: 2 });
      const b = buildFlatCharacter({ province, gender: g.id, skinTone: 2, headwearTint: 'alt' });
      const svgA = flatCharacterSvg(a, referencePose());
      const svgB = flatCharacterSvg(b, referencePose());
      // Costumes without headwear (Kepulauan Riau's provisional outfit) have nothing to tint.
      if (a.parts.some((p) => p.layer === 'headwear')) expect(svgA).not.toBe(svgB);
      else expect(svgA).toBe(svgB);
      const top = (ch: typeof a) => ch.parts.find((p) => p.id === 'top')!.shapes.map((s) => JSON.stringify(s.fill));
      expect(top(a)).toEqual(top(b));
    }
  });

  it('the plain outfit is the fallback for an unknown province', () => {
    const ch = buildFlatCharacter({ province: 'tidak-ada', gender: 'laki-laki', skinTone: 1 });
    expect(ch.parts.find((p) => p.id === 'top')).toBeTruthy();
    expect(ch.provisional).toBe(false);
  });

  it('every province with a character has a 2D costume; Kepulauan Riau is provisional like in 3D', () => {
    for (const p of CHARACTER_PROVINCES) {
      expect(FLAT_COSTUMES[p.slug], p.slug).toBeTruthy();
      const ch = buildFlatCharacter({ province: p.slug, gender: 'perempuan', skinTone: 3 });
      expect(ch.provisional).toBe(!!p.provisional);
    }
  });

  it('known province slugs only', () => {
    const slugs = CHARACTER_PROVINCES.map((p) => p.slug);
    for (const p of PROVINCES) expect(slugs).toContain(p);
  });
});
