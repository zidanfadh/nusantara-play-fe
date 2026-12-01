/**
 * Meshes of a village's surroundings (Phase 34; data and placement in lib/jelajah/engine/surroundings.ts):
 *
 * - `buildSurroundingsGeometry`: ONE merged vertex-coloured mesh (one draw call) with the ground beyond the scene's
 *   ground plane (the same bands: grass, banks, river or sea, so the edge of the world never shows at a low camera
 *   pitch) and the distant hills.
 * - `buildSkyGeometry`: the sky dome, vertex colours from the fog colour at (and below) the horizon to a lighter zenith,
 *   with a faint warm glow towards the sun. Drawn without fog, after the opaque scene (only where nothing else is).
 *
 * Only imported by components/jelajah/three/* (three.js isolation).
 */
import { BufferGeometry, Color, Float32BufferAttribute, Matrix4, SphereGeometry } from 'three';
import type { SceneDefinition } from '@/lib/jelajah/scenes/types';
import { horizonHills, skyColors } from '@/lib/jelajah/engine/surroundings';
import { Builder, flat, v } from './mesh-builder';
import { addMountain } from './structures';
import { WATER_Y } from './water-level';

/** Half size of the extended ground (metres): far beyond the camera's far plane. */
export const OUTER_GROUND = 320;

/** Direction towards the sun (the scene's directional light position, normalised on the ground plane). */
export const SUN_POSITION = [-22, 20, 14] as const;

/** One horizontal band of the extended ground: z from `z0` to `z1`, at height `y`, in one colour. */
interface Band {
  z0: number;
  z1: number;
  y: number;
  color: Color;
}

function groundBands(scene: SceneDefinition): Band[] {
  const c = scene.colors;
  const { north, south, bank } = scene.river;
  const grass = new Color(c.grass);
  const style = scene.waterStyle ?? 'river';
  if (style === 'none') return [{ z0: -OUTER_GROUND, z1: OUTER_GROUND, y: 0, color: grass }];
  const sand = new Color(c.bank);
  const shallow = new Color(c.water);
  const deep = new Color(c.waterDeep);
  if (style === 'sea') {
    const mid = new Color(c.water).lerp(deep, 0.5);
    return [
      { z0: -OUTER_GROUND, z1: south - 13, y: WATER_Y, color: deep },
      { z0: south - 13, z1: south - 5, y: WATER_Y, color: mid },
      { z0: south - 5, z1: south, y: WATER_Y, color: shallow },
      { z0: south, z1: south + bank, y: 0.012, color: sand },
      { z0: south + bank, z1: OUTER_GROUND, y: 0, color: grass },
    ];
  }
  const third = (south - north) / 3;
  return [
    { z0: -OUTER_GROUND, z1: north - bank, y: 0, color: new Color(c.farGrass) },
    { z0: north - bank, z1: north, y: 0.012, color: sand },
    { z0: north, z1: north + third, y: WATER_Y, color: shallow },
    { z0: north + third, z1: south - third, y: WATER_Y, color: deep },
    { z0: south - third, z1: south, y: WATER_Y, color: shallow },
    { z0: south, z1: south + bank, y: 0.012, color: sand },
    { z0: south + bank, z1: OUTER_GROUND, y: 0, color: grass },
  ];
}

/** The ground outside the scene's ground plane: two side strips (all bands) and the strips north and south of it. */
function addOuterGround(b: Builder, scene: SceneDefinition) {
  const halfW = scene.ground.width / 2;
  const halfD = scene.ground.depth / 2;
  const bands = groundBands(scene);
  const strip = (x0: number, x1: number, z0: number, z1: number) => {
    for (const band of bands) {
      const a = Math.max(z0, band.z0);
      const e = Math.min(z1, band.z1);
      if (e <= a) continue;
      flat(b, (x0 + x1) / 2, band.y, (a + e) / 2, x1 - x0, e - a, 0, band.color);
    }
  };
  strip(-OUTER_GROUND, -halfW, -OUTER_GROUND, OUTER_GROUND);
  strip(halfW, OUTER_GROUND, -OUTER_GROUND, OUTER_GROUND);
  strip(-halfW, halfW, -OUTER_GROUND, -halfD);
  strip(-halfW, halfW, halfD, OUTER_GROUND);
  // The bank walls down to the water continue on the side strips (as in village-geometry.ts).
  const style = scene.waterStyle ?? 'river';
  if (style === 'none') return;
  const wall = new Color(scene.colors.bank).multiplyScalar(0.8);
  const id = new Matrix4();
  const walls: [number, number][] = [[scene.river.south, 1]];
  if (style === 'river') walls.push([scene.river.north, -1]);
  for (const [z, side] of walls) {
    for (const [x0, x1] of [
      [-OUTER_GROUND, -halfW],
      [halfW, OUTER_GROUND],
    ]) {
      b.quad(id, v(x0, 0, z), v(x1, 0, z), v(x1, -0.6, z), v(x0, -0.6, z), v((x0 + x1) / 2, -0.3, z + side), wall);
    }
  }
}

/** Extended ground + distant hills: one geometry with vertex colours. */
export function buildSurroundingsGeometry(scene: SceneDefinition): BufferGeometry {
  const b = new Builder();
  addOuterGround(b, scene);
  for (const hill of horizonHills(scene)) addMountain(b, hill);
  return b.build();
}

/** Sky dome of `radius` (centred on the camera every frame by the scene). */
export function buildSkyGeometry(scene: SceneDefinition, radius: number): BufferGeometry {
  const g = new SphereGeometry(radius, 32, 16);
  const { horizon, zenith } = skyColors(scene);
  const h = new Color(horizon);
  const z = new Color(zenith);
  const glow = new Color('#F4AE52');
  const sunAzimuth = Math.atan2(SUN_POSITION[0], SUN_POSITION[2]);
  const pos = g.getAttribute('position');
  const colors: number[] = [];
  const c = new Color();
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const zz = pos.getZ(i);
    const elevation = Math.asin(Math.max(-1, Math.min(1, y / radius)));
    // Fog colour up to the horizon, then towards the zenith (most of the change in the lower third of the sky).
    const t = elevation <= 0 ? 0 : Math.pow(Math.min(1, elevation / (Math.PI / 2)), 0.55);
    c.copy(h).lerp(z, t);
    // A faint warm glow low in the sky towards the sun.
    const towards = Math.max(0, Math.cos(Math.atan2(x, zz) - sunAzimuth));
    const low = elevation <= 0 ? 0 : Math.max(0, 1 - elevation / 0.6);
    c.lerp(glow, 0.14 * towards ** 3 * low);
    colors.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return g;
}
