/**
 * The solid volumes of a village for the camera (Phase 34 as camera collision; Phase 36: no more collision). Pure, no
 * three.js; tests in tests/jelajah/camera-volumes.test.ts.
 *
 * Phase 36 (owner: the camera "suddenly adjusts itself when there is an object; users get confused and dizzy"): the
 * orbit camera NEVER moves by itself any more. It goes exactly where the orbit puts it (user input and the smooth
 * follow of the walking player); nothing pulls it in or lifts it over houses, stands, pavilions, gates, decor or the
 * boundary. What stands between the camera and the player is made see-through instead (lib/jelajah/engine/
 * see-through.ts). The volumes below are still used for two things:
 * - `insideSolid`: the camera is inside a building's volume → the see-through covers the whole view (a clean view, no
 *   interior faces);
 * - `occluderSolids` + `segmentBlocked`: is anything (a building, a stand, a tree canopy, the boundary planting)
 *   between the camera and the player? Only then is the see-through shader switched on (it costs frame time while
 *   compiled in: Phase 36 A/B);
 * - `cameraFloor`: the one remaining correction, a plain height clamp: the camera is never below the ground, the rice
 *   terraces or a mountain's slope (+ CAMERA_GROUND_CLEARANCE).
 *
 * Every solid thing of a scene is a simple 3D shape: a vertical prism (a circle or a turned box from the player
 * colliders, between two heights) or a cone (the distant mountains).
 *
 * RULE (kept from Phase 34, tested for every standable spot): up to the player's chest a solid is never wider than the
 * player's collider (the player stands right beside colliders); wider parts (roof overhangs, a board, a bowsprit) start
 * above the chest. So the player's chest is never inside a volume.
 *
 * NEXT PHASES: houses get their shapes from `houseSolids` (footprint + roof overhang + heights from HouseDef; since
 * Phase 35 the rumah adat styles take their footprint and roof span from lib/jelajah/rumah-adat), so new house models
 * only need to keep HouseDef's sizes and their spec honest. Tree canopies are left out (they are see-through anyway).
 */
import type { DecorDef, GateDef, HouseDef, NatureModel, PavilionDef, SceneDefinition, StructureDef } from '@/lib/jelajah/scenes/types';
import type { Vec3 } from './camera';
import { gateFootprint, gatePillarX, GATE_CLEAR_HEIGHT, GATE_HEIGHT, GATE_PILLAR, GATE_ROOF_REACH, houseRoofSpan, isRumahAdat } from '@/lib/jelajah/rumah-adat';
import {
  boatSize,
  houseColliders,
  OPEN_HALL_FLOOR,
  pavilionCollider,
  standCollider,
  STAND_ROOF_TOP,
  toLocal,
  type BoxCollider,
  type CircleCollider,
  type Collider,
} from './collision';
import { GAME_SOON_BOARD, gameSoonCollider } from './game-soon';
import { WARUNG_STALL } from './warung';
import { VILLAGE_COURT, courtSignCollider } from './court';
import { VILLAGE_ENGKLEK, engklekSignCollider } from './engklek-court';

/** How far a house roof reaches beyond the walls on every side (all roof styles fit inside; metres). */
export const HOUSE_ROOF_OVERHANG = 0.9;
/** Phase 36: the camera stays at least this far above the ground, the terraces and the mountains (metres). */
export const CAMERA_GROUND_CLEARANCE = 0.5;
/** Phase 36: the camera counts as inside a building when it is inside a volume grown by this much (metres). */
export const INSIDE_MARGIN = 0.3;

export interface PrismSolid {
  kind: 'prism';
  shape: Collider;
  yMin: number;
  yMax: number;
}

export interface ConeSolid {
  kind: 'cone';
  x: number;
  z: number;
  radius: number;
  /** Base height and summit height. */
  y0: number;
  y1: number;
}

export type Solid = PrismSolid | ConeSolid;

/**
 * Height of each Nature Kit model in model units (measured from public/jelajah/assets/v1/nature.glb, Phase 34); the
 * scene's modelScale and the item's scale make metres. A new asset version must re-measure (see the Phase 34 report).
 */
