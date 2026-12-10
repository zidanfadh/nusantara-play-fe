/**
 * Phase 43: the end of a Gasing or Congklak match sounds like the other games' ends: the gong, then the end phrase the
 * other games use (Egrang / Engklek: rising saron notes for a win, two falling bonang notes for a loss) and, for a
 * draw, one saron note answered by the same note on the bonang. Pure; since Phase 45 each game's sound
 * player plays it (lib/games/congklak/sound-player.ts, lib/games/gasing/sound-player.ts); synthesized by lib/audio.
 */
import type { SoundRef } from '@/lib/audio/core';
import { bemStep, GONG_HZ } from '@/lib/audio/pitch';

export type MatchResult = 'win' | 'lose' | 'draw';

export interface EndSound {
  ref: SoundRef;
  gain: number;
  /** Seconds after the end moment. */
  delay: number;
  wet: number;
}

const GONG: SoundRef = { id: 'gong', hz: GONG_HZ };
/** The same notes as Egrang's and Engklek's end phrases. */
const WIN_NOTES = [bemStep(5), bemStep(7), bemStep(9)];
const LOSE_NOTES = [bemStep(4), bemStep(2)];
const DRAW_NOTE = bemStep(5);

export function matchEndSounds(result: MatchResult): EndSound[] {
  const gong: EndSound = { ref: GONG, gain: 0.48, delay: 0, wet: 0.3 };
  if (result === 'win') {
    return [gong, ...WIN_NOTES.map((hz, i) => ({ ref: { id: 'saron' as const, hz }, gain: 0.28, delay: 0.25 + i * 0.16, wet: 0.3 }))];
  }
  if (result === 'lose') {
    return [gong, ...LOSE_NOTES.map((hz, i) => ({ ref: { id: 'bonang' as const, hz }, gain: 0.22, delay: 0.3 + i * 0.28, wet: 0.3 }))];
  }
  return [
    gong,
    { ref: { id: 'saron', hz: DRAW_NOTE }, gain: 0.26, delay: 0.25, wet: 0.3 },
    { ref: { id: 'bonang', hz: DRAW_NOTE }, gain: 0.22, delay: 0.55, wet: 0.3 },
  ];
}

/** Every sound the end can play, rendered once per page (gong first). */
export function matchEndSoundList(): SoundRef[] {
  const seen = new Set<string>();
  const out: SoundRef[] = [];
  for (const r of ['win', 'lose', 'draw'] as const) {
    for (const s of matchEndSounds(r)) {
      const key = JSON.stringify(s.ref);
      if (!seen.has(key)) {
        seen.add(key);
        out.push(s.ref);
      }
    }
  }
  return out;
}
