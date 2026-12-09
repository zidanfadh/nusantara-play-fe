/**
 * Phase 44: finds surfaces that would z-fight. Two triangles z-fight when they face the same way, lie in (nearly) the
 * same plane and overlap: the depth test then picks one or the other per pixel depending on the GPU's interpolation,
 * which shows as stripes or speckles (the Phase 44 bug: the Joglo's dark plinth band and its cream body both had their
 * top face exactly at the floor height). Opposite-facing coplanar triangles never fight (back faces are culled).
 *
 * Triangles of the same surface (same colour and material) are skipped: they look the same whichever wins.
 */
import { BufferGeometry, Vector3 } from 'three';

export interface ScanMesh {
  /** Name of the mesh (village, surroundings, water, sign …). */
  name: string;
  geometry: BufferGeometry;
  /** Material key: triangles of different meshes with the same key and colour are the same surface. */
  material: string;
}

export interface Overlap {
  /** "mesh: part" of the lower and the upper surface (along the shared normal). */
  lower: string;
  upper: string;
  lowerColor: string;
  upperColor: string;
  /** Distance between the two planes (metres; 0 = exactly coplanar). */
  gap: number;
  /** Shared normal (rounded). */
  normal: [number, number, number];
  /** Overlapping area (m²), summed over the triangle pairs of this pair of parts. */
  area: number;
  /** A point inside the overlap (world space), for finding it in a screenshot. */
  at: [number, number, number];
}

interface Tri {
  a: Vector3;
  b: Vector3;
  c: Vector3;
  n: Vector3;
  d: number;
  label: string;
  surface: string;
  color: string;
  min: Vector3;
  max: Vector3;
}

const hex = (r: number, g: number, b: number) =>
  '#' + [r, g, b].map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, '0')).join('');

function partName(parts: { name: string; from: number }[] | undefined, tri: number): string {
  if (!parts?.length) return '';
  let lo = 0;
  let hi = parts.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (parts[mid].from <= tri) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found < 0 ? '' : parts[found].name;
}

function triangles(m: ScanMesh): Tri[] {
  const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
  const pos = g.getAttribute('position');
  const col = g.getAttribute('color');
  const parts = m.geometry.userData.parts as { name: string; from: number }[] | undefined;
  const out: Tri[] = [];
  for (let t = 0; t < pos.count / 3; t += 1) {
    const a = new Vector3().fromBufferAttribute(pos, 3 * t);
    const b = new Vector3().fromBufferAttribute(pos, 3 * t + 1);
    const c = new Vector3().fromBufferAttribute(pos, 3 * t + 2);
    const n = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a));
    const len = n.length();
    if (len < 1e-8) continue;
    n.divideScalar(len);
    const color = col ? hex(col.getX(3 * t), col.getY(3 * t), col.getZ(3 * t)) : '-';
    const part = partName(parts, t);
    out.push({
      a,
      b,
      c,
      n,
      d: n.dot(a),
      label: part ? `${m.name}: ${part}` : m.name,
      surface: `${m.material}|${color}`,
      color,
      min: new Vector3().copy(a).min(b).min(c),
      max: new Vector3().copy(a).max(b).max(c),
    });
  }
  return out;
}

