/**
 * Camera collision of the orbit camera (Phase 34). Pure, no three.js; tests in tests/jelajah/camera-collision.test.ts.
 *
 * Every solid thing of a scene becomes a simple 3D shape: a vertical prism (a circle or a turned box from the player
 * colliders, between two heights) or a cone (the distant mountains). A ray goes from the orbit target (the player's
 * chest) towards the wanted camera position; the camera stops at the first solid the ray meets, with CAMERA_CLEARANCE
 * to spare. When that leaves the camera closer than MIN_CAMERA_DISTANCE (the player stands with the back to a wall),
 * the camera rises (steeper pitch) until the ray is clear, so it never ends up inside a building and never clips the
 * character's head.
 *
 * The ray always rises (pitch >= 12° plus the framing angle), so the camera can never go below the ground.
 *
 * The camera's own area (surroundings.ts `cameraArea`) is walled in on the sides with boundary planting, so the camera
 * stays inside the village and looks at the hedge and the trees from inside, never from within them.
 *
 * RULE: up to the player's chest a solid is never wider than the player's collider (the player stands right beside
 * colliders); wider parts (roof overhangs, a board, a bowsprit) start above the chest. Otherwise the orbit target would
 * be inside a solid and the camera could not avoid it (tested for every standable position).
 *
 * NEXT PHASES: houses get their shapes from `houseSolids` (footprint + roof overhang + heights from HouseDef; since
 * Phase 35 the rumah adat styles take their footprint and roof span from lib/jelajah/rumah-adat), so new house models
 * only need to keep HouseDef's sizes and their spec honest. Tree canopies are left out on
 * purpose (the silhouette shows the player behind them); trunks and other blocking decor are in.
 */
import type { DecorDef, GateDef, HouseDef, NatureModel, PavilionDef, SceneDefinition, StructureDef } from '@/lib/jelajah/scenes/types';
import { CAMERA_TARGET_HEIGHT, ORBIT_LIMITS } from './orbit';
import type { Vec3 } from './camera';
import { gateFootprint, gatePillarX, GATE_CLEAR_HEIGHT, GATE_HEIGHT, GATE_PILLAR, GATE_ROOF_REACH, houseRoofSpan, isRumahAdat } from '@/lib/jelajah/rumah-adat';
import {
  boatSize,
  distanceToCollider,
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
import { cameraArea } from './surroundings';

/** Height of the camera area's walls (metres): above the boundary trees the camera may pass (a view from above). */
export const CAMERA_WALL_HEIGHT = 10;
const WALL_THICKNESS = 4;
const WALL_REACH = 400;

/** Walls just outside the camera area on every planted side (no wall where water or a landmark is the boundary). */
export function cameraAreaWalls(scene: SceneDefinition): PrismSolid[] {
  const s = scene.surroundings;
  if (!s) return [];
  const open = new Set(s.boundary.open ?? []);
  const a = cameraArea(scene);
  const t = WALL_THICKNESS / 2;
  const box = (x: number, z: number, halfW: number, halfD: number): PrismSolid =>
    prism({ kind: 'box', x, z, halfW, halfD, rotation: 0 }, -1, CAMERA_WALL_HEIGHT);
  const out: PrismSolid[] = [];
  if (!open.has('north')) out.push(box(0, a.minZ - t, WALL_REACH, t));
  if (!open.has('south')) out.push(box(0, a.maxZ + t, WALL_REACH, t));
  if (!open.has('west')) out.push(box(a.minX - t, 0, t, WALL_REACH));
  if (!open.has('east')) out.push(box(a.maxX + t, 0, t, WALL_REACH));
  return out;
}

/** Free space kept between the camera and any solid (metres). */
export const CAMERA_CLEARANCE = 0.35;
/** The camera never comes closer to the target than this; below it the camera rises instead (metres). */
export const MIN_CAMERA_DISTANCE = 2.5;
/** Pitch steps tried when the camera has to rise over an obstacle (radians). */
export const LIFT_STEP = (5 * Math.PI) / 180;
/** Highest pitch the collision may lift the camera to (a little above the user's limit). */
export const MAX_LIFT_PITCH = ORBIT_LIMITS.maxPitch + (8 * Math.PI) / 180;
/** How far a house roof reaches beyond the walls on every side (all roof styles fit inside; metres). */
export const HOUSE_ROOF_OVERHANG = 0.9;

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

/**
 * Share of a tree's height that is trunk. The canopy is left out on purpose: the camera may pass through leaves (the
 * silhouette shows the player behind them), never through a trunk.
 */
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
 * ridge ornament, reach: `houseRoofSpan`); stairs are solids up to the roof's lowest edge (railings, a canopy over a
 * stair; below the chest they are exactly the stair colliders). The older styles are
 * unchanged (roof HOUSE_ROOF_OVERHANG beyond the walls, from 0.5 m below the eaves).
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

