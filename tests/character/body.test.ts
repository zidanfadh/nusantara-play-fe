/**
 * Phase 37, step 2: the shared chibi body, the skin tones, the face and the blinking (lib/character/,
 * lib/jelajah/three/character/). Geometry is built without a DOM (`buildCharacterGeometry`).
 */
import { describe, expect, it } from 'vitest';
import { Box3, type BufferAttribute } from 'three';
import { DEFAULT_CHOICE, isSkinToneId, parseChoice, SKIN_TONES, skinHex } from '@/lib/character/types';
import { BLINK, closedness, createBlink, frameOf, stepBlink } from '@/lib/character/blink';
import { albedoHex, displayedColor, hexToRgb } from '@/lib/jelajah/engine/display-color';
import { PREVIEW_LIGHT_COLORS, villageLights } from '@/lib/jelajah/engine/village-light';
import { SCENES } from '@/lib/jelajah/scenes';
import { buildCharacterGeometry } from '@/lib/jelajah/three/character/build';
import { CharacterBuilder } from '@/lib/jelajah/three/character/builder';
import { faceUv } from '@/lib/jelajah/three/character/face';
import { BODY, BONE_NAMES, HEAD_TOP } from '@/lib/jelajah/three/character/rig';
import { tileRect, TILE_IDS } from '@/lib/jelajah/three/character/atlas';

const LIGHTS = villageLights(PREVIEW_LIGHT_COLORS);

describe('skin tones (the design team\'s "Warna Kulit")', () => {
  it('are exactly the five swatches, lightest first, in one place', () => {
    expect(SKIN_TONES.map((t) => t.hex)).toEqual(['#FFDDC8', '#FFBD95', '#EFAA80', '#D18E66', '#8B6046']);
    expect(SKIN_TONES.map((t) => t.id)).toEqual([1, 2, 3, 4, 5]);
    expect(skinHex(5)).toBe('#8B6046');
    for (const t of SKIN_TONES) expect(t.label).toMatch(/^Warna kulit \d/);
  });

  it('render as the swatch under the preview and every village light (the top end clamps a few values)', () => {
    for (const lights of [LIGHTS, ...SCENES.map((s) => villageLights(s.colors))]) {
      const white = hexToRgb(displayedColor('#FFFFFF', lights));
      for (const t of SKIN_TONES) {
        const shown = hexToRgb(displayedColor(albedoHex(t.hex, lights), lights));
        hexToRgb(t.hex).forEach((c, i) => {
          if (c <= white[i] - 2) expect(Math.abs(shown[i] - c)).toBeLessThanOrEqual(2);
          else expect(shown[i]).toBeGreaterThanOrEqual(white[i] - 3);
        });
      }
    }
  });

  it('parses only valid choices (storage and the API are untrusted)', () => {
    expect(parseChoice({ gender: 'perempuan', skinTone: 5 })).toEqual({ gender: 'perempuan', skinTone: 5 });
    expect(parseChoice({ gender: 'x', skinTone: 1 })).toBeNull();
    expect(parseChoice({ gender: 'laki-laki', skinTone: 6 })).toBeNull();
    expect(parseChoice({ gender: 'laki-laki', skinTone: '3' })).toBeNull();
    expect(parseChoice(null)).toBeNull();
    expect(isSkinToneId(DEFAULT_CHOICE.skinTone)).toBe(true);
  });
});

describe('blinking', () => {
  it('blinks every 2 to 6 s with a quick close and open; about one in five is a double blink', () => {
    const s = createBlink(42);
    const dt = 1 / 120;
    const starts: number[] = [];
    let was = 0;
    let t = 0;
    const frames = new Set<number>();
    for (let i = 0; i < 120 * 600; i += 1) {
      t += dt;
      const f = stepBlink(s, dt);
      frames.add(f);
      if (f !== 0 && was === 0) starts.push(t);
      was = f;
    }
    expect([...frames].sort()).toEqual([0, 1, 2]);
    const gaps = starts.slice(1).map((v, i) => v - starts[i]);
    const doubles = gaps.filter((g) => g < 0.5).length;
    const singles = gaps.filter((g) => g >= 0.5);
    for (const g of singles) {
      expect(g).toBeGreaterThanOrEqual(BLINK.minGap);
      expect(g).toBeLessThanOrEqual(BLINK.maxGap + BLINK.close + BLINK.hold + BLINK.open + 0.02);
    }
    // 600 s at 2 to 6 s apart: about 150 blinks, about 20 % of them followed by a second one.
    expect(starts.length).toBeGreaterThan(110);
    expect(doubles / singles.length).toBeGreaterThan(0.1);
    expect(doubles / singles.length).toBeLessThan(0.32);
  });

  it('a blink closes and opens in under 0.2 s: open → half → closed → half → open', () => {
    expect(BLINK.close + BLINK.hold + BLINK.open).toBeLessThan(0.2);
    const seq: number[] = [];
    for (let t = 0; t < 0.2; t += 0.005) {
      const f = frameOf(closedness(t));
      if (seq[seq.length - 1] !== f) seq.push(f);
    }
    expect(seq).toEqual([0, 1, 2, 1, 0]);
  });

  it('is deterministic for a seed', () => {
    const a = createBlink(3);
    const b = createBlink(3);
    for (let i = 0; i < 2000; i += 1) expect(stepBlink(a, 0.016)).toBe(stepBlink(b, 0.016));
  });
});

