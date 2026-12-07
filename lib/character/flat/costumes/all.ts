/**
 * Flat 2D characters (Phase 41): every costume, imported statically and registered at once. ONLY for tests and the dev
 * gallery (`/dev/karakter-2d`), which compare all provinces side by side; pages and games load the costumes they need
 * on demand (index.ts), so this file must stay out of their imports (tests/character/flat-costume-loading.test.ts).
 */
import { ACEH } from './aceh';
import { JAWA_TENGAH } from './jawa-tengah';
import { KEPULAUAN_RIAU } from './kepulauan-riau';
import { PLAIN } from './plain';
import { SULAWESI_SELATAN } from './sulawesi-selatan';
import { SUMATERA_SELATAN } from './sumatera-selatan';
import { registerFlatCostume } from './index';
import type { FlatCostume } from './kit';

export const FLAT_COSTUMES: Readonly<Record<string, FlatCostume>> = {
  plain: PLAIN,
  aceh: ACEH,
  'sumatera-selatan': SUMATERA_SELATAN,
  'kepulauan-riau': KEPULAUAN_RIAU,
  'jawa-tengah': JAWA_TENGAH,
  'sulawesi-selatan': SULAWESI_SELATAN,
};

for (const [slug, costume] of Object.entries(FLAT_COSTUMES)) registerFlatCostume(slug, costume);
