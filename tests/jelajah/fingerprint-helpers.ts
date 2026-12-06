/**
 * Shared helpers of the scene fingerprint tests (sumatera-selatan-identity, province-identity; Phase 34).
 */
import { createHash } from 'node:crypto';
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import type { SceneDefinition } from '@/lib/jelajah/scenes/types';
import { bulwarkColor } from '@/lib/jelajah/three/structures';
import { soffitColor } from '@/lib/jelajah/three/village-geometry';

export function hashGeometry(g: BufferGeometry | null): string | null {
  if (!g) return null;
  const h = createHash('sha256');
  for (const name of ['position', 'normal', 'color']) {
    const attr = g.getAttribute(name);
    h.update(name);
    h.update(Buffer.from((attr.array as Float32Array).buffer));
  }
  return h.digest('hex').slice(0, 16);
}

export const hashJson = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16);

/**
 * The merged village mesh without the Phase 34 additions: the roof undersides (triangles facing straight down in a
 * soffit colour, the roof colours in shade) and the inside of the boat's bulwarks (their own planking colour). What is
 * left must be exactly the mesh before Phase 34.
 */
export function withoutSoffits(g: BufferGeometry, scene: SceneDefinition): BufferGeometry {
  const colours = [scene.colors.houseRoof, scene.colors.standRoof].map((c) => soffitColor(c));
  const bulwarks = (scene.structures ?? []).flatMap((s) => (s.kind === 'boat' ? [bulwarkColor(s.hull)] : []));
  const pos = g.getAttribute('position').array as Float32Array;
  const nor = g.getAttribute('normal').array as Float32Array;
  const col = g.getAttribute('color').array as Float32Array;
  const keep = { p: [] as number[], n: [] as number[], c: [] as number[] };
  const tmp = new Color();
  for (let t = 0; t < pos.length; t += 9) {
    tmp.setRGB(col[t], col[t + 1], col[t + 2]);
    const down = nor[t + 1] < -0.999 && nor[t + 4] < -0.999 && nor[t + 7] < -0.999;
    const same = (c: Color) => Math.abs(c.r - tmp.r) < 1e-6 && Math.abs(c.g - tmp.g) < 1e-6 && Math.abs(c.b - tmp.b) < 1e-6;
    if ((down && colours.some(same)) || bulwarks.some(same)) continue;
    for (let i = 0; i < 9; i += 1) {
      keep.p.push(pos[t + i]);
      keep.n.push(nor[t + i]);
      keep.c.push(col[t + i]);
    }
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new Float32BufferAttribute(keep.p, 3));
  out.setAttribute('normal', new Float32BufferAttribute(keep.n, 3));
  out.setAttribute('color', new Float32BufferAttribute(keep.c, 3));
  return out;
}

/** Number of soffit triangles (downward faces in a soffit colour). */
export function soffitTriangles(g: BufferGeometry, scene: SceneDefinition): number {
  return (g.getAttribute('position').count - withoutSoffits(g, scene).getAttribute('position').count) / 3;
}

/** Phase 35: a decor item moved aside for a larger house: [model, old x, old z, new x, new z]. */
export type Moved = readonly [string, number, number, number, number];

/**
 * Phase 35: the scene as it was on `main` apart from the houses: no houses and no gate, and the moved decor back at its
 * old position (the fingerprint tests compare it with values recorded on `main` with `houses: []`).
 */
export function withoutHouses(scene: SceneDefinition, moved: readonly Moved[] = []): SceneDefinition {
  const decor = scene.decor.map((d) => {
    const m = moved.find(([model, , , x, z]) => d.model === model && d.x === x && d.z === z);
    return m ? { ...d, x: m[1], z: m[2] } : d;
  });
  return { ...scene, houses: [], gate: undefined, decor };
}

/** Phase 39: Aceh's "Game segera hadir" sign before the Warung Dapur Rasa replaced it (aceh.ts, Phase 22 to 38). */
export const ACEH_GAME_SOON = { x: 2.89, z: 9.79, rotation: 0 } as const;

/**
 * Phase 39: the scene as it was before the Warung Dapur Rasa: no `gameSpots` (they are appended after everything
 * else: mesh, colliders, camera solids), and Aceh with its "Game segera hadir" sign back. The fingerprints recorded
 * before Phase 39 must hold for it.
 */
export function withoutGameSpots(scene: SceneDefinition): SceneDefinition {
  // Aceh's sign goes back where `gameSpots` now stands (the key order is part of the scene-data hash).
  const entries = Object.entries(scene).flatMap(([k, v]): [string, unknown][] => (k !== 'gameSpots' ? [[k, v]] : scene.slug === 'aceh' ? [['gameSoon', ACEH_GAME_SOON]] : []));
  return Object.fromEntries(entries) as unknown as SceneDefinition;
}
