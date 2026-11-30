import { describe, expect, it, vi } from 'vitest';
import { parseUploadMode } from '@/lib/uploads/mode';
import { resolveUploadMode } from '../../next.config';
import { storageErrorCode, UploadFailedError, uploadErrorMessage } from '@/lib/uploads/errors';
import {
  clientCheck,
  contentTypeOf,
  legacyUrl,
  uploadFile,
  type UploadDeps,
  type UploadTarget,
} from '@/lib/uploads/upload';
import { UploadAbortedError, type SendRequest, type SendResponse } from '@/lib/uploads/transport';

const API = 'http://localhost:3001/backend-api';
const PHOTO: UploadTarget = { recordType: 'prot', recordId: 'p-1', field: 'fotoKegiatan' };
const file = (name: string, type: string, size = 100) => new File([new Uint8Array(size)], name, { type });

function deps(mode: 'legacy' | 'presigned', answers: Array<SendResponse | ((r: SendRequest) => SendResponse)>) {
  const calls: SendRequest[] = [];
  const send = vi.fn(async (req: SendRequest) => {
    calls.push(req);
    req.onProgress?.(0.5);
    const next = answers.shift();
    if (!next) throw new Error('unexpected request');
    return typeof next === 'function' ? next(req) : next;
  });
  const d: UploadDeps = {
    mode,
    apiBase: API,
    getToken: async () => 'token-1',
    handleUnauthorized: async () => 'token-2',
    apiHeaders: { 'X-Requested-With': 'nusantara-play' },
    apiWithCredentials: true,
    send,
  };
  return { d, calls };
}

const ok = (body: unknown, status = 200): SendResponse => ({ status, text: JSON.stringify(body) });

describe('upload mode (Phase 32)', () => {
  it('is legacy unless the build says presigned, the same rule in next.config', () => {
    for (const raw of [undefined, '', 'legacy', 'yes', 'PRESIGNED', ' presigned ']) {
      expect(parseUploadMode(raw)).toBe(resolveUploadMode(raw));
    }
    expect(parseUploadMode('presigned')).toBe('presigned');
    expect(parseUploadMode(undefined)).toBe('legacy');
  });
});

describe('uploadFile, presigned mode', () => {
  it('presigns with the token, posts the file to the storage without token or cookies, then confirms', async () => {
    const { d, calls } = deps('presigned', [
      ok({ uploadId: 'up-1', url: 'http://127.0.0.1:9000/bucket', fields: { key: 'pending/prot/p-1/x.png', Policy: 'p' } }),
      { status: 204, text: '' },
      ok({ recordType: 'prot', prot: { id: 'p-1' } }),
    ]);
    const progress: number[] = [];
    const res = await uploadFile(d, PHOTO, file('a.png', 'image/png'), { onProgress: (f) => progress.push(f) });
    expect(res.prot).toEqual({ id: 'p-1' });
    expect(calls.map((c) => c.url)).toEqual([
      `${API}/uploads/presign`,
      'http://127.0.0.1:9000/bucket',
      `${API}/uploads/confirm`,
    ]);
    expect(JSON.parse(calls[0].body as string)).toEqual({
      recordType: 'prot',
      recordId: 'p-1',
      field: 'fotoKegiatan',
      contentType: 'image/png',
      size: 100,
    });
    expect(calls[0].headers).toMatchObject({ Authorization: 'Bearer token-1', 'Content-Type': 'application/json' });
    expect(calls[1].headers).toBeUndefined();
    expect(calls[1].withCredentials).toBeUndefined();
    const form = calls[1].body as FormData;
    expect([...form.keys()]).toEqual(['key', 'Policy', 'file']);
    expect(JSON.parse(calls[2].body as string)).toEqual({ uploadId: 'up-1' });
    expect(progress.at(-1)).toBe(1);
  });

  it('sends the equipment index and the NFT shape', async () => {
    const { d, calls } = deps('presigned', [ok({ uploadId: 'u', url: 'http://s', fields: {} }), { status: 204, text: '' }, ok({ url: 'https://pub/x.png' })]);
    const res = await uploadFile(d, { recordType: 'nft', field: 'image' }, file('a.webp', 'image/webp'));
    expect(res.url).toBe('https://pub/x.png');
    expect(JSON.parse(calls[0].body as string)).toEqual({ recordType: 'nft', field: 'image', contentType: 'image/webp', size: 100 });

    const second = deps('presigned', [ok({ uploadId: 'u', url: 'http://s', fields: {} }), { status: 204, text: '' }, ok({})]);
    await uploadFile(second.d, { recordType: 'prot', recordId: 'p', field: 'fotoAlat', peralatanIndex: 2 }, file('a.png', 'image/png'));
    expect(JSON.parse(second.calls[0].body as string)).toMatchObject({ field: 'fotoAlat', peralatanIndex: 2 });
  });

  it('retries the API once with a new token after a 401', async () => {
    const { d, calls } = deps('presigned', [
      { status: 401, text: '{}' },
      ok({ uploadId: 'u', url: 'http://s', fields: {} }),
      { status: 204, text: '' },
      ok({}),
    ]);
    await uploadFile(d, PHOTO, file('a.png', 'image/png'));
    expect(calls[1].headers).toMatchObject({ Authorization: 'Bearer token-2' });
  });

  it('turns storage, API, network and cancel failures into typed failures', async () => {
    const storageTooLarge = deps('presigned', [
      ok({ uploadId: 'u', url: 'http://s', fields: {} }),
      { status: 400, text: '<Error><Code>EntityTooLarge</Code></Error>' },
    ]);
    await expect(uploadFile(storageTooLarge.d, PHOTO, file('a.png', 'image/png'))).rejects.toMatchObject({
      failure: { source: 'storage', status: 400, code: 'EntityTooLarge' },
    });

    const mismatch = deps('presigned', [
      ok({ uploadId: 'u', url: 'http://s', fields: {} }),
      { status: 204, text: '' },
      ok({ code: 'signature_mismatch', message: 'x' }, 400),
    ]);
    await expect(uploadFile(mismatch.d, PHOTO, file('a.png', 'image/png'))).rejects.toMatchObject({
      failure: { source: 'api', status: 400, code: 'signature_mismatch' },
    });

    const offline = deps('presigned', [{ status: 0, text: '' }]);
    await expect(uploadFile(offline.d, PHOTO, file('a.png', 'image/png'))).rejects.toMatchObject({ failure: { source: 'network' } });

    const aborted = deps('presigned', [
      () => {
        throw new UploadAbortedError();
      },
    ]);
    await expect(uploadFile(aborted.d, PHOTO, file('a.png', 'image/png'))).rejects.toMatchObject({ failure: { source: 'cancelled' } });
    const controller = new AbortController();
    controller.abort();
    await expect(
      uploadFile(deps('presigned', []).d, PHOTO, file('a.png', 'image/png'), { signal: controller.signal }),
    ).rejects.toBeInstanceOf(UploadFailedError);
  });
});

