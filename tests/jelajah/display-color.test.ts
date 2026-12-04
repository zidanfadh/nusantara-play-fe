import { describe, expect, it } from 'vitest';
import { albedoHex, albedoLinear, displayedColor, displayedLinear, hexToRgb, srgbToLinear, type Rgb } from '@/lib/jelajah/engine/display-color';
import { towardWhite, VILLAGE_LIGHT, villageLights } from '@/lib/jelajah/engine/village-light';
import { SCENES } from '@/lib/jelajah/scenes';

/**
 * Phase 37: the display model against colours read back from real renders (D:/dev-cache/tmp/phase-37/render/curve.mjs:
 * three.js r187, MeshLambertMaterial with vertex colours, NeutralToneMapping, headless Chrome + SwiftShader; average of
 * a face lit from above and a front face) for the grey ramp 0, 16, … 240, 255.
 */
const RAMP = [0, 16, 32, 48, 64, 80, 96, 112, 128, 144, 160, 176, 192, 208, 224, 240, 255];
const MEASURED: Record<string, { light: { ambient: string; sun: string }; r: number[]; g: number[]; b: number[] }> = {
  aceh: {
    light: { ambient: '#FFE7C6', sun: '#FFCC8E' },
    r: [0, 5, 15, 28.5, 45, 64.5, 86, 106, 125.5, 143.5, 162, 179.5, 197.5, 215, 230.5, 239, 243.5],
    g: [0, 3, 10, 23, 38.5, 57.5, 79.5, 99, 117, 135, 152.5, 170, 187, 203.5, 218.5, 227, 231],
    b: [0, 0, 3.5, 13, 29.5, 49, 70.5, 89.5, 107.5, 124, 141, 157, 173.5, 189, 203.5, 211.5, 215.5],
  },
  'kepulauan-riau': {
    light: { ambient: '#FFFFFF', sun: '#FFF0D2' },
    r: [0, 1.5, 7.5, 21.5, 41, 64, 86, 106, 125.5, 143.5, 162, 179.5, 197.5, 215, 230.5, 239, 243.5],
    g: [0, 1, 6.5, 20.5, 40, 63.5, 85, 105, 124, 142.5, 160.5, 178.5, 196, 213.5, 229.5, 237.5, 242],
    b: [0, 1, 5.5, 19, 38, 61.5, 83.5, 103.5, 122, 140.5, 158.5, 176, 193, 210.5, 226, 234.5, 238.5],
  },
};

describe('village lights (Phase 37)', () => {
  it('pulls each province light most of the way to white and keeps it warm', () => {
    expect(VILLAGE_LIGHT.toneMapping).toBe('neutral');
    expect(towardWhite('#FFCC8E', 0.6)).toBe('#FFEBD2');
    for (const s of SCENES) {
      const l = villageLights(s.colors);
      for (const c of [l.ambient.color, l.sun.color]) {
        const [r, g, b] = hexToRgb(c);
        // warm or neutral, never cool; and close to white
        expect(r).toBeGreaterThanOrEqual(g);
        expect(g).toBeGreaterThanOrEqual(b);
        expect(b).toBeGreaterThanOrEqual(200);
      }
      expect(l.ambient.intensity).toBeGreaterThan(1.45);
      expect(l.sun.intensity).toBeGreaterThan(1.3);
    }
  });
});

describe('display model (Phase 37)', () => {
  for (const [slug, m] of Object.entries(MEASURED)) {
    it(`matches the measured renders under ${slug}'s lights within 2.5/255`, () => {
      const lights = villageLights(m.light);
      RAMP.forEach((v, i) => {
        const shown = displayedLinear([srgbToLinear(v), srgbToLinear(v), srgbToLinear(v)], lights);
        expect(Math.abs(shown[0] - m.r[i])).toBeLessThanOrEqual(2.5);
        expect(Math.abs(shown[1] - m.g[i])).toBeLessThanOrEqual(2.5);
        expect(Math.abs(shown[2] - m.b[i])).toBeLessThanOrEqual(2.5);
      });
    });
  }

  it('albedo() inverts it: creams, light blue and every skin tone show as sampled (the top end clamps to white)', () => {
    for (const m of Object.values(MEASURED)) {
      const lights = villageLights(m.light);
      // The brightest the lights can show (pure white albedo): the tone mapping never quite reaches 255.
      const white = hexToRgb(displayedColor('#FFFFFF', lights));
      for (const hex of ['#F3E6CF', '#FBF3E6', '#9FC9DD', '#FFDDC8', '#FFBD95', '#EFAA80', '#D18E66', '#8B6046', '#2A1A0E', '#D4621A']) {
        const back = hexToRgb(displayedColor(albedoHex(hex, lights), lights));
        hexToRgb(hex).forEach((c, i) => {
          if (c <= white[i] - 2) expect(Math.abs(back[i] - c)).toBeLessThanOrEqual(2);
          else expect(back[i]).toBeGreaterThanOrEqual(white[i] - 3);
        });
      }
      // Aceh's lights: white shows at least #F0 in red (Phase 35: #D3C5AE).
      expect(white[0]).toBeGreaterThanOrEqual(240);
    }
  });

  it('clamps colours the lights cannot reach (pure white) to the brightest reachable', () => {
    const lights = villageLights(MEASURED.aceh.light);
    const lin: Rgb = albedoLinear('#FFFFFF', lights);
    expect(lin.every((c) => c > 0.999)).toBe(true);
  });
});
