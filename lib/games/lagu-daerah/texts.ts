/**
 * Every Indonesian string of Lagu Daerah (Phase 42). The rules sheet is generated from rules.ts, so the text always
 * says what the game does. The song's own texts (origin, meaning, attribution, curator mark) live in its song file.
 */
import { CALIBRATION } from './calibration';
import { COUNT_IN_BEATS, MODES, RULES_NAME, WINDOWS } from './rules';
import type { Difficulty, Judgement, PlayMode, ProvinceSlug, SongMeta } from './types';

export const GAME_TITLE = 'Lagu Daerah';
export const GAME_TAGLINE = 'Mainkan lagu daerah dengan gamelan: ketuk jalur saat nada tiba di garis, lagu terus mengalun.';

export const PROVINCES: readonly ProvinceSlug[] = ['jawa-tengah', 'aceh', 'sumatera-selatan', 'kepulauan-riau', 'sulawesi-selatan'];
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

export const SOON = { title: 'Lagu segera hadir', text: 'Lagu dari provinsi ini sedang disiapkan bersama kurator.' } as const;

export const DIFFICULTY_TEXTS: readonly { value: Difficulty; label: string; explain: string }[] = [
  { value: 'mudah', label: 'Mudah', explain: `${MODES.mudah.lanes} jalur, nada pada ketukan kuat. Lagu selalu selesai.` },
  { value: 'sedang', label: 'Sedang', explain: `${MODES.sedang.lanes} jalur, sebagian besar nada. Semangat habis = coba lagi.` },
  { value: 'sulit', label: 'Sulit', explain: `${MODES.sulit.lanes} jalur, semua nada dan nada panjang yang ditahan.` },
];

export const MODE_LABELS: Readonly<Record<PlayMode, string>> = { mudah: 'Mudah', sedang: 'Sedang', sulit: 'Sulit', dengar: 'Mode dengar' };

export const JUDGEMENT_TEXTS: Readonly<Record<Judgement, string>> = { pas: 'Pas!', bagus: 'Bagus', meleset: 'Meleset' };

export const CURATOR_NOTE = `${RULES_NAME} permainan, menunggu tinjauan kurator.`;
export const NO_DATA_NOTE = 'Permainan ini tidak menyimpan atau mengirim data apa pun.';
export const SETTINGS_NOTE = 'Pilihan, kalibrasi, dan skor terbaik hanya disimpan di perangkat ini.';

export const KEYS = ['D', 'F', 'J', 'K'] as const;

export const UI = {
  chooseProvince: 'Pilih provinsi',
  chooseSong: 'Lagu',
  chooseLevel: 'Tingkat',
  options: 'Pilihan',
  lyrics: 'Tampilkan lirik',
  listenMode: 'Mode dengar',
  listenModeHint: 'Satu tombol besar: dengarkan lagunya dan ketuk pada setiap ketukan kuat (bunyi kendang). Cocok untuk pembaca layar.',
  start: 'Mulai main',
  calibrate: 'Kalibrasi',
  calibrated: (ms: number) => `Kalibrasi tersimpan: ${ms > 0 ? '+' : ''}${ms} ms`,
  notCalibrated: 'Belum dikalibrasi (sentuhan +30 ms otomatis)',
  rules: 'Cara bermain',
  about: 'Tentang lagu',
  restart: 'Main lagi',
  chooseAgain: 'Pilih lagu',
  settings: 'Pilih lagu',
  settingsAria: 'Kembali ke pilihan lagu',
  pause: 'Jeda',
  resume: 'Lanjut',
  paused: 'Dijeda',
  score: 'Skor',
  combo: 'Kombo',
  accuracy: 'Ketepatan',
  meter: 'Semangat',
  best: 'Terbaik',
  bestNone: 'Belum ada skor terbaik',
  player: 'Karaktermu',
  lanesLabel: 'Jalur gamelan',
  bigButton: 'Ketuk pada ketukan',
  keysHint: 'Tombol D F J K (atau 1 2 3 4) memukul jalur dari kiri ke kanan. Spasi, P atau Esc menjeda.',
  keysHintListen: 'Mode dengar: tombol besar, Enter, atau D F J K. Spasi, P atau Esc menjeda.',
  canvasNote: 'Panggung dan jalur nada adalah gambar hiasan; semua yang penting juga diumumkan.',
  curatorBadge: 'Menunggu tinjauan kurator',
  countdown: 'Siap…',
  /** Phase 43: the clock waits for a running audio context (phones start it only inside a tap). */
  tapToStart: 'Ketuk untuk mulai suara',
  tapToStartHint: 'Ponsel menahan suara sampai layar diketuk. Lagu mulai setelah suaranya jalan.',
  soundStalled: 'Suara terhenti — ketuk untuk lanjut',
  soundStalledHint: 'Lagu berhenti di tempat yang sama dan lanjut setelah hitungan tiga ketukan.',
  calSuggestTitle: 'Main di layar sentuh?',
  calSuggestText: 'Kalibrasi sekali (sekitar 15 detik) supaya ketukanmu dinilai tepat di ponsel ini.',
  calSuggestGo: 'Kalibrasi sekarang',
  calSuggestLater: 'Nanti saja',
  diagTitle: 'Info suara (debug)',
  diagCopy: 'Salin info',
  diagCopied: 'Info tersalin',
  diagCopyFailed: 'Tidak bisa menyalin: pilih teksnya lalu salin manual',
} as const;

