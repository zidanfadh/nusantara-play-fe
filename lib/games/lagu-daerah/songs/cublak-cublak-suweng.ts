/**
 * Cublak-Cublak Suweng (Jawa Tengah), the first song of Lagu Daerah (Phase 42).
 *
 * RIGHTS: a traditional Javanese children's song (a "dolanan" song), no living author. Cleared for the game by the
 * project (Phase 42 prompt: the ONLY song this phase may contain).
 *
 * MELODY (Phase 43, A4): melody and lyrics imported with `parseSubmission()` from the content team's submission
 * docs/lagu-daerah/submissions/cublak-cublak-suweng.txt (a published pianika not angka, rewritten into the format; the
 * source is in `meta.melodySource`). Not changed by the developers. The submission's "Dicek oleh" is empty, so
 * **Melodi perlu dicek oleh pemusik/kurator** stays and the curator status stays "menunggu tinjauan" until a musician
 * has checked it (docs/lagu-daerah/FORMAT.md, checklist). Phase 42's melody (written from memory) is replaced.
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
        { not: '3 | 5 5 2 3 | 1 -', lirik: 'Cu-blak cu-blak su-weng,' },
        { not: '2 3 | 2 5 3 2 | 1 -', lirik: 'su-we-nge ting ge-len-ter,' },
        { not: '2 3 | 2 5 3 2 | 1 -', lirik: 'mam-bu ke-tun-dhung gu-dhel,' },
        { not: '1 .5 | .6 1 2 1 | 1', lirik: 'Pak gem-pong le-ra le-re,' },
        { not: '1 1 .5 | .6 1 2 .6 | 1', lirik: 'sa-pa nggu-yu ndhe-li-ka-ke.' },
        { not: '5 . 5 | 3 2 1 2 | 3', lirik: 'Sir sir pong dhe-le go-song,' },
        { not: '5 . 5 | 3 2 1 2 | 3 - -', lirik: 'sir sir pong dhe-le go-song.' },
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
    melodySource:
      'Not angka pianika yang dimuat Tribun Jateng ("Pianika Lagu Dolanan Jawa, Not Angka Cublak Cublak Suweng", 29 Juni 2023), dicocokkan dengan versi yang sama di Portal Pati (Pikiran Rakyat); ditulis ulang ke format ini oleh tim pengembang. Titik tahan diubah menjadi "-", 0 menjadi ".", nada rendah 5) dan 6) menjadi .5 dan .6.',
    checkedBy: null,
    curatorStatus: 'menunggu tinjauan',
    checkNote: 'Melodi perlu dicek oleh pemusik/kurator.',
    rights: 'Lagu tradisional tanpa pencipta yang masih hidup; disetujui proyek untuk dipakai di permainan (Fase 42).',
    variants: ['"pak gempong lera-lere" juga dinyanyikan "pak empo lera-lere"', '"suwenge ting gelenter" juga "suwenge teng gelenter"', '"ndhelikake" juga ditulis "ndelikake"'],
  },
};
