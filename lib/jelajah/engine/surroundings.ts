/**
 * What surrounds a province village (Phase 34), so it looks finished from every side with the orbit camera: a natural
 * boundary just outside the walkable area (a hedge row and rows of trees, generated from the scene's `surroundings`
 * data, seeded, the same on every device), distant low hills around the horizon, and the sky colours. Pure, no three.js;
 * tests in tests/jelajah/surroundings.test.ts. The meshes are built by lib/jelajah/three/surroundings.ts.
 *
 * RULE: nothing generated here may show in the FIRST view (the default camera at the spawn point, every viewport
 * shape): candidates that would be on screen (and not fully in the fog) are dropped, so the Phase 12 framing looks
 * exactly as before and the boundary only appears when the player turns the camera or walks.
 *
 * The player can still not leave the walkable rectangle (unchanged colliders and bounds). The CAMERA has its own area
 * (`cameraArea`): the walkable rectangle plus CAMERA_AREA_MARGIN, grown to hold every first-view camera; on the
 * planted sides camera-collision.ts walls it in, and the planting stands outside it, so the camera always looks at
 * the boundary from inside the village and never sits in a hedge.
 */
import { CAMERA_PITCH, frameCamera, projectNdc, spawnFramePoints, type CameraFrame, type Vec3 } from './camera';
import type { DecorDef, NatureModel, RectBounds, SceneDefinition, StructureDef, Vec2 } from '@/lib/jelajah/scenes/types';

/** How far the camera may go beyond the walkable area on a planted side (metres). */
export const CAMERA_AREA_MARGIN = 4;
/** Distance of the hedge row and the tree rows from the edge of the camera area (metres). */
export const BOUNDARY_ROWS = { hedge: 1.6, trees: [4.6, 10.5] } as const;
/** Spacing along a row (metres) before the seeded jitter. */
export const BOUNDARY_SPACING = { hedge: 2.6, trees: 4.8 } as const;
/** Keep-out distances (metres): from other decor, from paths (beyond their half width), from houses and stands. */
export const BOUNDARY_CLEARANCE = { decor: 2.2, path: 1.6, building: 2.5 } as const;
/** Phase 35: no boundary plant within this distance of the village gate's centre (its roof spans about ±3.4 m). */
export const GATE_KEEP_CLEAR = 4.6;

/**
 * Viewport shapes (width / height of the canvas) whose first view must stay unchanged: portrait phones, a tablet,
 * landscape phones, laptops and a wide desktop.
 */
export const FIRST_VIEW_ASPECTS = [360 / 676, 390 / 780, 768 / 960, 1, 844 / 326, 1280 / 656, 1440 / 836, 2560 / 1016] as const;

/** Rough height of each model at scale 1 (metres) for the first-view check; trees are the tall ones. */
function itemHeight(model: NatureModel, scale: number, modelScale: number): number {
  const units = model.startsWith('tree_') ? 1.7 : model === 'crops_bambooStageA' ? 0.6 : 0.35;
  return units * modelScale * scale;
}

/** Small deterministic generator (same numbers on every device and build). */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const round = (v: number) => Math.round(v * 100) / 100;

/** The default (first) camera of every viewport shape, as frames relative to the spawn point. */
export function firstViewFrames(scene: SceneDefinition): CameraFrame[] {
  const points = spawnFramePoints(scene);
  return FIRST_VIEW_ASPECTS.map((a) => frameCamera(a, points, CAMERA_PITCH));
}

/**
 * True when a world point shows in any first view: on screen (with a small margin) and nearer than the far end of the
 * fog (beyond it the point has exactly the fog colour, so it cannot be seen).
 */
export function inFirstView(scene: SceneDefinition, frames: readonly CameraFrame[], p: Vec3, margin = 1.08): boolean {
  const fogFar = scene.fog?.far ?? 80;
  return frames.some((frame, i) => {
    const aspect = FIRST_VIEW_ASPECTS[i];
    const cam = { x: scene.spawn.x + frame.offset.x, y: frame.offset.y, z: scene.spawn.z + frame.offset.z };
    if (Math.hypot(p.x - cam.x, p.y - cam.y, p.z - cam.z) >= fogFar) return false;
    const n = projectNdc(p, cam, frame.pitch, frame.fov, aspect);
    return n.depth > 0.3 && Math.abs(n.x) <= margin && Math.abs(n.y) <= margin;
  });
}

function distanceToSegment(px: number, pz: number, a: Vec2, b: Vec2): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len2 = dx * dx + dz * dz;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / len2));
  return Math.hypot(px - (a[0] + dx * t), pz - (a[1] + dz * t));
}

/** True when a ground point is water (river or sea) or the beach / bank in front of it. */
export function isWaterOrBank(scene: SceneDefinition, x: number, z: number, margin = 0.8): boolean {
  void x;
  const style = scene.waterStyle ?? 'river';
  const { north, south, bank } = scene.river;
  if (style === 'none') return false;
  if (style === 'sea') return z < south + bank + margin;
  return z > north - bank - margin && z < south + bank + margin;
}

