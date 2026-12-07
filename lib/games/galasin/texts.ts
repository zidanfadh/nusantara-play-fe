/**
 * EVERY Indonesian string of Galasin (Phase 40): UI, tutorial, the live-region sentences, the rules sheet (generated
 * from rules.ts, so it always matches the engine) and "Tentang permainan".
 *
 * Archive basis: NONE. The Phase 40 search found no PROT record of galasin / gobak sodor / hadang or a similar
 * line-guarding game (only the local DEMO seed "DEMO Gobak Sodor"). So the "Tentang permainan" card states only the
 * general shape of the game, every line is "menunggu tinjauan kurator", and the other names are marked as NOT yet
 * verified (no region is attributed to them). Change the texts only here.
 */
import { ASSIST_SPEED, DIFFICULTY, HOP_SECONDS, LINES, RULES_NAME, SCORING, SEMANGAT, STAMP_SECONDS } from './rules';
import type { Difficulty, Pattern, ProvinceSlug } from './types';

export const GAME_TITLE = 'Galasin';
export const GAME_TAGLINE = 'Lewati para penjaga garis tanpa tersentuh, lalu pulang lagi. Ketuk tepat waktu!';

export const PROVINCES: readonly ProvinceSlug[] = ['aceh', 'sumatera-selatan', 'kepulauan-riau', 'jawa-tengah', 'sulawesi-selatan'];
export const DEFAULT_PROVINCE: ProvinceSlug = 'jawa-tengah';

export const PROVINCE_NAMES: Readonly<Record<ProvinceSlug, string>> = {
  aceh: 'Aceh',
  'sumatera-selatan': 'Sumatera Selatan',
  'kepulauan-riau': 'Kepulauan Riau',
  'jawa-tengah': 'Jawa Tengah',
  'sulawesi-selatan': 'Sulawesi Selatan',
};

export function isProvinceSlug(v: unknown): v is ProvinceSlug {
  return typeof v === 'string' && (PROVINCES as readonly string[]).includes(v);
}

export const DIFFICULTY_TEXTS: readonly { value: Difficulty; label: string; explain: string }[] = [
  { value: 'mudah', label: 'Mudah', explain: `${LINES.mudah} garis penjaga, penjaga pelan dan jarang mengecoh.` },
  { value: 'sedang', label: 'Sedang', explain: `${LINES.sedang} garis penjaga, penjaga makin cepat tiap putaran.` },
  { value: 'sulit', label: 'Sulit', explain: `${LINES.sulit} garis penjaga, penjaga cepat dan suka mengecoh sejak awal.` },
];

export const CURATOR_NOTE = `${RULES_NAME}, menunggu tinjauan kurator. Belum ada catatan arsip PROT tentang permainan ini.`;
export const NO_DATA_NOTE = 'Permainan ini tidak menyimpan atau mengirim data apa pun.';
export const SETTINGS_NOTE = 'Pilihan provinsi, tingkat, dan skor terbaik hanya disimpan di perangkat ini.';

export const UI = {
  province: 'Lapangan',
  difficulty: 'Tingkat',
  start: 'Mulai main',
  rules: 'Cara bermain',
  about: 'Tentang permainan',
  restart: 'Main lagi',
  settings: 'Pengaturan',
  settingsAria: 'Kembali ke pengaturan',
  changeProvince: 'Ganti provinsi',
  pause: 'Jeda',
  resume: 'Lanjut',
  paused: 'Permainan dijeda',
  score: 'Skor',
  laps: 'Putaran',
  lines: 'Garis',
  semangat: 'Semangat',
  speed: 'Kecepatan',
  player: 'Kamu',
  assist: 'Bantuan waktu',
  assistExplain: `Penjaga bergerak ${Math.round((1 - ASSIST_SPEED) * 100)}% lebih lambat. Cocok untuk pemain papan ketik dan pembaca layar. Skor tidak masuk skor terbaik.`,
  assistOn: 'Bantuan waktu aktif',
  best: 'Skor terbaik di perangkat ini',
  bestNone: 'Belum ada skor terbaik',
  /** The whole court is one big button. */
  court: (zone: number, lines: number, dir: 1 | -1) =>
    `Lapangan galasin. ${zoneText(zone, lines)}. ${dir > 0 ? 'Arah: keluar' : 'Arah: pulang'}. Tekan untuk melompat ke kotak berikutnya.`,
  keysHint: 'Spasi, Enter, ketuk, atau klik: lompat. P atau Esc: jeda.',
} as const;

