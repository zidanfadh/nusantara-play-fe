/**
 * Data model of a Jelajah province scene (Phase 11). A scene is pure data: the engine
 * (lib/jelajah/engine/*, lib/jelajah/three/*, components/jelajah/three/*) turns it into the walkable
 * 3D village and the 2D fallback, so later provinces only add a new file in this folder.
 *
 * Coordinates: metres on the ground plane, [x, z]. +x = east, -z = north (the river side), +z = south
 * (towards the camera). Rotations are radians around the vertical axis; 0 = facing +z.
 *
 * This file and the scene files may only use `import type` (scripts/check-jelajah-budget.mjs loads
 * them with Node's type stripping).
 *
 * Phase 22: every field added for more provinces is OPTIONAL and its default is the Phase 11 to 17 behaviour,
 * so the Sumatera Selatan data and its 3D output stay exactly the same (tests/jelajah/sumatera-selatan-identity.test.ts).
 */
import type { GameVariant, JelajahGame } from '@/lib/games/links';
import type { RumahAdatStyle } from '@/lib/jelajah/rumah-adat/types';

/** Nature Kit model names available in the scene assets (see scripts/optimize-jelajah-assets.mjs). */
export type NatureModel =
  | 'tree_palmTall'
  | 'tree_palmBend'
  | 'tree_palmShort'
  | 'tree_default'
  | 'tree_oak'
  | 'tree_fat'
  | 'crops_bambooStageA'
  | 'plant_bushLarge'
  | 'plant_bush'
  | 'plant_flatTall'
  | 'grass'
  | 'grass_large'
  | 'flower_redA'
  | 'flower_yellowA'
  | 'flower_purpleA'
  | 'rock_largeA'
  | 'rock_smallA'
  | 'stone_smallA'
  | 'fence_simple'
  | 'fence_planks'
  | 'log_stack'
  | 'log'
  | 'stump_round'
  | 'pot_large'
  | 'pot_small'
  | 'canoe'
  | 'lily_large'
  | 'lily_small';

export type Vec2 = readonly [number, number];

export interface RectBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Roof and detail style of a procedural house (Phase 22). `limas` = the Phase 11 two-tier hip roof (default). The UI
 * never names a style; the styles are loose, low-poly hints ("terinspirasi"), not reconstructions.
 *
 * Phase 35: the rumah adat styles (`RumahAdatStyle`: krong-bade, rumah-limas, joglo, belah-bubung) are built after the
 * design team's reference renders (lib/jelajah/rumah-adat/); the Phase 22 styles stay for Sulawesi Selatan (bugis) and
 * any scene without a reference.
 */
export type HouseStyle = 'limas' | 'malay' | 'aceh' | 'bugis' | RumahAdatStyle;

/** Raised house (rumah panggung), built procedurally. Described in the UI only as "terinspirasi rumah limas". */
export interface HouseDef {
  x: number;
  z: number;
  rotation: number;
  /** Footprint of the walls (metres). */
  width: number;
  depth: number;
  /** Height of the raised floor above the ground. */
  floorHeight: number;
  wallHeight: number;
  roofHeight: number;
  /** Phase 22: roof and detail style (default `limas`). */
  style?: HouseStyle;
  /** Phase 22: the stilts reach this far below the ground (a house standing in the water). Default 0. */
  stiltDepth?: number;
  /** Phase 22: stairs up to the door (default true). */
  stairs?: boolean;
  /**
   * Phase 35 (rumah adat styles only): the village's rumah utama, built closely after the reference with every
   * ornament; the other houses of the style are smaller variants with fewer ornaments.
   */
  main?: boolean;
}

/**
 * Phase 35: the village gate (gapura) where the entrance path leaves the village, in the style of the village's houses
 * (`bugis` = the Phase 22 Sulawesi Selatan gable). Local +z faces into the village; the path runs between the pillars.
 */
export interface GateDef {
  x: number;
  z: number;
  rotation: number;
  style: RumahAdatStyle | 'bugis';
  /** Clear opening between the pillars (default GATE_OPENING, lib/jelajah/rumah-adat). */
  opening?: number;
}

/** A PROT stand (procedural wooden pavilion). Size is fixed by the engine (STAND_SIZE). */
export interface StandDef {
  x: number;
  z: number;
  rotation: number;
}

