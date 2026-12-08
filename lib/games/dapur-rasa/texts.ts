/**
 * Every Indonesian text of Dapur Rasa (Phase 39) AND the five menus: UI strings, difficulty labels, the tutorial
 * (3 steps), the "Cara bermain" sheet (generated from rules.ts), feedback lines, screen-reader announcements, end
 * screen lines, and per province the trays, stations, dishes, their components (with the flat food-art data) and one
 * short "Tahukah kamu?" line per dish. Pure: no React, no DOM.
 *
 * ALL menus and facts are "Aturan dasar, menunggu tinjauan kurator": the dish list is the owner's; the components were
 * designed from common knowledge of each dish and simplified for play (Phase 39 report, menu table). The facts are kept
 * short and general; no origin claims beyond the common ones. The game records nothing and makes no network call.
 *
 * How to add a province's menu: CLAUDE.md "Dapur Rasa (Phase 39)".
 */
import { CUSTOMERS, DIFFICULTY, JAM_SIBUK_SECONDS, LIVES, PLATE_MAX, ROUND_SECONDS, RULES_NAME, SCORING, SEATS } from './rules';
import type { CookMethod, Difficulty, MenuDef, OverReason, ProvinceSlug } from './types';

export const GAME_TITLE = 'Dapur Rasa';
export const GAME_TAGLINE = 'Sajikan hidangan khas daerah sebanyak-banyaknya dalam 3 menit.';
export const NO_DATA_NOTE = 'Permainan ini tidak mengirim data apa pun. Skor terbaik hanya disimpan di perangkat ini.';
export const SETTINGS_NOTE = 'Pilihan di atas hanya diingat di perangkat ini.';
export const CURATOR_NOTE = `${RULES_NAME}, menunggu tinjauan kurator.`;

export const DIFFICULTY_TEXTS: readonly { value: Difficulty; label: string; explain: string }[] = [
  { value: 'mudah', label: 'Mudah', explain: 'Pelanggan sabar, pesanan datang pelan.' },
  { value: 'sedang', label: 'Sedang', explain: 'Warung mulai ramai.' },
  { value: 'sulit', label: 'Sulit', explain: 'Pesanan datang cepat, pelanggan kurang sabar.' },
];

export const METHOD_TEXTS: Readonly<Record<CookMethod, { name: string; verb: string }>> = {
  goreng: { name: 'Penggorengan', verb: 'Goreng' },
  rebus: { name: 'Panci rebus', verb: 'Rebus' },
  bakar: { name: 'Panggangan', verb: 'Bakar' },
  kukus: { name: 'Kukusan', verb: 'Kukus' },
};

export const UI = {
  start: 'Mulai main',
  rules: 'Cara bermain',
  menu: 'Tentang hidangan',
  restart: 'Main lagi',
  changeProvince: 'Ganti provinsi',
  settings: 'Pengaturan',
  settingsAria: 'Kembali ke pengaturan',
  pause: 'Jeda',
  resume: 'Lanjut',
  paused: 'Permainan dijeda',
  trash: 'Buang isi piring',
  trashShort: 'Buang',
  plate: 'Piring',
  plateEmpty: 'Piring kosong',
  score: 'Skor',
  time: 'Waktu',
  lives: 'Nyawa',
  combo: 'Kombo',
  cook: 'Juru masak',
  province: 'Provinsi',
  difficulty: 'Tingkat kesulitan',
  close: 'Tutup',
  special: 'Pelanggan Istimewa',
  guest: 'Tamu dari daerah lain',
  jamSibuk: 'Jam Sibuk!',
  keysHint: 'Tombol 1 sampai 9 memilih bahan dan kompor, panah memilih pelanggan, Enter menyajikan, Backspace membuang, Spasi menjeda.',
  /** Phase 43: Sulit (two plates, a third stove on key 0). */
  keysHintSulit:
    'Tombol 1 sampai 7 memilih bahan, 8, 9 dan 0 memilih kompor, Q atau Tab mengganti piring, panah memilih pelanggan, Enter menyajikan piring yang dipilih, Backspace membuang, Spasi menjeda.',
  plateN: (i: number) => `Piring ${i + 1}`,
  plateActive: 'dipilih',
  timeUp: 'Waktu habis!',
  dragHint: 'Ketuk pelanggan (atau seret piring ke pelanggan) untuk menyajikan.',
} as const;

