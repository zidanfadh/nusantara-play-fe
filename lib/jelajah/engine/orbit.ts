/**
 * Free orbit camera of the province villages (Phase 34). Pure math and plain state, no three.js and no DOM, so the
 * page (ProvinceExperience: reset button, hint) and the 3D scene share one object, and the tests run in Node
 * (tests/jelajah/orbit.test.ts).
 *
 * The camera orbits the player: yaw (around the vertical axis) is unlimited, pitch is clamped, the distance zooms
 * between a near and a far limit. Yaw 0, the default pitch and zoom 1 give EXACTLY the Phase 12 framing (camera south
 * of the player, looking north, player's chest in the lower third), so the first view of every province is unchanged.
 *
 * World frame (lib/jelajah/scenes/types.ts): +x east, -z north. Yaw turns the camera's offset around the player like
 * three.js `rotation.y`: at yaw θ the camera looks along (-sin θ, 0, -cos θ). The camera's Euler is (-pitch, yaw, 0)
 * in 'YXZ' order.
 *
 * NEXT PHASES (new houses, new character): every number a later phase may need to tune is in ORBIT_LIMITS and
 * CAMERA_TARGET_HEIGHT; nothing here knows about houses or the character model.
 */
import { CAMERA_PITCH, cameraOffset, PLAYER_AIM_HEIGHT, type Vec3 } from './camera';
import type { InputVector } from './input';
import type { Vec2 } from '@/lib/jelajah/scenes/types';

const deg = (d: number) => (d * Math.PI) / 180;

/**
 * Height of the orbit target above the player's feet (metres): the point the camera aims at and the start of the
 * collision ray. Today the character's chest (PLAYER_AIM_HEIGHT); a taller character in a later phase changes it here.
 */
export const CAMERA_TARGET_HEIGHT = PLAYER_AIM_HEIGHT;

/** Every limit of the orbit camera (parameters the next phases must respect; CLAUDE.md "Village camera (Phase 34)"). */
export const ORBIT_LIMITS = {
  /** Pitch above the horizon (radians): lowest, highest and the default (= the Phase 12 fixed 40°). */
  minPitch: deg(12),
  maxPitch: deg(75),
  defaultPitch: CAMERA_PITCH,
  /** Camera → target distance limits (metres). The default distance is the framed one (lib/jelajah/engine/camera.ts). */
  minDistance: 6,
  maxDistance: 45,
} as const;

/** Drag sensitivity: a drag over the full viewport height turns the camera by this much (radians). */
export const DRAG_RADIANS_PER_HEIGHT = Math.PI;
/** Keyboard rotation speed (Q/E, comma/period), radians per second. */
export const KEY_YAW_SPEED = deg(100);
/** Wheel: zoom factor per wheel pixel (deltaY 100 ≈ one notch ≈ 11 %). */
export const WHEEL_ZOOM_PER_PIXEL = 0.0011;
/** Orbit smoothing (seconds, critically damped like the follow camera). None with reduced motion. */
export const ORBIT_SMOOTH_TIME = 0.12;

export interface OrbitView {
  yaw: number;
  pitch: number;
  /** Multiplier on the framed default distance (1 = default). */
  zoom: number;
}

/**
 * Shared orbit state: `target` is what the input asks for, `current` follows it (damped). `keyYaw` is -1/0/1 while a
 * rotation key is held. `touched` = the user moved the camera since the last reset (the entry glide stops then).
 */
export interface OrbitState {
  target: OrbitView;
  current: OrbitView;
  keyYaw: number;
  touched: boolean;
  /** Incremented on every reset, so the scene can snap instead of gliding back when motion is reduced. */
  resets: number;
}

export function defaultView(): OrbitView {
  return { yaw: 0, pitch: ORBIT_LIMITS.defaultPitch, zoom: 1 };
}

export function createOrbit(): OrbitState {
  return { target: defaultView(), current: defaultView(), keyYaw: 0, touched: false, resets: 0 };
}

export function clampPitch(pitch: number): number {
  return Math.min(ORBIT_LIMITS.maxPitch, Math.max(ORBIT_LIMITS.minPitch, pitch));
}

/** Zoom multiplier range for a framed default distance, so the distance stays inside the near/far limits. */
export function zoomRange(baseDistance: number): { min: number; max: number } {
  const base = Math.max(1e-3, baseDistance);
  return { min: ORBIT_LIMITS.minDistance / base, max: ORBIT_LIMITS.maxDistance / base };
}

/** Camera distance for a zoom multiplier, clamped to the limits. */
export function orbitDistance(baseDistance: number, zoom: number): number {
  return Math.min(ORBIT_LIMITS.maxDistance, Math.max(ORBIT_LIMITS.minDistance, baseDistance * zoom));
}

/**
 * A drag of (dx, dy) screen pixels on a viewport `height` pixels tall, "look where you drag": dragging right turns the
 * view to the right (the camera swings around the player to the left), dragging down tilts the view down (the camera
 * rises and looks more from above).
 */
export function orbitDrag(o: OrbitState, dx: number, dy: number, height: number): void {
  const k = DRAG_RADIANS_PER_HEIGHT / Math.max(1, height);
  o.target.yaw -= dx * k;
  o.target.pitch = clampPitch(o.target.pitch + dy * k);
  o.touched = true;
}