/**
 * A pavilion: the egrang track and the gasing arena are low, open shapes (one prism); the roofed pavilions are a body
 * (the player collider up to the eaves) and the roof with its overhang, so the camera may stand under the eaves.
 */
function pavilionSolids(p: PavilionDef): PrismSolid[] {
  const base = pavilionCollider(p);
  if (p.style === 'egrang') return [prism(base, 0, 2.1)];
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
        // The hull exactly as the player's collider (the player can stand right beside it).
        prism({ kind: 'box', x: s.x, z: s.z, halfW: halfLength, halfD: halfBeam + 0.2, rotation: s.rotation }, 0, 3.4),
        prism({ kind: 'box', x: rig.x, z: rig.z, halfW: 0.26 * L + 0.3, halfD: 0.5, rotation: s.rotation }, 2, 10.3),
        // The bowsprit and the jib's foot stand above the sand (the player walks under them).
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
 * Every solid of a scene for the camera (the detail decor only when `includeDetail`, like the player colliders of
 * the lite tier).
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
  out.push(...cameraAreaWalls(scene));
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

/** Parameter interval [t0, t1] where the horizontal ray (o + d t) is inside a circle or a turned box; null if never. */
function footprintInterval(shape: Collider, ox: number, oz: number, dx: number, dz: number): [number, number] | null {
  if (shape.kind === 'circle') return circleInterval(shape, ox, oz, dx, dz);
  return boxInterval(shape, ox, oz, dx, dz);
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
  const s = Math.sqrt(disc);
  return [(-b - s) / (2 * a), (-b + s) / (2 * a)];
}

function boxInterval(box: BoxCollider, ox: number, oz: number, dx: number, dz: number): [number, number] | null {
  const [lx, lz] = toLocal(box, ox, oz);
  // Direction into box-local axes: the same rotation as toLocal without the translation.
  const c = Math.cos(box.rotation);
  const s = Math.sin(box.rotation);
  const ldx = dx * c - dz * s;
  const ldz = dx * s + dz * c;
  let t0 = -Infinity;
  let t1 = Infinity;
  for (const [p, d, half] of [
    [lx, ldx, box.halfW],
    [lz, ldz, box.halfD],
  ] as const) {
    if (Math.abs(d) < 1e-12) {
      if (Math.abs(p) > half) return null;
      continue;
    }
    let a = (-half - p) / d;
    let b = (half - p) / d;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 > t1) return null;
  }
  return [t0, t1];
}

/** Parameter interval where the ray is inside a prism grown by `clearance`; null if it never is. */
function prismInterval(solid: PrismSolid, o: Vec3, d: Vec3, clearance: number): [number, number] | null {
  const xz = footprintInterval(grow(solid.shape, clearance), o.x, o.z, d.x, d.z);
  if (!xz) return null;
  const yMin = solid.yMin - clearance;
  const yMax = solid.yMax + clearance;
  let y0 = -Infinity;
  let y1 = Infinity;
  if (Math.abs(d.y) < 1e-12) {
    if (o.y < yMin || o.y > yMax) return null;
  } else {
    y0 = (yMin - o.y) / d.y;
    y1 = (yMax - o.y) / d.y;
    if (y0 > y1) [y0, y1] = [y1, y0];
  }
  const start = Math.max(xz[0], y0);
  const end = Math.min(xz[1], y1);
  return start <= end ? [start, end] : null;
}

/** Distance from a point to a prism (0 when inside). */
function gapToPrism(solid: PrismSolid, p: Vec3): number {
  const h = distanceToCollider(solid.shape, p.x, p.z);
  const v = p.y < solid.yMin ? solid.yMin - p.y : p.y > solid.yMax ? p.y - solid.yMax : 0;
  return Math.hypot(h, v);
}

/**
 * First t in (0, max] where the ray meets a prism grown by `clearance`; Infinity if none. When the target itself is
 * within the clearance (the player stands right next to a wall), the clearance shrinks to half the real gap for that
 * solid, so the camera still stops before it; a target touching the solid cannot be helped (ignored).
 */
function prismHit(solid: PrismSolid, o: Vec3, d: Vec3, max: number, clearance: number): number {
  let iv = prismInterval(solid, o, d, clearance);
  if (!iv || iv[1] <= 0) return Infinity;
  if (iv[0] <= 0) {
    const gap = gapToPrism(solid, o);
    if (gap <= 1e-6) return Infinity;
    iv = prismInterval(solid, o, d, Math.min(clearance, gap / 2));
    if (!iv || iv[1] <= 0 || iv[0] <= 0) return Infinity;
  }
  return iv[0] <= max ? iv[0] : Infinity;
}