/** Look of the centrepiece (Phase 22). `pavilion` = the Phase 12 open pavilion (default). */
export type PavilionStyle = 'pavilion' | 'arena' | 'meunasah' | 'joglo' | 'egrang' | 'warung' | 'lapangan' | 'engklek';

/**
 * Neutral centrepiece of the plaza (Phase 12): a small open pavilion (a roof on four posts on a low
 * platform), built procedurally. The UI never names it; it carries no cultural claim.
 */
export interface PavilionDef {
  x: number;
  z: number;
  rotation: number;
  /** Side of the square platform (metres). */
  size: number;
  postHeight: number;
  roofHeight: number;
  /**
   * Phase 17: the pavilion is an interaction point that opens this game (within INTERACT_DISTANCE it shows
   * a "Main Congklak" button). Neutral wording only: no claim about where the game comes from.
   * Phase 22: any hosted game (label and link from lib/games/links.ts).
   */
  game?: JelajahGame;
  /** Phase 22: look of the centrepiece (default `pavilion`). */
  style?: PavilionStyle;
  /**
   * Phase 23: the game's variant (egrang `bambu` | `batok`), passed to the game page as `?varian=`. Style
   * `egrang` = a short practice track (`size` long, along local x) with a start line, a finish banner and the
   * stilts of that variant at the start.
   */
  variant?: GameVariant;
}

/**
 * Phase 22: the "Game segera hadir" sign of a province without a playable game: a small board on a post next to the
 * PROT stand (the post is part of the merged mesh, the text one canvas-textured plane facing `rotation`).
 */
export interface GameSoonDef {
  x: number;
  z: number;
  rotation: number;
}

/**
 * Phase 22: procedural landmarks of a province, merged into the village mesh (no extra draw call). Each kind is
 * drawn by lib/jelajah/three/structures.ts; `collide` blocks the player with the structure's footprint.
 */
export type StructureDef =
  /** Plank walkway on posts in the water (deck height default 0.35 m). */
  | { kind: 'jetty'; from: Vec2; to: Vec2; width: number; deckY?: number }
  /** Low-poly mound: an island or, with `crater`, a distant mountain seen through the haze. Not walkable. */
  | { kind: 'mountain'; x: number; z: number; radius: number; height: number; color: string; crater?: boolean; y?: number }
  /**
   * Rice terraces rising away from the village (local -z): `steps` levels of `stepDepth` and `stepHeight`, the front
   * edge of each level gently curved; every other level flooded. Outside the walkable area.
   */
  | {
      kind: 'terraces';
      x: number;
      z: number;
      rotation: number;
      width: number;
      steps: number;
      stepDepth: number;
      stepHeight: number;
      field: string;
      wall: string;
      water: string;
    }
  /**
   * A large wooden sailing boat drawn up on the beach (pinisi-like, a loose low-poly hint): hull along local x with
   * the bow at +x, two masts, fore-and-aft sails. Blocks the player with its hull.
   */
  | { kind: 'boat'; x: number; z: number; rotation: number; length: number; hull: string; sail: string };

export interface DecorDef {
  model: NatureModel;
  x: number;
  z: number;
  rotation?: number;
  /** Multiplier on the scene's modelScale. */
  scale?: number;
  /** Decorative detail: left out on the lite tier. */
  detail?: boolean;
  /** Height offset in metres (e.g. objects floating on the river). */
  y?: number;
  /**
   * Blocks the player: a radius in metres (circle), or half extents of a box turned with `rotation`.
   * Omitted = walk-through.
   */
  collide?: number | { halfW: number; halfD: number };
}

export interface PathDef {
  from: Vec2;
  to: Vec2;
  width: number;
}

/** sRGB hex colours of the scene. The 3D scene keeps one look in light and dark site themes. */
export interface SceneColors {
  background: string;
  grass: string;
  farGrass: string;
  plaza: string;
  path: string;
  bank: string;
  water: string;
  waterDeep: string;
  ambient: string;
  sun: string;
  houseWall: string;
  housePost: string;
  houseFloor: string;
  houseRoof: string;
  houseTrim: string;
  standPost: string;
  standRoof: string;
  standCounter: string;
  /** Kenney material name → colour, applied when the models are baked. */
  materials: Record<string, string>;
}

/**
 * Phase 34: what surrounds the village, so it looks finished from every side with the orbit camera (generated by
 * lib/jelajah/engine/surroundings.ts; nothing of it shows in the first view, nothing of it blocks the player).
 */
