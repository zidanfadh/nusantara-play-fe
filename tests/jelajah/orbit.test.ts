/**
 * Phase 34: the orbit camera (lib/jelajah/engine/orbit.ts). The default view must be exactly the Phase 12 framing;
 * yaw, pitch and zoom move the camera around the player within the limits; movement follows the camera.
 */
import { describe, expect, it } from 'vitest';
import { CAMERA_PITCH, cameraOffset, frameCamera, PLAYER_SCREEN_Y, projectNdc, spawnFramePoints } from '@/lib/jelajah/engine/camera';
import { inputToWorld } from '@/lib/jelajah/engine/input';
import {
  approach,
  CAMERA_TARGET_HEIGHT,
  clampPitch,
  createOrbit,
  defaultView,
  inputToWorldYaw,
  KEY_YAW_SPEED,
  keyYawOf,
  orbitCameraPosition,
  orbitDistance,
  orbitDrag,
  orbitRayDirection,
  orbitZoom,
  ORBIT_LIMITS,
  resetOrbit,
  stepOrbit,
  wheelZoomFactor,
  zoomRange,
} from '@/lib/jelajah/engine/orbit';
import { SUMATERA_SELATAN_SCENE as scene } from '@/lib/jelajah/scenes/sumatera-selatan';

const deg = (d: number) => (d * Math.PI) / 180;
const PHONE = 390 / 844;
const frame = frameCamera(PHONE, spawnFramePoints(scene));

/** World point → NDC for a camera at `cam` with yaw and pitch (undo the yaw, then the Phase 12 projection). */
function ndcFor(point: { x: number; y: number; z: number }, cam: { x: number; y: number; z: number }, yaw: number, pitch: number) {
  const dx = point.x - cam.x;
  const dz = point.z - cam.z;
  const c = Math.cos(-yaw);
  const s = Math.sin(-yaw);
  const local = { x: cam.x + dx * c + dz * s, y: point.y, z: cam.z - dx * s + dz * c };
  return projectNdc(local, cam, pitch, frame.fov, PHONE);
}

describe('limits (the parameters the next phases must respect)', () => {
  it('pitch 12° to 75° with the Phase 12 40° as the default; distance 6 to 45 m; target at the chest', () => {
    expect(ORBIT_LIMITS.minPitch).toBeCloseTo(deg(12));
    expect(ORBIT_LIMITS.maxPitch).toBeCloseTo(deg(75));
    expect(ORBIT_LIMITS.defaultPitch).toBe(CAMERA_PITCH);
    expect(ORBIT_LIMITS.minDistance).toBe(6);
    expect(ORBIT_LIMITS.maxDistance).toBe(45);
    expect(CAMERA_TARGET_HEIGHT).toBe(1.1);
    expect(defaultView()).toEqual({ yaw: 0, pitch: CAMERA_PITCH, zoom: 1 });
  });

  it('clampPitch keeps the pitch inside the limits', () => {
    expect(clampPitch(0)).toBe(ORBIT_LIMITS.minPitch);
    expect(clampPitch(deg(89))).toBe(ORBIT_LIMITS.maxPitch);
    expect(clampPitch(deg(50))).toBe(deg(50));
  });
});