describe('uploadFile, legacy mode', () => {
  it('posts ONE file per request to the existing route with the token', async () => {
    const { d, calls } = deps('legacy', [ok({ id: 'p-1' }, 201)]);
    const res = await uploadFile(d, PHOTO, file('a.png', 'image/png'));
    expect(res.prot).toEqual({ id: 'p-1' });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`${API}/prot/p-1/foto-kegiatan`);
    expect(calls[0].headers).toMatchObject({ Authorization: 'Bearer token-1' });
    expect(calls[0].headers).not.toHaveProperty('Content-Type');
    expect([...(calls[0].body as FormData).keys()]).toEqual(['files']);
  });

  it('knows every legacy route', () => {
    expect(legacyUrl(API, { recordType: 'prot', recordId: 'a b', field: 'videoKegiatan' })).toBe(`${API}/prot/a%20b/video-kegiatan`);
    expect(legacyUrl(API, { recordType: 'prot', recordId: 'p', field: 'dokumenKurikulum' })).toBe(`${API}/prot/p/dokumen-kurikulum`);
    expect(legacyUrl(API, { recordType: 'prot', recordId: 'p', field: 'fotoAlat', peralatanIndex: 3 })).toBe(`${API}/prot/p/peralatan/3/foto-alat`);
    expect(legacyUrl(API, { recordType: 'nft', field: 'image' })).toBe(`${API}/nfts/upload/image`);
  });

  it('reads the 413 of the new per-request limits', async () => {
    const { d } = deps('legacy', [ok({ message: 'File too large' }, 413)]);
    await expect(uploadFile(d, PHOTO, file('a.png', 'image/png'))).rejects.toMatchObject({ failure: { source: 'api', status: 413 } });
  });
});

describe('client checks and messages (Indonesian)', () => {
  it('derives the type from the extension when the browser reports none', () => {
    expect(contentTypeOf(file('a.MOV', ''))).toBe('video/quicktime');
    expect(contentTypeOf(file('a.jpg', 'image/jpg'))).toBe('image/jpeg');
    expect(clientCheck(PHOTO, file('a.pdf', 'application/pdf'))).toContain('tidak diterima');
    expect(clientCheck({ recordType: 'nft', field: 'image' }, file('a.png', 'image/png', 11 * 1024 * 1024))).toContain('terlalu besar');
    expect(clientCheck(PHOTO, file('a.png', 'image/png'))).toBeNull();
  });

  it('has a sentence for every failure', () => {
    const tenMb = 10 * 1024 * 1024;
    expect(uploadErrorMessage({ source: 'storage', status: 400, code: 'EntityTooLarge' }, tenMb)).toBe(
      'File terlalu besar. Maksimal 10 MB per file.',
    );
    expect(uploadErrorMessage({ source: 'storage', status: 403, code: 'AccessDenied' })).toContain('tidak berlaku');
    expect(uploadErrorMessage({ source: 'api', status: 400, code: 'signature_mismatch' })).toContain('tidak sesuai');
    expect(uploadErrorMessage({ source: 'api', status: 429, code: 'too_many_pending' })).toContain('Terlalu banyak unggahan');
    expect(uploadErrorMessage({ source: 'api', status: 404, code: 'uploads_disabled' })).toContain('belum aktif');
    expect(uploadErrorMessage({ source: 'api', status: 401 })).toContain('Sesi');
    expect(uploadErrorMessage({ source: 'api', status: 403 })).toContain('akses');
    expect(uploadErrorMessage({ source: 'api', status: 413 }, tenMb)).toContain('terlalu besar');
    expect(uploadErrorMessage({ source: 'api', status: 400, message: 'PROT dengan status DIKURASI tidak bisa diedit' })).toContain('Draft/Revisi');
    expect(uploadErrorMessage({ source: 'api', status: 503 })).toContain('Server');
    expect(uploadErrorMessage({ source: 'network' })).toContain('Koneksi');
    expect(uploadErrorMessage({ source: 'cancelled' })).toBe('Dibatalkan.');
    expect(storageErrorCode('<Error><Code>AccessDenied</Code><Message>x</Message></Error>')).toBe('AccessDenied');
  });
});