export const END_TEXT = {
  titleDone: 'Lagu selesai!',
  titleFail: 'Coba lagi',
  failNote: 'Semangat penonton habis sebelum lagu selesai. Ayo coba lagi!',
  stars: (n: number) => (n === 0 ? 'Belum ada bintang' : `${n} bintang`),
  newBest: 'Skor terbaik baru di perangkat ini!',
  bestCombo: 'Kombo terbaik',
  counts: 'Pas / Bagus / Meleset',
  accuracy: 'Ketepatan',
} as const;

export const ANNOUNCE = {
  start: (title: string, mode: PlayMode) => `${title}, ${MODE_LABELS[mode]}. Hitungan ${COUNT_IN_BEATS} ketukan, lalu lagu dimulai.`,
  section: (label: string) => `Bagian: ${label}.`,
  combo: (n: number) => `Kombo ${n}!`,
  meterLow: 'Semangat menurun!',
  paused: 'Dijeda.',
  resumed: 'Lanjut dalam tiga ketukan.',
  end: (accuracy: number, score: number) => `Lagu selesai. Ketepatan ${Math.round(accuracy)} persen, skor ${score.toLocaleString('id-ID')}.`,
  fail: (accuracy: number) => `Semangat habis. Coba lagi. Ketepatan ${Math.round(accuracy)} persen.`,
} as const;

export const TUTORIAL_UI = { skip: 'Lewati', next: 'Lanjut', done: 'Mulai', step: (i: number, n: number) => `Langkah ${i} dari ${n}` } as const;

export const TUTORIAL_STEPS: readonly { title: string; text: string }[] = [
  {
    title: 'Lihat jalur',
    text: 'Nada turun di jalur gamelan menuju garis di bawah. Nada yang lebih tinggi ada di jalur kanan. Angka di nada adalah not angkanya.',
  },
  {
    title: 'Ketuk saat pas',
    text: 'Ketuk jalurnya (atau tekan D F J K) tepat saat nada menyentuh garis: "Pas!", "Bagus" atau "Meleset". Nada panjang di Sulit ditahan sampai habis.',
  },
  {
    title: 'Kalibrasi',
    text: 'Bila ketukanmu terasa selalu terlambat atau terlalu cepat, buka "Kalibrasi" di layar pilihan lagu dan ketuk mengikuti kendang. Hasilnya disimpan di perangkat ini.',
  },
];

export const CALIBRATION_TEXT = {
  title: 'Kalibrasi',
  intro: `Dengarkan ${CALIBRATION.listen} ketukan kendang, lalu ketuk tombol besar (atau Spasi) mengikuti ${CALIBRATION.tap} ketukan berikutnya. Nyalakan suara.`,
  start: 'Mulai kalibrasi',
  listen: 'Dengarkan…',
  tap: 'Ketuk sekarang!',
  tapButton: 'Ketuk',
  done: (ms: number, matched: number) => `Selisih ketukanmu ${ms > 0 ? '+' : ''}${ms} ms (${matched} ketukan). Disimpan untuk perangkat ini.`,
  failed: 'Ketukan terlalu sedikit atau tidak teratur. Coba lagi.',
  retry: 'Ulangi',
  reset: 'Hapus kalibrasi',
  close: 'Tutup',
  current: (ms: number | null) => (ms === null ? 'Belum ada kalibrasi: sentuhan +30 ms, mouse dan keyboard 0 ms.' : `Kalibrasi tersimpan: ${ms > 0 ? '+' : ''}${ms} ms.`),
  noSound: 'Suara mati: kalibrasi memakai lingkaran yang berdenyut.',
} as const;

