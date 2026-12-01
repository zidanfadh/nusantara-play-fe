/**
 * Phase 34: every scene looks finished from every side. The boundary planting, the horizon hills, the extended ground,
 * the sky and the two-sided "Game segera hadir" board, and the rule that none of it shows in the FIRST view.
 */
import { describe, expect, it } from 'vitest';
import { MeshBasicMaterial, Vector3 } from 'three';
import { CAMERA_PITCH, frameCamera, projectNdc, spawnFramePoints } from '@/lib/jelajah/engine/camera';
import { cameraAreaWalls, cameraSolids, insideSolid } from '@/lib/jelajah/engine/camera-collision';
import { sceneColliders } from '@/lib/jelajah/engine/collision';
import { SIGN_CENTER_Y, SIGN_FADE } from '@/lib/jelajah/engine/sign-text';
import {
  boundaryDecor,
  BOUNDARY_CLEARANCE,
  cameraArea,
  horizonHills,
  isWaterOrBank,
  mixHex,
  skyColors,
} from '@/lib/jelajah/engine/surroundings';
import { SCENES } from '@/lib/jelajah/scenes';
import { buildGameSoonText, GAME_SOON_FACE_OFFSET } from '@/lib/jelajah/three/game-soon-text';
import { buildSkyGeometry, buildSurroundingsGeometry, OUTER_GROUND } from '@/lib/jelajah/three/surroundings';

/** The brief's three viewports, as canvas sizes (the 64 px navbar above the scene). */
const VIEWPORTS = { 'phone 390x844': 390 / 780, 'landscape 844x390': 844 / 326, 'desktop 1440x900': 1440 / 836 } as const;

function firstViewCamera(scene: (typeof SCENES)[number], aspect: number) {
  const frame = frameCamera(aspect, spawnFramePoints(scene), CAMERA_PITCH);
  return { frame, cam: { x: scene.spawn.x + frame.offset.x, y: frame.offset.y, z: scene.spawn.z + frame.offset.z } };
}

function visibleInFirstView(scene: (typeof SCENES)[number], p: { x: number; y: number; z: number }): string | null {
  const fogFar = scene.fog?.far ?? 80;
  for (const [name, aspect] of Object.entries(VIEWPORTS)) {
    const { frame, cam } = firstViewCamera(scene, aspect);
    if (Math.hypot(p.x - cam.x, p.y - cam.y, p.z - cam.z) >= fogFar) continue;
    const n = projectNdc(p, cam, frame.pitch, frame.fov, aspect);
    if (n.depth > 0 && Math.abs(n.x) <= 1 && Math.abs(n.y) <= 1) return name;
  }
  return null;
}

const distanceToSegment = (px: number, pz: number, a: readonly [number, number], b: readonly [number, number]) => {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(px - (a[0] + dx * t), pz - (a[1] + dz * t));
};

/** Provinces with surroundings data (every enterable province since Phase 34; see the test at the end). */
const WITH_SURROUNDINGS = SCENES.filter((s) => s.surroundings);

