/** Phase 43: Gasing and Congklak end a match with the gong and the end phrase, synthesized, respecting the mute choice. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GONG_HZ } from '@/lib/audio/pitch';
import { matchEndSoundList, matchEndSounds } from '@/lib/games/end-sound';

const src = (p: string) => readFileSync(p, 'utf8');

describe('match end sound', () => {
  it('the gong first, then a rising saron phrase (win), falling bonang (lose) or saron + bonang on one note (draw)', () => {
    for (const r of ['win', 'lose', 'draw'] as const) {
      const s = matchEndSounds(r);
      expect(s[0].ref).toEqual({ id: 'gong', hz: GONG_HZ });
      expect(s[0].delay).toBe(0);
      for (let i = 1; i < s.length; i += 1) expect(s[i].delay).toBeGreaterThan(s[i - 1].delay);
    }
    const hz = (r: 'win' | 'lose' | 'draw') => matchEndSounds(r).slice(1).map((x) => (x.ref as { hz: number }).hz);
    const win = hz('win');
    const lose = hz('lose');
    expect(matchEndSounds('win').slice(1).every((x) => x.ref.id === 'saron')).toBe(true);
    expect(matchEndSounds('lose').slice(1).every((x) => x.ref.id === 'bonang')).toBe(true);
    for (let i = 1; i < win.length; i += 1) expect(win[i]).toBeGreaterThan(win[i - 1]);
    for (let i = 1; i < lose.length; i += 1) expect(lose[i]).toBeLessThan(lose[i - 1]);
    expect(new Set(hz('draw')).size).toBe(1);
    expect(matchEndSoundList()[0]).toEqual({ id: 'gong', hz: GONG_HZ });
  });

  it('both games play it through their sound players; the audio runtime loads only dynamically and the mute key is the shared one', () => {
    // Phase 45: the Phase 43 hook (use-match-end-sound.ts) is replaced by the games' own sound (use-game-sound.ts)
    const hook = src('components/games/shared/use-game-sound.ts');
    expect(hook).toContain("import('@/lib/audio/runtime')");
    expect(hook).not.toMatch(/from '@\/lib\/audio\/runtime'/);
    expect(src('components/games/gasing/GasingArena.tsx')).toContain("call('end', m.winner");
    expect(src('components/games/congklak/CongklakGame.tsx')).toContain("call('end', result)");
    for (const p of ['lib/games/congklak/sound-player.ts', 'lib/games/gasing/sound-player.ts']) expect(src(p)).toContain('matchEndSounds(result)');
    // the session (createSoundSession) reads np_sound_muted_v1: muted = no AudioContext
    expect(src('lib/audio/mute.ts')).toContain('np_sound_muted_v1');
  });
});
