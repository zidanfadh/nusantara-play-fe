'use client';

/**
 * The upload list of a form save (Phase 32): one row per file with a progress bar, its state and, on failure, an
 * Indonesian reason; "Batalkan" while it runs; "Coba lagi" for failed or cancelled files and "Lanjutkan" afterwards.
 */
import { formatMb } from '@/lib/prot/upload-rules';
import { summarize, type UploadItem } from '@/lib/uploads/queue';

export interface UploadPanelProps {
  items: UploadItem[];
  running: boolean;
  onCancel: () => void;
  onRetry: () => void;
  /** Shown once nothing runs any more (also with failures: the record itself is saved). */
  onContinue?: () => void;
  continueLabel?: string;
}

/** Sizes under 1 MB in KB (a small PDF would read "0 MB"). */
export function formatSize(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : formatMb(bytes);
}

const STATUS_TEXT: Record<UploadItem['status'], string> = {
  waiting: 'Menunggu',
  uploading: 'Mengunggah',
  done: 'Selesai',
  error: 'Gagal',
  cancelled: 'Dibatalkan',
};

const BAR_CLASS: Record<UploadItem['status'], string> = {
  waiting: 'bg-muted-foreground/30',
  uploading: 'bg-primary',
  done: 'bg-success',
  error: 'bg-danger',
  cancelled: 'bg-muted-foreground/50',
};

export function UploadPanel({
  items,
  running,
  onCancel,
  onRetry,
  onContinue,
  continueLabel = 'Lanjutkan',
}: UploadPanelProps) {
  if (items.length === 0) return null;
  const { done, failed, cancelled } = summarize(items);
  const retryable = items.filter((i) => i.status === 'error' || i.status === 'cancelled').length;
  const headline = running
    ? `Mengunggah file ${Math.min(done + 1, items.length)} dari ${items.length}…`
    : failed + cancelled === 0
      ? `Semua file terunggah (${done}).`
      : `${done} dari ${items.length} file terunggah. ${failed > 0 ? `${failed} gagal` : ''}${failed > 0 && cancelled > 0 ? ', ' : ''}${cancelled > 0 ? `${cancelled} dibatalkan` : ''}.`;

  return (
    <section
      aria-label="Unggahan file"
      data-upload-panel
      className="rounded-lg border border-border bg-surface p-4 shadow-sm sm:p-5"
    >
      <p className="text-sm font-semibold text-foreground" role="status" aria-live="polite">
        {headline}
      </p>
      <ul className="mt-3 space-y-3">
        {items.map((item) => {
          const percent = Math.round(item.progress * 100);
          return (
            <li key={item.id} data-upload-item={item.status} className="text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate font-medium text-foreground" title={item.file.name}>
                  {item.file.name}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {STATUS_TEXT[item.status]}
                  {item.status === 'uploading' ? ` ${percent}%` : ''}
                </span>
              </div>
              <div className="text-xs text-muted-foreground">
                {item.label} · {formatSize(item.file.size)}
              </div>
              <div
                className="mt-1 h-2 w-full overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-label={`Unggah ${item.file.name}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={item.status === 'done' ? 100 : percent}
              >
                <div
                  className={`h-full rounded-full transition-[width] duration-200 ${BAR_CLASS[item.status]}`}
                  style={{ width: `${item.status === 'done' ? 100 : Math.max(percent, item.status === 'error' ? 100 : 0)}%` }}
                />
              </div>
              {item.error && item.status !== 'done' && (
                <p className="mt-1 text-xs text-danger" role={item.status === 'error' ? 'alert' : undefined}>
                  {item.error}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        {running ? (
          <button
            type="button"
            onClick={onCancel}
            className="min-h-11 rounded-md border border-input bg-background px-4 text-sm font-medium text-foreground hover:bg-muted"
          >
            Batalkan
          </button>
        ) : (
          <>
            {retryable > 0 && (
              <button
                type="button"
                onClick={onRetry}
                className="min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
              >
                Coba lagi ({retryable})
              </button>
            )}
            {onContinue && (
              <button
                type="button"
                onClick={onContinue}
                className="min-h-11 rounded-md border border-input bg-background px-4 text-sm font-medium text-foreground hover:bg-muted"
              >
                {retryable > 0 ? `${continueLabel} tanpa file yang gagal` : continueLabel}
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
