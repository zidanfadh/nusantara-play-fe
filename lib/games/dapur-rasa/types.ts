/**
 * Types of Dapur Rasa (Phase 39), the regional cooking / serving mini game. Pure: no React, no DOM.
 *
 * A province's MENU (texts.ts) has up to 7 trays, up to 2 cooking stations and 4 dishes. A dish is a multiset of 2 to
 * 4 components; a component is either taken straight from a tray or cooked at a station from a raw tray item.
 */

/** The five provinces with a warung (the enterable Jelajah villages, west to east). */
export type ProvinceSlug = 'aceh' | 'sumatera-selatan' | 'jawa-tengah' | 'kepulauan-riau' | 'sulawesi-selatan';

export type Difficulty = 'mudah' | 'sedang' | 'sulit';

/** How a station cooks. `kukus` (steaming) is Aceh's timphan. */
export type CookMethod = 'goreng' | 'rebus' | 'bakar' | 'kukus';

/** Role of a component on the plate. A base (rice, a bowl of broth, noodles) must be the first item. */
export type ComponentRole = 'base' | 'main' | 'side' | 'sauce' | 'garnish';

/**
 * How a component is drawn (food-art.ts): a small vocabulary of flat vector shapes with colours, so a new menu needs
 * data, not drawing code. Colours are hex.
 */
export type FoodArt =
  /** A mound of rice (or another grain), optionally on a leaf. */
  | { kind: 'rice'; color: string; leaf?: boolean }
  /** A bowl of broth / curry / gravy with floating bits. */
  | { kind: 'bowl'; broth: string; bits: readonly string[]; bowl?: string }
  /** A small dish of sauce (cuko, sambal, peanut sauce). */
  | { kind: 'sauce'; color: string; seeds?: string; dish?: string }
  /** Noodles: a tangle of strands. */
  | { kind: 'noodles'; color: string; bits?: readonly string[] }
  /** Fried / grilled pieces: shape and colours. */
  | {
      kind: 'piece';
      shape: 'oval' | 'roll' | 'cube' | 'round' | 'drumstick' | 'rib' | 'bun' | 'banana' | 'snail' | 'disc' | 'fish';
      color: string;
      dark: string;
      count?: number;
      /** Fried leaves on top (ayam tangkap) or a sauce drizzle (pisang epe). */
      leaves?: string;
      drizzle?: string;
    }
  /** A parcel wrapped in a leaf (timphan, otak-otak). */
  | { kind: 'parcel'; leaf: string; filling: string; grill?: boolean }
  /** Small things scattered in a pile (bean sprouts, fried shallots, grated coconut, pickles, crackers). */
  | { kind: 'pile'; colors: readonly string[]; grain: 'strand' | 'flake' | 'dice' | 'disc' | 'ring' }
  /** A woven rice cake (ketupat) or a halved boiled egg. */
  | { kind: 'ketupat'; color: string }
  | { kind: 'egg' };

export interface ComponentDef {
  id: string;
  /** Indonesian name shown on trays, tickets and the plate. */
  name: string;
  role: ComponentRole;
  art: FoodArt;
}

/** A tray along the counter: gives `component` straight onto the plate, or (with `cook`) a raw item to a station. */
export interface TrayDef {
  /** Indonesian label on the tray (the raw item's name for cooking trays, e.g. "Adonan pempek"). */
  label: string;
  /** Component put on the plate (ready trays) or produced by the station (cooking trays). */
  component: string;
  /** Cooking trays: the station method; the raw item is drawn with `rawArt`. */
  cook?: CookMethod;
  rawArt?: FoodArt;
}

export interface DishDef {
  id: string;
  /** Indonesian dish name. */
  name: string;
  /** Component ids, a multiset (a component listed twice is needed twice). 2 to 4 items. */
  components: readonly string[];
  /** One short, factual "Tahukah kamu?" line (curator review). */
  fact: string;
}

export interface MenuDef {
  province: ProvinceSlug;
  /** Province name as shown. */
  provinceName: string;
  /** Name of the warung on the sign. */
  warungName: string;
  components: readonly ComponentDef[];
  /** At most 7 trays, in key order (keys 1..7). */
  trays: readonly TrayDef[];
  /** At most 2 stations (keys after the trays). */
  stations: readonly CookMethod[];
  /** Phase 43: the third stove on Sulit (key 0): the method the menu's cooked items need most. */
  extraStation: CookMethod;
  /** Exactly 4 dishes. */
  dishes: readonly DishDef[];
}

