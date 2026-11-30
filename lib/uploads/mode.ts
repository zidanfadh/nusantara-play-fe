/**
 * Upload path of this build (Phase 32). `presigned` = the browser sends each file straight to the storage URL the API
 * signs (`POST /uploads/presign` → storage → `POST /uploads/confirm`); files stay private until the record is
 * published. `legacy` (default) = multipart through the API, as before Phase 32 (one file per request since Phase 32).
 *
 * Read as the literal `process.env.NEXT_PUBLIC_UPLOAD_MODE` so Next inlines it; `next.config.ts` always defines it.
 */
export type UploadMode = 'legacy' | 'presigned';

export function parseUploadMode(raw: string | undefined): UploadMode {
  return raw?.trim().toLowerCase() === 'presigned' ? 'presigned' : 'legacy';
}

export const UPLOAD_MODE: UploadMode = parseUploadMode(process.env.NEXT_PUBLIC_UPLOAD_MODE);