export const MODEL_HEIGHT: Readonly<Record<NatureModel, number>> = {
  tree_palmTall: 1.356,
  tree_palmBend: 1.38,
  tree_palmShort: 1.056,
  tree_default: 1.708,
  tree_oak: 1.226,
  tree_fat: 1.15,
  crops_bambooStageA: 0.549,
  plant_bushLarge: 0.243,
  plant_bush: 0.244,
  plant_flatTall: 0.284,
  grass: 0.254,
  grass_large: 0.254,
  flower_redA: 0.292,
  flower_yellowA: 0.192,
  flower_purpleA: 0.242,
  rock_largeA: 0.26,
  rock_smallA: 0.191,
  stone_smallA: 0.191,
  fence_simple: 0.345,
  fence_planks: 0.345,
  log_stack: 0.346,
  log: 0.173,
  stump_round: 0.206,
  pot_large: 0.2,
  pot_small: 0.268,
  canoe: 0.183,
  lily_large: 0.098,
  lily_small: 0.04,
};

/** Share of a tree's height that is trunk (the canopy is not a volume). */
function trunkShare(model: NatureModel): number {
  if (model.startsWith('tree_palm')) return 0.75;
  if (model.startsWith('tree_')) return 0.4;
  return 1;
}

function prism(shape: Collider, yMin: number, yMax: number): PrismSolid {
  return { kind: 'prism', shape, yMin, yMax };
}

function grow(shape: Collider, by: number): Collider {
  return shape.kind === 'circle' ? { ...shape, r: shape.r + by } : { ...shape, halfW: shape.halfW + by, halfD: shape.halfD + by };
}

/**
 * A house: the body (its player colliders: walls, and for the rumah adat styles one box per stair) up to the eaves, and
 * the roof with its overhang. Phase 35: the rumah adat styles take the roof's extent from their spec (lowest eave,
 * ridge ornament, reach: `houseRoofSpan`); stairs are solids up to the roof's lowest edge. The older styles: roof
 * HOUSE_ROOF_OVERHANG beyond the walls, from 0.5 m below the eaves.
 */
export function houseSolids(h: HouseDef): PrismSolid[] {
  const eave = h.floorHeight + h.wallHeight;
  const bottom = -(h.stiltDepth ?? 0);
  const [body, ...stairs] = houseColliders(h);
  if (!isRumahAdat(h.style)) {
    const roof: BoxCollider = {
      kind: 'box',
      x: h.x,
      z: h.z,
      halfW: h.width / 2 + HOUSE_ROOF_OVERHANG,
      halfD: h.depth / 2 + HOUSE_ROOF_OVERHANG,
      rotation: h.rotation,
    };
    return [prism(body, bottom, eave), prism(roof, eave - 0.5, eave + h.roofHeight + 0.6)];
  }
  const span = houseRoofSpan(h);
  const roof: BoxCollider = { ...body, halfW: body.halfW + span.reach, halfD: body.halfD + span.reach };
  return [
    prism(body, bottom, eave),
    ...stairs.map((s) => prism(s, 0, Math.max(h.floorHeight + 1.1, span.bottom))),
    prism(roof, span.bottom, span.top),
  ];
}

/** A pavilion: the egrang track and the gasing arena are low, open shapes; the roofed pavilions a body and a roof. */
function pavilionSolids(p: PavilionDef): PrismSolid[] {
  // Phase 40: a flat court is no obstacle for the camera; only its sign (post and board) is.
  if (p.style === 'lapangan') return [prism(courtSignCollider(p), 0, VILLAGE_COURT.sign.centerY + VILLAGE_COURT.sign.height / 2 + 0.1)];
  // Phase 41: the engklek court likewise (only its sign).
  if (p.style === 'engklek') return [prism(engklekSignCollider(p), 0, VILLAGE_ENGKLEK.sign.centerY + VILLAGE_ENGKLEK.sign.height / 2 + 0.1)];
  const base = pavilionCollider(p);
  if (p.style === 'egrang') return [prism(base, 0, 2.1)];
  // Phase 39: the stall up to the awning's front edge; the awning with its valance and the name board (wider) only
  // above the chest.
  if (p.style === 'warung') return [prism(base, 0, WARUNG_STALL.eaveFront), prism(grow(base, 0.6), WARUNG_STALL.eaveFront - 0.3, WARUNG_STALL.eaveBack + 0.6)];
  if (p.style === 'arena') return [prism(base, 0, p.postHeight + p.roofHeight + 0.3)];
  const floor = p.style === 'meunasah' ? OPEN_HALL_FLOOR : p.style === 'joglo' ? 0.45 : 0.36;
  const eave = floor + p.postHeight;
  return [prism(base, 0, eave), prism(grow(base, 1.0), eave - 0.4, eave + p.roofHeight + 0.5)];
}

