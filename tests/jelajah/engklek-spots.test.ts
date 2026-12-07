import { describe, expect, it } from 'vitest';
import { GROUND_LOOKS } from '@/components/games/galasin/court-art';
import { cameraSolids } from '@/lib/jelajah/engine/camera-volumes';
import { PLAYER_RADIUS, distanceToCollider, gameSpotColliders, pavilionCollider, sceneColliders, type BoxCollider, type Collider } from '@/lib/jelajah/engine/collision';
import { COURT_EARTH, courtPoint } from '@/lib/jelajah/engine/court';
import { ENGKLEK_LENGTH, ENGKLEK_WIDTH, VILLAGE_ENGKLEK, engklekArea, engklekSignCollider } from '@/lib/jelajah/engine/engklek-court';
import { decorUnderGameSpot, gameSpots, nearestTarget } from '@/lib/jelajah/engine/pavilion';
import { spotSignFrame } from '@/lib/jelajah/engine/spot-sign';
import { GAME_LINK_PROVINCES, gameHref } from '@/lib/games/links';
import { SCENES } from '@/lib/jelajah/scenes';
import type { SceneDefinition } from '@/lib/jelajah/scenes/types';
import { buildVillageGeometry } from '@/lib/jelajah/three/village-geometry';

/** Phase 41: the "Lapangan Engklek" in every village (validated like the Phase 40 Lapangan Galasin). */
describe.each(SCENES.map((s) => [s.slug, s] as const))('%s: Lapangan Engklek', (_slug, scene) => {
  const spots = scene.gameSpots ?? [];
  const court = spots[spots.length - 1];
  const withoutCourt: SceneDefinition = { ...scene, gameSpots: spots.slice(0, -1) };
  const area = engklekArea(court);
  const sign = engklekSignCollider(court);
  // every other collider, and the other game spots' areas (the Galasin court has none but its sign)
  const others: Collider[] = [...sceneColliders(withoutCourt, true), ...spots.slice(0, -1).map(pavilionCollider)];

  /** Points on and inside a box (every 0.1 of its size). */
  const points = (b: BoxCollider) => {
    const out: [number, number][] = [];
    const c = Math.cos(b.rotation);
    const s = Math.sin(b.rotation);
    for (let i = -1; i <= 1.0001; i += 0.1) for (let j = -1; j <= 1.0001; j += 0.1) out.push([b.x + i * b.halfW * c + j * b.halfD * s, b.z - i * b.halfW * s + j * b.halfD * c]);
    return out;
  };
  const offPaths = (x: number, z: number, margin: number) =>
    scene.paths.every((p) => {
      const [ax, az] = p.from;
      const [bx, bz] = p.to;
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
      return Math.hypot(x - (ax + t * (bx - ax)), z - (az + t * (bz - az))) - p.width / 2 > margin;
    });

  it('is the last game spot, a flat court for engklek; its only collider is its sign', () => {
    expect(court).toMatchObject({ style: 'engklek', game: 'engklek' });
    expect(GAME_LINK_PROVINCES.engklek).toContain(scene.slug);
    expect(gameSpotColliders(court)).toEqual([sign]);
    expect(pavilionCollider(court)).toEqual(area);
    expect(area.halfW * 2).toBeCloseTo(ENGKLEK_WIDTH);
    expect(area.halfD * 2).toBeCloseTo(ENGKLEK_LENGTH);
    for (const [x, z] of points(sign)) expect(distanceToCollider(area, x, z)).toBeGreaterThan(0.1);
  });

  it('inside the walkable area, at least 0.7 m from every other collider and game spot, off the paths and the plaza', () => {
    const w = scene.walkable;
    const patch: BoxCollider = { ...area, halfW: area.halfW + VILLAGE_ENGKLEK.margin, halfD: area.halfD + VILLAGE_ENGKLEK.margin };
    for (const [x, z] of [...points(patch), ...points(sign)]) {
      expect(x).toBeGreaterThan(w.minX + 0.5);
      expect(x).toBeLessThan(w.maxX - 0.5);
      expect(z).toBeGreaterThan(w.minZ + 0.5);
      expect(z).toBeLessThan(w.maxZ - 0.5);
      for (const o of others) expect(distanceToCollider(o, x, z)).toBeGreaterThanOrEqual(0.7);
      expect(offPaths(x, z, 0.25)).toBe(true);
    }
    for (const [x, z] of points(area)) expect(Math.hypot(x - scene.plaza.x, z - scene.plaza.z)).toBeGreaterThan(scene.plaza.radius + 0.3);
  });

  it('reachable: the player can walk from the spawn to at least two sides of the court and onto it', () => {
    const cols = sceneColliders(scene, true);
    const g = 0.25;
    const w = scene.walkable;
    const nx = Math.ceil((w.maxX - w.minX) / g);
    const nz = Math.ceil((w.maxZ - w.minZ) / g);
    const free = (i: number, j: number) => cols.every((c) => distanceToCollider(c, w.minX + i * g, w.minZ + j * g) >= PLAYER_RADIUS);
    const seen = new Uint8Array(nx * nz);
    const start = [Math.round((scene.spawn.x - w.minX) / g), Math.round((scene.spawn.z - w.minZ) / g)];
    const stack = [start];
    seen[start[1] * nx + start[0]] = 1;
    while (stack.length) {
      const [i, j] = stack.pop()!;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ii = i + a;
        const jj = j + b;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= nz || seen[jj * nx + ii] || !free(ii, jj)) continue;
        seen[jj * nx + ii] = 1;
        stack.push([ii, jj]);
      }
    }
    const reach = (x: number, z: number) => seen[Math.round((z - w.minZ) / g) * nx + Math.round((x - w.minX) / g)] === 1;
    const sides = [[ENGKLEK_WIDTH / 2 + 0.6, 0], [-ENGKLEK_WIDTH / 2 - 0.6, 0], [0, ENGKLEK_LENGTH / 2 + 0.6], [0, -ENGKLEK_LENGTH / 2 - 0.6]].filter(([lx, lz]) => reach(...courtPoint(court, lx, lz)));
    expect(sides.length).toBeGreaterThanOrEqual(2);
    expect(reach(court.x, court.z)).toBe(true);
    const t = nearestTarget([court.x, court.z], scene);
    expect(t.pavilion).toBe(true);
    expect(gameSpots(scene)[t.spot!].game).toBe('engklek');
    expect(gameHref('engklek', `jelajah-${scene.slug}`, undefined, scene.slug)).toBe(`/main/engklek?provinsi=${scene.slug}&from=jelajah-${scene.slug}`);
  });

  it('is appended after everything else: mesh, colliders and camera solids start exactly as without it', () => {
    for (const lite of [false, true]) {
      const a = buildVillageGeometry(withoutCourt, { lite }).getAttribute('position').array as Float32Array;
      const b = buildVillageGeometry(scene, { lite }).getAttribute('position').array as Float32Array;
      expect(b.length).toBeGreaterThan(a.length);
      expect(Buffer.from(b.buffer, b.byteOffset, a.length * 4).equals(Buffer.from(a.buffer, a.byteOffset, a.length * 4))).toBe(true);
      // a court is a few dozen triangles
      expect((b.length - a.length) / 9).toBeLessThan(200);
    }
    const ca = sceneColliders(withoutCourt, true);
    const cb = sceneColliders(scene, true);
    expect(cb.slice(0, ca.length)).toEqual(ca);
    expect(cb.slice(ca.length)).toEqual([sign]);
    const sa = cameraSolids(withoutCourt, true);
    const sb = cameraSolids(scene, true);
    expect(sb.slice(0, sa.length)).toEqual(sa);
    expect(sb.slice(sa.length)).toEqual([expect.objectContaining({ kind: 'prism', shape: sign, yMin: 0 })]);
  });

  it('flat: every court vertex lies on its earth patch at the chalk height at most; the sign is inside its solid', () => {
    const a = buildVillageGeometry(withoutCourt).getAttribute('position').count;
    const p = buildVillageGeometry(scene).getAttribute('position').array as Float32Array;
    const solid = cameraSolids(scene, true).slice(-1)[0];
    if (solid.kind !== 'prism') throw new Error('prism expected');
    const patch: BoxCollider = { ...area, halfW: area.halfW + VILLAGE_ENGKLEK.margin + 0.05, halfD: area.halfD + VILLAGE_ENGKLEK.margin + 0.05 };
    for (let i = a * 3; i < p.length; i += 3) {
      const [x, y, z] = [p[i], p[i + 1], p[i + 2]];
      if (y <= VILLAGE_ENGKLEK.chalkY + 1e-4 && distanceToCollider(solid.shape, x, z) > 0.02) expect(distanceToCollider(patch, x, z)).toBeLessThanOrEqual(1e-4);
      else {
        expect(distanceToCollider(solid.shape, x, z)).toBeLessThanOrEqual(0.02);
        expect(y).toBeLessThanOrEqual(solid.yMax + 1e-4);
      }
    }
    expect(solid.shape).toEqual(sign);
  });

  it("collider-less decor under the court is not drawn; the earth matches the games' 2D ground", () => {
    for (const d of scene.decor) if (d.collide === undefined && distanceToCollider(area, d.x, d.z) < 0.05) expect(decorUnderGameSpot(scene, d)).toBe(true);
    expect(COURT_EARTH[scene.slug]).toBe(GROUND_LOOKS[scene.slug].earth);
  });

  it('has a sign named "Lapangan Engklek"', () => {
    expect(spotSignFrame(court)).toMatchObject({ text: 'Lapangan Engklek', look: 'light' });
  });
});
