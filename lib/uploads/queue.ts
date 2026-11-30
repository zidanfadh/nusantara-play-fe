/**
 * The upload queue of a form save (Phase 32): every file is one item with its own progress, status and Indonesian
 * error; files go one after another; cancel stops the running file and every waiting one; "Coba lagi" re-runs only
 * the failed or cancelled items. Pure (the React hook `use-upload-queue.ts` holds the state); tested in
 * tests/uploads/upload-queue.test.ts.
 */
import { UploadFailedError, uploadErrorMessage } from './errors';
import { clientCheck, maxBytesOf, type UploadResult, type UploadTarget } from './upload';

export type UploadItemStatus = 'waiting' | 'uploading' | 'done' | 'error' | 'cancelled';

export interface UploadItem {
  id: string;
  target: UploadTarget;
  file: File;
  /** Group label shown in the list ("Foto kegiatan", "Foto alat: Biji Pinang", ...). */
  label: string;
  status: UploadItemStatus;
  /** 0..1 */
  progress: number;
  /** One Indonesian sentence, with the file name, when status is error. */
  error?: string;
  result?: UploadResult;
}

export type UploadOne = (
  target: UploadTarget,
  file: File,
  opts: { onProgress: (f: number) => void; signal: AbortSignal },
) => Promise<UploadResult>;

let counter = 0;
export function makeItems(jobs: Array<{ target: UploadTarget; file: File; label: string }>): UploadItem[] {
  return jobs.map((j) => ({ ...j, id: `u${(counter += 1)}`, status: 'waiting', progress: 0 }));
}

export interface QueueSummary {
  done: number;
  failed: number;
  cancelled: number;
}

export function summarize(items: readonly UploadItem[]): QueueSummary {
  return {
    done: items.filter((i) => i.status === 'done').length,
    failed: items.filter((i) => i.status === 'error').length,
    cancelled: items.filter((i) => i.status === 'cancelled' || i.status === 'waiting').length,
  };
}

/**
 * Runs the items whose status is in `which` (default: waiting), one at a time, calling `onChange` with a new array
 * after every change. Resolves with the final list (never rejects).
 */
export async function runQueue(
  items: UploadItem[],
  upload: UploadOne,
  onChange: (items: UploadItem[]) => void,
  signal: AbortSignal,
  which: readonly UploadItemStatus[] = ['waiting'],
): Promise<UploadItem[]> {
  let list = items.map((i) => (which.includes(i.status) ? { ...i, status: 'waiting' as const, progress: 0, error: undefined } : i));
  const update = (id: string, patch: Partial<UploadItem>) => {
    list = list.map((i) => (i.id === id ? { ...i, ...patch } : i));
    onChange(list);
  };
  onChange(list);
  for (const item of list.filter((i) => i.status === 'waiting')) {
    if (signal.aborted) {
      update(item.id, { status: 'cancelled', error: `"${item.file.name}": Dibatalkan.` });
      continue;
    }
    const invalid = clientCheck(item.target, item.file);
    if (invalid) {
      update(item.id, { status: 'error', error: invalid });
      continue;
    }
    update(item.id, { status: 'uploading', progress: 0 });
    try {
      const result = await upload(item.target, item.file, {
        signal,
        onProgress: (f) => update(item.id, { progress: f }),
      });
      update(item.id, { status: 'done', progress: 1, result });
    } catch (error) {
      const failure =
        error instanceof UploadFailedError ? error.failure : ({ source: 'network' } as const);
      const cancelled = failure.source === 'cancelled';
      update(item.id, {
        status: cancelled ? 'cancelled' : 'error',
        error: `"${item.file.name}": ${uploadErrorMessage(failure, maxBytesOf(item.target))}`,
      });
    }
  }
  return list;
}
