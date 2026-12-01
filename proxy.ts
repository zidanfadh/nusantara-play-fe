import { NextResponse, type NextRequest } from 'next/server';
import { middlewareSession } from '@/lib/auth/impl/middleware';
import { loginUrlFor, safeRedirectPath } from '@/components/auth/login-redirect';
import { isPublicPath } from '@/lib/auth/public-routes';
import { backendProxyRequestHeaders, isBackendProxyPath } from '@/lib/http/backend-proxy-headers';

// Public pages: lib/auth/public-routes.ts (Phase 29; re-exported for the tests and older imports).
export { isPublicPath };

/**
 * Where the middleware sends a request, or null to let it through. Pure (tested). `loggedIn` is what the
 * build's login says (Phase 29, `middlewareSession`): supabase mode = a Supabase user (`updateSession`), local
 * mode = the `np_logged_in` cookie as a hint (the pages and the API still check the real session).
 */
export function routeDecision(
  loggedIn: boolean,
  pathname: string,
  search: string,
): { location: string } | null {
  if (!loggedIn && !isPublicPath(pathname)) {
    // Phase 18: carry the full target (path and query) and a reason (Jelajah gets its own notice).
    return { location: loginUrlFor(`${pathname}${search}`, pathname) };
  }
  if (loggedIn && (pathname === '/login' || pathname === '/signup')) {
    // Already logged in: go where the visitor wanted, otherwise the profile (as before).
    const target = safeRedirectPath(new URLSearchParams(search).get('redirectTo'));
    return { location: target ?? '/profile' };
  }
  return null;
}

/**
 * Next 16 "proxy" (formerly middleware; renamed in Phase 33 because Next 16 deprecates the `middleware` file
 * convention). Same behaviour as before: Phase 18 login gate, Phase 29 local-mode hint, Phase 31 /backend-api headers.
 * Next runs a proxy on the Node.js runtime (the middleware ran on the Edge runtime); nothing here depends on either.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Phase 31: browser API calls proxied to the backend by the rewrite in next.config.ts. Only the client-IP
  // headers are set here (lib/http/backend-proxy-headers.ts); never the session check (a Supabase call in
  // supabase mode) and never a redirect to /login. The rewrite runs after the proxy and forwards the
  // modified request headers.
  if (isBackendProxyPath(pathname)) {
    return NextResponse.next({
      request: { headers: backendProxyRequestHeaders(request.headers, process.env) },
    });
  }

  const { loggedIn, response } = await middlewareSession(request);

  const decision = routeDecision(loggedIn, pathname, search);
  if (decision) {
    return NextResponse.redirect(new URL(decision.location, request.nextUrl.origin));
  }

  return response;
}

export const config = {
  matcher: [
    // Since Phase 31 the proxy (then: middleware) also runs for /backend-api (client-IP headers only, see proxy()). The
    // second entry makes sure a /backend-api path with an image-like ending (/backend-api/x.png) cannot skip the
    // header cleanup.
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
    '/backend-api/:path*',
  ],
};
