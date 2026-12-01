/**
 * The wordmark of the concept film's final scene (scene 8 "mulai", Phase 34 owner revision): `SITE_NAME` in solid
 * cream #FEF3E2, no gradient (also on the reduced-motion still), above "Mulai Menjelajah". Other wordmarks (scene 3,
 * the bumper, the site) keep their look. No three.js, no React: the numbers here are what
 * tests/jelajah/concept-wordmark.test.tsx checks the contrast with.
 *
 * Scene 8's backdrop under the wordmark is at its LIGHTEST at the radial gradient's centre (#D4621A), where the slowly
 * turning rays (rgba(255,230,168,0.55) in a layer at 25 % opacity) and the kawung lines (#FBEFD5, stroke 0.5 in a rect
 * at 0.1) can lie over it. Solid cream on that worst case is under 3:1, so the wordmark carries a soft dark halo in
 * the brand brown (FINAL_WORDMARK.shadow) that keeps every glyph edge at 3:1 or more (large text: at least 30 px bold).
 */
export const FINAL_WORDMARK = {
  color: '#FEF3E2',
  /** CSS text-shadow: a wide soft halo and a short drop, both brand brown #2A1A0E. */
  shadow: '0 0 18px rgba(42, 26, 14, 0.55), 0 2px 4px rgba(42, 26, 14, 0.35)',
} as const;

/** Scene 8's backdrop at the wordmark (must match MulaiScene.tsx; the test reads the file). */
export const MULAI_BACKDROP = {
  centre: '#D4621A',
  rays: { color: '#FFE6A8', alpha: 0.55 * 0.25 },
  kawung: { color: '#FBEFD5', alpha: 0.5 * 0.1 },
  /** Halo at a glyph's edge: half of the wide shadow's alpha (a blurred edge is half covered by the glyph's shadow). */
  haloAtEdge: { color: '#2A1A0E', alpha: 0.55 / 2 },
} as const;

/** `over` composited on `base` with `alpha` (sRGB, like the browser). */
export function blendHex(base: string, over: string, alpha: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const a = p(base);
  const b = p(over);
  return `#${a.map((v, i) => Math.round(v * (1 - alpha) + b[i] * alpha).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/** The lightest backdrop under the wordmark: the centre with a ray and a kawung line over it. */
export function lightestBackdrop(): string {
  const { centre, rays, kawung } = MULAI_BACKDROP;
  return blendHex(blendHex(centre, rays.color, rays.alpha), kawung.color, kawung.alpha);
}

/** That backdrop right at a glyph's edge, under the halo. */
export function backdropAtGlyphEdge(): string {
  const { haloAtEdge } = MULAI_BACKDROP;
  return blendHex(lightestBackdrop(), haloAtEdge.color, haloAtEdge.alpha);
}