export function zoneText(zone: number, lines: number): string {
  if (zone === 0) return 'Di garis awal';
  if (zone === lines) return 'Di ujung lapangan';
  return `Di kotak ${zone} dari ${lines - 1}`;
}

export const FEEDBACK = {
  turn: 'Balik!',
  lap: 'Pulang!',
  nearMiss: 'Nyaris!',
  out: 'Mati!',
  speedUp: 'Penjaga makin cepat!',
} as const;

export const PATTERN_TEXTS: Readonly<Record<Pattern, { name: string; announce: string }>> = {
  sweep: { name: 'Menyapu', announce: '' },
  feint: { name: 'Mengecoh', announce: 'Awas, penjaga mulai mengecoh: kadang berhenti sebentar lalu jalan lagi.' },
  pair: { name: 'Berdua', announce: 'Awas, ada garis lebar dengan dua penjaga yang bergerak berlawanan.' },
  reverse: { name: 'Berbalik', announce: 'Awas, penjaga bisa berbalik lebih awal. Tanda: hentakan kaki sebelum berbalik.' },
};

export const ANNOUNCE = {
  start: (lines: number) => `Mulai. Ada ${lines} garis penjaga. Lewati semuanya, lalu pulang.`,
  cross: (line: number, lines: number, dir: 1 | -1) => `Garis ${dir > 0 ? line : lines - line + 1} dari ${lines} terlewati.`,
  nearMiss: (streak: number) => (streak > 1 ? `Nyaris! ${streak} kali berturut-turut.` : 'Nyaris!'),
  turn: 'Balik! Sekarang pulang ke garis awal.',
  lap: (laps: number, points: number) => `Pulang! Putaran ${laps} selesai, tambah ${points} poin.`,
  speedUp: 'Penjaga makin cepat.',
  out: (score: number) => `Mati! Kamu tersentuh penjaga. Skor ${score}.`,
} as const;

export const TUTORIAL_UI = {
  step: (i: number, n: number) => `Langkah ${i} dari ${n}`,
  skip: 'Lewati',
  next: 'Lanjut',
  done: 'Mulai!',
};

export const TUTORIAL_STEPS: readonly { title: string; text: string }[] = [
  { title: 'Lompat', text: 'Ketuk lapangan, klik, atau tekan Spasi / Enter: kamu melompat satu kotak ke depan.' },
  { title: 'Tunggu celah', text: 'Penjaga bergerak kiri-kanan di garisnya. Tunggu di kotak sampai garis di depanmu kosong, baru lompat. Tersentuh penjaga = mati.' },
  { title: 'Pulang', text: 'Sampai di ujung? Balik! Lewati lagi semua garis sampai garis awal: Pulang! Lalu penjaga makin cepat.' },
];

export const END_TEXT = {
  title: 'Mati! Tersentuh penjaga',
  stars: (n: number) => (n === 0 ? 'Belum dapat bintang' : `${n} dari 3 bintang`),
  laps: 'Putaran',
  lines: 'Garis',
  streak: 'Nyaris beruntun',
  newBest: 'Skor terbaik baru di perangkat ini!',
  best: 'Skor terbaik',
  assistNote: 'Main dengan Bantuan waktu: skor ini tidak masuk skor terbaik.',
  time: 'Waktu',
};

export function endSummary(score: number, laps: number, lines: number): string {
  return `Skor ${score}, ${laps} putaran, ${lines} garis.`;
}

