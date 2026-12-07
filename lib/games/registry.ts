/** Games hosted on the site (Phase 17; gasing since Phase 20; egrang since Phase 23; Dapur Rasa since Phase 39; Galasin since Phase 40; Engklek since Phase 41; Lagu Daerah since Phase 42). The /main page lists them in this order. */

export interface GameEntry {
  slug: string;
  title: string;
  description: string;
  href: string;
}

export const GAMES: readonly GameEntry[] = [
  {
    slug: 'congklak',
    title: 'Congklak',
    description: 'Permainan biji dan lubang untuk dua pemain. Lawan komputer atau main berdua di satu perangkat.',
    href: '/main/congklak',
  },
  {
    slug: 'gasing',
    title: 'Gasing',
    description: 'Lempar gasing dan adu putaran terlama (Uri) atau hantam gasing lawan (Pangkah). Lawan komputer.',
    href: '/main/gasing',
  },
  {
    slug: 'egrang',
    title: 'Egrang',
    description: 'Balap di atas egrang melawan komputer: egrang bambu yang tinggi atau egrang batok mengikuti irama.',
    href: '/main/egrang',
  },
  {
    slug: 'dapur-rasa',
    title: 'Dapur Rasa',
    description: 'Masak dan sajikan hidangan khas daerah sebanyak-banyaknya dalam 3 menit. Pilih warung dari lima provinsi.',
    href: '/main/dapur-rasa',
  },
  {
    slug: 'galasin',
    title: 'Galasin',
    description: 'Lewati para penjaga garis tanpa tersentuh, lalu pulang lagi. Ketuk tepat waktu; penjaga makin cepat tiap putaran.',
    href: '/main/galasin',
  },
  {
    slug: 'engklek',
    title: 'Engklek',
    description: 'Lempar gacuk ke kotak, lalu melompat dengan 1 KAKI atau 2 KAKI sampai gunung dan kembali. Ambil gacuknya, selesaikan sembilan kotak.',
    href: '/main/engklek',
  },
  {
    slug: 'lagu-daerah',
    title: 'Lagu Daerah',
    description: 'Mainkan lagu daerah bersama gamelan: ketuk jalur saat nada tiba di garis. Lagu pertama: Cublak-Cublak Suweng dari Jawa Tengah.',
    href: '/main/lagu-daerah',
  },
];