export const FEEDBACK = {
  ready: 'Matang!',
  burnt: 'Gosong!',
  stationBusy: 'Kompor penuh',
  notReady: 'Belum matang',
  full: 'Piring penuh',
  baseFirst: 'Alas dulu',
  empty: 'Piring masih kosong',
  ok: 'Benar!',
  wrong: 'Salah pesanan',
  left: 'Pelanggan pergi',
  trash: 'Piring dikosongkan',
  binned: 'Dibuang',
  lifeBack: '+1 nyawa',
} as const;

/** Station state words (shown and announced with the progress ring: never colour alone). */
export const STATION_STATE = {
  idle: 'Kosong',
  cooking: 'Memasak',
  ready: 'Matang',
  burnt: 'Gosong',
} as const;

export interface TutorialStep {
  title: string;
  text: string;
}

export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  {
    title: 'Ambil bahan',
    text: 'Lihat gelembung pesanan: gambar kecil di bawah nama hidangan adalah isinya. Ketuk baki bahan untuk menaruhnya di piring. Alas (nasi, mangkuk kuah, mi) ditaruh paling dulu.',
  },
  {
    title: 'Masak',
    text: 'Bahan bertanda api harus dimasak dulu. Ketuk bahan mentahnya: bahan masuk kompor. Saat "Matang!", ketuk kompor untuk memindahkannya ke piring. Terlambat? Gosong, buang saja.',
  },
  {
    title: 'Sajikan',
    text: 'Piring sudah sesuai pesanan? Ketuk pelanggannya, atau seret piring ke pelanggan. Pesanan salah mengurangi satu nyawa. Sajikan sebanyak mungkin dalam 3 menit!',
  },
];

export const TUTORIAL_UI = { skip: 'Lewati', next: 'Lanjut', done: 'Ayo masak', step: (i: number, n: number) => `Langkah ${i} dari ${n}` } as const;

/** m:ss (the HUD timer; the concept screen shows "3.00", the site uses the usual clock colon). */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds - 1e-9));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function livesText(lives: number): string {
  return `${lives} dari ${LIVES} nyawa`;
}

export function scoreText(score: number): string {
  return `${UI.score}: ${score.toLocaleString('id-ID')}`;
}

export interface RulesSection {
  title: string;
  items: string[];
}

