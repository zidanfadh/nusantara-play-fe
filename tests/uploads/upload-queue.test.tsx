import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { makeItems, runQueue, summarize, type UploadOne } from '@/lib/uploads/queue';
import { UploadFailedError } from '@/lib/uploads/errors';
import { protUploadJobs } from '@/lib/uploads/prot-jobs';
import { UploadPanel } from '@/components/uploads/UploadPanel';
import type { UploadTarget } from '@/lib/uploads/upload';

const T: UploadTarget = { recordType: 'prot', recordId: 'p', field: 'fotoKegiatan' };
const png = (name: string, size = 10) => new File([new Uint8Array(size)], name, { type: 'image/png' });

describe('upload queue (Phase 32)', () => {
  it('runs files one by one with progress and per-file errors', async () => {
    const order: string[] = [];
    const upload: UploadOne = async (_t, file, { onProgress }) => {
      order.push(file.name);
      onProgress(0.4);
      if (file.name === 'b.png') throw new UploadFailedError({ source: 'api', status: 400, code: 'signature_mismatch' });
      return { prot: { ok: true } };
    };
    const snapshots: string[][] = [];
    const items = makeItems([
      { target: T, file: png('a.png'), label: 'Foto kegiatan' },
      { target: T, file: png('b.png'), label: 'Foto kegiatan' },
      { target: T, file: new File(['x'], 'c.pdf', { type: 'application/pdf' }), label: 'Foto kegiatan' },
    ]);
    const out = await runQueue(items, upload, (l) => snapshots.push(l.map((i) => i.status)), new AbortController().signal);
    expect(order).toEqual(['a.png', 'b.png']); // c.pdf refused by the client check, never sent
    expect(out.map((i) => i.status)).toEqual(['done', 'error', 'error']);
    expect(out[1].error).toBe('"b.png": Isi file tidak sesuai dengan jenisnya. Simpan ulang file (misalnya ekspor lagi sebagai JPG/PNG/PDF), lalu unggah lagi.');
    expect(out[2].error).toContain('tidak diterima');
    expect(snapshots.some((s) => s[0] === 'uploading')).toBe(true);
    expect(summarize(out)).toEqual({ done: 1, failed: 2, cancelled: 0 });
  });

  it('cancel stops the running file and every waiting one; retry re-runs only those', async () => {
    const controller = new AbortController();
    const sent: string[] = [];
    const upload: UploadOne = async (_t, file, { signal }) => {
      sent.push(file.name);
      if (file.name === 'b.png') {
        controller.abort();
        if (signal.aborted) throw new UploadFailedError({ source: 'cancelled' });
      }
      return {};
    };
    const items = makeItems(['a.png', 'b.png', 'c.png'].map((n) => ({ target: T, file: png(n), label: 'Foto' })));
    const out = await runQueue(items, upload, () => {}, controller.signal);
    expect(out.map((i) => i.status)).toEqual(['done', 'cancelled', 'cancelled']);
    expect(sent).toEqual(['a.png', 'b.png']);

    const again: string[] = [];
    const retried = await runQueue(out, async (_t, f) => (again.push(f.name), {}), () => {}, new AbortController().signal, ['error', 'cancelled']);
    expect(again).toEqual(['b.png', 'c.png']);
    expect(retried.every((i) => i.status === 'done')).toBe(true);
  });
});

describe('form files → jobs', () => {
  it('keeps the field order and names the equipment', () => {
    const jobs = protUploadJobs(
      'p-9',
      {
        fotoFiles: [png('f.png')],
        videoFiles: [new File(['v'], 'v.mp4', { type: 'video/mp4' })],
        dokumenFiles: [new File(['d'], 'd.pdf', { type: 'application/pdf' })],
        peralatanFotoFiles: { 1: [png('alat.png')], 0: [] },
      },
      ['Bola', 'Biji Pinang'],
    );
    expect(jobs.map((j) => [j.file.name, j.label])).toEqual([
      ['f.png', 'Foto kegiatan'],
      ['v.mp4', 'Video kegiatan'],
      ['d.pdf', 'Dokumen'],
      ['alat.png', 'Foto alat: Biji Pinang'],
    ]);
    expect(jobs[3].target).toEqual({ recordType: 'prot', recordId: 'p-9', field: 'fotoAlat', peralatanIndex: 1 });
  });
});

describe('UploadPanel', () => {
  const items = makeItems([
    { target: T, file: png('a.png', 2 * 1024 * 1024), label: 'Foto kegiatan' },
    { target: T, file: png('b.png'), label: 'Foto kegiatan' },
  ]);
  items[0] = { ...items[0], status: 'uploading', progress: 0.42 };
  items[1] = { ...items[1], status: 'error', error: '"b.png": Koneksi terputus. Periksa internet lalu coba lagi.' };

  it('shows progress, the reason and "Batalkan" while running', () => {
    const html = renderToStaticMarkup(
      <UploadPanel items={items} running onCancel={() => {}} onRetry={() => {}} onContinue={() => {}} />,
    );
    expect(html).toContain('Mengunggah file 1 dari 2');
    expect(html).toContain('aria-valuenow="42"');
    expect(html).toContain('Mengunggah 42%');
    expect(html).toContain('Koneksi terputus');
    expect(html).toContain('Batalkan');
    expect(html).not.toContain('Coba lagi');
    expect(html).toContain('Foto kegiatan · 2 MB');
    expect(html).toContain('Foto kegiatan · 1 KB');
  });

  it('offers "Coba lagi" and "Lanjutkan" when it stopped with failures', () => {
    const stopped = [{ ...items[0], status: 'done' as const, progress: 1 }, items[1]];
    const html = renderToStaticMarkup(
      <UploadPanel items={stopped} running={false} onCancel={() => {}} onRetry={() => {}} onContinue={() => {}} continueLabel="Lihat data" />,
    );
    expect(html).toContain('1 dari 2 file terunggah. 1 gagal.');
    expect(html).toContain('Coba lagi (1)');
    expect(html).toContain('Lihat data tanpa file yang gagal');
  });
});

describe('one upload helper for every form', () => {
  const ROOT = join(__dirname, '..', '..');
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      return statSync(p).isDirectory() ? files(p) : /\.(tsx?|mjs)$/.test(n) ? [p] : [];
    });

  it('no page or component uploads files itself', () => {
    const offenders = ['app', 'components', 'hooks']
      .flatMap((d) => files(join(ROOT, d)))
      .filter((p) => /new FormData\(|\.upload(Foto|Video|DokumenKurikulum|FotoAlat|Image)\(/.test(readFileSync(p, 'utf8')))
      .map((p) => relative(ROOT, p).replace(/\\/g, '/'));
    expect(offenders).toEqual([]);
  });
});