/** Customer expression (the flat character's faces). */
export type Mood = 'neutral' | 'tired' | 'happy' | 'surprised';

export interface Customer {
  id: number;
  dish: string;
  /** Total and remaining patience (s). */
  patience: number;
  left: number;
  special: boolean;
  /** Costume (a province slug) and look; ~15 % are guests from another province. */
  costume: ProvinceSlug;
  gender: 'laki-laki' | 'perempuan';
  skinTone: 1 | 2 | 3 | 4 | 5;
  /** Seconds since arrival (walk-in animation). */
  age: number;
  /** `waiting` until served or out of patience; then `leaving` for LEAVE_SECONDS with the outcome. */
  state: 'waiting' | 'leaving';
  outcome: 'served' | 'timeout' | null;
  /** Seconds left of a short reaction (the surprised face after a wrong dish), 0 = none. */
  reaction: number;
  /** Seconds since leaving started. */
  leaveAge: number;
}

export type StationPhase = 'idle' | 'cooking' | 'ready' | 'burnt';

export interface Station {
  method: CookMethod;
  phase: StationPhase;
  /** Component being cooked (the cooked component's id), null when idle. */
  item: string | null;
  /** Seconds in the current phase. */
  t: number;
}

/** Player input (one tap / key). */
export type Input =
  | { type: 'tray'; index: number }
  | { type: 'station'; index: number }
  | { type: 'serve'; seat: number; plate?: number }
  | { type: 'trash'; plate?: number }
  /** Phase 43: choose the active plate (Sulit has two; trays and stoves fill the active one). */
  | { type: 'plate'; index: number };

export type OverReason = 'time' | 'lives';

export interface ServeScore {
  base: number;
  bonus: number;
  multiplier: number;
  tip: number;
  total: number;
}

/** What happened during one step; the UI plays sounds, particles and announcements from these. */
export type GameEvent =
  | { type: 'arrive'; seat: number; customer: Customer }
  | { type: 'add'; component: string; from: 'tray' | 'station'; index: number; plate: number }
  | { type: 'refused'; reason: 'full' | 'baseFirst' | 'stationBusy' | 'notReady' | 'empty'; index: number }
  | { type: 'cookStart'; station: number; component: string }
  | { type: 'cooked'; station: number; component: string }
  | { type: 'burnt'; station: number; component: string }
  | { type: 'binned'; station: number; component: string }
  | { type: 'trash'; count: number; plate: number }
  | { type: 'plate'; plate: number }
  /** Phase 43: a clean streak gave a lost heart back. */
  | { type: 'lifeBack'; lives: number }
  | { type: 'serveOk'; seat: number; dish: string; score: ServeScore; combo: number; special: boolean; plate: number }
  | { type: 'serveWrong'; seat: number; dish: string; lives: number; plate: number }
  | { type: 'leave'; seat: number; dish: string }
  | { type: 'vacated'; seat: number }
  | { type: 'jamSibuk' }
  | { type: 'over'; reason: OverReason };

export interface GameState {
  province: ProvinceSlug;
  difficulty: Difficulty;
  /** Fixed steps taken; time = steps × STEP. */
  steps: number;
  time: number;
  /** mulberry32 state (kept in the state so a game can be cloned and replayed). */
  rng: number;
  lives: number;
  score: number;
  /** Consecutive fast correct serves; `bestCombo` the longest this round. */
  combo: number;
  bestCombo: number;
  /** Dish ids served correctly, in order. */
  served: string[];
  wrong: number;
  missed: number;
  /** Correct serves since the last wrong one (Phase 43, `lifeBack`). */
  clean: number;
  /** Phase 43: one plate (Mudah, Sedang) or two (Sulit, "Piring 1" / "Piring 2"); `active` is the one trays fill. */
  plates: string[][];
  active: number;
  stations: Station[];
  seats: (Customer | null)[];
  /** Time (s) from which each seat may take the next customer (a short pause after one leaves). */
  seatFreeAt: number[];
  /** Dish of the previous arrival (the next one is less likely to repeat it). */
  lastDish: string | null;
  /** Time (s) the next customer is due. */
  nextArrival: number;
  nextId: number;
  jamSibuk: boolean;
  over: OverReason | null;
}