/** Area of the intersection of two triangles lying in (nearly) the same plane with normal n (2D clipping). */
function overlapArea(p: Tri, q: Tri, n: Vector3, centroid: Vector3): number {
  const u = Math.abs(n.x) < 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
  u.sub(n.clone().multiplyScalar(u.dot(n))).normalize();
  const w = new Vector3().crossVectors(n, u);
  const to2 = (v: Vector3): [number, number] => [v.dot(u), v.dot(w)];
  const ccw = (poly: [number, number][]) => {
    const [a, b, c] = poly;
    const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    return cross < 0 ? [a, c, b] : poly;
  };
  let subject: [number, number][] = ccw([to2(p.a), to2(p.b), to2(p.c)]);
  const clip = ccw([to2(q.a), to2(q.b), to2(q.c)]);
  for (let i = 0; i < 3 && subject.length; i += 1) {
    const e0 = clip[i];
    const e1 = clip[(i + 1) % 3];
    const side = (pt: [number, number]) => (e1[0] - e0[0]) * (pt[1] - e0[1]) - (e1[1] - e0[1]) * (pt[0] - e0[0]);
    const input = subject;
    subject = [];
    for (let k = 0; k < input.length; k += 1) {
      const cur = input[k];
      const prev = input[(k + input.length - 1) % input.length];
      const sc = side(cur);
      const sp = side(prev);
      if (sc >= 0) {
        if (sp < 0) subject.push(lerp2(prev, cur, sp / (sp - sc)));
        subject.push(cur);
      } else if (sp >= 0) subject.push(lerp2(prev, cur, sp / (sp - sc)));
    }
  }
  if (subject.length < 3) return 0;
  let area = 0;
  let cx = 0;
  let cy = 0;
  for (let k = 0; k < subject.length; k += 1) {
    const [x0, y0] = subject[k];
    const [x1, y1] = subject[(k + 1) % subject.length];
    area += x0 * y1 - x1 * y0;
    cx += x0;
    cy += y0;
  }
  cx /= subject.length;
  cy /= subject.length;
  const d = p.d;
  centroid.copy(n).multiplyScalar(d).addScaledVector(u, cx).addScaledVector(w, cy);
  return Math.abs(area) / 2;
}

const lerp2 = (a: [number, number], b: [number, number], t: number): [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/**
 * Every pair of parts whose same-facing surfaces (normals within ~0.8°) of different colour or material lie closer than
 * `maxGap` metres along the normal and overlap by more than `minArea` m² in total. Sorted by gap, then area.
 */
export function coplanarOverlaps(meshes: ScanMesh[], o: { maxGap: number; minArea?: number }): Overlap[] {
  const minArea = o.minArea ?? 1e-4;
  const tris = meshes.flatMap(triangles);
  // Cluster by facing (greedy; parallel surfaces share the normal up to float noise).
  const clusters: { n: Vector3; tris: Tri[] }[] = [];
  for (const t of tris) {
    let cl = clusters.find((c) => c.n.dot(t.n) > 0.9999);
    if (!cl) clusters.push((cl = { n: t.n.clone(), tris: [] }));
    cl.tris.push(t);
  }
  const found = new Map<string, Overlap>();
  const at = new Vector3();
  for (const cl of clusters) {
    const list = cl.tris.sort((p, q) => p.d - q.d);
    for (let i = 0; i < list.length; i += 1) {
      const p = list[i];
      for (let j = i + 1; j < list.length && list[j].d - p.d < o.maxGap; j += 1) {
        const q = list[j];
        if (p.surface === q.surface) continue;
        const pad = o.maxGap + 1e-6;
        if (p.max.x + pad < q.min.x || q.max.x + pad < p.min.x) continue;
        if (p.max.y + pad < q.min.y || q.max.y + pad < p.min.y) continue;
        if (p.max.z + pad < q.min.z || q.max.z + pad < p.min.z) continue;
        const area = overlapArea(p, q, cl.n, at);
        if (area < 1e-7) continue;
        const gap = Math.round((q.d - p.d) * 1e4) / 1e4;
        const key = `${p.label}|${q.label}|${p.color}|${q.color}|${gap}|${cl.n.toArray().map((x) => x.toFixed(2))}`;
        const prev = found.get(key);
        if (prev) prev.area += area;
        else
          found.set(key, {
            lower: p.label,
            upper: q.label,
            lowerColor: p.color,
            upperColor: q.color,
            gap,
            normal: cl.n.toArray().map((x) => Math.round(x * 100) / 100 + 0) as [number, number, number],
            area,
            at: at.toArray().map((x) => Math.round(x * 100) / 100) as [number, number, number],
          });
      }
    }
  }
  return [...found.values()].filter((f) => f.area >= minArea).sort((a, b) => a.gap - b.gap || b.area - a.area);
}
