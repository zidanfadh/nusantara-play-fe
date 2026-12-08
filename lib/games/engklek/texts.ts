/**
 * EVERY Indonesian string of Engklek (Phase 41): UI, tutorial, the live-region sentences, the rules sheet (generated
 * from rules.ts, so it always matches the engine) and "Tentang permainan".
 *
 * Archive basis: NONE. The Phase 41 search (local dev database read-only, lib/prot, the docs) found no PROT record of
 * engklek or a similar hopscotch game. So the "Tentang permainan" card states only the general shape of the game, every
 * line is "menunggu tinjauan kurator", and the other names are marked as NOT yet verified (no region is attributed to
 * them). The HUD words "Skor" and "Meleset" and the buttons "1 KAKI" / "2 KAKI" are the boss's (Canva). Change the
 * texts only here.
 */
import { rowDef } from './court';
import { BALANCE, DIFFICULTY, RULES_NAME, SAWAH, SCORING, holdFor } from './rules';
import type { Difficulty, Feet, MelesetCause, ProvinceSlug, ThrowResult } from './types';

export const GAME_TITLE = 'Engklek';
export const GAME_TAGLINE = 'Lempar gacuk ke kotak, lalu melompat dengan satu atau dua kaki sampai gunung dan kembali.';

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

export const SURFACE_NAMES = { tanah: 'tanah', pasir: 'pasir' } as const;

export const DIFFICULTY_TEXTS: readonly { value: Difficulty; label: string; explain: string }[] = [
  { value: 'mudah', label: 'Mudah', explain: 'Garis bantu bidikan panjang, waktu seimbang di satu kaki lama.' },
  { value: 'sedang', label: 'Sedang', explain: 'Garis bantu bidikan pendek, waktu seimbang makin singkat di kotak atas.' },
  { value: 'sulit', label: 'Sulit', explain: 'Tanpa garis bantu bidikan, waktu seimbang singkat.' },
];

export const CURATOR_NOTE = `${RULES_NAME}, menunggu tinjauan kurator. Belum ada catatan arsip PROT tentang permainan ini.`;
export const NO_DATA_NOTE = 'Permainan ini tidak menyimpan atau mengirim data apa pun.';
export const SETTINGS_NOTE = 'Pilihan provinsi, tingkat, dan skor terbaik hanya disimpan di perangkat ini.';

/** The boss's words (Canva): the two buttons and the HUD. */
export const BUTTONS = { one: '1 KAKI', two: '2 KAKI', ambil: 'Ambil' } as const;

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
  meleset: 'Meleset',
  melesetCount: (n: number, max: number) => `${n}/${max}`,
  target: 'Kotak',
  player: 'Kamu',
  assist: 'Bantuan waktu',
  assistExplain: 'Waktu seimbang di satu kaki lebih lama dan garis bantu bidikan selalu tampil. Cocok untuk pemain papan ketik dan pembaca layar. Skor tidak masuk skor terbaik.',
  assistOn: 'Bantuan waktu aktif',
  best: 'Skor terbaik di perangkat ini',
  bestNone: 'Belum ada skor terbaik',
  balance: 'Keseimbangan',
  /** The court is one labelled area while aiming (drag to throw; the keys are below). */
  aimArea: (box: number, sawah: boolean) =>
    sawah
      ? 'Lapangan engklek. Lemparan sawah: tarik ke belakang lalu lepas untuk melempar gacuk membelakangi lapangan. Papan ketik: panah kiri dan kanan untuk membidik, panah atas dan bawah untuk tenaga lalu Enter untuk melempar, atau tahan Spasi untuk tenaga dan lepas untuk melempar.'
      : `Lapangan engklek. Lempar gacuk ke kotak ${box}: tarik ke belakang dari gacuk, lalu lepas. Papan ketik: panah kiri dan kanan untuk membidik, panah atas dan bawah untuk tenaga lalu Enter untuk melempar, atau tahan Spasi untuk tenaga dan lepas untuk melempar.`,
  keysHint: 'A atau 1: 1 KAKI. S atau 2: 2 KAKI. Spasi: Ambil (saat melompat) atau tahan untuk tenaga lemparan. Panah kiri/kanan: bidik. Panah atas/bawah: tenaga selangkah demi selangkah, Enter: lempar. P atau Esc: jeda.',
  power: 'Tenaga',
  aim: 'Bidik',
} as const;