/** Cones: sampled every 0.4 m (only a few distant mountains). */
function coneHit(c: ConeSolid, o: Vec3, d: Vec3, max: number, clearance: number): number {
  const reach = c.radius + clearance + max;
  if (Math.hypot(o.x - c.x, o.z - c.z) > reach) return Infinity;
  for (let t = 0.4; t <= max + 1e-9; t += 0.4) {
    const x = o.x + d.x * t;
    const y = o.y + d.y * t;
    const z = o.z + d.z * t;
    const r = Math.hypot(x - c.x, z - c.z);
    if (r > c.radius + clearance) continue;
    const surface = c.y0 + (c.y1 - c.y0) * Math.max(0, 1 - Math.max(0, r - clearance) / c.radius);
    if (y < surface + clearance) return t;
  }
  return Infinity;
}

/** How far the camera may go from `origin` along the unit vector `dir` (at most `max`) before meeting a solid. */
export function clearDistance(origin: Vec3, dir: Vec3, max: number, solids: readonly Solid[], clearance = CAMERA_CLEARANCE): number {
  let best = max;
  for (const s of solids) {
    const t = s.kind === 'prism' ? prismHit(s, origin, dir, best, clearance) : coneHit(s, origin, dir, best, clearance);
    if (t < best) best = t;
  }
  return best;
}

/** True when the point is inside any solid grown by `clearance`. */
export function insideSolid(p: Vec3, solids: readonly Solid[], clearance = CAMERA_CLEARANCE): boolean {
  for (const s of solids) {
    if (s.kind === 'cone') {
      const r = Math.hypot(p.x - s.x, p.z - s.z);
      if (r > s.radius + clearance) continue;
      const surface = s.y0 + (s.y1 - s.y0) * Math.max(0, 1 - Math.max(0, r - clearance) / s.radius);
      if (p.y < surface + clearance) return true;
      continue;
    }
    if (p.y < s.yMin - clearance || p.y > s.yMax + clearance) continue;
    const shape = grow(s.shape, clearance);
    if (shape.kind === 'circle') {
      if (Math.hypot(p.x - shape.x, p.z - shape.z) <= shape.r) return true;
    } else {
      const [lx, lz] = toLocal(shape, p.x, p.z);
      if (Math.abs(lx) <= shape.halfW && Math.abs(lz) <= shape.halfD) return true;
    }
  }
  return false;
}

export interface CameraResolution {
  /** Pitch to use (the wanted pitch, or steeper when the camera had to rise). */
  pitch: number;
  /** Distance to use (the wanted one, or shorter in front of an obstacle). */
  distance: number;
}

/**
 * Camera pitch and distance for the wanted pose that keep the camera out of every solid. `rayDir(pitch)` gives the
 * unit vector from the target towards the camera for a pitch (it does not depend on the distance).
 *
 * 1. The wanted pitch: the camera moves in front of the first solid on the ray, if that is still at least
 *    MIN_CAMERA_DISTANCE away.
 * 2. Otherwise the camera rises in LIFT_STEP steps (up to MAX_LIFT_PITCH) until that holds.
 * 3. Otherwise (the player stands under an eave with the camera towards the wall) the camera stays on the steepest ray
 *    at the free point nearest to the wanted distance and at least MIN_CAMERA_DISTANCE away, beyond the obstacle if
 *    need be (above a roof); the silhouette shows the player.
 */
export function resolveCamera(
  feet: readonly [number, number],
  pitch: number,
  distance: number,
  solids: readonly Solid[],
  rayDir: (pitch: number) => Vec3,
): CameraResolution {
  const origin = { x: feet[0], y: CAMERA_TARGET_HEIGHT, z: feet[1] };
  const min = Math.min(distance, MIN_CAMERA_DISTANCE);
  let p = Math.min(pitch, MAX_LIFT_PITCH);
  for (;;) {
    const d = clearDistance(origin, rayDir(p), distance, solids);
    if (d >= min) return { pitch: p, distance: d };
    if (p >= MAX_LIFT_PITCH) break;
    p = Math.min(MAX_LIFT_PITCH, p + LIFT_STEP);
  }
  const dir = rayDir(p);
  const at = (t: number) => ({ x: origin.x + dir.x * t, y: origin.y + dir.y * t, z: origin.z + dir.z * t });
  // Search outwards from the wanted distance (0.25 m steps), first farther then nearer, never below the minimum.
  const limit = ORBIT_LIMITS.maxDistance + 10;
  for (let k = 0; k * 0.25 <= limit; k += 1) {
    for (const t of [distance + k * 0.25, distance - k * 0.25]) {
      if (t < min || t > limit) continue;
      if (!insideSolid(at(t), solids)) return { pitch: p, distance: t };
    }
  }
  return { pitch: p, distance };
}
