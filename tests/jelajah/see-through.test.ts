/**
 * Phase 36: see-through around the player instead of camera collision (lib/jelajah/engine/see-through.ts and
 * lib/jelajah/three/see-through.ts). What stands between the camera and the player fades in a soft circle around the
 * player; the ground in front of the player, things behind the player and things away from the player never fade;
 * a camera inside a building sees the whole view cleared; the GLSL uses the same numbers as the tested formula.
 * Phase 37: outside a building a wall or roof keeps about 25 % (dithered) instead of fully clearing.
 */
import { describe, expect, it } from 'vitest';
import { MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, ShaderLib, Vector3 } from 'three';
import { SEE_THROUGH, seeThroughFade } from '@/lib/jelajah/engine/see-through';
import { createSeeThrough, injectSeeThrough, SEE_THROUGH_GLSL } from '@/lib/jelajah/three/see-through';

/** A camera 9 m behind and 7 m above the player (about the default view), looking at the chest. */
function setup(camera = new Vector3(0, 8.1, 9)) {
  const cam = new PerspectiveCamera(50, 0.5, 0.5, 140);
  cam.position.copy(camera);
  cam.lookAt(0, 1.1, 0);
  cam.updateMatrixWorld();
  const toView = (w: Vector3) => w.clone().applyMatrix4(cam.matrixWorldInverse);
  const e = cam.matrixWorld.elements;
  const row = [e[1], e[5], e[9], e[13]] as const;
  const player = toView(new Vector3(0, 1.1, 0));
  /** The fade of a world point. */
  const fade = (x: number, y: number, z: number, full = 0, strength = 1) => seeThroughFade(toView(new Vector3(x, y, z)), player, row, 0, full, strength);
  /** A point on the line of sight from the camera to the chest, `t` of the way (0 = camera, 1 = chest). */
  const onSight = (t: number) => new Vector3().lerpVectors(cam.position, new Vector3(0, 1.1, 0), t);
  return { cam, fade, onSight };
}

describe('seeThroughFade', () => {
  it('a wall or roof on the line of sight between the camera and the player fades, keeping about 25 % (Phase 37)', () => {
    const { fade, onSight } = setup();
    expect(SEE_THROUGH.keep).toBe(0.25);
    for (const t of [0.4, 0.6, 0.8, 0.9]) {
      const p = onSight(t);
      expect(fade(p.x, p.y, p.z)).toBeCloseTo(1 - SEE_THROUGH.keep, 9);
      // Fully clear only with the camera inside a building's volume.
      expect(fade(p.x, p.y, p.z, 1)).toBe(1);
      // Between the two (the 0.18 s widening when the camera enters a building) it ramps smoothly.
      expect(fade(p.x, p.y, p.z, 0.5)).toBeCloseTo(1 - SEE_THROUGH.keep / 2, 9);
    }
  });

  it('the ground and floors in front of the player never fade (the line of sight goes into the ground there)', () => {
    const { fade } = setup();
    for (const z of [1, 2, 4, 6]) for (const x of [-1, 0, 1]) expect(fade(x, 0, z)).toBe(0);
    // A low floor 0.3 m above the ground right in front of the feet does not fade either.
    expect(fade(0, 0.3, 1.2)).toBeLessThan(0.05);
  });

  it('nothing behind the player fades, nor anything far from the player on screen', () => {
    const { fade } = setup();
    for (const z of [-0.6, -2, -6]) expect(fade(0, 1.5, z)).toBe(0);
    expect(fade(6, 2, 3)).toBe(0);
    expect(fade(-6, 3, 4)).toBe(0);
  });

  it('the circle has a soft edge: the fade falls smoothly from the centre to the rim', () => {
    const { fade, onSight } = setup();
    const c = onSight(0.7);
    let last = 1;
    const values: number[] = [];
    for (let dx = 0; dx <= 2.2; dx += 0.1) {
      const v = fade(c.x + dx, c.y, c.z);
      expect(v).toBeLessThanOrEqual(last + 1e-9);
      values.push(v);
      last = v;
    }
    expect(values[0]).toBeCloseTo(1 - SEE_THROUGH.keep, 9);
    expect(values[values.length - 1]).toBe(0);
    // Somewhere in between it is partly faded (dithered): a ramp, not a hard edge.
    expect(values.some((v) => v > 0.2 && v < 0.8)).toBe(true);
  });

  it('inside a building (full = 1) everything in front of the player and above the ground line fades; the ground still does not', () => {
    const { fade } = setup();
    expect(fade(6, 6, 5)).toBe(0);
    expect(fade(6, 6, 5, 1)).toBe(1);
    expect(fade(2, 0, 3, 1)).toBe(0);
    // A raised house floor in front of the player (its line of sight goes into the ground) fades only inside.
    expect(fade(0, 1.7, 3)).toBe(0);
    expect(fade(0, 1.7, 3, 1)).toBe(1);
  });

  it('anything right in front of the camera fades (no cut faces when the camera is next to a wall)', () => {
    const { cam, fade } = setup();
    const fwd = new Vector3();
    cam.getWorldDirection(fwd);
    const p = cam.position.clone().addScaledVector(fwd, 0.5).add(new Vector3(0.3, 0, 0));
    expect(fade(p.x, p.y, p.z)).toBe(1);
  });

  it('strength 0 switches it off', () => {
    const { fade, onSight } = setup();
    const p = onSight(0.6);
    expect(fade(p.x, p.y, p.z, 0, 0)).toBe(0);
  });

  it('works from a low camera too (looking almost along the ground)', () => {
    const { fade, onSight } = setup(new Vector3(0, 2.8, 8));
    const p = onSight(0.6);
    expect(fade(p.x, p.y, p.z)).toBeCloseTo(1 - SEE_THROUGH.keep, 9);
    expect(fade(0, 0, 3)).toBe(0);
  });
});

