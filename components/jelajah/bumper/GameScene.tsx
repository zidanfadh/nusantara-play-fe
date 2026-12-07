'use client';

import { Gamepad2, Play } from 'lucide-react';
import { GAME_TEXTS, JELAJAH_GAMES, type JelajahGame } from '@/lib/games/links';
import { SceneLayout } from './SceneLayout';

export const GAME_SCENE_TEXT = 'Main congklak, gasing, egrang, Dapur Rasa, Galasin, engklek, dan Lagu Daerah langsung di sini, tanpa masuk akun.';

/**
 * Scene 4 (Phase 16 placeholder; Phase 17: the first hosted game; Phase 23: one button per hosted game). Each
 * button ("Main Congklak", "Main Gasing", "Main Egrang", Phase 39 "Main Dapur Rasa", Phase 40 "Main Galasin") ends the
 * bumper and opens that game (the bumper passes `onPlay`). Phase 40: five buttons: one row from `lg` (1440x900),
 * wrapping into centred rows below that, two columns on phones (an odd last one spans both). Phase 41: six buttons
 * ("Main Engklek"): still one row from `lg`, three tidy rows of two on phones. Phase 42: seven buttons ("Main Lagu
 * Daerah"): phones keep two columns (the last spans both), from `md` three columns (3 + 3 + 1, the last spans the row),
 * from `xl` one row. The scene settles quickly (`quick`, about 0.45 s) so its final colours are there at once.
 * Every button carries `data-bumper-action`, so Enter presses it instead of advancing the bumper.
 */
export function GameScene({ onPlay }: { onPlay?: (game: JelajahGame) => void }) {
  return (
    <SceneLayout
      dense
      quick
      kicker="Main game tradisional"
      title="Main langsung di browser"
      text={GAME_SCENE_TEXT}
      visual={
        <div className="relative mx-auto flex h-28 w-28 items-center justify-center rounded-3xl bg-primary/10 md:h-36 md:w-36">
          <Gamepad2 className="h-14 w-14 text-primary md:h-16 md:w-16" aria-hidden />
        </div>
      }
    >
      {onPlay && (
        <div className="mx-auto grid w-full max-w-sm grid-cols-2 gap-2 sm:max-w-none md:grid-cols-3 xl:flex xl:flex-nowrap xl:justify-center" data-testid="bumper-games">
          {JELAJAH_GAMES.map((game) => (
            <button
              key={game}
              type="button"
              data-bumper-action
              data-testid={`bumper-play-${game}`}
              onClick={(e) => {
                e.stopPropagation();
                onPlay(game);
              }}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl bg-primary px-3 py-2.5 text-sm font-bold text-primary-foreground shadow-lg transition-colors last:odd:col-span-2 hover:bg-primary/90 focus:outline-none focus-visible:ring-4 focus-visible:ring-ring sm:gap-2 sm:py-3 md:last:odd:col-span-3 xl:px-4 xl:text-base"
            >
              <Play className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden /> {GAME_TEXTS[game].play}
            </button>
          ))}
        </div>
      )}
    </SceneLayout>
  );
}
