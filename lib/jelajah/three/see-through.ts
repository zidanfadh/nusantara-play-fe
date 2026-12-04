/**
 * See-through around the player, the three.js side (Phase 36): the rule and its numbers are in
 * lib/jelajah/engine/see-through.ts (`seeThroughFade`, `SEE_THROUGH`); this file writes the same formula as GLSL into
 * a material through onBeforeCompile and owns the ONE shared uniform set the scene updates once per frame.
 *
 * Applied to the shared village material (the merged village mesh: ground, houses, stands, pavilions, gate; the
 * surroundings; every instanced decor and boundary model, trees included) and the "Game segera hadir" text. One
 * program for all of them (the same `customProgramCacheKey`), no extra draw call, the opaque pass unchanged: a faded
 * fragment is discarded against a 4x4 Bayer threshold (dithered, soft edge).
 *
 * The see-through code is compiled in only while it is needed (`setActive`, the define NL_SEE_THROUGH): a shader with
 * `discard` loses the GPU's early depth test, which cost 9 to 20 % frame time even when nothing faded (Phase 36 A/B).
 * The page switches it on while something stands between the camera and the player (camera-volumes.ts
 * `segmentBlocked`) and ramps the strength in and out; both programs are compiled while the village loads.
 */
import { Matrix4, Vector3, Vector4, type Material, type PerspectiveCamera, type WebGLProgramParametersWithUniforms } from 'three';
import { SEE_THROUGH } from '@/lib/jelajah/engine/see-through';

export interface SeeThroughUniforms {
  /** xyz = the player's chest in view space. */
  nlSeePlayer: { value: Vector3 };
  /** The second row of the camera's world matrix (view space → world y). */
  nlSeeWorldY: { value: Vector4 };
  /** x = strength (0 off, 1 on), y = full view (0 ellipse, 1 whole view), z = the player's feet height (world y). */
  nlSeeParams: { value: Vector3 };
}

export interface SeeThrough {
  uniforms: SeeThroughUniforms;
  /** Makes `material` see-through around the player (idempotent). */
  apply(material: Material): void;
  /** Once per frame, after the camera pose is final: the player's chest (world) and the camera. */
  update(camera: PerspectiveCamera, chest: Vector3, feetY: number, full: number, strength?: number): void;
  /** Compiles the see-through in (true) or out (false) of every applied material; a no-op when unchanged. */
  setActive(on: boolean): void;
  readonly active: boolean;
}

const f = (v: number) => (Number.isInteger(v) ? `${v}.0` : `${v}`);

/** The GLSL of `seeThroughFade` (same constants), plus the Bayer threshold. */
export const SEE_THROUGH_GLSL = /* glsl */ `
#ifdef NL_SEE_THROUGH
uniform vec3 nlSeePlayer;
uniform vec4 nlSeeWorldY;
uniform vec3 nlSeeParams;
varying vec3 nlSeeView;
float nlBayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float nlBayer4(vec2 a) { return nlBayer2(0.5 * a) * 0.25 + nlBayer2(a); }
float nlSeeFade(vec3 p) {
  float df = -p.z;
  float dp = -nlSeePlayer.z;
  if (nlSeeParams.x <= 0.0 || df <= 0.0) return 0.0;
  float front = 1.0 - smoothstep(dp - ${f(SEE_THROUGH.front.full)}, dp - ${f(SEE_THROUGH.front.from)}, df);
  vec3 q = p * (dp / df);
  vec2 dq = vec2(q.x - nlSeePlayer.x, (q.y - nlSeePlayer.y) / ${f(SEE_THROUGH.tall)});
  float circle = max(1.0 - smoothstep(${f(SEE_THROUGH.radius * SEE_THROUGH.inner)}, ${f(SEE_THROUGH.radius)}, length(dq)), nlSeeParams.y);
  float y = dot(nlSeeWorldY, vec4(q, 1.0));
  float own = dot(nlSeeWorldY, vec4(p, 1.0));
  float above = max(
    smoothstep(${f(SEE_THROUGH.ground.from)}, ${f(SEE_THROUGH.ground.full)}, y - nlSeeParams.z),
    nlSeeParams.y * smoothstep(${f(SEE_THROUGH.insideFloor.from)}, ${f(SEE_THROUGH.insideFloor.full)}, own - nlSeeParams.z)
  );
  float nearCam = 1.0 - smoothstep(${f(SEE_THROUGH.nearCamera.full)}, ${f(SEE_THROUGH.nearCamera.none)}, df);
  float most = 1.0 - ${f(SEE_THROUGH.keep)} * (1.0 - min(1.0, nlSeeParams.y));
  return max(front * circle * above * most, nearCam) * min(1.0, nlSeeParams.x);
}
#endif
`;

