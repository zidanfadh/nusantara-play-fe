import { describe, expect, it } from 'vitest';
import { cameraSolids } from '@/lib/jelajah/engine/camera-volumes';
import { distanceToCollider, pavilionCollider, sceneColliders, type BoxCollider } from '@/lib/jelajah/engine/collision';
import { WARUNG_AWNINGS, WARUNG_STALL } from '@/lib/jelajah/engine/warung';
import { SCENES } from '@/lib/jelajah/scenes';
import { buildVillageGeometry } from '@/lib/jelajah/three/village-geometry';
import { WARUNG_LOOKS } from '@/components/games/dapur-rasa/warung-art';
import { withoutGameSpots } from './fingerprint-helpers';

/** Phase 39: the Warung Dapur Rasa in every village. */
describe.each(SCENES.map((s) => [s.slug, s] as const))('%s: Warung Dapur Rasa', (_slug, full) => {
  // Phase 40: the Lapangan Galasin follows the warung (tests/jelajah/court-spots.test.ts compares the warung-only scene
  // with the full one); here the scene as it was in Phase 39, with the warung as its only further spot.
  const scene = { ...full, gameSpots: full.gameSpots!.filter((g) => g.style === 'warung') };
  // Aceh's sign was part of the mesh's middle: compare the prefix without it (the sign's own fingerprints: province-identity).
  const before = scene.slug === 'aceh' ? { ...withoutGameSpots(scene), gameSoon: undefined } : withoutGameSpots(scene);
  const w = scene.gameSpots![0];
  const box = pavilionCollider(w) as BoxCollider;

  it('is appended after everything else: mesh, colliders and camera solids start exactly as before', () => {
    for (const lite of [false, true]) {
      const a = buildVillageGeometry(before, { lite }).getAttribute('position').array as Float32Array;
      const b = buildVillageGeometry(scene, { lite }).getAttribute('position').array as Float32Array;
      expect(b.length).toBeGreaterThan(a.length);
      expect(Buffer.from(b.buffer, b.byteOffset, a.length * 4).equals(Buffer.from(a.buffer, a.byteOffset, a.length * 4))).toBe(true);
      // a small stall: under 1,000 triangles
      expect((b.length - a.length) / 9).toBeLessThan(1000);
    }
    const ca = sceneColliders(before, true);
    const cb = sceneColliders(scene, true);
    expect(cb.slice(0, ca.length)).toEqual(ca);
    expect(cb[cb.length - 1]).toEqual(box);
    const sb = cameraSolids(scene, true);
    expect(sb.slice(-2).map((s) => (s.kind === 'prism' ? s.shape : null))).toEqual([box, expect.objectContaining({ x: box.x, z: box.z })]);
  });

  it('every vertex is inside the stall collider below the awning, and inside the awning solid above it (camera contract)', () => {
    const a = buildVillageGeometry(before).getAttribute('position').count;
    const p = buildVillageGeometry(scene).getAttribute('position').array as Float32Array;
    const [, roof] = cameraSolids(scene, true).slice(-2);
    expect(roof.kind).toBe('prism');
    if (roof.kind !== 'prism') return;
    // the wider awning solid starts well above the player's chest (1.1 m)
    expect(roof.yMin).toBeGreaterThan(1.6);
    for (let i = a * 3; i < p.length; i += 3) {
      const [x, y, z] = [p[i], p[i + 1], p[i + 2]];
      expect(y).toBeGreaterThanOrEqual(-1e-6);
      expect(y).toBeLessThanOrEqual(roof.yMax + 1e-6);
      if (y < roof.yMin) expect(distanceToCollider(box, x, z)).toBeLessThanOrEqual(0.06);
      else expect(distanceToCollider(roof.shape, x, z)).toBeLessThanOrEqual(0.06);
    }
  });

  it('faces a path or the plaza; its awning has the colours of the game\'s 2D warung', () => {
    expect(WARUNG_AWNINGS[scene.slug]).toEqual(WARUNG_LOOKS[scene.slug].awning);
    expect(w.size).toBeGreaterThanOrEqual(2.6);
    expect(WARUNG_STALL.eaveFront).toBeLessThan(WARUNG_STALL.eaveBack);
  });
});