/** "Cara bermain", generated from rules.ts so the sheet always matches the game. */
export function rulesSections(difficulty: Difficulty): RulesSection[] {
  const d = DIFFICULTY[difficulty];
  const pct = (x: number) => `${Math.round(x * 100)} %`;
  return [
    {
      title: 'Tujuan',
      items: [
        `Sajikan pesanan sebanyak-banyaknya dalam ${ROUND_SECONDS / 60} menit. Selama waktu masih ada, pesanan terus datang.`,
        `Kamu punya ${LIVES} nyawa. Menyajikan hidangan yang salah mengurangi satu nyawa. Permainan selesai saat waktu habis atau nyawa habis.`,
        ...(d.lifeBack !== null ? [`${d.lifeBack} sajian benar berturut-turut (tanpa salah di antaranya) mengembalikan satu nyawa yang hilang, paling banyak ${LIVES}.`] : []),
      ],
    },
    {
      title: 'Membuat hidangan',
      items: [
        `Setiap hidangan terdiri dari 2 sampai 4 bahan; urutannya bebas, kecuali alas (nasi, mangkuk kuah, mi) yang harus ditaruh paling dulu. Piring memuat paling banyak ${PLATE_MAX} bahan.`,
        `Bahan bertanda api dimasak dulu di kompor: kira-kira ${d.cookSeconds} detik sampai matang, lalu ada ${d.readyWindow} detik untuk mengambilnya sebelum gosong. Bahan gosong hanya bisa dibuang.`,
        'Tombol buang mengosongkan piring tanpa hukuman.',
        ...(d.plates > 1
          ? [
              `Ada ${d.plates} piring (Piring 1 dan Piring 2) dan ${d.stoves} kompor. Bahan masuk ke piring yang dipilih: ketuk piringnya, atau tekan Q atau Tab, untuk berganti. Ketuk pelanggan untuk menyajikan piring yang dipilih, atau seret piring mana pun ke pelanggan.`,
            ]
          : []),
      ],
    },
    {
      title: 'Pelanggan',
      items: [
        `Ada ${SEATS} kursi. Setiap pelanggan punya batas sabar. Kalau habis, pelanggan pergi: nyawa tidak berkurang, tetapi kombo putus.`,
        `Kira-kira ${pct(CUSTOMERS.guestShare)} pelanggan adalah tamu dari daerah lain dengan pakaian daerahnya sendiri.`,
        `Pelanggan Istimewa (lencana emas) memberi tip ${SCORING.specialTip} poin.`,
        `${JAM_SIBUK_SECONDS} detik terakhir adalah Jam Sibuk: pesanan datang lebih cepat.`,
      ],
    },
    {
      title: 'Skor',
      items: [
        `Hidangan benar: ${SCORING.perComponent} poin per bahan dan ${SCORING.perCooked} poin tambahan per bahan yang dimasak, ditambah bonus cepat sampai ${SCORING.speedBonus} poin.`,
        `Sajikan dengan cepat (sisa sabar paling sedikit ${pct(SCORING.fastShare)}) berturut-turut untuk kombo: ×1,5 dari 3 sajian, ×2 dari 5, ×3 dari 8.`,
        `Bintang (${DIFFICULTY_TEXTS.find((x) => x.value === difficulty)?.label}): 1 bintang untuk setiap sajian benar, 2 bintang dari ${d.stars[0]} poin, 3 bintang dari ${d.stars[1]} poin.`,
      ],
    },
  ];
}

export const SIMPLIFICATIONS =
  'Resep di permainan ini disederhanakan: kuah dan isinya dihitung satu bahan, hiasan dikurangi, dan setiap warung hanya punya 7 baki bahan. Setiap daerah dan setiap warung bisa punya cara sendiri.';

// ---------------------------------------------------------------------------------------------------------------------
// Menus (curator review). Colours: flat fills for food-art.ts.
// ---------------------------------------------------------------------------------------------------------------------

const RICE = '#F6F1E6';

