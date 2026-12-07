/**
 * Types of Lagu Daerah (Phase 42): the song format (what a song file holds), the parsed song, the chart and the game
 * state. Pure TypeScript, no React or DOM.
 */

export type ProvinceSlug = 'aceh' | 'sumatera-selatan' | 'kepulauan-riau' | 'jawa-tengah' | 'sulawesi-selatan';

export type Difficulty = 'mudah' | 'sedang' | 'sulit';
/** A chart: the three difficulties, or "Mode dengar" (one big button, tap on the strong beats). */
export type PlayMode = Difficulty | 'dengar';

/** The curator's status of a song (shown on "Tentang lagu"). Only these words are allowed. */
export type CuratorStatus = 'menunggu tinjauan' | 'sedang ditinjau' | 'disetujui';

export type TimeSignature = '2/4' | '3/4' | '4/4';

/** One line of a section: the melody in not angka and its lyrics (syllables). */
export interface SongLine {
  not: string;
  lirik: string;
}

export interface SongSectionSource {
  /** Referenced by `order` (e.g. "bait"). */
  id: string;
  /** Shown to the player ("Bait"). */
  label: string;
  lines: readonly SongLine[];
}

/** One section as played, in order (a section may be played several times: "ulang"). */
export interface OrderItem {
  section: string;
  /** Shown and announced ("Bait 1", "Ulang"). */
  label: string;
  kind: 'bait' | 'ulang' | 'reff' | 'penutup';
}

export interface SongMeta {
  /** Where the song comes from, in simple words (no claim stated as certain unless it is). */
  origin: string;
  /** What the song is about, in simple words. */
  meaning: string;
  /** "Tradisional / NN" for a traditional song; a living author's name only with written permission. */
  pencipta: string;
  /** An attribution that is often given but not certain (e.g. "sering dikaitkan dengan Sunan Giri"). Optional. */
  attribution?: string;
  /** Where the melody in this file came from (a songbook with its edition, a musician, "ditulis dari ingatan"…). */
  melodySource: string;
  /** Who checked the melody against the way it is sung (name / role), null while nobody has. */
  checkedBy: string | null;
  curatorStatus: CuratorStatus;
  /** Shown with the song while it is not approved (e.g. "Melodi perlu dicek oleh pemusik/kurator."). */
  checkNote: string;
  /** Rights: why the song may be used (traditional, no living author; or the permission). */
  rights: string;
  /** Spelling or wording variants of the lyrics that are also sung. */
  variants?: readonly string[];
}

/** Hand-placed lanes per difficulty: song note index → lane (overrides the contour mapping). */
export type LaneOverrides = Partial<Record<PlayMode, Readonly<Record<number, number>>>>;

/** What a song file in `songs/` holds (plain data; validated by `schema.ts`). */
export interface SongSource {
  slug: string;
  title: string;
  province: ProvinceSlug;
  /** Beats (the time signature's unit) per minute. */
  tempo: number;
  timeSignature: TimeSignature;
  /** "Do = C" (the key the game plays the song in). */
  key: string;
  sections: readonly SongSectionSource[];
  order: readonly OrderItem[];
  meta: SongMeta;
  laneOverrides?: LaneOverrides;
}

/** One parsed note or rest of a not angka line (beats relative to the line's start). */
export interface ParsedNote {
  /** 0 = rest, 1..7 = the not angka degree. */
  degree: number;
  /** −2..2: dots below (−) or above (+). */
  octave: number;
  start: number;
  dur: number;
  /** Bar number within the line (0 = the first, a pickup bar included). */
  bar: number;
  /** 1-based column of the token in the line (error messages, the editor). */
  col: number;
}

/** A sung note of the whole song (absolute song time), the unit the chart and the karaoke line use. */
export interface SongNote {
  /** Index in `Song.notes`. */
  index: number;
  degree: number;
  octave: number;
  /** Pitch rank for the contour (octave × 7 + degree − 1). */
  rank: number;
  hz: number;
  /** Absolute beat and time (s) from the song's first beat (0). */
  beat: number;
  beats: number;
  time: number;
  dur: number;
  /** Index in `Song.order` and the karaoke line (`Song.lines`) it belongs to. */
  order: number;
  line: number;
  /** The syllable sung on this note (display text, e.g. "Cu-"), or null when it continues the previous (melisma). */
  syllable: string | null;
  /** Index of the syllable in its line (the melisma continuation keeps the previous index). */
  syllableIndex: number;
  /** Position in the bar (beats from the bar's start; 0 = the downbeat). */
  inBar: number;
}

export interface KaraokeLine {
  order: number;
  syllables: string[];
  start: number;
  end: number;
}

export interface SectionSpan {
  order: number;
  label: string;
  kind: OrderItem['kind'];
  start: number;
  end: number;
}

/** A parsed, validated song, ready for charts and sound. */
export interface Song {
  source: SongSource;
  beatsPerBar: number;
  /** Seconds per beat. */
  spb: number;
  notes: SongNote[];
  lines: KaraokeLine[];
  sections: SectionSpan[];
  /** Total length (s) of the sections played (from beat 0). */
  duration: number;
  totalBeats: number;
}

// ---- the chart and the game ----------------------------------------------------------------------------------------------

export interface ChartNote {
  id: number;
  /** The song note it comes from (−1 for Mode dengar's beats). */
  note: number;
  lane: number;
  /** Song time (s) to hit. */
  time: number;
  /** Hold length (s); 0 = a tap. */
  hold: number;
  hz: number;
  /** For Mode dengar: the beat number. */
  beat?: number;
}

export interface Chart {
  mode: PlayMode;
  lanes: number;
  notes: ChartNote[];
  /** Song time (s) of every beat (the backing and the audience). */
  beats: number[];
  sections: SectionSpan[];
  duration: number;
}

export type Judgement = 'pas' | 'bagus' | 'meleset';
/** A hold's end: held to the end ("tahan") or let go early ("lepas"). */
export type HoldResult = 'tahan' | 'lepas';

export interface LaneInput {
  kind: 'down' | 'up';
  lane: number;
  /** Song time (s) of the input, the calibration offset already taken off. */
  at: number;
}

export type GameEvent =
  | { type: 'judge'; id: number; lane: number; judgement: Judgement; err: number; at: number; combo: number }
  | { type: 'stray'; lane: number; at: number }
  | { type: 'holdStart'; id: number; lane: number }
  | { type: 'holdEnd'; id: number; lane: number; result: HoldResult; at: number }
  | { type: 'combo'; combo: number }
  | { type: 'section'; order: number; label: string; at: number }
  | { type: 'sectionEnd'; order: number; at: number }
  | { type: 'meterLow' }
  | { type: 'over'; failed: boolean; at: number };

export interface Counts {
  pas: number;
  bagus: number;
  meleset: number;
  tahan: number;
  lepas: number;
}

export interface GameState {
  mode: PlayMode;
  chart: Chart;
  /** Song time (s) the engine has reached. */
  time: number;
  /** Per chart note: undefined = pending. */
  results: (Judgement | undefined)[];
  /** Per hold chart note: undefined = not finished. */
  holdResults: (HoldResult | undefined)[];
  /** Per lane: the chart note id being held, or −1. */
  holding: number[];
  /** First chart note that may still be pending (sorted by time). */
  cursor: number;
  combo: number;
  bestCombo: number;
  score: number;
  counts: Counts;
  /** The "Semangat" meter, 0..1. */
  meter: number;
  meterLowSaid: boolean;
  /** Index of the next section to announce, and of the next section end. */
  nextSection: number;
  nextSectionEnd: number;
  over: boolean;
  failed: boolean;
}
