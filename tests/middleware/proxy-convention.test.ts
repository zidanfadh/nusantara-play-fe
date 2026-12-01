/**
 * Phase 33: Next 16 deprecates the `middleware` file convention in favour of `proxy`. One file, `proxy.ts`, with a
 * named `proxy` export and the matcher config; a `middleware.ts` next to it would be ambiguous (Next refuses both).
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/auth/impl/middleware', () => ({ middlewareSession: vi.fn() }));

import * as proxyModule from '@/proxy';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

describe('proxy file convention (Next 16)', () => {
  it('has proxy.ts and no middleware.ts (also not under src/)', () => {
    expect(existsSync(join(ROOT, 'proxy.ts'))).toBe(true);
    for (const old of ['middleware.ts', 'middleware.js', 'src/middleware.ts', 'src/proxy.ts']) {
      expect(existsSync(join(ROOT, old)), old).toBe(false);
    }
  });

  it('exports a function named proxy and the matcher config, and no middleware function', () => {
    expect(typeof proxyModule.proxy).toBe('function');
    expect(proxyModule.config.matcher).toContain('/backend-api/:path*');
    expect('middleware' in proxyModule).toBe(false);
  });
});
