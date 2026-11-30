/**
 * THE upload helper of every form (Phase 32): one file at a time, with progress, cancel and a typed failure.
 *
 * - presigned mode: `POST /uploads/presign` (JSON, with the login token) → the file straight to the storage URL
 *   (multipart POST with the signed policy fields; no token, no cookies) → `POST /uploads/confirm`.
 * - legacy mode: one multipart request per file to the existing route (`/prot/:id/<field>`, `/nfts/upload/image`).
 *
 * Pure apart from the injected `deps` (tests pass fakes; the app uses `defaultUploadDeps()`).
 */
import { fileError, UPLOAD_RULES, type UploadKind } from '@/lib/prot/upload-rules';
import { storageErrorCode, UploadFailedError, type UploadFailure } from './errors';
import type { UploadMode } from './mode';
import { UploadAbortedError, type Transport } from './transport';

export type UploadTarget =
  | { recordType: 'prot'; recordId: string; field: UploadKind; peralatanIndex?: number }
  | { recordType: 'nft'; field: 'image' };

export interface UploadDeps {
  mode: UploadMode;
  /** Backend base URL including /api (`getBackendApiUrl()`). */
  apiBase: string;
  getToken: () => Promise<string | null>;
  /** After a 401: a new token (local mode refresh) or null. */
  handleUnauthorized: () => Promise<string | null>;
  /** Extra headers / cookies of the build's login mode (local mode: X-Requested-With, credentials). */
  apiHeaders: Record<string, string>;
  apiWithCredentials: boolean;
  send: Transport;
}

export interface UploadOptions {
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}

/** What a finished upload gives back: the record (PROT) or the public URL (NFT image). */
export type UploadResult = { prot?: unknown; url?: string };

/** 10 MB for NFT images, like the backend's NFT_IMAGE_RULE. */
export const NFT_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
const NFT_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function maxBytesOf(target: UploadTarget): number {
  return target.recordType === 'nft' ? NFT_IMAGE_MAX_BYTES : UPLOAD_RULES[target.field].maxBytes;
}