export const MENUS: Readonly<Record<ProvinceSlug, MenuDef>> = {
  aceh: {
    province: 'aceh',
    provinceName: 'Aceh',
    warungName: 'Warung Serambi',
    components: [
      { id: 'nasi', name: 'Nasi', role: 'base', art: { kind: 'rice', color: RICE } },
      { id: 'mi-aceh', name: 'Mi Aceh', role: 'main', art: { kind: 'noodles', color: '#D99A3E', bits: ['#B8452A', '#7A4A2A'] } },
      { id: 'ayam-tangkap', name: 'Ayam tangkap', role: 'main', art: { kind: 'piece', shape: 'drumstick', color: '#C9822E', dark: '#8A4B17', count: 2, leaves: '#3F7A2E' } },
      { id: 'kuah-beulangong', name: 'Kuah beulangong', role: 'sauce', art: { kind: 'bowl', broth: '#C4652A', bits: ['#7A3B1E', '#E8C07A'] } },
      { id: 'emping', name: 'Emping', role: 'side', art: { kind: 'pile', colors: ['#E6C27A', '#D4AA5C'], grain: 'disc' } },
      { id: 'acar-bawang', name: 'Acar bawang', role: 'garnish', art: { kind: 'pile', colors: ['#B8407A', '#E07AA0', '#9BC26A'], grain: 'ring' } },
      { id: 'timphan', name: 'Timphan', role: 'main', art: { kind: 'parcel', leaf: '#4F8F3A', filling: '#E8C86A' } },
    ],
    trays: [
      { label: 'Nasi', component: 'nasi' },
      { label: 'Mi kuning', component: 'mi-aceh', cook: 'goreng', rawArt: { kind: 'noodles', color: '#F0D27A' } },
      { label: 'Ayam', component: 'ayam-tangkap', cook: 'goreng', rawArt: { kind: 'piece', shape: 'drumstick', color: '#F2C9A8', dark: '#D9A07E', count: 2 } },
      { label: 'Kuah beulangong', component: 'kuah-beulangong' },
      { label: 'Emping', component: 'emping' },
      { label: 'Acar bawang', component: 'acar-bawang' },
      { label: 'Adonan timphan', component: 'timphan', cook: 'kukus', rawArt: { kind: 'parcel', leaf: '#7DBA5E', filling: '#F3E3B0' } },
    ],
    stations: ['goreng', 'kukus'],
    extraStation: 'goreng',
    dishes: [
      { id: 'mie-aceh', name: 'Mie Aceh', components: ['mi-aceh', 'emping', 'acar-bawang'], fact: 'Mi kuning tebal dimasak dengan bumbu kari yang kaya rempah, sering disajikan dengan emping dan acar bawang.' },
      { id: 'ayam-tangkap', name: 'Ayam Tangkap', components: ['nasi', 'ayam-tangkap'], fact: 'Potongan ayam goreng ini disajikan bersama daun kari dan daun pandan yang ikut digoreng sampai renyah.' },
      { id: 'kuah-beulangong', name: 'Kuah Beulangong', components: ['nasi', 'kuah-beulangong', 'emping'], fact: 'Gulai daging yang dimasak dalam belanga besar; "beulangong" berarti belanga.' },
      { id: 'timphan', name: 'Timphan', components: ['timphan', 'timphan'], fact: 'Kue dari tepung ketan dan pisang berisi srikaya atau kelapa, dibungkus daun pisang lalu dikukus.' },
    ],
  },
  'sumatera-selatan': {
    province: 'sumatera-selatan',
    provinceName: 'Sumatera Selatan',
    warungName: 'Warung Tepian',
    components: [
      { id: 'pempek', name: 'Pempek', role: 'main', art: { kind: 'piece', shape: 'oval', color: '#D9A86A', dark: '#9C6B33' } },
      { id: 'cuko', name: 'Cuko', role: 'sauce', art: { kind: 'sauce', color: '#4A2A18', seeds: '#C9392C' } },
      { id: 'kuah-udang', name: 'Kuah udang', role: 'base', art: { kind: 'bowl', broth: '#E9B98A', bits: ['#E07A4A', '#F2E6C8'] } },
      { id: 'tekwan', name: 'Tekwan', role: 'main', art: { kind: 'piece', shape: 'round', color: '#EDE3CF', dark: '#CDBE9E', count: 3 } },
      { id: 'soun', name: 'Soun', role: 'side', art: { kind: 'noodles', color: '#EDE8DE' } },
      { id: 'patin', name: 'Patin', role: 'main', art: { kind: 'piece', shape: 'fish', color: '#C9C2B5', dark: '#8D8579' } },
      { id: 'kuah-pindang', name: 'Kuah pindang', role: 'base', art: { kind: 'bowl', broth: '#E2A23A', bits: ['#F2D04A', '#D9452F', '#5E9E44'] } },
    ],
    trays: [
      { label: 'Adonan pempek', component: 'pempek', cook: 'goreng', rawArt: { kind: 'piece', shape: 'oval', color: '#E9DCC4', dark: '#CDBB9A' } },
      { label: 'Cuko', component: 'cuko' },
      { label: 'Kuah udang', component: 'kuah-udang' },
      { label: 'Bola tekwan', component: 'tekwan', cook: 'rebus', rawArt: { kind: 'piece', shape: 'round', color: '#F4EEE2', dark: '#D8CDB6', count: 3 } },
      { label: 'Soun', component: 'soun' },
      { label: 'Ikan patin', component: 'patin', cook: 'rebus', rawArt: { kind: 'piece', shape: 'fish', color: '#B9B6B0', dark: '#7F7B74' } },
      { label: 'Kuah pindang', component: 'kuah-pindang' },
    ],
    stations: ['goreng', 'rebus'],
    extraStation: 'rebus',
    dishes: [
      { id: 'pempek', name: 'Pempek', components: ['pempek', 'pempek', 'cuko'], fact: 'Dibuat dari ikan dan sagu, disantap dengan cuko: kuah cuka dan gula aren yang asam, manis, dan pedas.' },
      { id: 'tekwan', name: 'Tekwan', components: ['kuah-udang', 'tekwan', 'soun'], fact: 'Bola-bola kecil adonan ikan dalam kuah kaldu udang, biasanya dengan soun, bengkuang, dan jamur.' },
      { id: 'model', name: 'Model', components: ['kuah-udang', 'pempek', 'soun'], fact: 'Adonan pempek berisi tahu, digoreng lalu disajikan dalam kuah udang seperti tekwan.' },
      { id: 'pindang-patin', name: 'Pindang Patin', components: ['kuah-pindang', 'patin'], fact: 'Ikan patin dimasak dalam kuah pindang yang asam dan pedas, sering dengan nanas dan tomat.' },
    ],
  },
  'kepulauan-riau': {
    province: 'kepulauan-riau',
    provinceName: 'Kepulauan Riau',
    warungName: 'Warung Pesisir',
    components: [
      { id: 'mi-kuning', name: 'Mi kuning', role: 'base', art: { kind: 'noodles', color: '#E9C24A' } },
      { id: 'kuah-lendir', name: 'Kuah lendir', role: 'sauce', art: { kind: 'sauce', color: '#B97A35', seeds: '#7A4A1E' } },
      { id: 'telur-rebus', name: 'Telur rebus', role: 'side', art: { kind: 'egg' } },
      { id: 'gonggong', name: 'Gonggong', role: 'main', art: { kind: 'piece', shape: 'snail', color: '#D8C2A0', dark: '#9C7E57', count: 3 } },
      { id: 'sambal', name: 'Sambal', role: 'sauce', art: { kind: 'sauce', color: '#C8321F', seeds: '#7A1A10' } },
      { id: 'otak-otak', name: 'Otak-otak', role: 'main', art: { kind: 'parcel', leaf: '#6E8F3A', filling: '#E8D9B8', grill: true } },
      { id: 'luti-gendang', name: 'Luti gendang', role: 'main', art: { kind: 'piece', shape: 'bun', color: '#D49A48', dark: '#9A5F1E' } },
    ],
    trays: [
      { label: 'Mi kuning', component: 'mi-kuning' },
      { label: 'Kuah lendir', component: 'kuah-lendir' },
      { label: 'Telur rebus', component: 'telur-rebus' },
      { label: 'Gonggong rebus', component: 'gonggong' },
      { label: 'Sambal', component: 'sambal' },
      { label: 'Otak-otak mentah', component: 'otak-otak', cook: 'bakar', rawArt: { kind: 'parcel', leaf: '#8DBA5A', filling: '#F2E6CC' } },
      { label: 'Adonan luti', component: 'luti-gendang', cook: 'goreng', rawArt: { kind: 'piece', shape: 'bun', color: '#F2E2C2', dark: '#D9C49C' } },
    ],
    stations: ['bakar', 'goreng'],
    extraStation: 'bakar',
    dishes: [
      { id: 'otak-otak', name: 'Otak-otak', components: ['otak-otak', 'otak-otak', 'sambal'], fact: 'Adonan ikan dibungkus daun lalu dibakar, biasanya dimakan dengan sambal.' },
      { id: 'gonggong', name: 'Gonggong', components: ['gonggong', 'sambal'], fact: 'Siput laut yang direbus lalu dicungkil dari cangkangnya, dimakan dengan sambal.' },
      { id: 'mie-lendir', name: 'Mie Lendir', components: ['mi-kuning', 'kuah-lendir', 'telur-rebus'], fact: 'Mi kuning bersiram kuah kental dari kacang tanah dan ubi, dengan telur rebus dan tauge.' },
      { id: 'luti-gendang', name: 'Luti Gendang', components: ['luti-gendang', 'luti-gendang'], fact: 'Roti goreng berisi sambal ikan, kudapan yang dikenal di Tanjungpinang.' },
    ],
  },
  'jawa-tengah': {
    province: 'jawa-tengah',
    provinceName: 'Jawa Tengah',
    warungName: 'Warung Pendopo',
    components: [
      { id: 'nasi', name: 'Nasi', role: 'base', art: { kind: 'rice', color: RICE } },
      { id: 'kuah-soto', name: 'Kuah soto', role: 'sauce', art: { kind: 'bowl', broth: '#E7C76A', bits: ['#F2EAD6', '#6BAF4A', '#C9A27A'] } },
      { id: 'kuah-gandul', name: 'Kuah gandul', role: 'sauce', art: { kind: 'bowl', broth: '#B9773E', bits: ['#7A4526', '#F0E2C2'] } },
      { id: 'lumpia', name: 'Lumpia', role: 'main', art: { kind: 'piece', shape: 'roll', color: '#D59A45', dark: '#9E6421' } },
      { id: 'tahu-goreng', name: 'Tahu goreng', role: 'main', art: { kind: 'piece', shape: 'cube', color: '#D9A043', dark: '#A2681C', count: 2 } },
      { id: 'gimbal', name: 'Gimbal', role: 'side', art: { kind: 'piece', shape: 'disc', color: '#C98A3A', dark: '#8E5518' } },
      { id: 'bumbu-kacang', name: 'Bumbu kacang', role: 'sauce', art: { kind: 'sauce', color: '#9A5A2A', seeds: '#5E3416' } },
    ],
    trays: [
      { label: 'Nasi', component: 'nasi' },
      { label: 'Kuah soto', component: 'kuah-soto' },
      { label: 'Kuah gandul', component: 'kuah-gandul' },
      { label: 'Kulit lumpia', component: 'lumpia', cook: 'goreng', rawArt: { kind: 'piece', shape: 'roll', color: '#F2E3C4', dark: '#D9C29A' } },
      { label: 'Tahu', component: 'tahu-goreng', cook: 'goreng', rawArt: { kind: 'piece', shape: 'cube', color: '#F4EBD4', dark: '#D9CBA6', count: 2 } },
      { label: 'Gimbal', component: 'gimbal' },
      { label: 'Bumbu kacang', component: 'bumbu-kacang' },
    ],
    stations: ['goreng', 'goreng'],
    extraStation: 'goreng',
    dishes: [
      { id: 'soto-kudus', name: 'Soto Kudus', components: ['nasi', 'kuah-soto'], fact: 'Soto berkuah bening yang disajikan dalam mangkuk kecil; di Kudus banyak yang memakai daging kerbau.' },
      { id: 'lumpia-semarang', name: 'Lumpia Semarang', components: ['lumpia', 'lumpia'], fact: 'Lumpia berisi rebung, telur, dan udang, bisa digoreng atau disajikan basah.' },
      { id: 'nasi-gandul', name: 'Nasi Gandul', components: ['nasi', 'kuah-gandul'], fact: 'Nasi dengan daging sapi berkuah santan yang gurih manis, dikenal dari Pati; biasanya beralas daun pisang.' },
      { id: 'tahu-gimbal', name: 'Tahu Gimbal', components: ['tahu-goreng', 'gimbal', 'bumbu-kacang'], fact: 'Tahu goreng dan gimbal (bakwan udang) disiram bumbu kacang, biasanya dengan lontong, kol, dan tauge.' },
    ],
  },
  'sulawesi-selatan': {
    province: 'sulawesi-selatan',
    provinceName: 'Sulawesi Selatan',
    warungName: 'Warung Pinisi',
    components: [
      { id: 'kuah-coto', name: 'Kuah coto', role: 'base', art: { kind: 'bowl', broth: '#8E5B2E', bits: ['#5A321A', '#6BAF4A', '#E6C27A'] } },
      { id: 'ketupat', name: 'Ketupat', role: 'side', art: { kind: 'ketupat', color: '#B9C76A' } },
      { id: 'bawang-goreng', name: 'Bawang goreng', role: 'garnish', art: { kind: 'pile', colors: ['#C9792E', '#A85A1E'], grain: 'flake' } },
      { id: 'kelapa-sangrai', name: 'Kelapa sangrai', role: 'garnish', art: { kind: 'pile', colors: ['#C99A5E', '#E6C99A'], grain: 'strand' } },
      { id: 'kuah-konro', name: 'Kuah konro', role: 'base', art: { kind: 'bowl', broth: '#4A2E22', bits: ['#6BAF4A', '#7A4A2E'] } },
      { id: 'iga-bakar', name: 'Iga bakar', role: 'main', art: { kind: 'piece', shape: 'rib', color: '#7A3E1E', dark: '#4A2210' } },
      { id: 'pisang-epe', name: 'Pisang epe', role: 'main', art: { kind: 'piece', shape: 'banana', color: '#E3B04A', dark: '#A8702A', drizzle: '#6E3414' } },
    ],
    trays: [
      { label: 'Kuah coto', component: 'kuah-coto' },
      { label: 'Ketupat', component: 'ketupat' },
      { label: 'Bawang goreng', component: 'bawang-goreng' },
      { label: 'Kelapa sangrai', component: 'kelapa-sangrai' },
      { label: 'Kuah konro', component: 'kuah-konro' },
      { label: 'Iga sapi', component: 'iga-bakar', cook: 'bakar', rawArt: { kind: 'piece', shape: 'rib', color: '#C2534A', dark: '#8E3028' } },
      { label: 'Pisang', component: 'pisang-epe', cook: 'bakar', rawArt: { kind: 'piece', shape: 'banana', color: '#F2D45A', dark: '#C9A030' } },
    ],
    stations: ['bakar', 'bakar'],
    extraStation: 'bakar',
    dishes: [
      { id: 'coto-makassar', name: 'Coto Makassar', components: ['kuah-coto', 'ketupat', 'bawang-goreng'], fact: 'Sup daging dengan bumbu kacang yang disangrai, biasa disantap dengan ketupat.' },
      { id: 'konro', name: 'Konro', components: ['kuah-konro', 'iga-bakar', 'ketupat'], fact: 'Iga sapi dengan kuah gelap berbumbu kluwek; ada yang disajikan berkuah, ada yang dibakar.' },
      { id: 'pallubasa', name: 'Pallubasa', components: ['kuah-coto', 'kelapa-sangrai', 'bawang-goreng'], fact: 'Mirip coto, tetapi kuahnya diberi kelapa parut sangrai sehingga lebih gurih.' },
      { id: 'pisang-epe', name: 'Pisang Epe', components: ['pisang-epe', 'pisang-epe'], fact: 'Pisang dibakar lalu dipipihkan ("epe" berarti jepit), disiram saus gula merah.' },
    ],
  },
};

