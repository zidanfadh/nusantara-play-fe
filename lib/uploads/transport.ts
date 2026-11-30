/**
 * One HTTP request with upload progress and cancel (Phase 32). `fetch` has no upload progress, so this uses
 * XMLHttpRequest. Never sets Content-Type for FormData (the browser adds the multipart boundary).
 */
export interface SendRequest {
  method: 'POST';
  url: string;
  body: FormData | string;
  headers?: Record<string, string>;
  withCredentials?: boolean;
  /** 0..1 of the request body sent. */
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}

export interface SendResponse {
  /** 0 = network error (no answer). */
  status: number;
  text: string;
}

export type Transport = (req: SendRequest) => Promise<SendResponse>;

export class UploadAbortedError extends Error {
  constructor() {
    super('aborted');
    this.name = 'AbortError';
  }
}

export const xhrTransport: Transport = (req) =>
  new Promise<SendResponse>((resolve, reject) => {
    if (req.signal?.aborted) {
      reject(new UploadAbortedError());
      return;
    }
    const xhr = new XMLHttpRequest();
    xhr.open(req.method, req.url);
    xhr.withCredentials = req.withCredentials ?? false;
    for (const [k, v] of Object.entries(req.headers ?? {})) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) req.onProgress?.(Math.min(1, e.loaded / e.total));
    };
    const onAbort = () => xhr.abort();
    req.signal?.addEventListener('abort', onAbort, { once: true });
    const done = () => req.signal?.removeEventListener('abort', onAbort);
    xhr.onload = () => {
      done();
      resolve({ status: xhr.status, text: xhr.responseText ?? '' });
    };
    xhr.onerror = () => {
      done();
      resolve({ status: 0, text: '' });
    };
    xhr.onabort = () => {
      done();
      reject(new UploadAbortedError());
    };
    xhr.send(req.body);
  });