/** A row's name in the live region ("kotak 2", "kotak 4 dan 5", "gunung"). */
export function rowName(row: number, gacukBox: number, holding: boolean): string {
  if (row <= 0) return 'luar lapangan';
  const def = rowDef(row)!;
  if (def.kind === 'head') return 'gunung (kotak 9)';
  if (def.kind === 'single') return `kotak ${def.boxes[0]}`;
  if (!holding && def.boxes.includes(gacukBox)) return `kotak ${def.boxes.find((b) => b !== gacukBox)} (gacuk di kotak ${gacukBox})`;
  return `kotak ${def.boxes[0]} dan ${def.boxes[1]}`;
}

export function needText(next: Feet | 'ambil' | null): string {
  if (next === 'ambil') return 'Ambil gacuk';
  if (next === 1) return BUTTONS.one;
  if (next === 2) return BUTTONS.two;
  return '';
}

export const FEEDBACK = {
  meleset: 'Meleset!',
  clear: 'Kotak selesai!',
  turn: 'Balik!',
  picked: 'Gacuk diambil!',
  early: 'Goyah!',
  sawah: 'Sawah!',
} as const;

export const CAUSE_TEXTS: Readonly<Record<MelesetCause, string>> = {
  wrong: 'Salah tombol',
  gacuk: 'Menginjak kotak gacuk',
  balance: 'Kaki turun, hilang keseimbangan',
  throw: 'Gacuk tidak masuk kotak',
};

export const THROW_TEXTS: Readonly<Record<ThrowResult, (box: number | null, target: number) => string>> = {
  ok: (_box, target) => `Gacuk masuk kotak ${target}!`,
  line: () => 'Gacuk kena garis.',
  box: (box, target) => `Gacuk masuk kotak ${box}, bukan kotak ${target}.`,
  out: () => 'Gacuk keluar lapangan.',
};

export const ANNOUNCE = {
  start: 'Mulai. Lempar gacuk ke kotak 1.',
  target: (box: number) => `Lempar gacuk ke kotak ${box}.`,
  throwOk: (box: number, points: number) => `Gacuk masuk kotak ${box}! Tambah ${points} poin. Melompatlah, lewati kotak gacuk.`,
  throwMiss: (result: ThrowResult, box: number | null, target: number) => THROW_TEXTS[result](box, target),
  land: (row: string, next: string) => (next ? `Di ${row}. Berikutnya: ${next}.` : `Di ${row}.`),
  turn: (next: string) => `Balik di atas. Berikutnya: ${next}.`,
  ready: (next: string) => `Berikutnya: ${next}.`,
  picked: (next: string) => `Gacuk diambil. Berikutnya: ${next}.`,
  early: 'Terlalu cepat, tubuhmu goyah. Tunggu sebentar setelah mendarat.',
  meleset: (cause: MelesetCause, count: number, max: number) => `Meleset ${count} dari ${max}: ${CAUSE_TEXTS[cause].toLowerCase()}.`,
  practiceMeleset: (cause: MelesetCause) => `${CAUSE_TEXTS[cause]}. Ini masih latihan, tidak dihitung. Coba lagi.`,
  practiceDone: 'Latihan selesai. Mulai sekarang meleset dihitung.',
  autoAmbil: 'Gacuk diambil otomatis.',
  clear: (box: number, total: number) => `Kotak ${box} selesai! Tambah ${total} poin.`,
  sawahStart: 'Semua kotak selesai! Bonus sawah: lempar gacuk membelakangi lapangan. Kotak tempat gacuk berhenti menjadi sawahmu.',
  sawah: (box: number | null, points: number) => (box ? `Sawah! Kotak ${box} jadi sawahmu, tambah ${points} poin.` : 'Gacuk tidak berhenti di dalam kotak. Tidak ada sawah kali ini.'),
  over: (score: number, cleared: number) => `Permainan selesai. Skor ${score}, ${cleared} kotak selesai.`,
} as const;

export const TUTORIAL_UI = {
  step: (i: number, n: number) => `Langkah ${i} dari ${n}`,
  skip: 'Lewati',
  next: 'Lanjut',
  done: 'Mulai!',
};