function structureBlocks(s: StructureDef, x: number, z: number): boolean {
  switch (s.kind) {
    case 'mountain':
      return Math.hypot(x - s.x, z - s.z) < s.radius + 2;
    case 'boat':
      return Math.hypot(x - s.x, z - s.z) < s.length / 2 + 2;
    case 'jetty':
      return distanceToSegment(x, z, s.from, s.to) < s.width / 2 + 1.5;
    case 'terraces': {
      // Terraces rise away from the village (local -z) from their front edge.
      const c = Math.cos(s.rotation);
      const n = Math.sin(s.rotation);
      const dx = x - s.x;
      const dz = z - s.z;
      const lx = dx * c - dz * n;
      const lz = dx * n + dz * c;
      return Math.abs(lx) < s.width / 2 + 2 && lz < 2 && lz > -(s.steps * s.stepDepth + 2);
    }
  }
}

/** Is (x, z) free for a boundary plant: not water, not on a path, clear of buildings, structures and other decor. */
function freeSpot(scene: SceneDefinition, x: number, z: number, placed: readonly DecorDef[]): boolean {
  const half = scene.ground.width / 2 - 2;
  if (Math.abs(x) > half || Math.abs(z) > scene.ground.depth / 2 - 2) return false;
  if (isWaterOrBank(scene, x, z)) return false;
  for (const p of scene.paths) if (distanceToSegment(x, z, p.from, p.to) < p.width / 2 + BOUNDARY_CLEARANCE.path) return false;
  for (const h of scene.houses) if (Math.hypot(x - h.x, z - h.z) < Math.max(h.width, h.depth) / 2 + BOUNDARY_CLEARANCE.building) return false;
  for (const s of scene.stands) if (Math.hypot(x - s.x, z - s.z) < 2 + BOUNDARY_CLEARANCE.building) return false;
  // Phase 35: the village gate stands in the hedge line; plants keep clear of its roof.
  if (scene.gate && Math.hypot(x - scene.gate.x, z - scene.gate.z) < GATE_KEEP_CLEAR) return false;
  for (const s of scene.structures ?? []) if (structureBlocks(s, x, z)) return false;
  for (const d of [...scene.decor, ...placed]) if (Math.hypot(x - d.x, z - d.z) < BOUNDARY_CLEARANCE.decor) return false;
  return true;
}

/**
 * The camera's area: the walkable rectangle plus CAMERA_AREA_MARGIN on every side, grown (plus 1.5 m) to hold the
 * first-view camera of every viewport shape, so the walls of a planted side never move the default camera.
 */
export function cameraArea(scene: SceneDefinition): RectBounds {
  const w = scene.walkable;
  const area = {
    minX: w.minX - CAMERA_AREA_MARGIN,
    maxX: w.maxX + CAMERA_AREA_MARGIN,
    minZ: w.minZ - CAMERA_AREA_MARGIN,
    maxZ: w.maxZ + CAMERA_AREA_MARGIN,
  };
  for (const frame of firstViewFrames(scene)) {
    const x = scene.spawn.x + frame.offset.x;
    const z = scene.spawn.z + frame.offset.z;
    area.minX = Math.min(area.minX, x - 1.5);
    area.maxX = Math.max(area.maxX, x + 1.5);
    area.minZ = Math.min(area.minZ, z - 1.5);
    area.maxZ = Math.max(area.maxZ, z + 1.5);
  }
  return area;
}

/** Points every `spacing` metres along the rectangle `offset` metres outside the camera area, with their side. */
function ringPoints(scene: SceneDefinition, offset: number, spacing: number) {
  const { minX, maxX, minZ, maxZ } = cameraArea(scene);
  const x0 = minX - offset;
  const x1 = maxX + offset;
  const z0 = minZ - offset;
  const z1 = maxZ + offset;
  const corners: [number, number][] = [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
  const sides = ['north', 'east', 'south', 'west'] as const;
  const out: { x: number; z: number; side: (typeof sides)[number] }[] = [];
  for (let i = 0; i < 4; i += 1) {
    const [ax, az] = corners[i];
    const [bx, bz] = corners[(i + 1) % 4];
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(len / spacing));
    for (let k = 0; k < n; k += 1) out.push({ x: ax + ((bx - ax) * k) / n, z: az + ((bz - az) * k) / n, side: sides[i] });
  }
  return out;
}

/**
 * The boundary planting of a scene (empty without `surroundings`): a hedge row of shrubs, then rows of trees outside the
 * camera area, each jittered and turned by the seeded generator, kept out of water, paths, buildings, landmarks and
 * the first view. The outer tree row is `detail` (left out on the lite tier). Nothing here blocks the player.
 */
