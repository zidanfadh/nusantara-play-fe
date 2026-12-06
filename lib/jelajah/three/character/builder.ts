/**
 * Assembles the character (Phase 37): every part is a three.js primitive placed in model space, painted (a colour, the
 * skin, or a tile of the pattern atlas) and bound to one bone or blended between bones; `build()` merges them into ONE
 * skinned geometry with two groups: 0 = the body (vertex colours × the pattern atlas), 1 = the head (the face texture).
 * Only imported by lib/jelajah/three/* and components/jelajah/three/* (three.js isolation).
 */
import {
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  LatheGeometry,
  LinearSRGBColorSpace,
  Matrix4,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import { albedoLinear } from '@/lib/jelajah/engine/display-color';
import type { VillageLights } from '@/lib/jelajah/engine/village-light';
import { BONE_NAMES, type BoneName } from './rig';
import { tileRect, type TileId } from './atlas';

/** How a part is painted. */
export type Paint = { hex: string } | { tile: TileId; hex?: string } | 'skin';

/** One bone, or a function giving up to 4 (bone, weight) pairs for a model-space vertex. */
export type Bind = BoneName | ((p: Vector3) => [BoneName, number][]);

interface Part {
  geometry: BufferGeometry;
  paint: Paint;
  bind: Bind;
  group: 0 | 1;
}

const UP = new Vector3(0, 1, 0);

export class CharacterBuilder {
  readonly parts: Part[] = [];
  constructor(
    readonly lights: VillageLights,
    readonly skinHex: string,
    readonly lite: boolean,
  ) {}

  /** Adds a primitive (already in model space after `matrix`). */
  add(geometry: BufferGeometry, matrix: Matrix4 | null, paint: Paint, bind: Bind, group: 0 | 1 = 0): void {
    if (matrix) geometry.applyMatrix4(matrix);
    this.parts.push({ geometry, paint, bind, group });
  }

  /** Number of segments for round things: full or lite. */
  seg(full: number, lite: number): number {
    return this.lite ? lite : full;
  }

  sphere(at: readonly [number, number, number], radius: readonly [number, number, number], paint: Paint, bind: Bind, o: { w?: number; h?: number; phi?: [number, number]; theta?: [number, number]; euler?: readonly [number, number, number]; group?: 0 | 1 } = {}): void {
    const geo = new SphereGeometry(1, o.w ?? this.seg(12, 8), o.h ?? this.seg(8, 6), o.phi?.[0] ?? 0, o.phi?.[1] ?? Math.PI * 2, o.theta?.[0] ?? 0, o.theta?.[1] ?? Math.PI);
    const m = new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...(o.euler ?? [0, 0, 0]))), new Vector3(...radius));
    this.add(geo, m, paint, bind, o.group ?? 0);
  }

  /** A capsule (rounded limb) from `a` to `b`. */
  capsule(a: Vector3, b: Vector3, radius: number, paint: Paint, bind: Bind, o: { radial?: number; scale?: readonly [number, number] } = {}): void {
    const len = a.distanceTo(b);
    const geo = new CapsuleGeometry(radius, Math.max(1e-3, len), this.seg(2, 1), o.radial ?? this.seg(8, 6));
    const dir = b.clone().sub(a).normalize();
    const q = new Quaternion().setFromUnitVectors(UP, dir);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const s = o.scale ?? [1, 1];
    this.add(geo, new Matrix4().compose(mid, q, new Vector3(s[0], 1, s[1])), paint, bind);
  }

  /** A tube (open cylinder or cone frustum) from `a` (radius ra) to `b` (radius rb). */
  tube(a: Vector3, b: Vector3, ra: number, rb: number, paint: Paint, bind: Bind, o: { radial?: number; open?: boolean; scale?: readonly [number, number] } = {}): void {
    const len = a.distanceTo(b);
    const geo = new CylinderGeometry(rb, ra, Math.max(1e-3, len), o.radial ?? this.seg(12, 7), 1, o.open ?? false);
    const q = new Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize());
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const s = o.scale ?? [1, 1];
    this.add(geo, new Matrix4().compose(mid, q, new Vector3(s[0], 1, s[1])), paint, bind);
  }

  /** A cone from `at` along `dir`; `scale` flattens it across, `spin` turns it about its own axis first. */
  cone(at: readonly [number, number, number], radius: number, height: number, paint: Paint, bind: Bind, o: { dir?: Vector3; radial?: number; scale?: readonly [number, number]; spin?: number } = {}): void {
    const geo = new ConeGeometry(radius, height, o.radial ?? this.seg(8, 5));
    geo.translate(0, height / 2, 0);
    if (o.spin) geo.rotateY(o.spin);
    const q = new Quaternion().setFromUnitVectors(UP, (o.dir ?? UP).clone().normalize());
    const s = o.scale ?? [1, 1];
    this.add(geo, new Matrix4().compose(new Vector3(...at), q, new Vector3(s[0], 1, s[1])), paint, bind);
  }

  /** A lathe: `profile` = [radius, y] points from bottom to top around the y axis, scaled in depth by `depth`. */
  lathe(profile: readonly (readonly [number, number])[], paint: Paint, bind: Bind, o: { radial?: number; depth?: number; at?: readonly [number, number, number]; scaleX?: number; phi?: [number, number] } = {}): void {
    const geo = new LatheGeometry(profile.map(([r, y]) => new Vector2(Math.max(1e-4, r), y)), o.radial ?? this.seg(16, 9), o.phi?.[0] ?? 0, o.phi?.[1] ?? Math.PI * 2);
    const m = new Matrix4().compose(new Vector3(...(o.at ?? [0, 0, 0])), new Quaternion(), new Vector3(o.scaleX ?? 1, 1, o.depth ?? 1));
    this.add(geo, m, paint, bind);
  }

  torus(at: readonly [number, number, number], radius: number, tube: number, paint: Paint, bind: Bind, o: { euler?: readonly [number, number, number]; scale?: readonly [number, number, number]; radial?: number; tubular?: number; arc?: number } = {}): void {
    const geo = new TorusGeometry(radius, tube, o.radial ?? this.seg(5, 3), o.tubular ?? this.seg(16, 10), o.arc ?? Math.PI * 2);
    const m = new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...(o.euler ?? [Math.PI / 2, 0, 0]))), new Vector3(...(o.scale ?? [1, 1, 1])));
    this.add(geo, m, paint, bind);
  }

  /** A flat box (cuboid) centred at `at`. */
  box(at: readonly [number, number, number], size: readonly [number, number, number], paint: Paint, bind: Bind, euler: readonly [number, number, number] = [0, 0, 0]): void {
    const geo = new CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1);
    geo.rotateY(Math.PI / 4);
    const m = new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...euler)), new Vector3(...size));
    this.add(geo, m, paint, bind);
  }

  /** The colour (linear) a paint gives its vertices; atlas tiles are white × an optional tint. */
  private vertexColor(p: Paint): Color {
    const hex = p === 'skin' ? this.skinHex : 'hex' in p && p.hex ? p.hex : null;
    if (!hex) return new Color(1, 1, 1);
    const [r, g, b] = albedoLinear(hex, this.lights);
    return new Color().setRGB(r, g, b, LinearSRGBColorSpace);
  }

  /** Vertex ranges painted with the skin (the page recolours them when the tone changes). */
  skinRanges: [number, number][] = [];

  build(): { geometry: BufferGeometry; triangles: number } {
    const colorCache = new Map<string, Color>();
    const parts = [...this.parts].sort((a, b) => a.group - b.group);
    let vertexCount = 0;
    let indexCount = 0;
    for (const p of parts) {
      vertexCount += p.geometry.getAttribute('position').count;
      indexCount += p.geometry.index ? p.geometry.index.count : p.geometry.getAttribute('position').count;
    }
    const pos = new Float32Array(vertexCount * 3);
    const nor = new Float32Array(vertexCount * 3);
    const uv = new Float32Array(vertexCount * 2);
    const col = new Float32Array(vertexCount * 3);
    const si = new Uint16Array(vertexCount * 4);
    const sw = new Float32Array(vertexCount * 4);
    const index = new Uint32Array(indexCount);
    const boneIndex = new Map(BONE_NAMES.map((n, i) => [n, i]));
    const v = new Vector3();
    let vo = 0;
    let io = 0;
    const groupStarts: number[] = [0, indexCount];
    this.skinRanges = [];
    for (const p of parts) {
      if (p.group === 1 && groupStarts[1] === indexCount) groupStarts[1] = io;
      const g = p.geometry;
      const gp = g.getAttribute('position');
      const gn = g.getAttribute('normal');
      const gu = g.getAttribute('uv');
      const key = JSON.stringify(p.paint);
      let c = colorCache.get(key);
      if (!c) {
        c = this.vertexColor(p.paint);
        colorCache.set(key, c);
      }
      const rect = typeof p.paint === 'object' && 'tile' in p.paint ? tileRect(p.paint.tile) : tileRect('plain');
      if (p.paint === 'skin') this.skinRanges.push([vo, vo + gp.count]);
      for (let i = 0; i < gp.count; i += 1) {
        const k = vo + i;
        v.fromBufferAttribute(gp, i);
        pos.set([v.x, v.y, v.z], k * 3);
        if (gn) nor.set([gn.getX(i), gn.getY(i), gn.getZ(i)], k * 3);
        const u0 = gu ? gu.getX(i) : 0.5;
        const v0 = gu ? gu.getY(i) : 0.5;
        if (p.group === 1) uv.set([u0, v0], k * 2);
        else uv.set([rect.u0 + u0 * (rect.u1 - rect.u0), rect.v0 + v0 * (rect.v1 - rect.v0)], k * 2);
        col.set([c.r, c.g, c.b], k * 3);
        const binds = typeof p.bind === 'string' ? ([[p.bind, 1]] as [BoneName, number][]) : p.bind(v);
        const total = binds.reduce((s, [, w]) => s + w, 0) || 1;
        for (let j = 0; j < 4; j += 1) {
          const bnd = binds[j];
          si[k * 4 + j] = bnd ? (boneIndex.get(bnd[0]) ?? 0) : 0;
          sw[k * 4 + j] = bnd ? bnd[1] / total : 0;
        }
      }
      if (g.index) {
        for (let i = 0; i < g.index.count; i += 1) index[io + i] = vo + g.index.getX(i);
        io += g.index.count;
      } else {
        for (let i = 0; i < gp.count; i += 1) index[io + i] = vo + i;
        io += gp.count;
      }
      vo += gp.count;
      g.dispose();
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(pos, 3));
    geometry.setAttribute('normal', new BufferAttribute(nor, 3));
    geometry.setAttribute('uv', new BufferAttribute(uv, 2));
    geometry.setAttribute('color', new BufferAttribute(col, 3));
    geometry.setAttribute('skinIndex', new BufferAttribute(si, 4));
    geometry.setAttribute('skinWeight', new BufferAttribute(sw, 4));
    geometry.setIndex(new BufferAttribute(index, 1));
    geometry.addGroup(0, groupStarts[1], 0);
    geometry.addGroup(groupStarts[1], indexCount - groupStarts[1], 1);
    geometry.computeBoundingSphere();
    return { geometry, triangles: indexCount / 3 };
  }

  /** Recolours the skin vertices of a built geometry (a new tone without rebuilding). */
  static recolourSkin(geometry: BufferGeometry, ranges: readonly [number, number][], hex: string, lights: VillageLights): void {
    const [r, g, b] = albedoLinear(hex, lights);
    const c = new Color().setRGB(r, g, b, LinearSRGBColorSpace);
    const attr = geometry.getAttribute('color') as BufferAttribute;
    for (const [a, z] of ranges) for (let i = a; i < z; i += 1) attr.setXYZ(i, c.r, c.g, c.b);
    attr.needsUpdate = true;
  }
}
