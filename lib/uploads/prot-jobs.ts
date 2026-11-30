/** The form's queued files → upload jobs (Phase 32). Pure; tested in tests/uploads/prot-jobs.test.ts. */
import { UPLOAD_RULES } from '@/lib/prot/upload-rules';
import type { UploadTarget } from './upload';

export interface QueuedProtFiles {
  fotoFiles?: File[];
  videoFiles?: File[];
  dokumenFiles?: File[];
  /** Equipment photos per equipment index. */
  peralatanFotoFiles?: Record<number, File[]>;
}

export interface UploadJob {
  target: UploadTarget;
  file: File;
  label: string;
}

export function protUploadJobs(
  protId: string,
  files: QueuedProtFiles,
  peralatanNames: ReadonlyArray<string | undefined> = [],
): UploadJob[] {
  const jobs: UploadJob[] = [];
  const add = (field: 'fotoKegiatan' | 'videoKegiatan' | 'dokumenKurikulum', list?: File[]) => {
    for (const file of list ?? []) {
      jobs.push({ target: { recordType: 'prot', recordId: protId, field }, file, label: UPLOAD_RULES[field].label });
    }
  };
  add('fotoKegiatan', files.fotoFiles);
  add('videoKegiatan', files.videoFiles);
  add('dokumenKurikulum', files.dokumenFiles);
  const byIndex = Object.entries(files.peralatanFotoFiles ?? {})
    .map(([k, v]) => [Number.parseInt(k, 10), v] as const)
    .filter(([i, v]) => Number.isInteger(i) && i >= 0 && Array.isArray(v))
    .sort((a, b) => a[0] - b[0]);
  for (const [index, list] of byIndex) {
    const name = peralatanNames[index]?.trim();
    for (const file of list) {
      jobs.push({
        target: { recordType: 'prot', recordId: protId, field: 'fotoAlat', peralatanIndex: index },
        file,
        label: name ? `${UPLOAD_RULES.fotoAlat.label}: ${name}` : `${UPLOAD_RULES.fotoAlat.label} ${index + 1}`,
      });
    }
  }
  return jobs;
}
