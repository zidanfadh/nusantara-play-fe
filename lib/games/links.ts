/**
 * Links between Jelajah province scenes and the hosted games (Phase 22; Phase 17 had one game).
 *
 * - A scene's game pavilion names its game (`PavilionDef.game`); the label and the link come from here.
 * - `from=jelajah-<slug>` on a game page is allowlisted PER GAME: only the provinces whose pavilion opens that game
 *   get "Kembali ke desa"; `from=jelajah` gives "Kembali ke peta" (the intro bumper on /jelajah). Anything else gives
 *   no back link, so it is never an open redirect.
 *
 * Pure TypeScript, no React, no network (games record nothing).
 */

export type JelajahGame = 'congklak' | 'gasing' | 'egrang' | 'dapur-rasa' | 'galasin' | 'engklek' | 'lagu-daerah';

/** Phase 23: egrang has two variants; a pavilion names its variant and the link preselects it (`?varian=`). */
export type GameVariant = 'bambu' | 'batok';

export const JELAJAH_GAMES: readonly JelajahGame[] = ['congklak', 'gasing', 'egrang', 'dapur-rasa', 'galasin', 'engklek', 'lagu-daerah'];

export const GAME_PATHS: Readonly<Record<JelajahGame, string>> = {
  congklak: '/main/congklak',
  gasing: '/main/gasing',
  egrang: '/main/egrang',
  'dapur-rasa': '/main/dapur-rasa',
  galasin: '/main/galasin',
  engklek: '/main/engklek',
  'lagu-daerah': '/main/lagu-daerah',
};

/** Neutral texts of a game pavilion: no claim about where a game comes from. */
export const GAME_TEXTS: Readonly<Record<JelajahGame, { play: string; description: string }>> = {
  congklak: {
    play: 'Main Congklak',
    description: 'Main congklak langsung di browser, lawan komputer atau berdua.',
  },
  gasing: {
    play: 'Main Gasing',
    description: 'Main gasing langsung di browser, lawan komputer: Uri atau Pangkah.',
  },
  egrang: {
    play: 'Main Egrang',
    description: 'Balap egrang langsung di browser melawan komputer: egrang bambu atau egrang batok.',
  },
  'dapur-rasa': {
    play: 'Main Dapur Rasa',
    description: 'Sajikan hidangan khas daerah sebanyak-banyaknya dalam 3 menit, langsung di browser.',
  },
  galasin: {
    play: 'Main Galasin',
    description: 'Lewati para penjaga garis tanpa tersentuh, lalu pulang lagi. Permainan ketepatan waktu, langsung di browser.',
  },
  engklek: {
    play: 'Main Engklek',
    description: 'Lempar gacuk ke kotak, lalu melompat dengan satu atau dua kaki sampai gunung dan kembali, langsung di browser.',
  },
  'lagu-daerah': {
    play: 'Main Lagu Daerah',
    description: 'Mainkan lagu daerah dengan gamelan: ketuk jalur saat nada tiba di garis, langsung di browser.',
  },
};

/**
 * Phase 25 (Phase 23 review): a pavilion that opens one variant names it, so the button says which race it starts.
 * The intro bumper keeps the plain game label (`GAME_TEXTS[game].play`, "Main Egrang").
 */
export const VARIANT_PLAY_LABELS: Readonly<Record<GameVariant, string>> = {
  bambu: 'Main Egrang Bambu',
  batok: 'Main Egrang Batok',
};

/** The "Main …" label of a pavilion: the variant's label for egrang with a variant, otherwise the game's. */
export function gamePlayLabel(game: JelajahGame, variant?: GameVariant): string {
  return game === 'egrang' && variant ? VARIANT_PLAY_LABELS[variant] : GAME_TEXTS[game].play;
}

/**
 * Phase 40: the names of the further game spots in the villages (the prompt, the 2d cards, the screen-reader list and
 * the canvas sign on the spot): the Phase 39 warung, the Phase 40 court and the Phase 41 engklek court.
 */
export const GAME_SPOT_TITLES: Readonly<Partial<Record<JelajahGame, string>>> = {
  'dapur-rasa': 'Warung Dapur Rasa',
  galasin: 'Lapangan Galasin',
  engklek: 'Lapangan Engklek',
  // Phase 42: no spot in the village; the title of the link-only entry (2d tier, screen-reader list)
  'lagu-daerah': 'Lagu Daerah',
};

/** Shown in provinces that have PROT but no playable game yet (a sign in the scene, a card on the 2d tier). */
export const GAME_SOON_TITLE = 'Game segera hadir';
export const GAME_SOON_DESCRIPTION = 'Permainan untuk desa ini sedang disiapkan.';

