'use client';

/**
 * The two Congklak players as flat 2D characters (Phase 40; the Phase 38 characters, as static SVG through
 * `FlatCharacter`), each beside the board on its own side (the side of its row and store: the opponent on the left,
 * the player on the right, in both board orientations). Only the look changes: rules, AI and playback are untouched.
 *
 * - Player 1 ("Kamu" / "Pemain 1"): the user's choice (`useCharacterChoice()`, the default character when none is
 *   saved) in Sumatera Selatan's costume (the village whose pavilion opens congklak; a costume, not a claim about where
 *   congklak comes from). Player 2 ("Komputer" / "Pemain 2"): a character from another province, chosen per game from
 *   its seed, with the "alt" headwear.
 * - Reactions: sowing (two alternating arm frames, one per seed), "Tembak!" on a capture and "Main lagi!" on an extra
 *   turn (a speech bubble; the other player looks surprised at a capture), the win (a cheer) and the loss
 *   (disappointment). Whose turn it is shows by pose (a raised hand) AND text (a "Giliran" badge), never colour alone.
 *   The bubbles and the badge are hidden from screen readers: the live message already says it.
 */
import { memo, useMemo } from 'react';
import { FlatCharacter } from '@/components/character/FlatCharacter';
import { cheerPose, disappointedPose, standPose, type FlatPose } from '@/lib/character/flat/svg';
import type { CharacterChoice, Gender, SkinToneId } from '@/lib/character/types';
import { createRng } from '@/lib/games/gasing/random';

/** The player's default costume (the village whose pavilion opens congklak); Phase 41: the visited village's instead. */
export const PLAYER_PROVINCE = 'sumatera-selatan';
const COSTUME_PROVINCES = ['aceh', 'sumatera-selatan', 'kepulauan-riau', 'jawa-tengah', 'sulawesi-selatan'] as const;

export interface PlayerLookSpec {
  province: string;
  gender: Gender;
  skinTone: SkinToneId;
  tint: 'default' | 'alt';
}

/**
 * The two looks of a game: [player 1, player 2]. Player 2 is seeded per game, always from another province than
 * player 1 (`playerProvince`, Phase 41: the visited village's).
 */
export function boardPlayerLooks(choice: CharacterChoice, seed: number, playerProvince: string = PLAYER_PROVINCE): [PlayerLookSpec, PlayerLookSpec] {
  const rng = createRng((seed ^ 0x2c0f) | 0);
  const others = COSTUME_PROVINCES.filter((p) => p !== playerProvince);
  const province = others[Math.floor(rng() * others.length) % others.length];
  const gender: Gender = rng() < 0.5 ? 'laki-laki' : 'perempuan';
  const skinTone = (1 + (Math.floor(rng() * 5) % 5)) as SkinToneId;
  return [
    { province: playerProvince, gender: choice.gender, skinTone: choice.skinTone, tint: 'default' },
    { province, gender, skinTone, tint: 'alt' },
  ];
}

export type BoardReaction = 'idle' | 'turn' | 'sowA' | 'sowB' | 'capture' | 'extra' | 'surprised' | 'win' | 'lose' | 'draw';

const withArms = (p: FlatPose, a: Partial<NonNullable<FlatPose['angles']>>): FlatPose => ({ ...p, angles: { ...p.angles, ...a } });

/** One fixed pose per reaction (so the SVG is rebuilt only when the reaction changes). */
export const REACTION_POSES: Readonly<Record<BoardReaction, FlatPose>> = {
  idle: standPose('neutral'),
  // my turn: a hand raised, ready to pick a hole
  turn: withArms(standPose('neutral'), { upperArmR: 1.15, lowerArmR: 1.5, handR: 0.2 }),
  sowA: withArms(standPose('happy'), { upperArmR: 0.75, lowerArmR: 0.5, upperArmL: -0.15 }),
  sowB: withArms(standPose('happy'), { upperArmL: -0.75, lowerArmL: -0.5, upperArmR: 0.15 }),
  capture: cheerPose(0.12),
  extra: withArms(standPose('happy'), { upperArmR: 2.2, lowerArmR: 0.6, upperArmL: -0.3 }),
  surprised: withArms(standPose('surprised'), { upperArmL: -0.7, upperArmR: 0.7, lowerArmL: -0.6, lowerArmR: 0.6 }),
  win: cheerPose(0.3),
  lose: disappointedPose(0),
  draw: standPose('happy'),
};

export const REACTION_TEXT: Partial<Record<BoardReaction, string>> = {
  capture: 'Tembak!',
  extra: 'Main lagi!',
  win: 'Menang!',
  draw: 'Seri!',
};

interface Props {
  look: PlayerLookSpec;
  name: string;
  reaction: BoardReaction;
  /** It is this player's turn (the badge). */
  active: boolean;
  /** Left of the board (mirrored, looking towards it). */
  left: boolean;
}

export const BoardPlayer = memo(function BoardPlayer({ look, name, reaction, active, left }: Props) {
  const pose = REACTION_POSES[reaction];
  const bubble = REACTION_TEXT[reaction];
  const figure = useMemo(
    () => <FlatCharacter province={look.province} gender={look.gender} skinTone={look.skinTone} headwearTint={look.tint} pose={pose} flip={left} className="h-full w-full" />,
    [look, pose, left],
  );
  return (
    <div className="flex h-full w-[clamp(52px,13vw,150px)] shrink-0 flex-col items-center justify-center" data-testid={`congklak-player-${left ? 1 : 0}`} data-reaction={reaction} data-active={active ? '1' : '0'} aria-hidden>
      {/* the figure takes the height that is left (landscape phones), at most its own aspect ratio's height */}
      <div className="relative flex min-h-0 w-full flex-1 items-center justify-center">
        <div className="relative h-full max-h-[calc(clamp(52px,13vw,150px)*1.6)] w-full">
          {bubble && (
            <span className="absolute left-1/2 top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#2A1A0E] px-2 py-0.5 text-[11px] font-extrabold text-[#F7D36A] shadow sm:text-sm" data-testid="congklak-bubble">
              {bubble}
            </span>
          )}
          {figure}
        </div>
      </div>
      <span className="mt-0.5 max-w-full shrink-0 truncate text-[11px] font-bold sm:text-xs">{name}</span>
      <span className={`mt-0.5 shrink-0 rounded-full px-1.5 text-[10px] font-bold sm:text-[11px] ${active ? 'bg-accent text-accent-foreground' : 'invisible'}`}>Giliran</span>
    </div>
  );
});