/** Multiplies the zoom (factor > 1 = farther), clamped for the framed default distance. */
export function orbitZoom(o: OrbitState, factor: number, baseDistance: number): void {
  if (!Number.isFinite(factor) || factor <= 0) return;
  const { min, max } = zoomRange(baseDistance);
  o.target.zoom = Math.min(max, Math.max(min, o.target.zoom * factor));
  o.touched = true;
}

/** Keys that turn the view: Q and comma to the left, E and period to the right (KeyboardEvent.code). */
export const ROTATE_LEFT_CODES: ReadonlySet<string> = new Set(['KeyQ', 'Comma']);
export const ROTATE_RIGHT_CODES: ReadonlySet<string> = new Set(['KeyE', 'Period']);
/** Key that resets the view. */
export const RESET_VIEW_CODE = 'KeyR';

/** Held rotation keys → `keyYaw` (-1 = turn left, 1 = turn right, 0 = none or both). */
export function keyYawOf(held: ReadonlySet<string>): number {
  const any = (set: ReadonlySet<string>) => [...set].some((c) => held.has(c));
  return (any(ROTATE_RIGHT_CODES) ? 1 : 0) - (any(ROTATE_LEFT_CODES) ? 1 : 0);
}

/** Wheel deltaY (pixels; positive = scroll down = farther) → zoom factor. */
export function wheelZoomFactor(deltaY: number): number {
  const d = Math.max(-400, Math.min(400, deltaY));
  return Math.exp(d * WHEEL_ZOOM_PER_PIXEL);
}

/** Back to the default view (the reset button and the R key). */
export function resetOrbit(o: OrbitState): void {
  // Keep the yaw on the same turn, so the camera takes the short way back.
  const turns = Math.round(o.current.yaw / (2 * Math.PI));
  o.target = { ...defaultView(), yaw: turns * 2 * Math.PI };
  o.keyYaw = 0;
  o.touched = false;
  o.resets += 1;
}

/**
 * Exponential smoothing of one value, frame-rate independent and without overshoot: about 98 % of the way after
 * 2 × smoothTime.
 */
export function approach(current: number, target: number, smoothTime: number, dt: number): number {
  if (dt <= 0) return current;
  const t = 1 - Math.exp((-dt * 2) / Math.max(1e-4, smoothTime));
  const next = current + (target - current) * t;
  return Math.abs(target - next) < 1e-5 ? target : next;
}

/**
 * Advances the orbit by `dt` seconds: held rotation keys turn the target, then the current view follows the target
 * (damped; instantly with reduced motion). Yaw is unlimited; both yaws are shifted by whole turns together when they
 * grow large, which changes nothing on screen.
 */
export function stepOrbit(o: OrbitState, dt: number, reducedMotion: boolean): void {
  if (o.keyYaw !== 0) {
    o.target.yaw -= o.keyYaw * KEY_YAW_SPEED * dt;
    o.touched = true;
  }
  if (reducedMotion) {
    o.current = { ...o.target };
  } else {
    o.current.yaw = approach(o.current.yaw, o.target.yaw, ORBIT_SMOOTH_TIME, dt);
    o.current.pitch = approach(o.current.pitch, o.target.pitch, ORBIT_SMOOTH_TIME, dt);
    o.current.zoom = approach(o.current.zoom, o.target.zoom, ORBIT_SMOOTH_TIME, dt);
  }
  const turn = 2 * Math.PI;
  if (Math.abs(o.current.yaw) > turn * 64) {
    const shift = Math.trunc(o.current.yaw / turn) * turn;
    o.current.yaw -= shift;
    o.target.yaw -= shift;
  }
}

/**
 * Camera position for the player's feet at `feet` (x, z on the ground), the orbit view and the framed field of view:
 * the Phase 12 offset (cameraOffset: the target at PLAYER_SCREEN_Y) turned by the yaw.
 */
export function orbitCameraPosition(feet: Vec2, yaw: number, pitch: number, distance: number, fovDeg: number): Vec3 {
  const off = cameraOffset(distance, pitch, fovDeg);
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  // three.js rotation.y applied to (off.x, off.y, off.z): x' = x cos + z sin, z' = -x sin + z cos.
  return { x: feet[0] + off.x * c + off.z * s, y: off.y, z: feet[1] - off.x * s + off.z * c };
}

/** Unit vector from the orbit target (CAMERA_TARGET_HEIGHT above the feet) towards the camera. */
export function orbitRayDirection(yaw: number, pitch: number, distance: number, fovDeg: number): Vec3 {
  const off = cameraOffset(distance, pitch, fovDeg);
  const dy = off.y - CAMERA_TARGET_HEIGHT;
  const len = Math.hypot(off.z, dy) || 1;
  const h = off.z / len;
  return { x: Math.sin(yaw) * h, y: dy / len, z: Math.cos(yaw) * h };
}

/**
 * Movement input (x right, y forward on screen) → world direction [dx, dz] for a camera at `yaw`: "forward" is where
 * the camera looks. At yaw 0 this is the Phase 11 mapping (forward = north = -z).
 */
export function inputToWorldYaw(input: InputVector, yaw: number): Vec2 {
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  // right = (cos, -sin), forward = (-sin, -cos)
  return [input.x * c - input.y * s, -input.x * s - input.y * c];
}