describe('orbitCameraPosition', () => {
  it('yaw 0, the default pitch and zoom 1 give exactly the Phase 12 camera', () => {
    const feet = [3.5, -2] as const;
    const p = orbitCameraPosition(feet, 0, frame.pitch, orbitDistance(frame.distance, 1), frame.fov);
    expect(p.x).toBe(feet[0] + frame.offset.x);
    expect(p.y).toBe(frame.offset.y);
    expect(p.z).toBe(feet[1] + frame.offset.z);
  });

  it.each([0, 45, 90, 180, 270, 405, -135])('at yaw %d° the distance and height stay, and the player stays in the lower third', (yawDeg) => {
    const yaw = deg(yawDeg);
    const feet = [1, 4] as const;
    const p = orbitCameraPosition(feet, yaw, frame.pitch, frame.distance, frame.fov);
    const base = orbitCameraPosition(feet, 0, frame.pitch, frame.distance, frame.fov);
    expect(p.y).toBeCloseTo(base.y, 9);
    expect(Math.hypot(p.x - feet[0], p.z - feet[1])).toBeCloseTo(Math.hypot(base.x - feet[0], base.z - feet[1]), 9);
    const n = ndcFor({ x: feet[0], y: CAMERA_TARGET_HEIGHT, z: feet[1] }, p, yaw, frame.pitch);
    expect(n.x).toBeCloseTo(0, 9);
    expect(n.y).toBeCloseTo(PLAYER_SCREEN_Y, 9);
    expect(n.depth).toBeGreaterThan(0);
  });

  it('at yaw 180° the camera is north of the player, looking south at the back of the houses', () => {
    const p = orbitCameraPosition([0, 0], Math.PI, frame.pitch, frame.distance, frame.fov);
    expect(p.z).toBeLessThan(-5);
    expect(Math.abs(p.x)).toBeLessThan(1e-9);
  });

  it('orbitRayDirection is the unit vector from the target to the camera', () => {
    for (const yaw of [0, 1, 2.5, -4]) {
      for (const pitch of [ORBIT_LIMITS.minPitch, CAMERA_PITCH, ORBIT_LIMITS.maxPitch]) {
        const d = orbitRayDirection(yaw, pitch, 20, frame.fov);
        const cam = orbitCameraPosition([0, 0], yaw, pitch, 20, frame.fov);
        expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1, 9);
        expect(cam.x).toBeCloseTo(d.x * 20, 9);
        expect(cam.y - CAMERA_TARGET_HEIGHT).toBeCloseTo(d.y * 20, 9);
        expect(cam.z).toBeCloseTo(d.z * 20, 9);
        expect(d.y).toBeGreaterThan(0); // always above the target: never below the ground
      }
    }
  });

  it('the lowest pitch still keeps the camera well above the ground', () => {
    const off = cameraOffset(ORBIT_LIMITS.minDistance, ORBIT_LIMITS.minPitch, frame.fov);
    expect(off.y).toBeGreaterThan(CAMERA_TARGET_HEIGHT + 1);
  });
});

describe('input', () => {
  it('drag right turns the view right, drag down looks more from above; yaw is unlimited, pitch clamped', () => {
    const o = createOrbit();
    orbitDrag(o, 100, 0, 800);
    expect(o.target.yaw).toBeLessThan(0);
    expect(o.touched).toBe(true);
    orbitDrag(o, 0, 100, 800);
    expect(o.target.pitch).toBeGreaterThan(CAMERA_PITCH);
    for (let i = 0; i < 50; i += 1) orbitDrag(o, -800, 0, 800);
    expect(o.target.yaw).toBeGreaterThan(20 * Math.PI); // many turns, no limit
    orbitDrag(o, 0, 100000, 800);
    expect(o.target.pitch).toBe(ORBIT_LIMITS.maxPitch);
    orbitDrag(o, 0, -100000, 800);
    expect(o.target.pitch).toBe(ORBIT_LIMITS.minPitch);
  });

  it('zoom stays between the near and the far limit for any framed distance', () => {
    for (const base of [11, 23.5, 40]) {
      const o = createOrbit();
      orbitZoom(o, 1000, base);
      expect(orbitDistance(base, o.target.zoom)).toBeCloseTo(ORBIT_LIMITS.maxDistance, 9);
      orbitZoom(o, 1e-6, base);
      expect(orbitDistance(base, o.target.zoom)).toBeCloseTo(ORBIT_LIMITS.minDistance, 9);
      expect(zoomRange(base).min * base).toBeCloseTo(6, 9);
    }
    const o = createOrbit();
    orbitZoom(o, Number.NaN, 20);
    orbitZoom(o, -1, 20);
    expect(o.target.zoom).toBe(1);
  });

  it('wheel down zooms out, wheel up zooms in; huge deltas are capped', () => {
    expect(wheelZoomFactor(100)).toBeGreaterThan(1);
    expect(wheelZoomFactor(-100)).toBeLessThan(1);
    expect(wheelZoomFactor(1e6)).toBe(wheelZoomFactor(400));
  });

  it('Q / comma turn left, E / period turn right, both at once cancel', () => {
    expect(keyYawOf(new Set(['KeyQ']))).toBe(-1);
    expect(keyYawOf(new Set(['Comma']))).toBe(-1);
    expect(keyYawOf(new Set(['KeyE']))).toBe(1);
    expect(keyYawOf(new Set(['Period']))).toBe(1);
    expect(keyYawOf(new Set(['KeyQ', 'KeyE']))).toBe(0);
    expect(keyYawOf(new Set(['KeyW']))).toBe(0);
  });

  it('a held key turns the view at KEY_YAW_SPEED (Q: the view turns left, towards the west)', () => {
    const o = createOrbit();
    o.keyYaw = -1;
    stepOrbit(o, 0.5, true);
    expect(o.target.yaw).toBeCloseTo(KEY_YAW_SPEED * 0.5, 9);
    // Looking direction (-sin yaw, -cos yaw) turned towards -x (west).
    expect(-Math.sin(o.current.yaw)).toBeLessThan(0);
  });
});