/** "Cara bermain", generated from the rules. */
export function rulesSections(mode: PlayMode): { title: string; items: string[] }[] {
  const ms = (s: number) => Math.round(s * 1000);
  const m = MODES[mode];
  return [
    {
      title: 'Tujuan',
      items: [
        'Mainkan melodi lagu bersama gamelan: setiap nada yang kamu ketuk berbunyi dengan alat musik jalurnya.',
        'Nada yang terlewat tetap dinyanyikan pelan oleh suling, jadi lagunya tidak berhenti.',
      ],
    },
    {
      title: 'Mengetuk',
      items: [
        `"Pas!" bila ketukanmu paling jauh ${ms(WINDOWS.pas)} ms dari nada, "Bagus" sampai ${ms(WINDOWS.bagus)} ms, "Meleset" sampai ${ms(WINDOWS.meleset)} ms atau bila nada tidak diketuk.`,
        mode === 'sulit' ? 'Nada panjang (berekor) ditekan dan ditahan sampai ekornya habis.' : 'Di tingkat Sulit ada nada panjang yang harus ditahan.',
        mode === 'dengar' ? 'Mode dengar: satu tombol besar, ketuk pada setiap ketukan kuat (bunyi kendang "dang").' : `Tingkat ini punya ${m.lanes} jalur: ${m.lanes === 2 ? 'bonang dan saron' : m.lanes === 3 ? 'gambang, bonang dan saron' : 'gambang, bonang, saron dan siter'}.`,
      ],
    },
    {
      title: 'Skor dan Semangat',
      items: [
        'Pas 100 poin, Bagus 60 poin; kombo panjang memberi bonus sampai +50 %.',
        'Ketepatan: Pas dihitung penuh, Bagus 70 %, Meleset 0.',
        m.canFail ? 'Meter Semangat (penonton) naik saat kamu tepat dan turun saat meleset. Bila habis, lagu berhenti: coba lagi.' : 'Meter Semangat naik dan turun, tetapi di tingkat ini lagu selalu selesai.',
        `Bintang dari ketepatan: 1 bintang ${m.stars[0]} %, 2 bintang ${m.stars[1]} %, 3 bintang ${m.stars[2]} %.`,
      ],
    },
    {
      title: 'Waktu',
      items: [
        `Lagu dimulai setelah ${COUNT_IN_BEATS} ketukan kendang. Jeda kapan saja; lagu lanjut setelah hitungan tiga ketukan, tepat di tempat berhenti.`,
        'Bila ketukanmu selalu terasa terlambat, pakai "Kalibrasi" (sentuhan otomatis +30 ms sampai ada kalibrasi).',
      ],
    },
  ];
}

export const SIMPLIFICATIONS =
  'Jalur ketukan dibuat otomatis dari not angka lagu; iringan gamelan dan suara alat musik dibuat dengan komputer (sintesis), bukan rekaman.';

/** The "Tentang lagu" lines of a song (from its file). */
export function aboutLines(meta: SongMeta): { label: string; text: string }[] {
  return [
    { label: 'Asal', text: meta.origin },
    { label: 'Makna', text: meta.meaning },
    { label: 'Pencipta', text: meta.pencipta === 'Tradisional / NN' ? 'Tradisional (NN)' : meta.pencipta },
    ...(meta.attribution ? [{ label: 'Sering dikaitkan', text: meta.attribution }] : []),
    { label: 'Sumber melodi', text: meta.melodySource },
    ...(meta.variants?.length ? [{ label: 'Varian lirik', text: meta.variants.join('; ') }] : []),
  ];
}

export function curatorLine(meta: SongMeta): string {
  const status = meta.curatorStatus === 'disetujui' ? 'Disetujui kurator' : meta.curatorStatus === 'sedang ditinjau' ? 'Sedang ditinjau kurator' : 'Menunggu tinjauan kurator';
  return meta.curatorStatus === 'disetujui' ? `${status}${meta.checkedBy ? ` (melodi dicek: ${meta.checkedBy})` : ''}.` : `${status}. ${meta.checkNote}`;
}