/** Province scenes whose pavilion opens each game. Kept equal to the scene data by a test. */
export const GAME_LINK_PROVINCES: Readonly<Record<JelajahGame, readonly string[]>> = {
  congklak: ['sumatera-selatan'],
  gasing: ['kepulauan-riau'],
  egrang: ['jawa-tengah', 'sulawesi-selatan'],
  // Phase 39: every village has a Warung Dapur Rasa (Aceh's replaced its "Game segera hadir" sign).
  'dapur-rasa': ['aceh', 'sumatera-selatan', 'kepulauan-riau', 'jawa-tengah', 'sulawesi-selatan'],
  // Phase 40: the villages with a validated area for a "Lapangan Galasin" (chalk court).
  galasin: ['aceh', 'sumatera-selatan', 'kepulauan-riau', 'jawa-tengah', 'sulawesi-selatan'],
  // Phase 41: the villages with a validated area for a "Lapangan Engklek" (chalk court).
  engklek: ['aceh', 'sumatera-selatan', 'kepulauan-riau', 'jawa-tengah', 'sulawesi-selatan'],
  // Phase 42: no village has a Lagu Daerah spot (only one song); see LINK_ONLY_PROVINCES.
  'lagu-daerah': [],
};

/**
 * Phase 42: games a village lists as a plain LINK (its 2d tier's cards and the screen-reader list; no spot in the 3D
 * scene, no prompt): Lagu Daerah in Jawa Tengah, the province of its only song. Both lists render `<Link
 * prefetch={false}>`, so the entry costs no prefetch. `from=jelajah-<slug>` of these villages gives "Kembali ke desa".
 */
export const LINK_ONLY_PROVINCES: Readonly<Partial<Record<JelajahGame, readonly string[]>>> = {
  'lagu-daerah': ['jawa-tengah'],
};

/** Phase 42: the link-only games of a village (in JELAJAH_GAMES order). */
export function linkOnlyGames(slug: string): JelajahGame[] {
  return JELAJAH_GAMES.filter((g) => LINK_ONLY_PROVINCES[g]?.includes(slug));
}

/** Phase 40: games whose link carries the village's province (`?provinsi=`): the game is set in that province. */
export const PROVINCE_GAMES: readonly JelajahGame[] = ['dapur-rasa', 'galasin', 'engklek', 'lagu-daerah'];

export interface BackLink {
  href: string;
  label: string;
}

/** Phase 39: `province` = the village's slug; Dapur Rasa opens that province's warung, Galasin (Phase 40) and Engklek (Phase 41) their courts (`?provinsi=`). */
export function gameHref(game: JelajahGame, from?: string, variant?: GameVariant, province?: string): string {
  const params: string[] = [];
  if (variant && game === 'egrang') params.push(`varian=${variant}`);
  if (province && PROVINCE_GAMES.includes(game) && /^[a-z0-9-]+$/.test(province)) params.push(`provinsi=${province}`);
  if (from) params.push(`from=${encodeURIComponent(from)}`);
  return params.length ? `${GAME_PATHS[game]}?${params.join('&')}` : GAME_PATHS[game];
}

/** Phase 41: every village with a game spot (the enterable provinces), from the allowlists above. */
export const VILLAGE_PROVINCES: readonly string[] = [...new Set(Object.values(GAME_LINK_PROVINCES).flat())];

/**
 * Phase 41: the village a game page was opened from, for the player's costume: `provinsi=<slug>` or
 * `from=jelajah-<slug>`, only for one of the VILLAGE_PROVINCES (anything else, and `/main` without them, gives null:
 * the game keeps its default costume).
 */
export function villageProvince(provinsi: string | null | undefined, from: string | null | undefined): string | null {
  if (provinsi && VILLAGE_PROVINCES.includes(provinsi)) return provinsi;
  const m = from ? /^jelajah-([a-z0-9-]+)$/.exec(from) : null;
  return m && VILLAGE_PROVINCES.includes(m[1]) ? m[1] : null;
}

/** The "back" link of a game page from its `from` query parameter (allowlisted, see above). */
export function backLinkFor(from: string | null | undefined, game: JelajahGame): BackLink | null {
  if (!from) return null;
  if (from === 'jelajah') return { href: '/jelajah', label: 'Kembali ke peta' };
  const m = /^jelajah-([a-z0-9-]+)$/.exec(from);
  if (m && (GAME_LINK_PROVINCES[game].includes(m[1]) || LINK_ONLY_PROVINCES[game]?.includes(m[1]))) return { href: `/jelajah/${m[1]}`, label: 'Kembali ke desa' };
  return null;
}
