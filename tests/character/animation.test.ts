/**
 * Phase 37, step 3: procedural animation (lib/character/animation.ts): idle / walk / run blended by speed, the cycles,
 * the turn lean, reduced motion; and the animator on a real (DOM-free) rig.
 */
import { describe, expect, it } from 'vitest';
import { cadence, GAIT, gaitWeights, poseAt, type Pose } from '@/lib/character/animation';
import { createRig } from '@/lib/jelajah/three/character/rig';

const base = { phase: 0, speed: 0, turnRate: 0, time: 0, reducedMotion: false };

function flat(p: Pose): number[] {
  const limbs = [p.armL, p.armR, p.legL, p.legR].flatMap((l) => [l.swing, l.out, l.bend]);
  return [p.hipsY, p.hipsX, p.hipsYaw, p.hipsRoll, p.lean, p.turnRoll, p.chestPitch, p.chestYaw, p.chestLift, p.headPitch, p.headYaw, ...limbs];
}

describe('gait weights', () => {
  it('stand still, walk and run by speed; always summing to 1', () => {
    expect(gaitWeights(0)).toEqual({ idle: 1, walk: 0, run: 0 });
    const walk = gaitWeights(1.6);
    expect(walk.walk).toBeGreaterThan(0.95);
    const run = gaitWeights(4.2);
    expect(run.run).toBeCloseTo(1, 6);
    for (let s = 0; s <= 6; s += 0.05) {
      const w = gaitWeights(s);
      expect(w.idle + w.walk + w.run).toBeCloseTo(1, 9);
    }
  });

  it('blends smoothly: no jump in any weight or joint for a small change of speed', () => {
    for (let s = 0; s < 5; s += 0.02) {
      const a = gaitWeights(s);
      const b = gaitWeights(s + 0.02);
      for (const k of ['idle', 'walk', 'run'] as const) expect(Math.abs(a[k] - b[k])).toBeLessThan(0.08);
      const pa = flat(poseAt({ ...base, speed: s, phase: 1.1, time: 3 }));
      const pb = flat(poseAt({ ...base, speed: s + 0.02, phase: 1.1, time: 3 }));
      pa.forEach((v, i) => expect(Math.abs(v - pb[i])).toBeLessThan(0.06));
    }
  });

  it('steps faster the faster it goes, with a longer stride when running', () => {
    expect(cadence(0)).toBe(0);
    expect(cadence(1.6)).toBeGreaterThan(cadence(0.8));
    expect(cadence(4.2)).toBeGreaterThan(cadence(1.6));
    expect(4.2 / cadence(4.2)).toBeGreaterThan(1.6 / cadence(1.6));
  });
});

describe('poses', () => {
  it('walk: the legs swing opposite each other, each arm opposite its leg, the body bobs twice per cycle', () => {
    const p = poseAt({ ...base, speed: 1.6, phase: Math.PI / 2 });
    expect(p.legL.swing).toBeGreaterThan(0.3);
    expect(p.legR.swing).toBeCloseTo(-p.legL.swing, 9);
    expect(Math.sign(p.armL.swing)).toBe(-Math.sign(p.legL.swing));
    expect(p.armR.swing).toBeCloseTo(-p.armL.swing, 9);
    const low = poseAt({ ...base, speed: 1.6, phase: Math.PI / 2 }).hipsY;
    const high = poseAt({ ...base, speed: 1.6, phase: 0 }).hipsY;
    expect(low).toBeLessThan(high);
    // The knee bends while its leg swings forward.
    const swingFwd = poseAt({ ...base, speed: 1.6, phase: 0 });
    expect(swingFwd.legL.bend).toBeGreaterThan(swingFwd.legR.bend);
  });

  it('run: leans forward and swings bigger than the walk, the arms bent', () => {
    const w = poseAt({ ...base, speed: 1.6, phase: Math.PI / 2 });
    const r = poseAt({ ...base, speed: 4.2, phase: Math.PI / 2 });
    expect(r.lean).toBeGreaterThan(w.lean + 0.15);
    expect(Math.abs(r.legL.swing)).toBeGreaterThan(Math.abs(w.legL.swing) * 1.4);
    expect(Math.abs(r.armL.swing)).toBeGreaterThan(Math.abs(w.armL.swing) * 1.4);
    expect(r.armL.bend).toBeGreaterThan(1);
    expect(r.lean).toBeCloseTo(GAIT.runPose.lean, 6);
  });

  it('idle: breathing, a slow weight shift and head movement over time', () => {
    const a = poseAt({ ...base, time: 1 });
    const b = poseAt({ ...base, time: 2.7 });
    expect(a.chestPitch).not.toBeCloseTo(b.chestPitch, 4);
    expect(a.hipsX).not.toBeCloseTo(b.hipsX, 4);
    expect(a.headYaw).not.toBeCloseTo(b.headYaw, 4);
    expect(Math.abs(a.legL.swing)).toBe(0);
  });

  it('leans into a turn (capped), towards the side it turns to', () => {
    expect(poseAt({ ...base, speed: 4.2, turnRate: 2 }).turnRoll).toBeGreaterThan(0.1);
    expect(poseAt({ ...base, speed: 4.2, turnRate: -2 }).turnRoll).toBeLessThan(-0.1);
    expect(Math.abs(poseAt({ ...base, speed: 4.2, turnRate: 30 }).turnRoll)).toBeLessThanOrEqual(GAIT.turnLean.max);
    expect(poseAt({ ...base, speed: 0, turnRate: 3 }).turnRoll).toBe(0);
  });

  it('reduced motion: no idle sway and no turn lean; walking and running stay', () => {
    // Standing, the pose does not move at all over time (the arms keep their static rest angles).
    const norm = (xs: number[]) => xs.map((v) => v + 0); // -0 and +0 are the same pose
    const still = norm(flat(poseAt({ ...base, time: 0.3, reducedMotion: true })));
    for (const time of [1.7, 4.4, 9]) expect(norm(flat(poseAt({ ...base, time, reducedMotion: true })))).toEqual(still);
    expect(still.slice(0, 11).every((v) => Math.abs(v) < 1e-12)).toBe(true);
    expect(poseAt({ ...base, speed: 4.2, turnRate: 2, reducedMotion: true }).turnRoll).toBe(0);
    const walk = poseAt({ ...base, speed: 1.6, phase: Math.PI / 2, reducedMotion: true });
    expect(walk.legL.swing).toBeGreaterThan(0.3);
  });
});

describe('rig', () => {
  it('has the 12 joints in one hierarchy under the hips', () => {
    const rig = createRig();
    const names: string[] = [];
    rig.root.traverse((o) => names.push(o.name));
    expect(names).toHaveLength(12);
    expect(rig.skeleton.bones).toHaveLength(12);
    expect(rig.bones.head.parent?.name).toBe('chest');
    expect(rig.bones.shinL.parent?.name).toBe('thighL');
  });
});