/** The rules sheet, generated from rules.ts. */
export function rulesSections(d: Difficulty): { title: string; items: string[] }[] {
  const r = DIFFICULTY[d];
  return [
    {
      title: 'Tujuan',
      items: [
        `Lewati ${LINES[d]} garis penjaga sampai ujung lapangan ("Balik!"), lalu lewati lagi semuanya sampai garis awal ("Pulang!"). Itu satu putaran.`,
        'Mainkan putaran sebanyak-banyaknya. Permainan selesai saat kamu tersentuh penjaga ("Mati!").',
      ],
    },
    {
      title: 'Cara bergerak',
      items: [
        `Satu ketukan (atau Spasi / Enter / klik) = satu lompatan ke kotak berikutnya, sekitar ${Math.round(HOP_SECONDS * 1000)} milidetik.`,
        'Ketukan saat sedang melompat disimpan satu kali saja: lompatan berikutnya langsung menyusul.',
        'Di dalam kotak kamu aman dan boleh menunggu selama yang kamu mau.',
      ],
    },
    {
      title: 'Penjaga',
      items: [
        'Penjaga bergerak kiri-kanan di sepanjang garisnya. Tersentuh saat melompat melewati garis = mati.',
        'Tiap putaran penjaga makin cepat (sampai batas tertentu), dan cara mereka bergerak makin beragam:',
        `mengecoh (berhenti sebentar lalu jalan lagi) mulai putaran ${r.patternFrom.feint}; garis lebar dengan dua penjaga berlawanan arah mulai putaran ${r.patternFrom.pair}; berbalik lebih awal mulai putaran ${r.patternFrom.reverse}, selalu didahului hentakan kaki ${Math.round(STAMP_SECONDS * 1000)} milidetik sebelumnya.`,
        'Sentuhan dihitung dari bagian tengah badan saja, jadi sentuhan harus benar-benar kena.',
      ],
    },
    {
      title: 'Poin',
      items: [
        `${SCORING.line} poin per garis yang dilewati.`,
        `"Pulang!": ${SCORING.lap} poin × nomor putaran (putaran 2 = ${SCORING.lap * 2}).`,
        `"Nyaris!" (lolos tipis dari penjaga): ${SCORING.nearMiss} poin.`,
        `Semangat: meteran yang turun pelan saat kamu menunggu dan naik tiap lompatan (${Math.round(SEMANGAT.perHop * 100)}%). Tiap garis memberi bonus sampai ${SCORING.semangat} poin sesuai isi meteran. Semangat habis tidak membuatmu kalah.`,
        `Bintang: 1 bintang dari ${r.stars[0]} poin, 2 dari ${r.stars[1]}, 3 dari ${r.stars[2]}.`,
      ],
    },
    {
      title: 'Bantuan waktu',
      items: [UI.assistExplain],
    },
  ];
}

export const SIMPLIFICATIONS =
  'Penyederhanaan versi digital: kamu bermain sendiri melawan regu penjaga (tanpa teman satu regu yang ikut menyeberang), penjaga hanya bergerak di garisnya, dan kamu selalu lewat jalur tengah, satu kotak per lompatan.';

/** "Tentang permainan": only the general shape of the game; every line awaits the curator. */
export const ABOUT = {
  title: 'Tentang permainan',
  paragraphs: [
    'Galasin adalah permainan beregu di lapangan berpetak yang digaris di tanah. Satu regu berjaga di garis-garis lapangan dan bergerak di sepanjang garisnya; regu lain berusaha melewati semua garis tanpa tersentuh, lalu kembali ke garis awal.',
    'Pemain yang tersentuh penjaga dinyatakan keluar, dan biasanya kedua regu lalu bertukar peran.',
  ],
  otherNames: {
    label: 'Nama lain yang sering disebut (belum terverifikasi, untuk dicek kurator):',
    names: ['gobak sodor', 'galah asin', 'hadang'],
  },
  curator: 'Semua keterangan di kartu ini menunggu tinjauan kurator. Belum ada catatan arsip PROT tentang permainan ini, dan asal daerah tiap nama belum dicantumkan.',
} as const;
