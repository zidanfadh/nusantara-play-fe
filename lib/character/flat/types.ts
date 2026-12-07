/**
 * Flat 2D characters (Phase 38): the shared shapes. A character is a list of PARTS, each bound to one BONE of the
 * 2D skeleton (skeleton.ts) and drawn in a fixed LAYER order; a part is a list of flat SHAPES (path data + one solid
 * colour or a small flat pattern, never a stroke or a gradient: "flat vector solid color tanpa outline/stroke",
 * docs/design/karakter/rekomendasi-konsep-art-style-karakter.pdf page 2). A POSE is a set of bone angles (games
 * animate them), the face's expression and the blink frame.
 */
import type { Gender, SkinToneId } from '../types';
import type { FaceFrame } from '../blink';
import type { Box } from './path';

export type BoneId =
  | 'pelvis'
  | 'torso'
  | 'head'
  | 'upperArmL'
  | 'lowerArmL'
  | 'handL'
  | 'upperArmR'
  | 'lowerArmR'
  | 'handR'
  | 'thighL'
  | 'shinL'
  | 'footL'
  | 'thighR'
  | 'shinR'
  | 'footR';

/** Left / right of the CHARACTER (its left arm is on the viewer's right when it faces the viewer). */
export type Side = 'L' | 'R';

/** A solid colour, or a pattern from the character's pattern list (by id). */
export type Paint = string | { pattern: string };

export interface Shape {
  d: string;
  fill: Paint;
  box: Box;
}

/**
 * Draw order, back to front. Arms and legs come in pairs; an arm marked "behind" in the pose is drawn in the
 * `armBack` layer instead of `arm`.
 */
export const LAYERS = [
  'hairBack',
  'armBack',
  'leg',
  'legWear',
  'bottom',
  'neck',
  'torso',
  'torsoWear',
  'arm',
  'armWear',
  'hand',
  'head',
  'hairFront',
  'face',
  'headwear',
  'front',
] as const;

export type Layer = (typeof LAYERS)[number];

/** Part ids are unique per character (tests count them). */
export interface Part {
  id: string;
  bone: BoneId;
  layer: Layer;
  shapes: Shape[];
}

/**
 * A part whose shapes depend on the pose (the skirt's hem follows the legs). `shapes(points)` gets the hem points
 * in the bone's model space.
 */
export interface DynamicPart {
  id: string;
  bone: BoneId;
  layer: Layer;
  /** Builds the shapes for the current pose; `legs` = the knees, ankles, elbows and wrists in the part bone's space. */
  shapes: (legs: LegPoints) => Shape[];
}

export interface LegPoints {
  kneeL: [number, number];
  kneeR: [number, number];
  ankleL: [number, number];
  ankleR: [number, number];
  /** The arms too (a sleeve drape hangs from the forearm). */
  elbowL: [number, number];
  elbowR: [number, number];
  wristL: [number, number];
  wristR: [number, number];
}

/** A small repeating tile (batik parang, songket, checks) in model units, drawn flat. */
export interface PatternDef {
  id: string;
  w: number;
  h: number;
  bg: string;
  shapes: { d: string; fill: string }[];
  /** Draw the tile this much smaller (or larger) than authored. */
  scale?: number;
}

export type Expression = 'neutral' | 'happy' | 'surprised' | 'tired';

export const EXPRESSIONS: readonly Expression[] = ['neutral', 'happy', 'surprised', 'tired'];

export interface FlatPose {
  /** Offset of the whole figure (model units; +y down) and its rotation (rad, about the ground point). */
  x?: number;
  y?: number;
  rot?: number;
  /** Bone angles (rad, clockwise on screen, relative to the parent); missing = 0 (the rest pose). */
  angles?: Partial<Record<BoneId, number>>;
  /** Arms drawn behind the body (walking, holding something behind). */
  behind?: Partial<Record<Side, boolean>>;
  expression?: Expression;
  /** 0 open, 1 half, 2 closed (lib/character/blink.ts). */
  blink?: FaceFrame;
}

export interface FlatCharacterSpec {
  province: string;
  gender: Gender;
  skinTone: SkinToneId;
  /**
   * Another colour set for the headwear (games: the computer's racer gets a "cool" headwear, silver instead of
   * gold, indigo instead of brown, so the two racers differ by more than the lane colour).
   */
  headwearTint?: 'default' | 'alt';
}

export interface FlatCharacter {
  spec: FlatCharacterSpec;
  /** True for a costume the design team has not delivered yet (Kepulauan Riau). */
  provisional: boolean;
  /**
   * Phase 41: built before the province's costume chunk arrived, so it wears the plain outfit for now (the neutral
   * placeholder); `refreshFlatCharacter` builds it again once the costume is there.
   */
  placeholder: boolean;
  skin: string;
  parts: Part[];
  dynamic: DynamicPart[];
  patterns: PatternDef[];
  /** Face shapes per expression and blink frame (built on demand, cached on the character). */
  face: (expression: Expression, frame: FaceFrame) => Shape[];
  /** The headwear's top above the skull (model units, ≥ 0), for labels above the head. */
  headwearTop: number;
}