export function boundaryDecor(scene: SceneDefinition): DecorDef[] {
  const s = scene.surroundings;
  if (!s) return [];
  const rand = seeded(s.boundary.seed);
  const frames = firstViewFrames(scene);
  const open = new Set(s.boundary.open ?? []);
  const out: DecorDef[] = [];
  const rows: { offset: number; spacing: number; models: readonly NatureModel[]; scale: [number, number]; detail: boolean }[] = [
    { offset: BOUNDARY_ROWS.hedge, spacing: BOUNDARY_SPACING.hedge, models: s.boundary.shrubs, scale: [1.3, 1.9], detail: false },
    { offset: BOUNDARY_ROWS.trees[0], spacing: BOUNDARY_SPACING.trees, models: s.boundary.trees, scale: [1.3, 1.8], detail: false },
    { offset: BOUNDARY_ROWS.trees[1], spacing: BOUNDARY_SPACING.trees, models: s.boundary.trees, scale: [1.4, 2.0], detail: true },
  ];
  for (const row of rows) {
    for (const p of ringPoints(scene, row.offset, row.spacing)) {
      // Always draw the random numbers, so a skipped spot does not shift the rest of the layout.
      const jx = (rand() - 0.5) * 1.6;
      const jz = (rand() - 0.5) * 1.6;
      const rotation = round(rand() * 6.28);
      const scale = round(row.scale[0] + rand() * (row.scale[1] - row.scale[0]));
      const pick = rand();
      if (open.has(p.side)) continue;
      const x = round(p.x + jx);
      const z = round(p.z + jz);
      if (!freeSpot(scene, x, z, out)) continue;
      const model = row.models[Math.floor(pick * row.models.length) % row.models.length];
      const height = itemHeight(model, scale, scene.modelScale);
      const r = model.startsWith('tree_') ? 1.6 * scale : 0.8 * scale;
      // Base, top and the canopy's sides must all stay out of every first view.
      const probes: Vec3[] = [
        { x, y: 0, z },
        { x, y: height, z },
        { x: x - r, y: height * 0.7, z },
        { x: x + r, y: height * 0.7, z },
      ];
      if (probes.some((q) => inFirstView(scene, frames, q))) continue;
      out.push({ model, x, z, rotation, scale, ...(row.detail ? { detail: true } : {}) });
    }
  }
  return out;
}

/**
 * Distant low hills (mounds merged into the surroundings mesh): seeded, in the compass sectors of the scene data
 * (degrees, 0 = north, 90 = east), at a radius around the plaza, kept out of the first view.
 */
export function horizonHills(scene: SceneDefinition): Extract<StructureDef, { kind: 'mountain' }>[] {
  const hills = scene.surroundings?.hills;
  if (!hills) return [];
  const rand = seeded((scene.surroundings?.boundary.seed ?? 1) * 7 + 11);
  const frames = firstViewFrames(scene);
  const out: Extract<StructureDef, { kind: 'mountain' }>[] = [];
  const [rMin, rMax] = hills.radius;
  for (const [from, to] of hills.sectors) {
    const span = ((to - from + 360) % 360) || 360;
    const count = Math.max(1, Math.round(span / hills.every));
    for (let i = 0; i < count; i += 1) {
      const deg = from + ((i + 0.5) * span) / count + (rand() - 0.5) * (span / count) * 0.6;
      const a = (deg * Math.PI) / 180;
      const dist = rMin + rand() * (rMax - rMin);
      const radius = round(hills.size[0] + rand() * (hills.size[1] - hills.size[0]));
      const height = round(radius * (0.35 + rand() * 0.25));
      const x = round(scene.plaza.x + Math.sin(a) * dist);
      const z = round(scene.plaza.z - Math.cos(a) * dist);
      const probes: Vec3[] = [
        { x, y: height, z },
        { x: x - radius * 0.6, y: height * 0.5, z },
        { x: x + radius * 0.6, y: height * 0.5, z },
      ];
      if (probes.some((q) => inFirstView(scene, frames, q))) continue;
      out.push({ kind: 'mountain', x, z, radius, height, color: hills.color, ...(hills.y !== undefined ? { y: hills.y } : {}) });
    }
  }
  return out;
}

/** The site's cream (#FEF3E2): the sky lightens towards it. */
export const SKY_CREAM = '#FEF3E2';

/** Sky colours: the horizon is the fog colour (so far geometry melts into it), the zenith lighter. */
export function skyColors(scene: SceneDefinition): { horizon: string; zenith: string } {
  return { horizon: scene.colors.background, zenith: scene.surroundings?.skyZenith ?? mixHex(scene.colors.background, SKY_CREAM, 0.55) };
}

/** Linear mix of two #RRGGBB colours in sRGB (t = 0 → a, 1 → b). */
export function mixHex(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `#${pa
    .map((v, i) => Math.round(v + (pb[i] - v) * t))
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}
