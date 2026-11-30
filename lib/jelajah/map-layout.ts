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

/** From this width the 2d tier also keeps the overlay's height free (Phase 31; the md breakpoint). */
export const DESKTOP_MIN_WIDTH = 768;

/**
 * Whether the maps keep the overlay's height free: on short viewports (Phase 30), and since Phase 31 on the 2d tier
 * from desktop width, where the stacked title card + reward HUD otherwise covered the Aceh flag (1440x900). The 2D map
 * is width-limited there, so the reservation moves it into free space below the overlay without shrinking it.
 * The 3D tiers and phones keep the Phase 28 framing.
 */
export function reservesFrameTop(innerHeight: number, opts: { innerWidth?: number; tier?: string | null } = {}): boolean {
  if (isShortViewport(innerHeight)) return true;
  return opts.tier === '2d' && (opts.innerWidth ?? 0) >= DESKTOP_MIN_WIDTH;
}

/**
 * Share of the map section's height to keep free at the top: down to the overlay's bottom edge plus a small gap,
 * when `reservesFrameTop`; 0 otherwise (the Phase 28 framing of the whole section).
 */
export function frameTopShare(
  innerHeight: number,
  section: { top: number; height: number },
  overlayBottom: number,
  opts: { innerWidth?: number; tier?: string | null } = {},
): number {
  if (!reservesFrameTop(innerHeight, opts) || section.height <= 0) return 0;
  const used = overlayBottom - section.top + FRAME_GAP_PX;
  return Math.min(MAX_FRAME_TOP, Math.max(0, used / section.height));
}
