/**
 * Indonesian messages for upload failures (Phase 32). Pure; tested in tests/uploads/upload-errors.test.ts.
 *
 * Sources: the API (`code` from the backend's UploadErrorFilter, or the HTTP status of the legacy routes), the storage
 * (S3 / MinIO answer a presigned POST with an XML error: `<Code>EntityTooLarge</Code>`, `AccessDenied` for an expired
 * or tampered policy), the network (status 0) and the user (cancel).
 */
import { formatMb } from '@/lib/prot/upload-rules';

export type UploadFailure =
  | { source: 'api'; status: number; code?: string; message?: string }
  | { source: 'storage'; status: number; code?: string }
  | { source: 'network' }
  | { source: 'cancelled' };

export class UploadFailedError extends Error {
  constructor(readonly failure: UploadFailure) {
    super(failure.source === 'cancelled' ? 'cancelled' : `upload failed (${failure.source})`);
    this.name = 'UploadFailedError';
  }
}

/** `<Code>…</Code>` of an S3 XML error body. */
export function storageErrorCode(xml: string): string | undefined {
  return /<Code>([^<]+)<\/Code>/.exec(xml)?.[1];
}

/** One sentence for the user (without the file name). `maxBytes` = the field's limit, for "terlalu besar". */
export function uploadErrorMessage(failure: UploadFailure, maxBytes?: number): string {
  const tooLarge = maxBytes
    ? `File terlalu besar. Maksimal ${formatMb(maxBytes)} per file.`
    : 'File terlalu besar.';
  switch (failure.source) {
    case 'cancelled':
      return 'Dibatalkan.';
    case 'network':
      return 'Koneksi terputus. Periksa internet lalu coba lagi.';
    case 'storage': {
      if (failure.code === 'EntityTooLarge') return tooLarge;
      if (failure.code === 'EntityTooSmall') return 'File kosong (0 byte).';
      if (failure.code === 'AccessDenied' || failure.status === 403) {
        return 'Izin unggah sudah tidak berlaku. Coba lagi.';
      }
      return 'Penyimpanan file menolak unggahan. Coba lagi.';
    }
    case 'api': {
      switch (failure.code) {
        case 'type_not_allowed':
        case 'type_mismatch':
          return 'Jenis file tidak diterima untuk bagian ini.';
        case 'too_large':
          return tooLarge;
        case 'empty_file':
          return 'File kosong (0 byte).';
        case 'signature_mismatch':
          return 'Isi file tidak sesuai dengan jenisnya. Simpan ulang file (misalnya ekspor lagi sebagai JPG/PNG/PDF), lalu unggah lagi.';
        case 'too_many_pending':
          return 'Terlalu banyak unggahan yang belum selesai. Tunggu sebentar lalu coba lagi.';
        case 'expired':
          return 'Waktu unggah habis. Coba lagi.';
        case 'upload_missing':
          return 'File belum sampai ke penyimpanan. Coba lagi.';
        case 'uploads_disabled':
          return 'Unggah langsung belum aktif di server. Hubungi admin.';
        case 'already_confirmed':
          return 'File ini sudah tersimpan.';
        default:
          break;
      }
      if (failure.status === 401) return 'Sesi Anda berakhir. Masuk lagi, lalu coba lagi.';
      if (failure.status === 403) return 'Anda tidak punya akses untuk mengunggah ke data ini.';
      if (failure.status === 413) return tooLarge;
      if (failure.status === 415) return 'Jenis file tidak diterima untuk bagian ini.';
      if (failure.status === 429) return 'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.';
      if (failure.status === 400 && /tidak bisa diedit/i.test(failure.message ?? '')) {
        return 'Data ini sedang diproses (bukan Draft/Revisi), jadi file tidak bisa ditambahkan.';
      }
      if (failure.status >= 500) return 'Server sedang bermasalah. Coba lagi beberapa saat lagi.';
      return 'Gagal mengunggah. Coba lagi.';
    }
  }
}
