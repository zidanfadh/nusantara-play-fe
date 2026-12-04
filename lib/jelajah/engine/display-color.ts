/**
 * How the village lights show a colour, and the colour to paint so that it shows as a given one (Phase 37; replaces the
 * Phase 35 measured `DISPLAY_CURVE`). Pure math, no three.js; the same model as three.js r187:
 *
 * - a Lambert surface reflects albedo × (ambient + sun · max(0, n·l)) / π per channel, light colours in linear sRGB;
 * - then the Khronos PBR Neutral tone mapping (three.js `NeutralToneMapping`, exposure 1) and the sRGB transfer.
 *
 * "Shows as" = the average (in 8-bit sRGB) of a face lit from above and a face looking to +z (the front of a house in
 * the first view), the same two faces Phase 35 measured. `tests/jelajah/display-color.test.ts` compares the model with
 * colours read back from real renders (headless Chrome, SwiftShader).
 */
import { VILLAGE_LIGHT, type VillageLights } from './village-light';

export type Rgb = [number, number, number];

export function hexToRgb(hex: string): Rgb {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(rgb: Rgb): string {
  return `#${rgb.map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

export function srgbToLinear(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

export function linearToSrgb(v: number): number {
  const c = Math.min(1, Math.max(0, v));
  return 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
}

/** three.js `NeutralToneMapping` (Khronos PBR Neutral), exposure 1. */
export function neutralToneMap(rgb: Rgb): Rgb {
  const start = 0.8 - 0.04;
  const desaturation = 0.15;
  let [r, g, b] = rgb;
  const x = Math.min(r, g, b);
  const offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  r -= offset;
  g -= offset;
  b -= offset;
  const peak = Math.max(r, g, b);
  if (peak < start) return [r, g, b];
  const d = 1 - start;
  const newPeak = 1 - (d * d) / (peak + d - start);
  const s = newPeak / peak;
  const k = 1 - 1 / (desaturation * (peak - newPeak) + 1);
  return [r * s * (1 - k) + newPeak * k, g * s * (1 - k) + newPeak * k, b * s * (1 - k) + newPeak * k];
}

/** Per channel: what a face with normal `n` receives (linear, already divided by π). */
function irradiance(lights: VillageLights, n: readonly [number, number, number]): Rgb {
  const [px, py, pz] = lights.sun.position;
  const len = Math.hypot(px, py, pz);
  const dot = Math.max(0, (n[0] * px + n[1] * py + n[2] * pz) / len);
  const amb = hexToRgb(lights.ambient.color).map(srgbToLinear);
  const sun = hexToRgb(lights.sun.color).map(srgbToLinear);
  return [0, 1, 2].map((i) => (lights.ambient.intensity * amb[i] + lights.sun.intensity * sun[i] * dot) / Math.PI) as Rgb;
}

const UP = [0, 1, 0] as const;
const FRONT = [0, 0, 1] as const;

/** The 8-bit sRGB colour a face of linear albedo `lin` shows under `lights` (average of the top and front faces). */
export function displayedLinear(lin: Rgb, lights: VillageLights): Rgb {
  const faces = [irradiance(lights, UP), irradiance(lights, FRONT)].map((e) =>
    neutralToneMap([lin[0] * e[0], lin[1] * e[1], lin[2] * e[2]]).map(linearToSrgb),
  );
  return [0, 1, 2].map((i) => (faces[0][i] + faces[1][i]) / 2) as Rgb;
}

/** The colour (8-bit sRGB) a vertex colour `hex` shows under `lights`. */
export function displayedColor(hex: string, lights: VillageLights): string {
  return rgbToHex(displayedLinear(hexToRgb(hex).map(srgbToLinear) as Rgb, lights));
}

/**
 * The vertex colour (linear sRGB, each channel 0..1) that shows as `hex` under `lights`; clamped where the lights
 * cannot reach it (then the nearest reachable colour). The tone mapping couples the channels a little (its offset
 * follows the darkest channel), so each round bisects one channel at a time with the others held (Gauss-Seidel);
 * every channel is monotone on its own.
 */
export function albedoLinear(hex: string, lights: VillageLights): Rgb {
  const target = hexToRgb(hex);
  const lin: Rgb = target.map(srgbToLinear) as Rgb;
  for (let round = 0; round < 6; round += 1) {
    for (let i = 0; i < 3; i += 1) {
      let lo = 0;
      let hi = 1;
      for (let k = 0; k < 22; k += 1) {
        lin[i] = (lo + hi) / 2;
        if (displayedLinear(lin, lights)[i] < target[i]) lo = lin[i];
        else hi = lin[i];
      }
      lin[i] = (lo + hi) / 2;
    }
  }
  return lin;
}

/** The same as `albedoLinear`, as an 8-bit sRGB hex (for tests and reports). */
export function albedoHex(hex: string, lights: VillageLights): string {
  return rgbToHex(albedoLinear(hex, lights).map(linearToSrgb) as Rgb);
}

/** Used where nothing else is known (tests): the village lights of Aceh (the Phase 35 calibration's province). */
export const DEFAULT_LIGHTS: VillageLights = {
  ambient: { color: '#FFF5E8', intensity: VILLAGE_LIGHT.ambientIntensity },
  sun: { color: '#FFEBD2', intensity: VILLAGE_LIGHT.sunIntensity, position: VILLAGE_LIGHT.sunPosition },
};
