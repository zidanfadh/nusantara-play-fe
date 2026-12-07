import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Owner decision (Phase 17): games record nothing yet. No game file may call the network or import API
 * code, and the game code never imports three.js. Only localStorage settings are allowed.
 */
const root = fileURLToPath(new URL('../../', import.meta.url));

function files(dir: string): string[] {
  const abs = join(root, dir);
  return readdirSync(abs).flatMap((name) => {
    const p = join(abs, name);
    if (statSync(p).isDirectory()) return files(join(dir, name));
    return /\.(ts|tsx)$/.test(name) ? [relative(root, p).split('\\').join('/')] : [];
  });
}

const GAME_FILES = [...files('lib/games'), ...files('components/games'), ...files('app/main')];

describe('games record nothing (Phase 17)', () => {
  it('covers the engine, the worker, the components and the pages', () => {
    expect(GAME_FILES).toEqual(
      expect.arrayContaining([
        'lib/games/congklak/engine.ts',
        'lib/games/congklak/core.ts',
        'lib/games/congklak/ai-worker-source.ts',
        'lib/games/congklak/rules.ts',
        'components/games/congklak/CongklakGame.tsx',
        'app/main/congklak/page.tsx',
        // Phase 20
        'lib/games/gasing/physics.ts',
        'lib/games/gasing/match.ts',
        'lib/games/gasing/ai.ts',
        'lib/games/gasing/texts.ts',
        'components/games/gasing/GasingGame.tsx',
        'components/games/gasing/GasingArena.tsx',
        'app/main/gasing/page.tsx',
        // Phase 41
        'lib/games/engklek/engine.ts',
        'components/games/engklek/EngklekPlay.tsx',
        'app/main/engklek/page.tsx',
        // Phase 42
        'lib/games/lagu-daerah/engine.ts',
        'lib/games/lagu-daerah/songs/cublak-cublak-suweng.ts',
        'components/games/lagu-daerah/LaguPlay.tsx',
        'app/main/lagu-daerah/page.tsx',
      ]),
    );
  });

  it.each(GAME_FILES)('%s sends nothing and imports no API or three.js code', (f) => {
    const src = readFileSync(join(root, f), 'utf8');
    expect(src).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon|new WebSocket|EventSource|sessionStorage/);
    expect(src).not.toMatch(/from\s+['"]@\/(lib\/api|hooks|contexts|lib\/supabase)/);
    expect(src).not.toMatch(/from\s+['"](three|@react-three\/[^'"]+)['"]/);
  });

  it('the engine, rules and AI are pure (no React, no DOM storage)', () => {
    const congklak = ['core', 'engine', 'rules', 'state', 'ai', 'random', 'replay'].map((n) => `lib/games/congklak/${n}.ts`);
    const gasing = ['physics', 'match', 'ai', 'outcome', 'throw', 'rules', 'random', 'texts', 'types'].map((n) => `lib/games/gasing/${n}.ts`);
    // Phase 39
    const dapur = ['engine', 'rules', 'texts', 'types', 'random', 'sim-player'].map((n) => `lib/games/dapur-rasa/${n}.ts`);
    // Phase 40
    const galasin = ['engine', 'guards', 'rules', 'texts', 'types', 'random', 'sim-player'].map((n) => `lib/games/galasin/${n}.ts`);
    // Phase 41
    const engklek = ['engine', 'court', 'rules', 'texts', 'types', 'random', 'sim-player', 'layout', 'sound'].map((n) => `lib/games/engklek/${n}.ts`);
    // Phase 42
    const lagu = ['engine', 'chart', 'clock', 'calibration', 'notangka', 'schema', 'submission', 'rules', 'texts', 'types', 'random', 'sim-player', 'layout', 'sound', 'songs/index', 'songs/cublak-cublak-suweng'].map((n) => `lib/games/lagu-daerah/${n}.ts`);
    for (const f of [...congklak, ...gasing, ...dapur, ...galasin, ...engklek, ...lagu]) {
      const src = readFileSync(join(root, f), 'utf8');
      expect(src, f).not.toMatch(/from\s+['"]react['"]|localStorage|document\.|window\./);
    }
  });

  it('Phase 38: games may read the player character (the Phase 37 choice), and nothing about a game is sent', () => {
    const allowed = new Set(['@/lib/character/use-character-choice', '@/lib/character/types', '@/lib/character/blink', '@/lib/character/flat', '@/lib/character/flat/render-canvas', '@/lib/character/flat/canvas', '@/lib/character/flat/svg', '@/lib/character/flat/hop-poses']);
    for (const f of GAME_FILES) {
      const src = readFileSync(join(root, f), 'utf8');
      for (const m of src.matchAll(/from\s+['"](@\/lib\/character[^'"]*)['"]/g)) expect(allowed.has(m[1]), `${f}: ${m[1]}`).toBe(true);
    }
    // The hook reaches the account only to READ the user's own character, only behind NEXT_PUBLIC_CHARACTER_SYNC and a
    // login; it never receives game data (choose() is called from the character page only).
    const hook = readFileSync(join(root, 'lib/character/use-character-choice.ts'), 'utf8');
    expect(hook).toMatch(/const sync = CHARACTER_SYNC && signedIn;/);
    for (const f of GAME_FILES) expect(readFileSync(join(root, f), 'utf8'), f).not.toMatch(/\bchoose\(|putAccountCharacter/);
  });
});