function structureSolids(s: StructureDef): Solid[] {
  switch (s.kind) {
    case 'mountain':
      return [{ kind: 'cone', x: s.x, z: s.z, radius: s.radius * 1.1, y0: s.y ?? 0, y1: (s.y ?? 0) + s.height }];
    case 'terraces': {
      const depth = s.steps * s.stepDepth + 1;
      const shift = -depth / 2;
      const box: BoxCollider = {
        kind: 'box',
        x: s.x + Math.sin(s.rotation) * shift,
        z: s.z + Math.cos(s.rotation) * shift,
        halfW: s.width / 2,
        halfD: depth / 2,
        rotation: s.rotation,
      };
      return [prism(box, 0, s.steps * s.stepHeight + 0.2)];
    }
    case 'boat': {
      // The hull, the rig (both masts and their sails from 2 m up to the mast tops, about 10 m, along the hull from
      // -0.32 L to +0.2 L) and the bowsprit with the jib's foot (see structures.ts addBoat).
      const { halfLength, halfBeam } = boatSize(s.length);
      const L = s.length;
      const c = Math.cos(s.rotation);
      const n = Math.sin(s.rotation);
      const at = (lx: number) => ({ x: s.x + lx * c, z: s.z - lx * n });
      const rig = at(-0.06 * L);
      const sprit = at(L / 2 + 1.3);
      return [
        prism({ kind: 'box', x: s.x, z: s.z, halfW: halfLength, halfD: halfBeam + 0.2, rotation: s.rotation }, 0, 3.4),
        prism({ kind: 'box', x: rig.x, z: rig.z, halfW: 0.26 * L + 0.3, halfD: 0.5, rotation: s.rotation }, 2, 10.3),
        prism({ kind: 'box', x: sprit.x, z: sprit.z, halfW: 1.5, halfD: 0.4, rotation: s.rotation }, 2.2, 3.9),
      ];
    }
    case 'jetty':
      return [];
  }
}

function decorSolid(d: DecorDef, modelScale: number): PrismSolid | null {
  if (d.collide === undefined) return null;
  const height = MODEL_HEIGHT[d.model] * modelScale * (d.scale ?? 1) * trunkShare(d.model);
  const shape: Collider =
    typeof d.collide === 'number'
      ? { kind: 'circle', x: d.x, z: d.z, r: d.collide }
      : { kind: 'box', x: d.x, z: d.z, rotation: d.rotation ?? 0, ...d.collide };
  return prism(shape, 0, (d.y ?? 0) + height);
}

/**
 * Every solid of a scene (the detail decor only when `includeDetail`, like the player colliders of the lite tier).
 * Phase 36: without the Phase 34 camera-area walls (nothing keeps the camera in any more).
 */
export function cameraSolids(scene: SceneDefinition, includeDetail = true): Solid[] {
  const out: Solid[] = [];
  for (const h of scene.houses) out.push(...houseSolids(h));
  for (const s of scene.stands) {
    // The stand as the player's collider, and its roof with the overhang above the eaves (2.5 m).
    out.push(prism(standCollider(s), 0, STAND_ROOF_TOP + 0.15));
    out.push(prism(grow(standCollider(s), 0.45), 2.3, STAND_ROOF_TOP + 0.15));
  }
  if (scene.centrepiece) out.push(...pavilionSolids(scene.centrepiece));
  if (scene.gamePavilion) out.push(...pavilionSolids(scene.gamePavilion));
  for (const d of scene.decor) {
    if (d.detail && !includeDetail) continue;
    const s = decorSolid(d, scene.modelScale);
    if (s) out.push(s);
  }
  if (scene.gameSoon) {
    // The post (the player's collider) and the board above the player's chest.
    const g = scene.gameSoon;
    const board: BoxCollider = { kind: 'box', x: g.x, z: g.z, halfW: GAME_SOON_BOARD.width / 2 + 0.2, halfD: 0.45, rotation: g.rotation };
    const top = GAME_SOON_BOARD.centerY + GAME_SOON_BOARD.height / 2 + 0.3;
    out.push(prism(gameSoonCollider(g), 0, top));
    out.push(prism(board, GAME_SOON_BOARD.centerY - GAME_SOON_BOARD.height / 2 - 0.2, top));
  }
  for (const s of scene.structures ?? []) out.push(...structureSolids(s));
  if (scene.gate) out.push(...gateSolids(scene.gate));
  for (const g of scene.gameSpots ?? []) out.push(...pavilionSolids(g));
  return out;
}