export const TUTORIAL_STEPS: readonly { title: string; text: string }[] = [
  {
    title: 'Lempar gacuk',
    text: 'Tarik ke belakang dari gacuk, bidik, lalu lepas. Gacuk harus berhenti di dalam kotak sasaran, tidak boleh kena garis. Papan ketik: panah kiri dan kanan untuk membidik, lalu tahan dan lepas Spasi, atau atur tenaga dengan panah atas dan bawah lalu tekan Enter.',
  },
  {
    title: '1 KAKI / 2 KAKI',
    text: 'Tekan 1 KAKI untuk kotak tunggal, 2 KAKI untuk kotak berdampingan dan gunung. Lompati kotak yang ada gacuknya. Di satu kaki jangan terlalu lama, nanti goyah!',
  },
  {
    title: 'Ambil gacuk',
    text: 'Setelah balik di atas, berhenti di kotak sebelum gacuk dan tekan Ambil. Lalu lompat pulang. Kotaknya selesai!',
  },
];

const COUNT_WORDS: Readonly<Record<number, string>> = { 3: 'Tiga', 4: 'Empat', 5: 'Lima' };

/**
 * Phase 43: the line above the two buttons, always visible: what to do now, and on the trip what the next row needs
 * (with the row's name). The button it names glows on Mudah at once, on Sedang after 2 s, never on Sulit.
 */
export const HINT = {
  aim: (box: number) => `Tarik ke belakang, lalu lepas: lempar ke kotak ${box}.`,
  sawah: 'Tarik ke belakang, lalu lepas: lempar membelakangi lapangan.',
  flight: 'Gacuk dilempar…',
  next: (need: Feet | 'ambil', row: string | null) => (need === 'ambil' ? 'Berikutnya: Ambil gacuk.' : `Berikutnya: ${needText(need)}${row ? ` ke ${row}` : ''}.`),
  pause: 'Bersiap…',
} as const;

/** Phase 43: the guided first turn (the first box, Meleset not counted). */
export const GUIDE = {
  badge: 'Latihan',
  throwTitle: 'Tarik ke belakang, lalu lepas',
  throwText: 'Arah tarikan = arah lemparan, panjang tarikan = tenaga. Garis bantu menunjukkan arahnya.',
  tripTitle: 'Tekan tombol yang menyala',
  tripText: 'Kotak tunggal: 1 KAKI. Kotak berdampingan dan gunung: 2 KAKI. Lompati kotak gacuk.',
  ambilText: 'Di kotak sebelum gacuk, tekan Ambil.',
  miss: 'Latihan: tidak dihitung. Coba lagi!',
  done: 'Latihan selesai!',
  doneSub: 'Sekarang meleset dihitung.',
  skip: 'Lewati panduan',
  replay: 'Main dengan panduan',
  replayText: 'Ulangi giliran latihan: tangan penunjuk, tombol menyala, dan meleset tidak dihitung sampai kotak 1 selesai.',
} as const;

export const END_TEXT = {
  titleDone: 'Semua kotak selesai!',
  titleOut: (max: number) => `${COUNT_WORDS[max] ?? max} kali meleset`,
  stars: (n: number) => (n === 0 ? 'Belum dapat bintang' : `${n} dari 3 bintang`),
  cleared: 'Kotak selesai',
  sawah: 'Sawah',
  sawahNone: 'Belum ada',
  streak: 'Beruntun terbaik',
  newBest: 'Skor terbaik baru di perangkat ini!',
  best: 'Skor terbaik',
  assistNote: 'Main dengan Bantuan waktu: skor ini tidak masuk skor terbaik.',
  time: 'Waktu',
};

export function endSummary(score: number, cleared: number): string {
  return `Skor ${score}, ${cleared} dari 9 kotak.`;
}