/** West to east, the order of the province cards (like the character page). */
export const PROVINCES: readonly ProvinceSlug[] = ['aceh', 'sumatera-selatan', 'kepulauan-riau', 'jawa-tengah', 'sulawesi-selatan'];

/** `?provinsi=` default when nothing was chosen before (owner). */
export const DEFAULT_PROVINCE: ProvinceSlug = 'jawa-tengah';

export function isProvinceSlug(v: unknown): v is ProvinceSlug {
  return typeof v === 'string' && (PROVINCES as readonly string[]).includes(v);
}

export function componentName(province: ProvinceSlug, id: string): string {
  return MENUS[province].components.find((c) => c.id === id)?.name ?? id;
}

export function dishName(province: ProvinceSlug, id: string): string {
  return MENUS[province].dishes.find((d) => d.id === id)?.name ?? id;
}

/** "Nasi, Ayam tangkap" / "Timphan ×2, Sambal" (the order of the recipe, duplicates counted). */
export function recipeText(province: ProvinceSlug, dishId: string): string {
  const dish = MENUS[province].dishes.find((d) => d.id === dishId);
  if (!dish) return '';
  const counts = new Map<string, number>();
  for (const c of dish.components) counts.set(c, (counts.get(c) ?? 0) + 1);
  return [...counts].map(([id, n]) => (n > 1 ? `${componentName(province, id)} ×${n}` : componentName(province, id))).join(', ');
}

