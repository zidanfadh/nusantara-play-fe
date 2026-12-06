/**
 * The text of a game spot's sign (Phase 40, lib/jelajah/engine/spot-sign.ts): ONE mesh per sign, a quad in front of the
 * board and the same quad behind it turned half a turn about the board's up axis (readable, never mirrored, from the
 * back), in one geometry with one material (one draw call). The board is in the merged village mesh.
 *
 * Only imported by components/jelajah/three/* (three.js isolation).
 */
import { BufferGeometry, Float32BufferAttribute, Matrix4, Mesh, Vector3, type Material } from 'three';
import { spotSignFrame, type SpotSignFrame } from '@/lib/jelajah/engine/spot-sign';
import type { PavilionDef } from '@/lib/jelajah/scenes/types';
import { placement } from './mesh-builder';

/** The sign's geometry (world space): 8 vertices, 4 triangles; uv 0…1 on each side. */
export function spotSignGeometry(p: PavilionDef, f: SpotSignFrame): BufferGeometry {
  const board = placement(p.x, p.z, p.rotation).multiply(new Matrix4().makeTranslation(f.lx, f.ly, f.lz)).multiply(new Matrix4().makeRotationX(f.tilt));
  const front = board.clone().multiply(new Matrix4().makeTranslation(0, 0, f.front));
  const back = board.clone().multiply(new Matrix4().makeTranslation(0, 0, -f.back)).multiply(new Matrix4().makeRotationY(Math.PI));
  const hw = f.width / 2;
  const hh = f.height / 2;
  const corners: [number, number, number, number][] = [
    [-hw, -hh, 0, 0],
    [hw, -hh, 1, 0],
    [hw, hh, 1, 1],
    [-hw, hh, 0, 1],
  ];
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  for (const m of [front, back]) {
    const n = new Vector3(0, 0, 1).transformDirection(m);
    for (const [x, y, u, w] of corners) {
      const v = new Vector3(x, y, 0).applyMatrix4(m);
      pos.push(v.x, v.y, v.z);
      nor.push(n.x, n.y, n.z);
      uv.push(u, w);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  return g;
}

/** The sign mesh of a spot, or null for spots without one. */
export function buildSpotSign(p: PavilionDef, material: Material): Mesh | null {
  const f = spotSignFrame(p);
  if (!f) return null;
  const mesh = new Mesh(spotSignGeometry(p, f), material);
  mesh.name = `spot-sign-${p.style}`;
  return mesh;
}