/** The rules sheet, generated from rules.ts. */
export function rulesSections(d: Difficulty): { title: string; items: string[] }[] {
  const r = DIFFICULTY[d];
  const hold1 = holdFor(d, 1, false).toFixed(1).replace('.', ',');
  const hold9 = holdFor(d, 9, false).toFixed(1).replace('.', ',');
  return [
    {
      title: 'Tujuan',
      items: [
        'Selesaikan kotak 1 sampai 9 secara berurutan. Tiap giliran: lempar gacuk ke kotak sasaran, melompat sampai atas dan kembali, ambil gacuknya di jalan pulang.',
        `Permainan selesai setelah ${r.meleset} kali meleset, atau setelah kesembilan kotak selesai (lalu ada bonus sawah).`,
        'Giliran pertama permainan pertamamu adalah latihan: meleset belum dihitung sampai kotak 1 selesai.',
      ],
    },
    {
      title: 'Melempar gacuk',
      items: [
        'Tarik ke belakang dari gacuk (seperti ketapel): arah tarikan menentukan arah lemparan, panjang tarikan menentukan tenaga. Lepas untuk melempar.',
        'Gacuk terbang, jatuh, lalu tergelincir sedikit. Di tanah gacuk tergelincir lebih jauh daripada di pasir.',
        'Gacuk harus berhenti seluruhnya di dalam kotak sasaran. Kena garis, masuk kotak lain, atau keluar lapangan = meleset.',
        r.guide >= 1 ? 'Di tingkat ini garis bantu bidikan tampil penuh.' : r.guide > 0 ? 'Di tingkat ini ada garis bantu bidikan sebagian.' : 'Di tingkat ini tidak ada garis bantu bidikan.',
      ],
    },
    {
      title: 'Melompat',
      items: [
        'Tiap tekanan = satu lompatan ke baris berikutnya. Kotak tunggal (1, 2, 3, 6): 1 KAKI. Kotak berdampingan (4-5, 7-8) dan gunung (9): 2 KAKI.',
        'Kotak yang ada gacuknya dilompati. Kalau gacuk ada di salah satu kotak berdampingan, injak kotak sebelahnya dengan 1 KAKI.',
        'Salah tombol atau menginjak kotak gacuk = meleset.',
        `Di satu kaki tubuhmu makin goyah: lompat lagi sebelum kakimu turun (sekitar ${hold1} detik di kotak 1, ${hold9} detik di kotak 9). Menekan terlalu cepat sesudah mendarat juga membuat goyah. Di dua kaki kamu boleh beristirahat.`,
        r.autoAmbil
          ? 'Sampai di atas (gunung) kamu berbalik. Di tingkat ini gacuk diambil otomatis di kotak sebelum gacuk. Lalu lompat pulang sampai keluar lapangan dengan 2 KAKI.'
          : 'Sampai di atas (gunung) kamu berbalik. Di kotak sebelum gacuk tekan Ambil: membungkuk juga membuat goyah kalau sedang di satu kaki. Lalu lompat pulang sampai keluar lapangan dengan 2 KAKI.',
        r.hint === 0
          ? 'Tombol yang dibutuhkan selalu menyala, dan baris di atas tombol menulis langkah berikutnya.'
          : r.hint !== null
            ? `Tombol yang dibutuhkan menyala setelah ${r.hint} detik. Baris di atas tombol selalu menulis langkah berikutnya.`
            : 'Tombol tidak menyala di tingkat ini. Baris di atas tombol tetap menulis langkah berikutnya.',
      ],
    },
    {
      title: 'Poin',
      items: [
        `Lemparan masuk: ${SCORING.throwBase} poin, ditambah sampai ${SCORING.throwAccuracy} poin makin dekat ke tengah kotak.`,
        `Tiap lompatan rapi (tidak goyah): ${SCORING.cleanHop} poin.`,
        `Kotak selesai: ${SCORING.perBox} × nomor kotak (kotak 9 = ${SCORING.perBox * 9}).`,
        `Selesai tanpa meleset di kotak itu: ${SCORING.firstTry} poin. Selesai tanpa beristirahat lebih dari ${BALANCE.REST_LIMIT.toString().replace('.', ',')} detik: ${SCORING.noRest} poin.`,
        `Sawah: ${SAWAH.base} poin + ${SAWAH.perBox} × nomor kotak sawahmu.`,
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
  'Penyederhanaan versi digital: kamu bermain sendiri (tanpa bergantian dengan teman), satu tombol = satu lompatan, dan bonus sawah hanya satu kali lemparan di akhir permainan.';

/** "Tentang permainan": only the general shape of the game; every line awaits the curator. */
export const ABOUT = {
  title: 'Tentang permainan',
  paragraphs: [
    'Engklek adalah permainan melompat di petak-petak yang digambar di tanah. Pemain melempar gacuk (batu pipih atau pecahan genting) ke salah satu petak, lalu melompat dengan satu kaki di petak tunggal dan dua kaki di petak berdampingan, melewati petak yang ada gacuknya.',
    'Di jalan pulang gacuk diambil tanpa menginjak petaknya. Pemain yang menginjak garis, salah menapak, atau gacuknya tidak masuk petak bergantian dengan pemain lain. Setelah semua petak selesai, pemain dapat memperoleh "sawah": petak miliknya.',
  ],
  otherNames: {
    label: 'Nama lain yang sering disebut (belum terverifikasi, untuk dicek kurator):',
    names: ['sondah', 'dengklek', 'sunda manda', 'ingkling'],
  },
  curator: 'Semua keterangan di kartu ini menunggu tinjauan kurator. Belum ada catatan arsip PROT tentang permainan ini, dan asal daerah tiap nama belum dicantumkan.',
} as const;
