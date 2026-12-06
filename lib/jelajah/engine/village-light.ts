/**
 * The village lights (Phase 37, owner: "more neutral and slightly brighter, so creams, light blues and skin tones read
 * close to the design references"). Pure numbers, no three.js: VillageScene3D, the character preview and the
 * colour model (lib/jelajah/engine/display-color.ts, used by `albedo()`) all read them from here.
 *
 * Until Phase 36: ACES filmic tone mapping, ambient 1.45 + sun 1.3 in each province's warm colours. ACES holds bright
 * colours back (white showed as about #D3C5AE) and the warm light held blue back most, so light creams read grey-beige,
 * Kepulauan Riau's light blue grey-blue and light skin tones orange. Now: the Khronos PBR Neutral tone mapping (it keeps
 * hues and shows a mid-range colour almost as it is), each province's light colours pulled `neutralize` of the way to
 * white (still slightly warm: the first view keeps its warm mood, together with the unchanged warm background, fog and
 * sky), and stronger intensities (three.js lights are physically based: a Lambert surface shows albedo × light / π).
 */
export const VILLAGE_LIGHT = {
  /** 'neutral' = three.js NeutralToneMapping (Khronos PBR Neutral). */
  toneMapping: 'neutral',
  ambientIntensity: 2.6,
  sunIntensity: 1.9,
  /** The sun's position (unchanged since Phase 11). */
  sunPosition: [-22, 20, 14] as const,
  /** Share of the way from each province's light colour to white. */
  neutralize: 0.6,
} as const;

function channels(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** `hex` pulled `amount` of the way to white (sRGB values, rounded). */
export function towardWhite(hex: string, amount: number): string {
  const out = channels(hex).map((c) => Math.round(c + (255 - c) * amount));
  return `#${out.map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/** The colours and intensities of a village's two lights. */
export interface VillageLights {
  ambient: { color: string; intensity: number };
  sun: { color: string; intensity: number; position: readonly [number, number, number] };
}

/** A province's lights from its scene colours (`SceneColors.ambient`, `.sun`). */
export function villageLights(colors: { ambient: string; sun: string }): VillageLights {
  return {
    ambient: { color: towardWhite(colors.ambient, VILLAGE_LIGHT.neutralize), intensity: VILLAGE_LIGHT.ambientIntensity },
    sun: { color: towardWhite(colors.sun, VILLAGE_LIGHT.neutralize), intensity: VILLAGE_LIGHT.sunIntensity, position: VILLAGE_LIGHT.sunPosition },
  };
}

/**
 * The light colours of the character preview on the profile page, before `villageLights()` (which neutralizes them like
 * every village's): about the average of the five provinces' colours, so a costume and a skin tone look on the page as
 * they do in the villages.
 */
export const PREVIEW_LIGHT_COLORS = { ambient: '#FFEDD8', sun: '#FFDAAA' } as const;
