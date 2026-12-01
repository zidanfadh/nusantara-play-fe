/**
 * Phase 34: pointer gestures of the orbit camera (lib/jelajah/engine/orbit-gesture.ts): a drag rotates, a pinch zooms,
 * a short press is a tap that changes nothing (so it can never act as a drag).
 */
import { describe, expect, it, vi } from 'vitest';
import { createOrbit, orbitDistance, ORBIT_LIMITS } from '@/lib/jelajah/engine/orbit';
import { DRAG_THRESHOLD_PX, OrbitGesture, type GesturePointer } from '@/lib/jelajah/engine/orbit-gesture';

const BASE = 20;

function setup() {
  const orbit = createOrbit();
  const onUserOrbit = vi.fn();
  const g = new OrbitGesture(orbit, { height: () => 800, baseDistance: () => BASE, onUserOrbit });
  return { orbit, g, onUserOrbit };
}

const mouse = (x: number, y: number, button = 0): GesturePointer => ({ id: 1, x, y, button, pointerType: 'mouse' });
const finger = (id: number, x: number, y: number): GesturePointer => ({ id, x, y, button: 0, pointerType: 'touch' });

describe('OrbitGesture', () => {
  it('a press that moves less than the threshold is a tap: nothing changes and up() says so', () => {
    const { orbit, g, onUserOrbit } = setup();
    expect(g.down(mouse(100, 100))).toBe(true);
    g.move(mouse(100 + DRAG_THRESHOLD_PX.mouse - 1, 100));
    expect(g.up(1)).toBe(false);
    expect(orbit.target).toEqual(createOrbit().target);
    expect(onUserOrbit).not.toHaveBeenCalled();
    const t = setup();
    t.g.down(finger(5, 50, 50));
    t.g.move(finger(5, 50 + DRAG_THRESHOLD_PX.touch - 1, 50));
    expect(t.g.up(5)).toBe(false);
    expect(t.orbit.target).toEqual(createOrbit().target);
  });

  it('a mouse drag (left or right button) rotates after the threshold, without a jump', () => {
    for (const button of [0, 2]) {
      const { orbit, g, onUserOrbit } = setup();
      g.down(mouse(100, 100, button));
      g.move(mouse(110, 100, button)); // crosses the threshold: no rotation yet
      expect(orbit.target.yaw).toBe(0);
      g.move(mouse(130, 100, button));
      expect(orbit.target.yaw).toBeLessThan(0);
      expect(onUserOrbit).toHaveBeenCalled();
      expect(g.up(1)).toBe(true); // the click after it is swallowed
    }
  });

  it('the middle button is ignored (no capture)', () => {
    const { g } = setup();
    expect(g.down(mouse(0, 0, 1))).toBe(false);
    expect(g.active).toBe(0);
  });

  it('two fingers pinch: apart = closer, together = farther, within the limits', () => {
    const { orbit, g } = setup();
    g.down(finger(1, 100, 300));
    g.down(finger(2, 200, 300));
    g.move(finger(2, 400, 300)); // distance 100 → 300
    expect(orbit.target.zoom).toBeLessThan(1);
    expect(orbitDistance(BASE, orbit.target.zoom)).toBeGreaterThanOrEqual(ORBIT_LIMITS.minDistance);
    const closer = orbit.target.zoom;
    g.move(finger(2, 120, 300)); // back together
    expect(orbit.target.zoom).toBeGreaterThan(closer);
    expect(orbit.target.yaw).toBe(0); // a pinch never rotates
    expect(g.up(2)).toBe(true);
    // The finger that stays continues as a drag from where it is (no jump).
    const yaw = orbit.target.yaw;
    g.move(finger(1, 100, 300));
    expect(orbit.target.yaw).toBe(yaw);
    g.move(finger(1, 140, 300));
    expect(orbit.target.yaw).toBeLessThan(yaw);
    expect(g.up(1)).toBe(true);
  });

  it('a third finger is ignored', () => {
    const { g } = setup();
    g.down(finger(1, 0, 0));
    g.down(finger(2, 10, 0));
    expect(g.down(finger(3, 20, 0))).toBe(false);
  });

  it('the wheel zooms and reports a user change', () => {
    const { orbit, g, onUserOrbit } = setup();
    g.wheel(120);
    expect(orbit.target.zoom).toBeGreaterThan(1);
    g.wheel(0);
    expect(onUserOrbit).toHaveBeenCalledTimes(1);
  });

  it('unknown pointers are ignored', () => {
    const { orbit, g } = setup();
    g.move(mouse(500, 500));
    expect(g.up(42)).toBe(false);
    expect(orbit.target).toEqual(createOrbit().target);
  });
});
