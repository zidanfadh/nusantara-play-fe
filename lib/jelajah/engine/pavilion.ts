/**
 * Interaction targets near the player (Phase 17): a PROT stand or a game spot (the plaza centrepiece when its scene
 * data sets `game`, the Phase 23 game pavilion, the Phase 39 `gameSpots`). Within INTERACT_DISTANCE of several, the
 * closest one wins. Pure, unit-tested.
 */
import { distanceToCollider, pavilionCollider, standCollider } from './collision';
import { INTERACT_DISTANCE } from './stands';
import type { DecorDef, PavilionDef, SceneDefinition, Vec2 } from '@/lib/jelajah/scenes/types';

export interface NearTarget {
  /** Index of the nearest stand in range, or null. */
  stand: number | null;
  /** True when a game spot is the nearest target in range. */
  pavilion: boolean;
  /** Phase 39: which game spot (an index into `gameSpots(scene)`), or null. */
  spot: number | null;
}

export const NO_TARGET: NearTarget = { stand: null, pavilion: false, spot: null };

/** The scene's game pavilion: the separate game pavilion (Phase 23) or the centrepiece with a `game`, or null. */
export function gamePavilion(scene: Pick<SceneDefinition, 'centrepiece' | 'gamePavilion'>) {
  if (scene.gamePavilion?.game) return scene.gamePavilion;
  return scene.centrepiece?.game ? scene.centrepiece : null;
}

/** Phase 39: every game spot of a scene: the Phase 17/23 one first (if any), then `gameSpots` (those with a game). */
export function gameSpots(scene: Pick<SceneDefinition, 'centrepiece' | 'gamePavilion' | 'gameSpots'>): PavilionDef[] {
  const first = gamePavilion(scene);
  return [...(first ? [first] : []), ...(scene.gameSpots ?? []).filter((g) => g.game)];
}

/**
 * Phase 39: small decor without a collider (flowers, grass, pebbles) that stands under a further game spot's stall is
 * not drawn (the data, the colliders and the other fingerprints are unchanged).
 */
export function decorUnderGameSpot(scene: Pick<SceneDefinition, 'gameSpots'>, d: DecorDef): boolean {
  if (d.collide !== undefined || !scene.gameSpots?.length) return false;
  return scene.gameSpots.some((g) => distanceToCollider(pavilionCollider(g), d.x, d.z) < 0.35);
}

export function nearestTarget(
  point: Vec2,
  scene: Pick<SceneDefinition, 'stands' | 'centrepiece' | 'gamePavilion' | 'gameSpots'>,
  maxDistance = INTERACT_DISTANCE,
): NearTarget {
  let stand: number | null = null;
  let best = Number.POSITIVE_INFINITY;
  scene.stands.forEach((s, i) => {
    const d = distanceToCollider(standCollider(s), point[0], point[1]);
    if (d <= maxDistance && d < best) {
      stand = i;
      best = d;
    }
  });
  let spot: number | null = null;
  gameSpots(scene).forEach((g, i) => {
    const d = distanceToCollider(pavilionCollider(g), point[0], point[1]);
    if (d <= maxDistance && d < best) {
      spot = i;
      best = d;
    }
  });
  if (spot !== null) return { stand: null, pavilion: true, spot };
  return { stand, pavilion: false, spot: null };
}