/**
 * Phase 35: the village gate: its pillars (the colliders) up to the lintel, and the lintel with its roof above the
 * player's head, reaching GATE_ROOF_REACH beyond the pillars.
 */
export function gateSolids(g: GateDef): PrismSolid[] {
  const top: BoxCollider = { kind: 'box', x: g.x, z: g.z, halfW: gatePillarX(g) + GATE_PILLAR / 2 + GATE_ROOF_REACH, halfD: GATE_PILLAR / 2 + GATE_ROOF_REACH, rotation: g.rotation };
  return [...gateFootprint(g).map((p) => prism(p, 0, GATE_CLEAR_HEIGHT)), prism(top, GATE_CLEAR_HEIGHT - 0.2, GATE_HEIGHT[g.style] + 0.3)];
}

function insideShape(shape: Collider, x: number, z: number): boolean {
  if (shape.kind === 'circle') return Math.hypot(x - shape.x, z - shape.z) <= shape.r;
  const [lx, lz] = toLocal(shape, x, z);
  return Math.abs(lx) <= shape.halfW && Math.abs(lz) <= shape.halfD;
}

function coneSurface(c: ConeSolid, x: number, z: number, clearance: number): number {
  const r = Math.hypot(x - c.x, z - c.z);
  if (r > c.radius + clearance) return -Infinity;
  return c.y0 + (c.y1 - c.y0) * Math.max(0, 1 - Math.max(0, r - clearance) / c.radius);
}

/** True when the point is inside any solid grown by `clearance`. */
export function insideSolid(p: Vec3, solids: readonly Solid[], clearance = INSIDE_MARGIN): boolean {
  for (const s of solids) {
    if (s.kind === 'cone') {
      if (p.y < coneSurface(s, p.x, p.z, clearance) + clearance) return true;
      continue;
    }
    if (p.y < s.yMin - clearance || p.y > s.yMax + clearance) continue;
    if (insideShape(grow(s.shape, clearance), p.x, p.z)) return true;
  }
  return false;
}

/** The terrain solids of a scene (rice terraces, mountains): what the camera's height clamp follows. */
export function terrainSolids(scene: SceneDefinition): Solid[] {
  return (scene.structures ?? []).filter((s) => s.kind === 'terraces' || s.kind === 'mountain').flatMap(structureSolids);
}

/**
 * Phase 36: the lowest height the camera may have at (x, z): the ground (0; the water surfaces lie below it), the top
 * of the rice terraces or a mountain's slope there, plus CAMERA_GROUND_CLEARANCE.
 */
export function cameraFloor(terrain: readonly Solid[], x: number, z: number): number {
  let top = 0;
  for (const s of terrain) {
    if (s.kind === 'cone') top = Math.max(top, coneSurface(s, x, z, 0));
    else if (insideShape(s.shape, x, z)) top = Math.max(top, s.yMax);
  }
  return top + CAMERA_GROUND_CLEARANCE;
}

/** The orbit camera position with the height clamp applied (the only automatic change to it). */
export function clampCameraHeight(p: Vec3, terrain: readonly Solid[]): Vec3 {
  const floor = cameraFloor(terrain, p.x, p.z);
  return p.y >= floor ? p : { ...p, y: floor };
}

/**
 * Phase 36: a tree's canopy as a volume (it is see-through, so it counts as an occluder): from the trunk top to the
 * top, radius CANOPY_SHARE of the height.
 */
const CANOPY_SHARE = 0.32;

function canopySolid(d: DecorDef, modelScale: number): PrismSolid | null {
  if (!d.model.startsWith('tree_') && !d.model.startsWith('crops_bamboo')) return null;
  const height = MODEL_HEIGHT[d.model] * modelScale * (d.scale ?? 1);
  const base = (d.y ?? 0) + height * (d.model.startsWith('tree_') ? trunkShare(d.model) : 0);
  return prism({ kind: 'circle', x: d.x, z: d.z, r: height * CANOPY_SHARE }, base, (d.y ?? 0) + height);
}

/**
 * Phase 36: everything that can stand between the camera and the player: the solids, plus the canopies of the trees
 * and bamboo of the scene and of the boundary planting (`boundary`, already filtered for the tier).
 */
