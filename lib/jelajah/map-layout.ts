/**
 * Map section layout on short viewports (Phase 30): landscape phones (about 844x390, 740x360) have too little height
 * for the title card and the reward HUD to float over the archipelago. At most `SHORT_VIEWPORT_MAX_HEIGHT` px high
 * (the CSS variant `short:` in app/globals.css uses the same number), the hub puts both in one compact top row and the
 * maps frame the archipelago in the area below it (`frameTop`). Pure, so it is unit-tested.
 */
export const SHORT_VIEWPORT_MAX_HEIGHT = 500;
/** Space between the overlay row and the framed map (px). */
export const FRAME_GAP_PX = 6;
/** Never reserve more than this share of the map's height (a very small section keeps a usable map). */
export const MAX_FRAME_TOP = 0.45;

export function isShortViewport(innerHeight: number): boolean {
  return innerHeight <= SHORT_VIEWPORT_MAX_HEIGHT;
}

/**
 * Share of the map section's height to keep free at the top: down to the overlay row's bottom edge plus a small gap,
 * only on short viewports; 0 otherwise (the Phase 28 framing of the whole section).
 */
export function frameTopShare(
  innerHeight: number,
  section: { top: number; height: number },
  overlayBottom: number,
): number {
  if (!isShortViewport(innerHeight) || section.height <= 0) return 0;
  const used = overlayBottom - section.top + FRAME_GAP_PX;
  return Math.min(MAX_FRAME_TOP, Math.max(0, used / section.height));
}