describe.each(WITH_SURROUNDINGS.map((s) => [s.slug, s] as const))('%s', (_slug, scene) => {
  const boundary = boundaryDecor(scene);
  const hills = horizonHills(scene);

  it('has a boundary planting on the land sides and hills on the horizon (deterministic)', () => {
    expect(scene.surroundings).toBeDefined();
    expect(boundary.length).toBeGreaterThan(30);
    expect(boundary.some((d) => d.model.startsWith('tree_'))).toBe(true);
    expect(boundary.some((d) => d.detail)).toBe(true); // the outer row, left out on the lite tier
    expect(boundary.some((d) => !d.detail)).toBe(true);
    expect(hills.length).toBeGreaterThan(3);
    expect(boundaryDecor(scene)).toEqual(boundary);
    expect(horizonHills(scene)).toEqual(hills);
  });

  it('nothing of it shows in the first view (phone, landscape phone, desktop)', () => {
    for (const d of boundary) {
      const top = 1.7 * scene.modelScale * (d.scale ?? 1);
      expect(visibleInFirstView(scene, { x: d.x, y: 0, z: d.z }), `${d.model} at ${d.x},${d.z}`).toBeNull();
      expect(visibleInFirstView(scene, { x: d.x, y: top, z: d.z }), `${d.model} top at ${d.x},${d.z}`).toBeNull();
    }
    for (const h of hills) expect(visibleInFirstView(scene, { x: h.x, y: (h.y ?? 0) + h.height, z: h.z })).toBeNull();
  });

  it('the planting stands outside the camera area, out of water and paths, clear of the village', () => {
    const area = cameraArea(scene);
    const colliders = sceneColliders(scene, true);
    for (const d of boundary) {
      const inside = d.x > area.minX && d.x < area.maxX && d.z > area.minZ && d.z < area.maxZ;
      expect(inside, `${d.model} at ${d.x},${d.z}`).toBe(false);
      expect(isWaterOrBank(scene, d.x, d.z, 0)).toBe(false);
      for (const p of scene.paths) expect(distanceToSegment(d.x, d.z, p.from, p.to)).toBeGreaterThanOrEqual(p.width / 2 + BOUNDARY_CLEARANCE.path - 1e-9);
      for (const o of scene.decor) expect(Math.hypot(d.x - o.x, d.z - o.z)).toBeGreaterThanOrEqual(BOUNDARY_CLEARANCE.decor - 1e-9);
      expect(d.collide).toBeUndefined(); // blocks nothing: the player's bounds and colliders are unchanged
    }
    expect(sceneColliders(scene, true)).toEqual(colliders);
  });

  it('the camera area holds every first-view camera, and only planted sides are walled', () => {
    const area = cameraArea(scene);
    for (const aspect of Object.values(VIEWPORTS)) {
      const { cam } = firstViewCamera(scene, aspect);
      expect(cam.x).toBeGreaterThan(area.minX);
      expect(cam.x).toBeLessThan(area.maxX);
      expect(cam.z).toBeGreaterThan(area.minZ);
      expect(cam.z).toBeLessThan(area.maxZ);
      expect(insideSolid(cam, cameraSolids(scene, true))).toBe(false);
    }
    const open = scene.surroundings?.boundary.open ?? [];
    expect(cameraAreaWalls(scene).length).toBe(4 - open.length);
    const w = scene.walkable;
    expect(area.minX).toBeLessThan(w.minX);
    expect(area.maxX).toBeGreaterThan(w.maxX);
  });

  it('the extended ground covers everything around the scene ground exactly once, out to OUTER_GROUND', () => {
    const g = buildSurroundingsGeometry(scene);
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    let area = 0;
    const a = new Vector3();
    const b = new Vector3();
    const c = new Vector3();
    for (let i = 0; i < pos.count; i += 3) {
      if (nor.getY(i) < 0.999) continue;
      a.fromBufferAttribute(pos, i);
      if (a.y > 0.2) continue; // hill tops (the ground and the water bands are at or below 0.012)
      b.fromBufferAttribute(pos, i + 1);
      c.fromBufferAttribute(pos, i + 2);
      area += b.clone().sub(a).cross(c.clone().sub(a)).length() / 2;
    }
    const expected = (2 * OUTER_GROUND) ** 2 - scene.ground.width * scene.ground.depth;
    expect(area / expected).toBeCloseTo(1, 6);
  });

  it('the sky: the horizon is the fog colour, the zenith lighter; below the horizon only the fog colour', () => {
    const { horizon, zenith } = skyColors(scene);
    expect(horizon).toBe(scene.colors.background);
    const lum = (hex: string) => [1, 3, 5].reduce((s, i) => s + parseInt(hex.slice(i, i + 2), 16), 0);
    expect(lum(zenith)).toBeGreaterThan(lum(horizon));
    const sky = buildSkyGeometry(scene, 100);
    const pos = sky.getAttribute('position');
    const col = sky.getAttribute('color');
    const fog = new MeshBasicMaterial({ color: horizon }).color;
    for (let i = 0; i < pos.count; i += 1) {
      if (pos.getY(i) > 0) continue;
      expect(col.getX(i)).toBeCloseTo(fog.r, 6);
      expect(col.getY(i)).toBeCloseTo(fog.g, 6);
      expect(col.getZ(i)).toBeCloseTo(fog.b, 6);
    }
  });

  it('every stand sign is beyond the fade distance in the first view (signs look as before)', () => {
    for (const aspect of Object.values(VIEWPORTS)) {
      const { cam } = firstViewCamera(scene, aspect);
      for (const s of scene.stands) expect(Math.hypot(s.x - cam.x, SIGN_CENTER_Y - cam.y, s.z - cam.z)).toBeGreaterThan(SIGN_FADE.full);
    }
  });
});

describe('"Game segera hadir" board (two-sided)', () => {
  const material = new MeshBasicMaterial();
  for (const rotation of [0, 1.1, -2.4]) {
    it(`reads correctly from the front and from behind (rotation ${rotation})`, () => {
      const group = buildGameSoonText({ x: 3, z: -2, rotation }, material);
      group.updateMatrixWorld(true);
      const [front, back] = group.children;
      const up = (o: typeof front) => new Vector3(0, 1, 0).applyQuaternion(o.quaternion);
      const nf = new Vector3(0, 0, 1).applyQuaternion(front.quaternion);
      const nb = new Vector3(0, 0, 1).applyQuaternion(back.quaternion);
      // Opposite facing, the same "up": the back is the same text turned around, not a mirror image.
      expect(nf.dot(nb)).toBeCloseTo(-1, 9);
      expect(up(front).dot(up(back))).toBeCloseTo(1, 9);
      expect(front.matrixWorld.determinant()).toBeGreaterThan(0);
      expect(back.matrixWorld.determinant()).toBeGreaterThan(0);
      // The back plane stands behind the front one by the board's thickness and the two small gaps.
      const gap = back.position.clone().sub(front.position).dot(nf);
      expect(gap).toBeCloseTo(-(GAME_SOON_FACE_OFFSET.front + GAME_SOON_FACE_OFFSET.back), 9);
    });
  }
});

describe('mixHex', () => {
  it('mixes sRGB hex colours', () => {
    expect(mixHex('#000000', '#FFFFFF', 0.5)).toBe('#808080');
    expect(mixHex('#EAD3B0', '#EAD3B0', 0.3)).toBe('#EAD3B0');
  });
});

describe('every enterable province', () => {
  it('has surroundings data (a new province adds its boundary, hills and sky too)', () => {
    expect(WITH_SURROUNDINGS.map((s) => s.slug)).toEqual(SCENES.map((s) => s.slug));
  });
});
