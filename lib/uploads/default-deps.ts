/** The app's upload dependencies (browser only): the build's login and backend URL (Phase 32). */
import { authClient } from '@/lib/auth/client';
import { getBackendApiUrl } from '@/lib/api/base-url';
import { UPLOAD_MODE } from './mode';
import { xhrTransport } from './transport';
import type { UploadDeps } from './upload';

/** Same build-time rule as lib/api/client.ts (local mode: CSRF header + cookies on API calls). */
const LOCAL = process.env.NEXT_PUBLIC_AUTH_MODE === 'local';

export function defaultUploadDeps(): UploadDeps {
  return {
    mode: UPLOAD_MODE,
    apiBase: getBackendApiUrl(),
    getToken: () => authClient.getAccessToken(),
    handleUnauthorized: () => authClient.handleUnauthorized(),
    apiHeaders: LOCAL ? { 'X-Requested-With': 'nusantara-play' } : {},
    apiWithCredentials: LOCAL,
    send: xhrTransport,
  };
}