export function occluderSolids(scene: SceneDefinition, includeDetail: boolean, boundary: readonly DecorDef[] = []): Solid[] {
  const out = cameraSolids(scene, includeDetail);
  for (const d of [...scene.decor.filter((x) => includeDetail || !x.detail), ...boundary]) {
    const c = canopySolid(d, scene.modelScale);
    if (c) out.push(c);
    else if (boundary.includes(d)) {
      // Boundary shrubs and hedges are no player colliders: their whole height counts.
      const h = MODEL_HEIGHT[d.model] * scene.modelScale * (d.scale ?? 1);
      out.push(prism({ kind: 'circle', x: d.x, z: d.z, r: Math.max(0.4, h * 0.5) }, 0, h));
    }
  }
  return out;
}

function circleInterval(c: CircleCollider, ox: number, oz: number, dx: number, dz: number): [number, number] | null {
  const fx = ox - c.x;
  const fz = oz - c.z;
  const a = dx * dx + dz * dz;
  if (a < 1e-12) return fx * fx + fz * fz <= c.r * c.r ? [-Infinity, Infinity] : null;
  const b = 2 * (fx * dx + fz * dz);
  const k = fx * fx + fz * fz - c.r * c.r;
  const disc = b * b - 4 * a * k;
  if (disc < 0) return null;
  const sq = Math.sqrt(disc);
  return [(-b - sq) / (2 * a), (-b + sq) / (2 * a)];
}

function boxInterval(box: BoxCollider, ox: number, oz: number, dx: number, dz: number): [number, number] | null {
  const [lx, lz] = toLocal(box, ox, oz);
  const c = Math.cos(box.rotation);
  const sn = Math.sin(box.rotation);
  const ldx = dx * c - dz * sn;
  const ldz = dx * sn + dz * c;
  let t0 = -Infinity;
  let t1 = Infinity;
  for (const [pp, dd, half] of [
    [lx, ldx, box.halfW],
    [lz, ldz, box.halfD],
  ] as const) {
    if (Math.abs(dd) < 1e-12) {
      if (Math.abs(pp) > half) return null;
      continue;
    }
    let a = (-half - pp) / dd;
    let b = (half - pp) / dd;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 > t1) return null;
  }
  return [t0, t1];
}

/** True when the segment a → b passes through a prism grown by `margin` (parameter range 0..1). */
function segmentHitsPrism(s: PrismSolid, a: Vec3, d: Vec3, margin: number): boolean {
  const shape = grow(s.shape, margin);
  const xz = shape.kind === 'circle' ? circleInterval(shape, a.x, a.z, d.x, d.z) : boxInterval(shape, a.x, a.z, d.x, d.z);
  if (!xz) return false;
  let y0 = -Infinity;
  let y1 = Infinity;
  const yMin = s.yMin - margin;
  const yMax = s.yMax + margin;
  if (Math.abs(d.y) < 1e-12) {
    if (a.y < yMin || a.y > yMax) return false;
  } else {
    y0 = (yMin - a.y) / d.y;
    y1 = (yMax - a.y) / d.y;
    if (y0 > y1) [y0, y1] = [y1, y0];
  }
  const start = Math.max(xz[0], y0, 0);
  const end = Math.min(xz[1], y1, 1);
  return start <= end;
}

/**
 * Phase 36: does anything stand between `a` (the camera) and `b` (a point on the player)? `margin` grows every volume
 * so the see-through is already switched on when an occluder starts to cover the player. Cones are sampled.
 */
export function segmentBlocked(a: Vec3, b: Vec3, solids: readonly Solid[], margin = 0.5): boolean {
  const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minZ = Math.min(a.z, b.z);
  const maxZ = Math.max(a.z, b.z);
  for (const s of solids) {
    if (s.kind === 'cone') {
      if (s.x + s.radius < minX || s.x - s.radius > maxX || s.z + s.radius < minZ || s.z - s.radius > maxZ) continue;
      for (let t = 0.05; t < 1; t += 0.05) {
        const p = { x: a.x + d.x * t, y: a.y + d.y * t, z: a.z + d.z * t };
        if (p.y < coneSurface(s, p.x, p.z, 0) + margin) return true;
      }
      continue;
    }
    // Broad phase: the footprint's bounding circle against the segment's box.
    const sh = s.shape;
    const r = (sh.kind === 'circle' ? sh.r : Math.hypot(sh.halfW, sh.halfD)) + margin;
    if (sh.x + r < minX || sh.x - r > maxX || sh.z + r < minZ || sh.z - r > maxZ) continue;
    if (segmentHitsPrism(s, a, d, margin)) return true;
  }
  return false;
}
