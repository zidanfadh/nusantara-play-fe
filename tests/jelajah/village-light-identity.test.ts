/**
 * Phase 37 (neutral village lights): the house and gate colours are converted for the new lights (`albedo()` with the
 * display model of lib/jelajah/engine/display-color.ts), so the merged village mesh's COLOURS changed in the provinces
 * with rumah adat (and gates). Its SHAPE must not: positions, normals and the index of every province's village mesh,
 * full and lite, are exactly those recorded on `main` (bfcc9c7) before the change.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import { SCENES as CURRENT_SCENES } from '@/lib/jelajah/scenes';
import { withoutGameSpots } from './fingerprint-helpers';

/** Phase 39: the meshes before the Warung Dapur Rasa (appended last) are unchanged. */
const SCENES = CURRENT_SCENES.map(withoutGameSpots);
import { buildVillageGeometry } from '@/lib/jelajah/three/village-geometry';

const MAIN_SHAPES: Record<string, { full: string; lite: string }> = {
  'sumatera-selatan': { full: '743e1e81253f6965', lite: '60992a3f6d6315fa' },
  'kepulauan-riau': { full: '2b6167d3df56b583', lite: '0f97ecdf17725189' },
  aceh: { full: '21063913113c46c6', lite: 'b7169aa9acf33804' },
  'jawa-tengah': { full: 'b82c3901a779954c', lite: '7d52a2628ef610b3' },
  'sulawesi-selatan': { full: '6232b4292c119840', lite: '6232b4292c119840' },
};

/**
 * Phase 44: the shapes changed where two surfaces lay in one plane (z-fighting; tests/jelajah/coplanar-surfaces.test.ts):
 * house trims, stairs and gates of every village, the Joglo plinth band (a frame now) and Kepulauan Riau's arena logs.
 * The per-part list is in tests/jelajah/province-identity.test.ts PHASE_44 and sumatera-selatan-identity.test.ts.
 */
const PHASE_44_SHAPES: Record<string, { full: string; lite: string }> = {
  'sumatera-selatan': { full: '0ffc5ee6b644d471', lite: 'be6d2c202cca8375' },
  'kepulauan-riau': { full: '70c5ee89fc486571', lite: '987c4e0b45b454cb' },
  aceh: { full: '7527d53ad6d5bf8c', lite: '01e92f0c91692935' },
  'jawa-tengah': { full: '9ce0332b07d8951a', lite: 'c640b9adafd525d6' },
  'sulawesi-selatan': { full: 'c1f08b0f65575f35', lite: 'c1f08b0f65575f35' },
};

function shapeHash(g: BufferGeometry): string {
  const h = createHash('sha256');
  for (const n of ['position', 'normal']) h.update(Buffer.from((g.getAttribute(n).array as Float32Array).buffer));
  if (g.index) h.update(Buffer.from((g.index.array as Uint32Array).buffer));
  return h.digest('hex').slice(0, 16);
}

describe('Phase 37: the village meshes keep their shape (only colours changed)', () => {
  for (const s of SCENES) {
    it(`${s.slug}: positions, normals and index equal main, full and lite`, () => {
      const shapes = PHASE_44_SHAPES[s.slug] ?? MAIN_SHAPES[s.slug];
      expect(shapeHash(buildVillageGeometry(s, { lite: false }))).toBe(shapes.full);
      expect(shapeHash(buildVillageGeometry(s, { lite: true }))).toBe(shapes.lite);
    });
  }
});
