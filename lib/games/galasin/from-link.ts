/**
 * Links into and out of the Galasin page (Phase 40), through the shared allowlist in `lib/games/links.ts`:
 * `jelajah-<village with a Lapangan Galasin>` → "Kembali ke desa", `jelajah` → "Kembali ke peta"; never an open
 * redirect.
 */
import { backLinkFor as gameBackLink, type BackLink } from '../links';

export type { BackLink };

export function backLinkFor(from: string | null | undefined): BackLink | null {
  return gameBackLink(from, 'galasin');
}
