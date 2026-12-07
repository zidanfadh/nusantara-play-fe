/**
 * Cublak-Cublak Suweng (Jawa Tengah), the first song of Lagu Daerah (Phase 42).
 *
 * RIGHTS: a traditional Javanese children's song (a "dolanan" song), no living author. Cleared for the game by the
 * project (Phase 42 prompt: the ONLY song this phase may contain).
 *
 * MELODY: written from the developer's memory of the commonly sung tune, in the game's key (Do = C). No recording,
 * arrangement or songbook was fetched or copied. **Melodi perlu dicek oleh pemusik/kurator**: the contour and the rhythm
 * may differ from the version people know; the curator status stays "menunggu tinjauan" until a musician has checked it
 * (docs/lagu-daerah/FORMAT.md, checklist).
 *
 * Format: lib/games/lagu-daerah/notangka.ts (and docs/lagu-daerah/FORMAT.md, in Indonesian).
 */
import type { SongSource } from '../types';

export const CUBLAK_CUBLAK_SUWENG: SongSource = {
  slug: 'cublak-cublak-suweng',
  title: 'Cublak-Cublak Suweng',
  province: 'jawa-tengah',
  tempo: 96,
  timeSignature: '4/4',
  key: 'Do = C',
  sections: [
    {
      id: 'bait',
      label: 'Bait',
      lines: [
        { not: '| [3 3] [5 3] 6 5 |', lirik: 'Cu-blak cu-blak su-weng,' },
        { not: '| [6 6] [1. 6] [5 6] 5 |', lirik: 'su-we-nge ting ge-len-ter,' },
        { not: '| [5 5] [3 5] [6 5] 3 |', lirik: 'mam-bu ke-tun-dhung gu-del,' },
        { not: '| [3 2] [3 5] [3 2] 1 |', lirik: 'pak em-po le-ra le-re,' },
        { not: '| [2 2] [3 5] [3 2] 1 | 2 - - . |', lirik: 'so-po nggu-yu ndhe-li-ka-ke.' },
        { not: '| [5 5] 6 [5 3] [5 6] |', lirik: 'Sir sir pong dhe-le ko-pong,' },
        { not: '| [5 5] 6 [5 3] 2 | 1 - - . |', lirik: 'sir sir pong dhe-le ko-pong.' },
      ],
    },
  ],
  // Sung over and over while the "suweng" goes round the hands; the game plays it three times.
  order: [
    { section: 'bait', label: 'Bait', kind: 'bait' },
    { section: 'bait', label: 'Ulang 1', kind: 'ulang' },
    { section: 'bait', label: 'Ulang 2', kind: 'ulang' },
  ],
  meta: {
    origin:
      'Lagu dolanan (lagu permainan anak) berbahasa Jawa dari Jawa Tengah. Dinyanyikan sambil bermain: satu anak ("Pak Empo") telungkup, teman-temannya menaruh telapak tangan terbuka di punggungnya, lalu sebuah "suweng" (anting) atau kerikil diedarkan dari tangan ke tangan. Di akhir lagu, Pak Empo menebak siapa yang menyembunyikannya.',
    meaning:
      'Secara harfiah lagu ini bercerita tentang anting yang disembunyikan dan dicari. Tafsiran yang sering disebut: harta yang sejati tidak dicari dengan serakah, tetapi ditemukan dengan hati yang bersih dan tenang. Tafsiran ini belum ditinjau kurator.',
    pencipta: 'Tradisional / NN',
    attribution: 'Sering dikaitkan dengan Sunan Giri; hal ini belum dapat dipastikan.',
    melodySource: 'Ditulis dari ingatan oleh tim pengembang (tanpa rekaman, aransemen, atau buku lagu), dalam nada dasar permainan (Do = C).',
    checkedBy: null,
    curatorStatus: 'menunggu tinjauan',
    checkNote: 'Melodi perlu dicek oleh pemusik/kurator.',
    rights: 'Lagu tradisional tanpa pencipta yang masih hidup; disetujui proyek untuk dipakai di permainan (Fase 42).',
    variants: ['"suwenge ting gelenter" juga dinyanyikan "suwenge teng gelenter"', '"pak empo lera-lere" juga dinyanyikan "pak empo lirak-lirik"', '"sopo ngguyu" juga ditulis "sapa ngguyu"'],
  },
};