export interface SurroundingsDef {
  /**
   * The natural boundary just outside the walkable area: a hedge row of `shrubs`, then two rows of `trees` (the outer
   * one left out on the lite tier), seeded with `seed`. `open` = sides where water or a landmark already is the
   * boundary (nothing planted there).
   */
  boundary: {
    seed: number;
    shrubs: readonly NatureModel[];
    trees: readonly NatureModel[];
    open?: readonly ('north' | 'east' | 'south' | 'west')[];
  };
  /**
   * Distant low hills on the horizon, hazed by the fog: compass `sectors` [from, to] in degrees (0 = north, 90 = east),
   * one hill about every `every` degrees, at `radius` [min, max] metres from the plaza, base radius `size` [min, max],
   * `y` = base height (below 0 for islands in the sea).
   */
  hills?: {
    color: string;
    sectors: readonly (readonly [number, number])[];
    every: number;
    radius: readonly [number, number];
    size: readonly [number, number];
    y?: number;
  };
  /** Sky colour at the zenith (default: the background mixed towards the site's cream). The horizon is the background. */
  skyZenith?: string;
}

/** Phase 22: what lies north of the village. `river` = the Phase 11 river with a far bank (default). */
export type WaterStyle = 'river' | 'sea' | 'none';

export interface SceneDefinition {
  slug: string;
  provinsiKode: string;
  nama: string;
  /**
   * Public URLs of the asset files this scene needs (all counted by pnpm check:jelajah). Phase 38: `player` (the Kenney
   * model, unused since the Phase 37 procedural character) was removed with `player.glb`.
   */
  assets: { nature: string };
  /** 1 Nature Kit unit = this many metres. */
  modelScale: number;
  /** Ground plane size, centred on the origin. */
  ground: { width: number; depth: number };
  /**
   * River strip along the north side: z from `north` to `south` (north < south). With `waterStyle: 'sea'` only
   * `south` (the shoreline) and `bank` (the beach width south of it) are used; with `'none'` it is ignored.
   */
  river: { north: number; south: number; bank: number };
  /** Phase 22: river (default), sea up to the horizon, or no water at all (no water mesh). */
  waterStyle?: WaterStyle;
  plaza: { x: number; z: number; radius: number };
  /** Optional centrepiece in the plaza (blocks the player). */
  centrepiece?: PavilionDef;
  /**
   * Phase 23: a game pavilion outside the plaza (the egrang practice track beside stand 1). When set it is the
   * scene's game target instead of the centrepiece; its collider and mesh are appended after everything else.
   */
  gamePavilion?: PavilionDef;
  /**
   * Phase 39: further game spots (the "Warung Dapur Rasa", style `warung`, `size` = the stall's width; see
   * lib/jelajah/engine/warung.ts). Each needs a `game`. Their colliders, camera solids and mesh are appended after
   * everything else (after the gate), so the rest of a scene keeps its fingerprints. Phase 40: the "Lapangan Galasin",
   * style `lapangan` (a flat chalk court, no collider except its sign's post; lib/jelajah/engine/court.ts), appended
   * after the warung. Phase 41: the "Lapangan Engklek", style `engklek` (the same technique;
   * lib/jelajah/engine/engklek-court.ts), appended last.
   */
  gameSpots?: readonly PavilionDef[];
  paths: readonly PathDef[];
  spawn: { x: number; z: number; rotation: number };
  /** The player stays inside this rectangle. */
  walkable: RectBounds;
  houses: readonly HouseDef[];
  /** Exactly the stands that get PROT, in assignment order. */
  stands: readonly StandDef[];
  decor: readonly DecorDef[];
  /** Phase 22: procedural landmarks (jetty, boat, terraces, a distant mountain ...). */
  structures?: readonly StructureDef[];
  /** Phase 22: provinces without a playable game show this sign next to their PROT stand. */
  gameSoon?: GameSoonDef;
  /** Phase 22: fog distances in metres (default 34 to 80), e.g. to let a distant silhouette show through the haze. */
  fog?: { near: number; far: number };
  /** Phase 34: boundary planting, horizon hills and the sky (see SurroundingsDef). */
  surroundings?: SurroundingsDef;
  /** Phase 35: the village gate at the entrance (outside the first view). */
  gate?: GateDef;
  colors: SceneColors;
}