/** The content type sent to the server: the browser's, or derived from the extension when it is empty. */
export function contentTypeOf(file: File): string {
  const t = (file.type || '').toLowerCase();
  if (t) return t === 'image/jpg' ? 'image/jpeg' : t;
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return (
    { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf', mp4: 'video/mp4', mov: 'video/quicktime' } as Record<string, string>
  )[ext] ?? 'application/octet-stream';
}

/** Client-side check before anything is sent (same rules as the form's picker). null = fine. */
export function clientCheck(target: UploadTarget, file: File): string | null {
  if (target.recordType === 'prot') return fileError(target.field, file);
  if (!NFT_IMAGE_TYPES.includes(contentTypeOf(file))) return `"${file.name}" tidak diterima. Gambar harus JPG, PNG atau WEBP.`;
  if (file.size > NFT_IMAGE_MAX_BYTES) return `"${file.name}" terlalu besar. Maksimal 10 MB per file.`;
  if (file.size === 0) return `"${file.name}" kosong (0 byte).`;
  return null;
}

const LEGACY_PATHS: Record<UploadKind, string> = {
  fotoKegiatan: 'foto-kegiatan',
  videoKegiatan: 'video-kegiatan',
  dokumenKurikulum: 'dokumen-kurikulum',
  fotoAlat: 'foto-alat',
};

export function legacyUrl(apiBase: string, target: UploadTarget): string {
  if (target.recordType === 'nft') return `${apiBase}/nfts/upload/image`;
  const id = encodeURIComponent(target.recordId);
  if (target.field === 'fotoAlat') {
    return `${apiBase}/prot/${id}/peralatan/${target.peralatanIndex ?? 0}/foto-alat`;
  }
  return `${apiBase}/prot/${id}/${LEGACY_PATHS[target.field]}`;
}

function parseJson(text: string): Record<string, unknown> | null {
  try {
    const v = JSON.parse(text) as unknown;
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function apiFailure(status: number, text: string): UploadFailure {
  if (status === 0) return { source: 'network' };
  const body = parseJson(text);
  const message = body?.message;
  return {
    source: 'api',
    status,
    code: typeof body?.code === 'string' ? body.code : undefined,
    message: typeof message === 'string' ? message : Array.isArray(message) ? message.join(' ') : undefined,
  };
}

/** An API call with the login token; one retry with a new token after a 401 (the apiClient rule). */
async function callApi(
  deps: UploadDeps,
  url: string,
  body: FormData | string,
  json: boolean,
  opts: UploadOptions,
): Promise<Record<string, unknown>> {
  const attempt = async (token: string | null) =>
    deps.send({
      method: 'POST',
      url,
      body,
      headers: {
        ...deps.apiHeaders,
        ...(json ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      withCredentials: deps.apiWithCredentials,
      onProgress: opts.onProgress,
      signal: opts.signal,
    });
  let res = await attempt(await deps.getToken());
  if (res.status === 401) {
    const retry = await deps.handleUnauthorized();
    if (retry) res = await attempt(retry);
  }
  if (res.status < 200 || res.status >= 300) throw new UploadFailedError(apiFailure(res.status, res.text));
  return parseJson(res.text) ?? {};
}

interface PresignAnswer {
  uploadId: string;
  url: string;
  fields: Record<string, string>;
}

async function uploadPresigned(
  deps: UploadDeps,
  target: UploadTarget,
  file: File,
  opts: UploadOptions,
): Promise<UploadResult> {
  const presign = (await callApi(
    deps,
    `${deps.apiBase}/uploads/presign`,
    JSON.stringify({
      recordType: target.recordType,
      ...(target.recordType === 'prot' ? { recordId: target.recordId } : {}),
      field: target.field,
      ...(target.recordType === 'prot' && target.field === 'fotoAlat'
        ? { peralatanIndex: target.peralatanIndex ?? 0 }
        : {}),
      contentType: contentTypeOf(file),
      size: file.size,
    }),
    true,
    { signal: opts.signal },
  )) as unknown as PresignAnswer;

  const form = new FormData();
  for (const [k, v] of Object.entries(presign.fields ?? {})) form.append(k, v);
  form.append('file', file, file.name);
  // The storage: no token, no cookies (a different origin in production).
  const stored = await deps.send({
    method: 'POST',
    url: presign.url,
    body: form,
    onProgress: (f) => opts.onProgress?.(f * 0.97),
    signal: opts.signal,
  });
  if (stored.status === 0) throw new UploadFailedError({ source: 'network' });
  if (stored.status < 200 || stored.status >= 300) {
    throw new UploadFailedError({ source: 'storage', status: stored.status, code: storageErrorCode(stored.text) });
  }

  const confirmed = await callApi(
    deps,
    `${deps.apiBase}/uploads/confirm`,
    JSON.stringify({ uploadId: presign.uploadId }),
    true,
    { signal: opts.signal },
  );
  opts.onProgress?.(1);
  return { prot: confirmed.prot, url: typeof confirmed.url === 'string' ? confirmed.url : undefined };
}

async function uploadLegacy(
  deps: UploadDeps,
  target: UploadTarget,
  file: File,
  opts: UploadOptions,
): Promise<UploadResult> {
  const form = new FormData();
  form.append(target.recordType === 'nft' ? 'file' : 'files', file, file.name);
  const body = await callApi(deps, legacyUrl(deps.apiBase, target), form, false, opts);
  opts.onProgress?.(1);
  return target.recordType === 'nft'
    ? { url: typeof body.url === 'string' ? body.url : undefined }
    : { prot: body };
}

/** Uploads one file. Throws `UploadFailedError` (also for a cancel: source "cancelled"). */
export async function uploadFile(
  deps: UploadDeps,
  target: UploadTarget,
  file: File,
  opts: UploadOptions = {},
): Promise<UploadResult> {
  try {
    if (opts.signal?.aborted) throw new UploadAbortedError();
    return deps.mode === 'presigned'
      ? await uploadPresigned(deps, target, file, opts)
      : await uploadLegacy(deps, target, file, opts);
  } catch (error) {
    if (error instanceof UploadFailedError) throw error;
    if (error instanceof UploadAbortedError || (error as Error)?.name === 'AbortError') {
      throw new UploadFailedError({ source: 'cancelled' });
    }
    throw new UploadFailedError({ source: 'network' });
  }
}
