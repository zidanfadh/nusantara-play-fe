import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  buildFlatCharacter,
  costumeLoaded,
  costumePreset,
  flatCostumesVersion,
  loadFlatCostume,
  loadFlatCostumes,
  refreshFlatCharacter,
  subscribeFlatCostumes,
} from '@/lib/character/flat';
import { FLAT_COSTUME_LOADERS, FLAT_COSTUME_SLUGS } from '@/lib/character/flat/costumes';
import { DEFAULT_CHOICE } from '@/lib/character/types';
import { boardPlayerLooks, PLAYER_PROVINCE as CONGKLAK_PROVINCE } from '@/components/games/congklak/BoardPlayers';
import { PLAYER_PROVINCE as GASING_PROVINCE, createPlayers, opponentFor } from '@/components/games/gasing/players';
import { VARIANT_PROVINCE, createRacerLooks } from '@/components/games/egrang/racers';

const root = fileURLToPath(new URL('../../', import.meta.url));

function files(dir: string): string[] {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const p = join(root, dir, name);
    if (statSync(p).isDirectory()) return files(join(dir, name));
    return /\.(ts|tsx)$/.test(name) ? [relative(root, p).split('\\').join('/')] : [];
  });
}

/** Phase 41: per-province costume loading (lib/character/flat/costumes/index.ts). This file never imports `./all`. */
describe('flat costumes load per province (Phase 41)', () => {
  it('only plain is in the core; a character built before its costume arrived is a plain placeholder', async () => {
    expect(FLAT_COSTUME_SLUGS).toEqual(['plain', 'aceh', 'sumatera-selatan', 'kepulauan-riau', 'jawa-tengah', 'sulawesi-selatan']);
    expect(costumeLoaded('plain')).toBe(true);
    // an unknown province uses plain for good: no placeholder
    expect(costumeLoaded('jawa-barat')).toBe(true);
    expect(buildFlatCharacter({ province: 'jawa-barat', gender: 'laki-laki', skinTone: 2 }).placeholder).toBe(false);
    expect(costumeLoaded('aceh')).toBe(false);
    expect(costumePreset('aceh')).toBe(false);
    const early = buildFlatCharacter({ province: 'aceh', gender: 'perempuan', skinTone: 3 });
    const plain = buildFlatCharacter({ province: 'plain', gender: 'perempuan', skinTone: 3 });
    expect(early.placeholder).toBe(true);
    expect(early.parts.map((p) => p.id)).toEqual(plain.parts.map((p) => p.id));
    // the same box: the figure keeps its place on screen while the costume loads
    expect(refreshFlatCharacter(early)).toBe(early);

    let calls = 0;
    const off = subscribeFlatCostumes(() => (calls += 1));
    const v0 = flatCostumesVersion();
    await loadFlatCostume('aceh');
    off();
    expect(calls).toBe(1);
    expect(flatCostumesVersion()).toBe(v0 + 1);
    expect(costumeLoaded('aceh')).toBe(true);
    // loaded on demand, not at import time: the server snapshot keeps rendering plain
    expect(costumePreset('aceh')).toBe(false);
    const later = refreshFlatCharacter(early);
    expect(later).not.toBe(early);
    expect(later.placeholder).toBe(false);
    expect(later.parts.map((p) => p.id)).not.toEqual(plain.parts.map((p) => p.id));
    // loading twice shares the costume; several at once never reject
    expect(await loadFlatCostume('aceh')).toBe(await loadFlatCostume('aceh'));
    await expect(loadFlatCostumes(['jawa-tengah', 'tidak-ada', 'jawa-tengah'])).resolves.toBeUndefined();
    expect(costumeLoaded('jawa-tengah')).toBe(true);
  });

  it('every province has a loader; no page, game or the flat core imports a province costume statically', () => {
    for (const slug of FLAT_COSTUME_SLUGS.slice(1)) expect(typeof FLAT_COSTUME_LOADERS[slug]).toBe('function');
    const src = [...files('app'), ...files('components'), ...files('lib'), ...files('hooks')];
    for (const f of src) {
      const text = readFileSync(join(root, f), 'utf8');
      // only the dev gallery registers them all (it compares every province)
      if (f !== 'components/character/FlatCharacterGallery.tsx') expect(text, f).not.toMatch(/costumes\/all['"]/);
      // the costume files themselves and `./all` (tests, the dev gallery: checked above) may import them
      if (f.startsWith('lib/character/flat/costumes/') && f !== 'lib/character/flat/costumes/index.ts') continue;
      // static imports of a province's costume module (dynamic import() in costumes/index.ts is the only way in)
      expect(text, f).not.toMatch(/^import[^;]*from\s+['"][^'"]*costumes\/(aceh|sumatera-selatan|kepulauan-riau|jawa-tengah|sulawesi-selatan)['"]/m);
      if (f.startsWith('lib/character/flat/')) expect(text, f).not.toMatch(/^import[^;]*from\s+['"]\.\/(aceh|sumatera-selatan|kepulauan-riau|jawa-tengah|sulawesi-selatan)['"]/m);
    }
  });
});

describe('the costume follows the visited village (Phase 41)', () => {
  it('Gasing: the player wears the village costume; the computer always another province', () => {
    for (let seed = 0; seed < 40; seed += 1) {
      for (const village of ['aceh', 'jawa-tengah', 'kepulauan-riau']) {
        expect(opponentFor(seed, village).province).not.toBe(village);
        const [me, other] = createPlayers(DEFAULT_CHOICE, seed, village);
        expect(me.province).toBe(village);
        expect(other.province).not.toBe(village);
      }
    }
    // from /main: Kepulauan Riau as before
    expect(createPlayers(DEFAULT_CHOICE, 3)[0].province).toBe(GASING_PROVINCE);
  });

  it('Congklak: player 1 wears the village costume; player 2 another province', () => {
    for (let seed = 0; seed < 40; seed += 1) {
      const [p1, p2] = boardPlayerLooks(DEFAULT_CHOICE, seed, 'sulawesi-selatan');
      expect(p1.province).toBe('sulawesi-selatan');
      expect(p2.province).not.toBe('sulawesi-selatan');
    }
    expect(boardPlayerLooks(DEFAULT_CHOICE, 1)[0].province).toBe(CONGKLAK_PROVINCE);
  });

  it('Egrang: the player racer wears the village costume, the computer the variant\'s', () => {
    const [me, cpu] = createRacerLooks('batok', DEFAULT_CHOICE, 'aceh');
    expect(me.character.spec.province).toBe('aceh');
    expect(cpu.character.spec.province).toBe(VARIANT_PROVINCE.batok);
    expect(createRacerLooks('bambu', DEFAULT_CHOICE)[0].character.spec.province).toBe(VARIANT_PROVINCE.bambu);
  });
});
