import localFont from 'next/font/local';

/**
 * Plain Cinzel (Phase 38, owner: the province name on the character page as in the design PDF), self-hosted like the
 * other fonts (app/fonts/README.md). Declared here, not in the root layout, so only the character page loads and
 * preloads it; the logotype keeps Cinzel Decorative (`font-display`).
 */
export const cinzel = localFont({
  src: '../../app/fonts/Cinzel-Bold-latin.woff2',
  variable: '--font-cinzel',
  weight: '700',
  style: 'normal',
  display: 'swap',
  fallback: ['Georgia', 'serif'],
});
