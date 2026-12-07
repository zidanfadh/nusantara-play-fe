/**
 * Links into and out of the Engklek page (Phase 41), through the shared allowlist in `lib/games/links.ts`:
 * `jelajah-<village with a Lapangan Engklek>` → "Kembali ke desa", `jelajah` → "Kembali ke peta"; never an open
 * redirect.
 */
import { backLinkFor as gameBackLink, type BackLink } from '../links';

export type { BackLink };

export function backLinkFor(from: string | null | undefined): BackLink | null {
  return gameBackLink(from, 'engklek');
}
