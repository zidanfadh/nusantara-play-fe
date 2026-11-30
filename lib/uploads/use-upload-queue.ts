'use client';

/** React state around `runQueue` (Phase 32): start, cancel, retry the failed files. */
import { useCallback, useRef, useState } from 'react';
import { defaultUploadDeps } from './default-deps';
import { makeItems, runQueue, summarize, type UploadItem, type UploadOne } from './queue';
import { uploadFile, type UploadTarget } from './upload';

export interface UploadQueue {
  items: UploadItem[];
  running: boolean;
  start: (jobs: Array<{ target: UploadTarget; file: File; label: string }>) => Promise<UploadItem[]>;
  retry: () => Promise<UploadItem[]>;
  cancel: () => void;
  reset: () => void;
}

export function useUploadQueue(upload?: UploadOne): UploadQueue {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [running, setRunning] = useState(false);
  const itemsRef = useRef<UploadItem[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  const doUpload: UploadOne = useCallback(
    (target, file, opts) => (upload ? upload(target, file, opts) : uploadFile(defaultUploadDeps(), target, file, opts)),
    [upload],
  );

  const run = useCallback(
    async (list: UploadItem[], which: Parameters<typeof runQueue>[4]) => {
      const controller = new AbortController();
      abortRef.current = controller;
      setRunning(true);
      try {
        return await runQueue(
          list,
          doUpload,
          (next) => {
            itemsRef.current = next;
            setItems(next);
          },
          controller.signal,
          which,
        );
      } finally {
        abortRef.current = null;
        setRunning(false);
      }
    },
    [doUpload],
  );

  const start = useCallback((jobs: Parameters<UploadQueue['start']>[0]) => run(makeItems(jobs), ['waiting']), [run]);
  const retry = useCallback(() => run(itemsRef.current, ['error', 'cancelled']), [run]);
  const cancel = useCallback(() => abortRef.current?.abort(), []);
  const reset = useCallback(() => {
    itemsRef.current = [];
    setItems([]);
  }, []);

  return { items, running, start, retry, cancel, reset };
}

export { summarize };