// ---------------------------------------------------------------------------------------------------------------------
// Announcements (aria-live) and end screen
// ---------------------------------------------------------------------------------------------------------------------

export const ANNOUNCE = {
  arrive: (seat: number, dish: string, recipe: string, special: boolean, guest: boolean) =>
    `Pelanggan baru di kursi ${seat + 1}${special ? ', Pelanggan Istimewa' : ''}${guest ? ', tamu dari daerah lain' : ''}: ${dish} (${recipe}).`,
  add: (component: string, plateCount: number, plate?: number) => `${component} di ${plate === undefined ? 'piring' : `Piring ${plate + 1}`} (${plateCount}).`,
  /** Phase 43: Sulit's plate switch and the heart that comes back. */
  plate: (plate: number, items: string) => `Piring ${plate + 1} dipilih: ${items || 'kosong'}.`,
  lifeBack: (streak: number, lives: number) => `${streak} sajian benar berturut-turut: satu nyawa kembali. Nyawa ${lives}.`,
  cookStart: (component: string) => `${component} mulai dimasak.`,
  cooked: (component: string) => `${component} matang! Ambil dari kompor.`,
  burnt: (component: string) => `${component} gosong. Buang dari kompor.`,
  serveOk: (dish: string, points: number, combo: number) => `Benar! ${dish}, ${points} poin${combo >= 3 ? `, kombo ${combo}` : ''}.`,
  serveWrong: (dish: string, lives: number) => `Salah pesanan. Pelanggan menunggu ${dish}. Nyawa tinggal ${lives}.`,
  leave: (seat: number, dish: string) => `Pelanggan kursi ${seat + 1} pergi tanpa ${dish}.`,
  jamSibuk: `${JAM_SIBUK_SECONDS} detik terakhir: Jam Sibuk!`,
  paused: 'Permainan dijeda.',
  resumed: 'Permainan dilanjutkan.',
} as const;

export function overTitle(reason: OverReason): string {
  return reason === 'time' ? 'Waktu habis!' : 'Nyawa habis!';
}

export function endSummary(served: number, score: number, bestCombo: number): string {
  return `${served} hidangan tersaji, skor ${score.toLocaleString('id-ID')}, kombo terbaik ${bestCombo}.`;
}

export const END_TEXT = {
  served: 'Hidangan tersaji',
  bestCombo: 'Kombo terbaik',
  best: 'Skor terbaik di perangkat ini',
  newBest: 'Skor terbaik baru!',
  /** Phase 40: the start screen, before any round in this browser. */
  bestNone: 'Belum ada skor terbaik untuk warung dan tingkat ini',
  stars: (n: number) => `${n} dari 3 bintang`,
  learn: 'Kenali hidangan',
  learnEmpty: 'Belum ada hidangan yang tersaji. Coba lagi!',
  fact: 'Tahukah kamu?',
} as const;
