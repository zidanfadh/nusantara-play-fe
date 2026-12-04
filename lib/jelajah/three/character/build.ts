/**
 * One character instance (Phase 37): the skeleton, ONE skinned mesh (group 0 = body: vertex colours × the pattern
 * atlas; group 1 = head: the face texture), the face's blink frames, the skin tone. Built in a few milliseconds, so a
 * province's costume is built when its village (or the page's preview) needs it.
 */
import { MeshLambertMaterial, SkinnedMesh, type BufferGeometry, type Material } from 'three';
import type { VillageLights } from '@/lib/jelajah/engine/village-light';
import { skinHex, type Gender, type SkinToneId } from '@/lib/character/types';
import { createAtlasTexture } from './atlas';
import { addBody } from './body';
import { CharacterBuilder } from './builder';
import { costumeFor } from './costumes';
import { createFaceTexture, type FaceTexture } from './face';
import { createRig, type Rig } from './rig';

export interface CharacterSpec {
  /** Province slug (the costume), or null for the base look. */
  province: string | null;
  gender: Gender;
  skinTone: SkinToneId;
  lite: boolean;
  lights: VillageLights;
}

export interface Character {
  mesh: SkinnedMesh;
  rig: Rig;
  face: FaceTexture;
  triangles: number;
  /** Changes the skin tone (vertex colours + the face canvas; no rebuild). */
  setSkinTone(tone: SkinToneId): void;
  dispose(): void;
}

/** Builds only the geometry (tests and the triangle budget run this without a DOM). */
export function buildCharacterGeometry(spec: Omit<CharacterSpec, 'skinTone'> & { skinTone?: SkinToneId }): {
  geometry: BufferGeometry;
  triangles: number;
  skinRanges: [number, number][];
} {
  const b = new CharacterBuilder(spec.lights, skinHex(spec.skinTone ?? 3), spec.lite);
  const look = costumeFor(spec.province)[spec.gender];
  addBody(b, { ...look.body, gender: spec.gender });
  look.add?.(b);
  const { geometry, triangles } = b.build();
  return { geometry, triangles, skinRanges: b.skinRanges };
}

export function buildCharacter(spec: CharacterSpec): Character {
  const { geometry, triangles, skinRanges } = buildCharacterGeometry(spec);
  const rig = createRig();
  const atlas = createAtlasTexture(spec.lights);
  const face = createFaceTexture(skinHex(spec.skinTone), spec.gender, spec.lights);
  const materials: Material[] = [new MeshLambertMaterial({ vertexColors: true, map: atlas }), new MeshLambertMaterial({ map: face.texture })];
  const mesh = new SkinnedMesh(geometry, materials);
  mesh.name = 'character';
  mesh.add(rig.root);
  mesh.bind(rig.skeleton);
  // The bones move the vertices: the bind-pose bounds do not follow the animation.
  mesh.frustumCulled = false;
  return {
    mesh,
    rig,
    face,
    triangles,
    setSkinTone(tone) {
      CharacterBuilder.recolourSkin(geometry, skinRanges, skinHex(tone), spec.lights);
      face.redraw(skinHex(tone));
    },
    dispose() {
      geometry.dispose();
      atlas.dispose();
      face.texture.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
