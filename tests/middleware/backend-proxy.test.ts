/**
 * Phase 31: client IP for the backend behind the /backend-api rewrite.
 */
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const session = vi.hoisted(() => vi.fn());
vi.mock('@/lib/auth/impl/middleware', () => ({ middlewareSession: session }));

import { proxy as middleware } from '@/proxy';
import { BACKEND_PROXY_PATH } from '@/next.config';
import {
  BACKEND_PROXY_PREFIX,
  CLIENT_IP_HEADER,
  PROXY_SECRET_HEADER,
  backendProxyRequestHeaders,
  isBackendProxyPath,
  normalizeIp,
} from '@/lib/http/backend-proxy-headers';

const SECRET = 'a'.repeat(40);
const ON_VERCEL = { VERCEL: '1', NP_PROXY_SECRET: SECRET };

function headers(init: Record<string, string>): Headers {
  return new Headers(init);
}

describe('backendProxyRequestHeaders', () => {
  it('adds the Vercel client IP and the secret on Vercel', () => {
    const out = backendProxyRequestHeaders(headers({ 'x-real-ip': '203.0.113.7', cookie: 'a=b' }), ON_VERCEL);
    expect(out.get(CLIENT_IP_HEADER)).toBe('203.0.113.7');
    expect(out.get(PROXY_SECRET_HEADER)).toBe(SECRET);
    expect(out.get('cookie')).toBe('a=b');
  });

  it('always removes x-np-* headers a visitor sent', () => {
    const forged = { [CLIENT_IP_HEADER]: '198.51.100.1', [PROXY_SECRET_HEADER]: 'guess' };
    // No secret configured: nothing added, the forged values are gone.
    const a = backendProxyRequestHeaders(headers({ ...forged, 'x-real-ip': '203.0.113.7' }), { VERCEL: '1' });
    expect(a.has(CLIENT_IP_HEADER)).toBe(false);
    expect(a.has(PROXY_SECRET_HEADER)).toBe(false);
    // Secret configured: the forged IP is replaced by Vercel's.
    const b = backendProxyRequestHeaders(headers({ ...forged, 'x-real-ip': '203.0.113.7' }), ON_VERCEL);
    expect(b.get(CLIENT_IP_HEADER)).toBe('203.0.113.7');
    expect(b.get(PROXY_SECRET_HEADER)).toBe(SECRET);
  });

  it('adds nothing outside Vercel (x-real-ip is then client-controlled)', () => {
    const out = backendProxyRequestHeaders(headers({ 'x-real-ip': '203.0.113.7' }), { NP_PROXY_SECRET: SECRET });
    expect(out.has(CLIENT_IP_HEADER)).toBe(false);
    expect(out.has(PROXY_SECRET_HEADER)).toBe(false);
  });

  it('adds nothing with a short secret or an invalid IP', () => {
    expect(
      backendProxyRequestHeaders(headers({ 'x-real-ip': '203.0.113.7' }), { VERCEL: '1', NP_PROXY_SECRET: 'short' })
        .has(PROXY_SECRET_HEADER),
    ).toBe(false);
    for (const bad of ['', 'evil', '203.0.113.7, 10.0.0.1', '999.1.1.1', '203.0.113.7:443', '<script>']) {
      expect(backendProxyRequestHeaders(headers({ 'x-real-ip': bad }), ON_VERCEL).has(CLIENT_IP_HEADER)).toBe(false);
    }
  });

  it('does not change the incoming headers', () => {
    const incoming = headers({ [CLIENT_IP_HEADER]: '198.51.100.1', 'x-real-ip': '203.0.113.7' });
    backendProxyRequestHeaders(incoming, ON_VERCEL);
    expect(incoming.get(CLIENT_IP_HEADER)).toBe('198.51.100.1');
  });
});

describe('normalizeIp', () => {
  it.each([
    ['203.0.113.7', '203.0.113.7'],
    [' 203.0.113.7 ', '203.0.113.7'],
    ['2001:DB8::1', '2001:db8::1'],
    ['::ffff:203.0.113.7', '::ffff:203.0.113.7'],
  ])('%s → %s', (raw, expected) => {
    expect(normalizeIp(raw)).toBe(expected);
  });

  it.each([
    null,
    undefined,
    '',
    'localhost',
    '1.2.3',
    '1.2.3.4.5',
    '203.0.113.7:443',
    '1:2',
    '1::2::3',
    '1:2:3:4:5:6:7:8:9',
    '12345::1',
    'fe80::1%eth0',
    '::ffff:999.1.1.1',
    'a'.repeat(46),
  ])('rejects %s', (raw) => {
    expect(normalizeIp(raw)).toBeNull();
  });
});

describe('isBackendProxyPath', () => {
  it('matches the rewrite prefix of next.config.ts', () => {
    expect(BACKEND_PROXY_PREFIX).toBe(BACKEND_PROXY_PATH);
    expect(isBackendProxyPath('/backend-api')).toBe(true);
    expect(isBackendProxyPath('/backend-api/auth/login')).toBe(true);
    expect(isBackendProxyPath('/backend-apix')).toBe(false);
    expect(isBackendProxyPath('/prot')).toBe(false);
  });
});

describe('middleware for /backend-api', () => {
  beforeEach(() => {
    session.mockReset();
    vi.unstubAllEnvs();
  });

  it('never runs the session check or redirects, and forwards the overridden request headers', async () => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('NP_PROXY_SECRET', SECRET);
    const req = new NextRequest('https://nusantaralegacy.org/backend-api/auth/login', {
      method: 'POST',
      headers: { 'x-real-ip': '203.0.113.7', [CLIENT_IP_HEADER]: '198.51.100.1' },
    });
    const res = await middleware(req);
    expect(session).not.toHaveBeenCalled();
    expect(res.status).toBe(200);
    expect(res.headers.get('location')).toBeNull();
    // How Next passes request header overrides on (x-middleware-override-headers + x-middleware-request-*).
    expect(res.headers.get(`x-middleware-request-${CLIENT_IP_HEADER}`)).toBe('203.0.113.7');
    expect(res.headers.get(`x-middleware-request-${PROXY_SECRET_HEADER}`)).toBe(SECRET);
    // The secret is a REQUEST header only: never a response header the browser could read.
    expect(res.headers.get(PROXY_SECRET_HEADER)).toBeNull();
  });

  it('still runs the session check for pages', async () => {
    session.mockResolvedValue({ loggedIn: true, response: new Response(null) });
    await middleware(new NextRequest('https://nusantaralegacy.org/prot'));
    expect(session).toHaveBeenCalledTimes(1);
  });
});
