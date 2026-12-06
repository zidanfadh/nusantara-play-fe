/**
 * Drives a character (Phase 37): the gait phase, the pure pose (lib/character/animation.ts) onto the bones, and the
 * blink (lib/character/blink.ts) onto the face frames. No allocations per frame.
 *
 * Bone axes (the character faces +z, its left is +x): a +x rotation tips a bone's lower end backwards, so a forward
 * thigh or arm swing is a −x rotation and a knee bend +x; a −z rotation leans the body towards its left.
 */
import { cadence, poseAt, type Pose } from '@/lib/character/animation';
import { createBlink, stepBlink, type BlinkState } from '@/lib/character/blink';
import type { Character } from './build';
import { JOINTS } from './rig';

export interface Animator {
  /** One frame: ground speed (m/s), turn rate (rad/s), dt (s). */
  update(speed: number, turnRate: number, dt: number): void;
  /** The last pose (tests, debug). */
  readonly pose: Pose | null;
}

export function createAnimator(ch: Character, o: { reducedMotion: boolean; seed?: number }): Animator {
  const b = ch.rig.bones;
  const hipsY = JOINTS.hips.at[1];
  const chestY = JOINTS.chest.at[1] - JOINTS.spine.at[1];
  const blink: BlinkState = createBlink(o.seed ?? 7);
  let phase = 0;
  let time = 0;
  let smoothSpeed = 0;
  let smoothTurn = 0;
  let last: Pose | null = null;
  return {
    get pose() {
      return last;
    },
    update(speed, turnRate, dt) {
      time += dt;
      // A short smoothing so the blend never jumps when the speed does (collisions, joystick noise).
      const k = 1 - Math.exp(-dt / 0.12);
      smoothSpeed += (speed - smoothSpeed) * k;
      smoothTurn += (turnRate - smoothTurn) * (1 - Math.exp(-dt / 0.2));
      phase = (phase + 2 * Math.PI * cadence(smoothSpeed) * dt) % (2 * Math.PI * 1000);
      const p = poseAt({ phase, speed: smoothSpeed, turnRate: smoothTurn, time, reducedMotion: o.reducedMotion });
      last = p;
      b.hips.position.set(p.hipsX, hipsY + p.hipsY, 0);
      b.hips.rotation.set(0, p.hipsYaw, -(p.hipsRoll + p.turnRoll));
      b.spine.rotation.set(p.lean * 0.6, 0, 0);
      b.chest.rotation.set(p.lean * 0.4 + p.chestPitch, p.chestYaw, 0);
      b.chest.position.y = chestY + p.chestLift;
      b.head.rotation.set(p.headPitch, p.headYaw, 0);
      b.upperArmL.rotation.set(-p.armL.swing, 0, p.armL.out);
      b.upperArmR.rotation.set(-p.armR.swing, 0, -p.armR.out);
      b.foreArmL.rotation.set(-p.armL.bend, 0, 0);
      b.foreArmR.rotation.set(-p.armR.bend, 0, 0);
      b.thighL.rotation.set(-p.legL.swing, 0, 0);
      b.thighR.rotation.set(-p.legR.swing, 0, 0);
      b.shinL.rotation.set(p.legL.bend, 0, 0);
      b.shinR.rotation.set(p.legR.bend, 0, 0);
      ch.face.setFrame(stepBlink(blink, dt));
    },
  };
}
