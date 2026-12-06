import { describe, expect, it } from 'vitest';
import { GAME_LINK_PROVINCES, JELAJAH_GAMES } from '@/lib/games/links';
import { pavilionCollider, sceneColliders } from '@/lib/jelajah/engine/collision';
import { decorUnderGameSpot, gamePavilion, gameSpots, nearestTarget } from '@/lib/jelajah/engine/pavilion';
import { findScene, SCENES } from '@/lib/jelajah/scenes';
import { SUMATERA_SELATAN_SCENE as scene } from '@/lib/jelajah/scenes/sumatera-selatan';

const c = scene.centrepiece!;
const edge = c.size / 2 + 0.2; // collider half size

describe('game pavilion (Phase 17)', () => {
  it('the Sumatera Selatan centrepiece opens congklak', () => {
    expect(gamePavilion(scene)).toBe(c);
    expect(c.game).toBe('congklak');
  });

  it('per game (Phase 22; Phase 39 every game spot): the allowlisted provinces are exactly the scenes with a spot of that game', () => {
    for (const game of JELAJAH_GAMES) {
      const withGame = SCENES.filter((s) => gameSpots(s).some((g) => g.game === game)).map((s) => s.slug);
      expect([...withGame].sort()).toEqual([...GAME_LINK_PROVINCES[game]].sort());
      for (const slug of GAME_LINK_PROVINCES[game]) expect(gameSpots(findScene(slug)!).map((g) => g.game)).toContain(game);
    }
  });

  it('every scene has game spots or the "Game segera hadir" sign, never both (Phase 22; Phase 39: every scene has a warung)', () => {
    for (const s of SCENES) expect(gameSpots(s).length > 0 !== Boolean(s.gameSoon)).toBe(true);
    for (const s of SCENES) expect(gameSpots(s).filter((g) => g.game === 'dapur-rasa')).toHaveLength(1);
    // the Phase 17/23 spot stays first
    for (const s of SCENES) if (gamePavilion(s)) expect(gameSpots(s)[0]).toBe(gamePavilion(s));
  });

  it('within 2 m of the pavilion: the pavilion is the target', () => {
    expect(nearestTarget([c.x, c.z + edge + 1.9], scene)).toEqual({ stand: null, pavilion: true, spot: 0 });
    expect(nearestTarget([c.x - edge - 0.5, c.z], scene)).toEqual({ stand: null, pavilion: true, spot: 0 });
  });

  it('beyond 2 m: no pavilion', () => {
    expect(nearestTarget([c.x, c.z + edge + 2.1], scene).pavilion).toBe(false);
    expect(nearestTarget([scene.spawn.x, scene.spawn.z], scene)).toEqual({ stand: null, pavilion: false, spot: null });
  });

  it('next to a stand: the stand, not the pavilion', () => {
    const s = scene.stands[2];
    const t = nearestTarget([s.x + (c.x - s.x) * 0.2, s.z + (c.z - s.z) * 0.2], scene);
    expect(t).toEqual({ stand: 2, pavilion: false, spot: null });
  });

  it('Phase 39: in front of the warung, the warung is the target (the second spot), in every village', () => {
    for (const s of SCENES) {
      const spots = gameSpots(s);
      const k = spots.findIndex((g) => g.game === 'dapur-rasa');
      const w = spots[k];
      const box = pavilionCollider(w);
      // 1 m in front of the counter (local +z)
      const front: [number, number] = [w.x + Math.sin(w.rotation) * (box.halfD + 1), w.z + Math.cos(w.rotation) * (box.halfD + 1)];
      expect(nearestTarget(front, s), s.slug).toEqual({ stand: null, pavilion: true, spot: k });
    }
  });

  it('Phase 39: only small decor without a collider under a warung is hidden', () => {
    const w = scene.gameSpots![0];
    expect(decorUnderGameSpot(scene, { model: 'grass', x: w.x, z: w.z, rotation: 0, scale: 1, detail: true })).toBe(true);
    expect(decorUnderGameSpot(scene, { model: 'rock_largeA', x: w.x, z: w.z, rotation: 0, scale: 1, collide: 0.5 })).toBe(false);
    expect(decorUnderGameSpot(scene, { model: 'grass', x: w.x + 5, z: w.z + 5, rotation: 0, scale: 1 })).toBe(false);
    expect(decorUnderGameSpot({ gameSpots: undefined }, { model: 'grass', x: w.x, z: w.z, rotation: 0, scale: 1 })).toBe(false);
  });

  it('a centrepiece without a game is not a target, and the collider did not change', () => {
    const plain = { ...scene, centrepiece: { ...c, game: undefined } };
    expect(nearestTarget([c.x, c.z + edge + 1], plain).pavilion).toBe(false);
    expect(sceneColliders(scene, true)).toContainEqual(pavilionCollider(c));
    expect(pavilionCollider(c)).toEqual({ kind: 'box', x: c.x, z: c.z, halfW: edge, halfD: edge, rotation: c.rotation });
  });
});
