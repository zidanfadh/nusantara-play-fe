/**
 * Phase 35: the rumah adat houses in the villages. Every province that uses a rumah adat style has exactly one rumah
 * utama; every house's geometry stays inside its colliders and camera solids (below the roof's lowest eave nothing
 * reaches beyond the footprint: the chest-width rule of "Village camera (Phase 34)"; above it everything is inside the
 * roof's solid); no house overlaps another collider; the lite tier and the variants have fewer pieces.
 */
import { describe, expect, it } from 'vitest';
import { distanceToCollider, houseColliders, sceneColliders, type Collider } from '@/lib/jelajah/engine/collision';
import { CAMERA_TARGET_HEIGHT } from '@/lib/jelajah/engine/orbit';
import { houseRoofSpan, isRumahAdat } from '@/lib/jelajah/rumah-adat';
import { SCENES } from '@/lib/jelajah/scenes';
import type { HouseDef } from '@/lib/jelajah/scenes/types';
import { Builder } from '@/lib/jelajah/three/mesh-builder';
import { addRumahAdat } from '@/lib/jelajah/three/rumah-adat';

const withAdat = SCENES.filter((s) => s.houses.some((h) => isRumahAdat(h.style)));

function houseTriangles(h: HouseDef, lite: boolean) {
  const b = new Builder();
  addRumahAdat(b, h, lite);
  return b;
}

/** Tolerance for trim that sits on the footprint's edge (bands, rails), metres. */
const EDGE = 0.07;

it('the rumah adat styles are used in Aceh, Sumatera Selatan, Jawa Tengah and Kepulauan Riau (once complete)', () => {
  expect(withAdat.length).toBeGreaterThan(0);
  // Sulawesi Selatan has no reference yet: its houses keep the Phase 22 style.
  expect(SCENES.find((s) => s.slug === 'sulawesi-selatan')!.houses.every((h) => h.style === 'bugis')).toBe(true);
});

describe.each(withAdat.map((s) => [s.slug, s] as const))('%s', (_slug, scene) => {
  it('all houses share one rumah adat style; exactly one is the rumah utama', () => {
    const styles = new Set(scene.houses.map((h) => h.style));
    expect(styles.size).toBe(1);
    expect(isRumahAdat(scene.houses[0].style)).toBe(true);
    expect(scene.houses.filter((h) => h.main)).toHaveLength(1);
  });

  it('the rumah utama is the largest house', () => {
    const main = scene.houses.find((h) => h.main)!;
    for (const h of scene.houses) if (h !== main) expect(h.width * h.depth).toBeLessThan(main.width * main.depth);
  });

  it('the roof starts well above the player chest (camera solids above the chest may be wider than the colliders)', () => {
    for (const h of scene.houses) expect(houseRoofSpan(h).bottom).toBeGreaterThan(CAMERA_TARGET_HEIGHT + 1);
  });

  for (const lite of [false, true]) {
    it(`${lite ? 'lite' : 'full'}: every vertex is inside the house's colliders below the eaves and inside the roof solid above`, () => {
      for (const h of scene.houses) {
        const boxes = houseColliders(h);
        const span = houseRoofSpan(h);
        const roof: Collider = { ...boxes[0], halfW: boxes[0].halfW + span.reach, halfD: boxes[0].halfD + span.reach };
        const p = houseTriangles(h, lite).positions;
        for (let i = 0; i < p.length; i += 3) {
          const [x, y, z] = [p[i], p[i + 1], p[i + 2]];
          expect(y).toBeGreaterThanOrEqual(-(h.stiltDepth ?? 0) - 1e-6);
          expect(y).toBeLessThanOrEqual(span.top);
          const inBody = boxes.some((c) => distanceToCollider(c, x, z) <= EDGE);
          if (y < span.bottom - 1e-6) {
            if (!inBody) throw new Error(`${scene.slug} ${h.style}: vertex (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}) below the eaves outside the footprint`);
          } else {
            expect(inBody || distanceToCollider(roof, x, z) <= EDGE).toBe(true);
          }
        }
      }
    });
  }

  it('no house overlaps another collider (decor, stands, pavilions, other houses, landmarks)', () => {
    const all = sceneColliders(scene, true);
    for (const h of scene.houses) {
      const own = houseColliders(h);
      const others = all.filter((c) => !own.some((o) => o.x === c.x && o.z === c.z && o.kind === c.kind));
      for (const box of own) {
        // Points over the box (0.25 m grid) must be outside every other collider, and no other collider's centre inside it.
        for (let u = -box.halfW; u <= box.halfW + 1e-9; u += 0.25) {
          for (let w = -box.halfD; w <= box.halfD + 1e-9; w += 0.25) {
            const c = Math.cos(box.rotation);
            const s = Math.sin(box.rotation);
            const x = box.x + u * c + w * s;
            const z = box.z - u * s + w * c;
            for (const o of others) {
              if (distanceToCollider(o, x, z) <= 1e-6) throw new Error(`${scene.slug}: house at (${h.x}, ${h.z}) overlaps a collider at (${o.x}, ${o.z})`);
            }
          }
        }
        for (const o of others) expect(distanceToCollider(box, o.x, o.z)).toBeGreaterThan(0);
      }
    }
  });

  it('the lite tier and the smaller variants have fewer pieces; every house stays within its triangle estimate', () => {
    for (const h of scene.houses) {
      const full = houseTriangles(h, false).positions.length / 9;
      const lite = houseTriangles(h, true).positions.length / 9;
      expect(lite).toBeLessThan(full);
      expect(full).toBeLessThan(h.main ? 5200 : 2600);
    }
    const main = scene.houses.find((h) => h.main)!;
    for (const h of scene.houses.filter((x) => !x.main)) {
      expect(houseTriangles(h, false).positions.length).toBeLessThan(houseTriangles(main, false).positions.length);
    }
  });
});
