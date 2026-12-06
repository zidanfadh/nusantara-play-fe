import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BoardPlayer, PLAYER_PROVINCE as CONGKLAK_PROVINCE, REACTION_POSES, REACTION_TEXT, boardPlayerLooks, type BoardReaction } from '@/components/games/congklak/BoardPlayers';
import { PLAYER_PROVINCE as GASING_PROVINCE, THROW_SECONDS, opponentFor, playerPose, playerSpots, type PlayerAction } from '@/components/games/gasing/players';
import { computeView } from '@/components/games/gasing/render';
import { overlapArea, placeTag } from '@/components/games/egrang/tag-place';
import { DEFAULT_CHOICE } from '@/lib/character/types';

/** Phase 40, step 4: the flat 2D characters in Gasing and Congklak. */
describe('Gasing players', () => {
  it('the computer is always from another province, seeded per match', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed < 400; seed += 1) {
      const o = opponentFor(seed);
      expect(o.province).not.toBe(GASING_PROVINCE);
      expect(opponentFor(seed)).toEqual(o);
      seen.add(o.province);
    }
    expect(seen.size).toBe(4);
    expect(GASING_PROVINCE).toBe('kepulauan-riau');
  });

  it('both characters stand inside the canvas, the computer above / left, in every viewport', () => {
    for (const [w, h] of [
      [374, 560],
      [356, 470],
      [790, 300],
      [992, 677],
      [1200, 760],
    ] as const) {
      const v = computeView(w, h);
      const [p, c] = playerSpots(v);
      for (const s of [p, c]) {
        expect(s.x).toBeGreaterThan(0);
        expect(s.x).toBeLessThan(w);
        expect(s.y).toBeLessThanOrEqual(h);
        expect(s.y - s.height).toBeGreaterThanOrEqual(0);
        expect(s.height).toBeGreaterThanOrEqual(26);
      }
      expect(c.x).toBeLessThan(p.x);
      expect(c.y).toBeLessThanOrEqual(p.y);
    }
  });

  it('poses: wind-up by the winding, the throw in frames after the launch, the end per result; stable cache keys', () => {
    const keys = (a: PlayerAction) => playerPose(a, 0).key;
    expect(keys({ kind: 'idle' })).toBe('idle:0');
    expect(keys({ kind: 'windup', wind: 0.49 })).toBe(keys({ kind: 'windup', wind: 0.51 }));
    expect(keys({ kind: 'windup', wind: 0 })).not.toBe(keys({ kind: 'windup', wind: 1 }));
    const frames = new Set([0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, THROW_SECONDS - 0.001].map((t) => keys({ kind: 'throw', t })));
    expect(frames.size).toBeGreaterThanOrEqual(5);
    expect(playerPose({ kind: 'end', won: true, t: 0.4 }, 0).pose.expression).toBe('happy');
    expect(playerPose({ kind: 'end', won: false, t: 0.4 }, 0).pose.expression).toBe('tired');
  });

  it('name tags keep off the banner and the flash (Egrang\'s placeTag)', () => {
    const banner = { x: 8, y: 8, w: 150, h: 30 };
    const tag = placeTag({ x: 20, y: 10, w: 70, h: 20 }, [banner], 400, 500);
    expect(overlapArea(tag, banner)).toBe(0);
  });
});

describe('Congklak players', () => {
  it('player 1 is the user\'s character in Sumatera Selatan\'s costume; player 2 another province per game', () => {
    for (let seed = 0; seed < 200; seed += 1) {
      const [a, b] = boardPlayerLooks(DEFAULT_CHOICE, seed);
      expect(a).toEqual({ province: CONGKLAK_PROVINCE, gender: DEFAULT_CHOICE.gender, skinTone: DEFAULT_CHOICE.skinTone, tint: 'default' });
      expect(b.province).not.toBe(CONGKLAK_PROVINCE);
      expect(b.tint).toBe('alt');
    }
  });

  it('every reaction has a pose; the turn shows by pose AND a "Giliran" badge; bubbles say Tembak / Main lagi', () => {
    const all: BoardReaction[] = ['idle', 'turn', 'sowA', 'sowB', 'capture', 'extra', 'surprised', 'win', 'lose', 'draw'];
    for (const r of all) expect(REACTION_POSES[r]).toBeTruthy();
    expect(REACTION_POSES.turn).not.toEqual(REACTION_POSES.idle);
    expect(REACTION_TEXT.capture).toBe('Tembak!');
    expect(REACTION_TEXT.extra).toBe('Main lagi!');
    const [look] = boardPlayerLooks(DEFAULT_CHOICE, 1);
    const active = renderToStaticMarkup(<BoardPlayer look={look} name="Kamu" reaction="turn" active left={false} />);
    expect(active).toContain('Giliran');
    expect(active).toContain('data-active="1"');
    expect(active).toContain('data-flat-character="sumatera-selatan:');
    const idle = renderToStaticMarkup(<BoardPlayer look={look} name="Kamu" reaction="capture" active={false} left={false} />);
    expect(idle).toContain('Tembak!');
    expect(idle).toContain('invisible');
    // decorative for screen readers: the live message says it
    expect(idle).toContain('aria-hidden="true"');
  });
});