describe('GLSL', () => {
  it('uses the same numbers as the formula', () => {
    for (const v of [SEE_THROUGH.radius, SEE_THROUGH.radius * SEE_THROUGH.inner, SEE_THROUGH.tall, SEE_THROUGH.front.from, SEE_THROUGH.front.full, SEE_THROUGH.ground.from, SEE_THROUGH.ground.full, SEE_THROUGH.nearCamera.full, SEE_THROUGH.nearCamera.none, SEE_THROUGH.insideFloor.from, SEE_THROUGH.insideFloor.full, SEE_THROUGH.keep]) {
      const s = Number.isInteger(v) ? `${v}.0` : `${v}`;
      expect(SEE_THROUGH_GLSL).toContain(s);
    }
  });

  it.each([
    ['lambert', ShaderLib.lambert],
    ['basic', ShaderLib.basic],
  ])('is injected into the %s shader at its anchors', (_name, lib) => {
    const shader = { vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
    injectSeeThrough(shader);
    expect(shader.vertexShader).toContain('nlSeeView = mvPosition.xyz;');
    expect(shader.vertexShader.startsWith('#ifdef NL_SEE_THROUGH\nvarying vec3 nlSeeView;\n#endif\n')).toBe(true);
    expect(shader.fragmentShader).toContain('float nlSeeFade(vec3 p)');
    const clip = shader.fragmentShader.indexOf('#include <clipping_planes_fragment>');
    const test = shader.fragmentShader.indexOf('nlSeeFade(nlSeeView)');
    expect(clip).toBeGreaterThan(0);
    expect(test).toBeGreaterThan(clip);
  });
});

describe('createSeeThrough', () => {
  it('applies once per material, with one program cache key, and shares one uniform set', () => {
    const see = createSeeThrough();
    const a = new MeshLambertMaterial({ vertexColors: true });
    const b = new MeshBasicMaterial();
    see.apply(a);
    see.apply(a);
    see.apply(b);
    expect(a.customProgramCacheKey()).toContain('nl-see-through-v2');
    const shader = { uniforms: {} as Record<string, unknown>, vertexShader: ShaderLib.lambert.vertexShader, fragmentShader: ShaderLib.lambert.fragmentShader };
    (a.onBeforeCompile as unknown as (s: typeof shader) => void)(shader);
    expect(shader.uniforms.nlSeePlayer).toBe(see.uniforms.nlSeePlayer);
    expect(shader.fragmentShader.split('float nlSeeFade(').length).toBe(2);
  });

  it('the see-through is compiled in only while active (one define on every applied material)', () => {
    const see = createSeeThrough();
    const a = new MeshLambertMaterial({ vertexColors: true });
    const b = new MeshBasicMaterial();
    see.apply(a);
    expect(see.active).toBe(false);
    expect(a.defines?.NL_SEE_THROUGH).toBeUndefined();
    const v0 = a.version;
    see.setActive(true);
    see.apply(b);
    expect(a.defines?.NL_SEE_THROUGH).toBe('');
    expect(b.defines?.NL_SEE_THROUGH).toBe('');
    expect(a.version).toBeGreaterThan(v0);
    const v1 = a.version;
    see.setActive(true); // no change, no recompile
    expect(a.version).toBe(v1);
    see.setActive(false);
    expect(a.defines?.NL_SEE_THROUGH).toBeUndefined();
    expect(b.defines?.NL_SEE_THROUGH).toBeUndefined();
    // Every piece of injected code sits behind the define.
    const shader = { vertexShader: ShaderLib.lambert.vertexShader, fragmentShader: ShaderLib.lambert.fragmentShader };
    injectSeeThrough(shader);
    expect(shader.vertexShader).toContain('#ifdef NL_SEE_THROUGH\n  nlSeeView = mvPosition.xyz;');
    expect(shader.fragmentShader).toMatch(/#ifdef NL_SEE_THROUGH\s*\{\s*float nlFade/);
  });

  it('update() writes the chest in view space, the world-y row and the parameters', () => {
    const see = createSeeThrough();
    const { cam } = setup();
    see.update(cam, new Vector3(0, 1.1, 0), 0, 0.5);
    const v = see.uniforms.nlSeePlayer.value;
    const expected = new Vector3(0, 1.1, 0).applyMatrix4(cam.matrixWorldInverse);
    expect(v.distanceTo(expected)).toBeLessThan(1e-9);
    // The row turns a view-space point back into its world height.
    const r = see.uniforms.nlSeeWorldY.value;
    expect(r.x * v.x + r.y * v.y + r.z * v.z + r.w).toBeCloseTo(1.1, 9);
    expect(see.uniforms.nlSeeParams.value.toArray()).toEqual([1, 0.5, 0]);
  });
});
