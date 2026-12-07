/**
 * Links into and out of the Lagu Daerah page (Phase 42), through the shared allowlist in `lib/games/links.ts`:
 * `jelajah` → "Kembali ke peta", `jelajah-jawa-tengah` (the village's link-only entry) → "Kembali ke desa"; never an
 * open redirect.
 */
import { backLinkFor as gameBackLink, type BackLink } from '../links';

export type { BackLink };

export function backLinkFor(from: string | null | undefined): BackLink | null {
  return gameBackLink(from, 'lagu-daerah');
}
