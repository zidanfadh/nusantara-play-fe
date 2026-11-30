/**
 * Client IP for the backend behind the /backend-api rewrite (Phase 31).
 *
 * Browser calls go browser → Vercel → nginx → NestJS, so the backend's own view of the client IP is a Vercel egress
 * address shared by many visitors. The middleware therefore tells the backend who the visitor is:
 *
 * - `x-np-client-ip`: the visitor's IP as Vercel saw it. Vercel sets `x-real-ip` itself and overwrites whatever a
 *   client sends (that is also what `ipAddress()` of `@vercel/functions` reads), so it is trusted ONLY when the code
 *   runs on Vercel (`VERCEL=1`).
 * - `x-np-proxy-secret`: `NP_PROXY_SECRET`, a server-only variable (never NEXT_PUBLIC). The backend uses
 *   `x-np-client-ip` only when this matches its own copy (constant-time compare); anything else is ignored.
 *
 * Both headers are always REMOVED from the incoming request first, so a visitor can never smuggle their own values
 * through. Without a secret or an IP nothing is added and the backend falls back to its proxy chain (as before).
 * Pure (tested): the middleware passes the request headers and process.env.
 */

export const CLIENT_IP_HEADER = 'x-np-client-ip';
export const PROXY_SECRET_HEADER = 'x-np-proxy-secret';

/** Same-origin prefix of the rewrite in next.config.ts (BACKEND_PROXY_PATH; checked by a test). */
export const BACKEND_PROXY_PREFIX = '/backend-api';

/** Shorter secrets are ignored (the backend applies the same minimum). */
export const MIN_PROXY_SECRET_LENGTH = 32;

export function isBackendProxyPath(pathname: string): boolean {
  return pathname === BACKEND_PROXY_PREFIX || pathname.startsWith(`${BACKEND_PROXY_PREFIX}/`);
}

const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const HEXTET = /^[0-9a-f]{1,4}$/i;

/** RFC 4291 text form: 8 groups, or fewer with one "::", optionally ending in an IPv4 address. */
function isIpv6(value: string): boolean {
  const halves = value.split('::');
  if (halves.length > 2) return false;
  const groups = halves.flatMap((half) => (half === '' ? [] : half.split(':')));
  let count = groups.length;
  const last = groups[groups.length - 1];
  if (last !== undefined && last.includes('.')) {
    if (!IPV4.test(last)) return false;
    groups.pop();
    count += 1; // an IPv4 tail takes two groups
  }
  if (!groups.every((g) => HEXTET.test(g))) return false;
  return halves.length === 2 ? count <= 7 : count === 8;
}

/** A plain IPv4 or IPv6 address (no port, no zone, no list), or null. */
export function normalizeIp(raw: string | null | undefined): string | null {
  const value = raw?.trim() ?? '';
  if (value === '' || value.length > 45) return null;
  if (IPV4.test(value)) return value;
  if (value.includes(':') && isIpv6(value)) return value.toLowerCase();
  return null;
}

type Env = Record<string, string | undefined>;

/** The visitor's IP as Vercel reports it, or null when not on Vercel or not a valid address. */
export function vercelClientIp(headers: Headers, env: Env): string | null {
  if (env.VERCEL !== '1') return null;
  return normalizeIp(headers.get('x-real-ip'));
}

export function proxySecret(env: Env): string | null {
  const secret = env.NP_PROXY_SECRET?.trim() ?? '';
  return secret.length >= MIN_PROXY_SECRET_LENGTH ? secret : null;
}

/** The request headers to send on to the backend. Never mutates `incoming`. */
export function backendProxyRequestHeaders(incoming: Headers, env: Env): Headers {
  const headers = new Headers(incoming);
  headers.delete(CLIENT_IP_HEADER);
  headers.delete(PROXY_SECRET_HEADER);
  const secret = proxySecret(env);
  const ip = vercelClientIp(incoming, env);
  if (secret && ip) {
    headers.set(CLIENT_IP_HEADER, ip);
    headers.set(PROXY_SECRET_HEADER, secret);
  }
  return headers;
}
