/**
 * A province costume (Phase 37): the paints of the shared body's top, sleeves, trousers and footwear plus the hair
 * style, and a function adding the costume's own parts (headwear, waist cloth or belt, skirt or coat, accessories).
 * One file per province; registered in ./index.ts. Lite builds the same silhouette with fewer pieces (`b.lite`).
 */
import type { Gender } from '@/lib/character/types';
import type { BodyOptions } from '../body';
import type { CharacterBuilder } from '../builder';

export interface CostumeLook {
  body: Omit<BodyOptions, 'gender'>;
  /** Adds the costume's own parts. */
  add?: (b: CharacterBuilder) => void;
}

export type Costume = Record<Gender, CostumeLook>;