/**
 * The fragment test: discarded when the fade is above the dither threshold (fade 1 = always, 0 = never). Phase 37: the
 * fade peaks at 1 − `SEE_THROUGH.keep` outside a building, so about a quarter of a wall's pixels stay (dithered).
 */
export const SEE_THROUGH_DISCARD = /* glsl */ `
  #ifdef NL_SEE_THROUGH
  {
    float nlFade = nlSeeFade(nlSeeView);
    if (nlFade > 0.0 && nlFade > nlBayer4(gl_FragCoord.xy) + 0.03) discard;
  }
  #endif
`;

/** Injects the see-through into a built-in material's shader (lambert, basic: both have these chunks). */
export function injectSeeThrough(shader: { vertexShader: string; fragmentShader: string }): void {
  shader.vertexShader = `#ifdef NL_SEE_THROUGH\nvarying vec3 nlSeeView;\n#endif\n${shader.vertexShader}`.replace(
    '#include <project_vertex>',
    '#include <project_vertex>\n  #ifdef NL_SEE_THROUGH\n  nlSeeView = mvPosition.xyz;\n  #endif',
  );
  shader.fragmentShader = `${SEE_THROUGH_GLSL}\n${shader.fragmentShader}`.replace(
    '#include <clipping_planes_fragment>',
    `#include <clipping_planes_fragment>\n${SEE_THROUGH_DISCARD}`,
  );
}

export function createSeeThrough(): SeeThrough {
  const uniforms: SeeThroughUniforms = {
    nlSeePlayer: { value: new Vector3(0, 0, -10) },
    nlSeeWorldY: { value: new Vector4(0, 1, 0, 0) },
    nlSeeParams: { value: new Vector3(0, 0, 0) },
  };
  const applied = new Set<Material>();
  const view = new Matrix4();
  let active = false;
  const setDefine = (m: Material, on: boolean) => {
    const defines: Record<string, unknown> = { ...(m.defines ?? {}) };
    if (on) defines.NL_SEE_THROUGH = '';
    else delete defines.NL_SEE_THROUGH;
    m.defines = defines;
    m.needsUpdate = true;
  };
  return {
    uniforms,
    get active() {
      return active;
    },
    setActive(on) {
      if (on === active) return;
      active = on;
      for (const m of applied) setDefine(m, on);
    },
    apply(material) {
      if (applied.has(material)) return;
      applied.add(material);
      if (active) setDefine(material, true);
      const previous = material.onBeforeCompile;
      material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms, renderer) => {
        previous?.call(material, shader, renderer);
        Object.assign(shader.uniforms, uniforms);
        injectSeeThrough(shader);
      };
      const key = material.customProgramCacheKey.bind(material);
      material.customProgramCacheKey = () => `${key()}|nl-see-through-v2`;
      material.needsUpdate = true;
    },
    update(camera, chest, feetY, full, strength = 1) {
      camera.updateMatrixWorld();
      view.copy(camera.matrixWorld).invert();
      uniforms.nlSeePlayer.value.copy(chest).applyMatrix4(view);
      const e = camera.matrixWorld.elements;
      uniforms.nlSeeWorldY.value.set(e[1], e[5], e[9], e[13]);
      uniforms.nlSeeParams.value.set(strength, full, feetY);
    },
  };
}