describe('the face texture mapping', () => {
  it('projects the front of the head and gives the back a plain skin texel', () => {
    const [cx, cy, cz] = BODY.head.centre;
    expect(faceUv(cx, cy, cz + BODY.head.radius[2])).toEqual([0.5, 0.5]);
    expect(faceUv(cx, cy, cz - BODY.head.radius[2])).toEqual([0.5, 0.02]);
    const [u] = faceUv(cx + 0.165, 1.37, cz + 0.3);
    expect(u).toBeGreaterThan(0.6);
  });
});

describe('the body geometry', () => {
  for (const gender of ['laki-laki', 'perempuan'] as const) {
    for (const lite of [false, true]) {
      it(`${gender} ${lite ? 'lite' : 'full'}: one skinned mesh, two groups, valid weights, chibi size`, () => {
        const { geometry, triangles } = buildCharacterGeometry({ province: null, gender, lite, lights: LIGHTS });
        expect(geometry.groups).toHaveLength(2);
        expect(geometry.groups[0].start).toBe(0);
        const si = geometry.getAttribute('skinIndex') as BufferAttribute;
        const sw = geometry.getAttribute('skinWeight') as BufferAttribute;
        for (let i = 0; i < sw.count; i += 1) {
          const sum = sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i);
          expect(Math.abs(sum - 1)).toBeLessThan(1e-5);
          for (const k of [si.getX(i), si.getY(i), si.getZ(i), si.getW(i)]) expect(k).toBeLessThan(BONE_NAMES.length);
        }
        const box = new Box3().setFromBufferAttribute(geometry.getAttribute('position') as BufferAttribute);
        expect(box.min.y).toBeGreaterThanOrEqual(-0.001);
        expect(box.max.y).toBeGreaterThan(HEAD_TOP);
        expect(box.max.y).toBeLessThan(HEAD_TOP + 0.3);
        // The head is wider than the shoulders (chibi).
        expect(BODY.head.radius[0] * 2).toBeGreaterThan(0.75);
        expect(triangles).toBeLessThan(lite ? 3000 : 6000);
      });
    }
  }

  it('recolours the skin vertices for a new tone without rebuilding', () => {
    const { geometry, skinRanges } = buildCharacterGeometry({ province: null, gender: 'laki-laki', lite: true, lights: LIGHTS, skinTone: 1 });
    const col = geometry.getAttribute('color') as BufferAttribute;
    const [a] = skinRanges[skinRanges.length - 1];
    const before = col.getX(a);
    CharacterBuilder.recolourSkin(geometry, skinRanges, skinHex(5), LIGHTS);
    expect(col.getX(a)).toBeLessThan(before);
    expect(skinRanges.length).toBeGreaterThan(5);
  });
});

describe('the pattern atlas', () => {
  it('gives every tile its own rect inside the texture', () => {
    const rects = TILE_IDS.map(tileRect);
    for (const r of rects) {
      expect(r.u0).toBeGreaterThanOrEqual(0);
      expect(r.u1).toBeLessThanOrEqual(1);
      expect(r.v0).toBeGreaterThanOrEqual(0);
      expect(r.v1).toBeLessThanOrEqual(1);
    }
    for (let i = 0; i < rects.length; i += 1) for (let j = i + 1; j < rects.length; j += 1) {
      const a = rects[i];
      const b = rects[j];
      expect(a.u1 <= b.u0 || b.u1 <= a.u0 || a.v1 <= b.v0 || b.v1 <= a.v0).toBe(true);
    }
  });
});