describe('stepOrbit and reset', () => {
  it('damps towards the target; reduced motion jumps at once (no damping, no inertia)', () => {
    const o = createOrbit();
    o.target.yaw = 1;
    stepOrbit(o, 1 / 60, false);
    expect(o.current.yaw).toBeGreaterThan(0);
    expect(o.current.yaw).toBeLessThan(1);
    for (let i = 0; i < 120; i += 1) stepOrbit(o, 1 / 60, false);
    expect(o.current.yaw).toBeCloseTo(1, 4);
    const r = createOrbit();
    r.target = { yaw: 2, pitch: deg(60), zoom: 1.5 };
    stepOrbit(r, 1 / 60, true);
    expect(r.current).toEqual(r.target);
    // Without input nothing moves on.
    stepOrbit(r, 1, true);
    expect(r.current).toEqual({ yaw: 2, pitch: deg(60), zoom: 1.5 });
  });

  it('approach never overshoots and is frame-rate independent', () => {
    let a = 0;
    for (let i = 0; i < 4; i += 1) a = approach(a, 1, 0.12, 0.025);
    const b = approach(0, 1, 0.12, 0.1);
    expect(a).toBeCloseTo(b, 9);
    expect(approach(0, 1, 0.12, 10)).toBe(1);
  });

  it('reset goes back to the default view the short way and clears `touched`', () => {
    const o = createOrbit();
    orbitDrag(o, -4000, 300, 800);
    orbitZoom(o, 1.4, 20);
    o.current = { ...o.target };
    resetOrbit(o);
    expect(o.target.pitch).toBe(CAMERA_PITCH);
    expect(o.target.zoom).toBe(1);
    expect(Math.abs(o.target.yaw - o.current.yaw)).toBeLessThanOrEqual(Math.PI);
    expect(o.target.yaw % (2 * Math.PI)).toBeCloseTo(0, 9);
    expect(o.touched).toBe(false);
    expect(o.resets).toBe(1);
  });

  it('a very large yaw is shifted by whole turns (same view)', () => {
    const o = createOrbit();
    o.target.yaw = 2 * Math.PI * 100 + 0.3;
    stepOrbit(o, 1, true);
    expect(Math.abs(o.current.yaw)).toBeLessThan(2 * Math.PI);
    expect(((o.current.yaw % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)).toBeCloseTo(0.3, 6);
    expect(o.target.yaw).toBe(o.current.yaw);
  });
});

describe('inputToWorldYaw (movement relative to the camera)', () => {
  it('at yaw 0 it is the Phase 11 mapping', () => {
    for (const input of [
      { x: 0, y: 1 },
      { x: 1, y: 0 },
      { x: -0.6, y: 0.8 },
    ]) {
      const [a, b] = inputToWorldYaw(input, 0);
      const [c, d] = inputToWorld(input);
      expect(a).toBeCloseTo(c, 12);
      expect(b).toBeCloseTo(d, 12);
    }
  });

  it.each([30, 90, 180, -120])('at yaw %d° forward is where the camera looks and right is screen right', (yawDeg) => {
    const yaw = deg(yawDeg);
    const [fx, fz] = inputToWorldYaw({ x: 0, y: 1 }, yaw);
    expect(fx).toBeCloseTo(-Math.sin(yaw), 12);
    expect(fz).toBeCloseTo(-Math.cos(yaw), 12);
    const [rx, rz] = inputToWorldYaw({ x: 1, y: 0 }, yaw);
    expect(rx).toBeCloseTo(Math.cos(yaw), 12);
    expect(rz).toBeCloseTo(-Math.sin(yaw), 12);
    // Walking forward moves the player away from the camera.
    const cam = orbitCameraPosition([0, 0], yaw, CAMERA_PITCH, 20, frame.fov);
    expect(fx * cam.x + fz * cam.z).toBeLessThan(0);
  });
});
