/**
 * The text of the "Game segera hadir" board (Phase 22; two-sided since Phase 34): one canvas-textured plane in front of
 * the board and, for the orbit camera, the same text on the back, turned half a turn so it reads correctly (never
 * mirrored) from behind. Both planes share the geometry and the material (the board itself is in the merged village
 * mesh: 0.08 m thick, its front face 0.01 m behind the front plane's frame).
 *
 * Only imported by components/jelajah/three/* (three.js isolation).
 */
import { Group, Mesh, PlaneGeometry, type Material } from 'three';
import { GAME_SOON_BOARD } from '@/lib/jelajah/engine/game-soon';
import type { GameSoonDef } from '@/lib/jelajah/scenes/types';

/** Offsets of the planes from the board frame along its facing (metres). */
export const GAME_SOON_FACE_OFFSET = { front: 0.002, back: 0.092 } as const;

export function buildGameSoonText(g: GameSoonDef, material: Material): Group {
  const { width, height, centerY, tilt } = GAME_SOON_BOARD;
  const geometry = new PlaneGeometry(width, height);
  // Same frame as the board in the merged mesh: post position, turned by `rotation`, leaned back by `tilt`.
  const front = new Mesh(geometry, material);
  front.position.set(g.x, centerY, g.z);
  front.rotation.set(tilt, g.rotation, 0, 'YXZ');
  front.translateZ(GAME_SOON_FACE_OFFSET.front);
  front.name = 'game-soon-front';
  // The back: half a turn around the vertical axis and the lean mirrored = the same plane facing the other way with
  // the same "up"; just behind the board's back face.
  const back = new Mesh(geometry, material);
  back.position.set(g.x, centerY, g.z);
  back.rotation.set(-tilt, g.rotation + Math.PI, 0, 'YXZ');
  back.translateZ(GAME_SOON_FACE_OFFSET.back);
  back.name = 'game-soon-back';
  const group = new Group();
  group.add(front, back);
  return group;
}
