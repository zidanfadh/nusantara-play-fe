'use client';

/**
 * Engklek (Phase 41), the sixth game hosted on the site, built like the others: public, no login, nothing recorded or
 * sent anywhere; only the local settings (province, difficulty, assist), "tutorial seen" and the best score per
 * province and difficulty stay in this browser. Start screen → game (EngklekPlay: engine, canvases, the court, the two big buttons) →
 * end screen. `?provinsi=<slug>` preselects the court's province (default: the last chosen, else Jawa Tengah),
 * `?from=` adds the allowlisted back link, `?debug=1` adds the fps overlay and the test hook `window.__nlEngklek`.
 */
import { useSearchParams } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import { BookOpen, Info, RotateCcw, Settings2 } from 'lucide-react';
import { GameBackLink } from '@/components/games/shared/GameBackLink';
import { SoundControls } from '@/components/audio/SoundControls';
import { FlatCharacter } from '@/components/character/FlatCharacter';
import { useCharacterChoice } from '@/lib/character/use-character-choice';
import { backLinkFor } from '@/lib/games/engklek/from-link';
import { guidedSeen, loadSettings, markGuidedSeen, markTutorialSeen, parseProvinceParam, readBest, saveSettings, tutorialSeen, type EngklekSettings } from '@/lib/games/engklek/settings';
import { GAME_TITLE, PROVINCE_NAMES, UI } from '@/lib/games/engklek/texts';
import { resolveGameBack } from '@/lib/games/game-back';
import { useReducedMotion } from '@/lib/jelajah/use-reduced-motion';
import { EngklekPlay } from './EngklekPlay';
import { AboutSheet, RulesSheet } from './InfoSheets';
import { StartScreen } from './StartScreen';
import { useEngklekSound } from './use-engklek-sound';

const noopSubscribe = () => () => {};

function newSeed(): number {
  return Math.floor(Math.random() * 4294967296) | 0;
}

const iconButton =
  'inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export function EngklekGame() {
  const params = useSearchParams();
  const back = resolveGameBack(backLinkFor(params.get('from')));
  const debug = params.get('debug') === '1';
  const preselect = parseProvinceParam(params.get('provinsi'));
  const reducedMotion = useReducedMotion();
  const { choice: character } = useCharacterChoice();
  // Settings come from localStorage, so the page renders only after hydration (like the other games).
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);

  const [settings, setSettingsState] = useState<EngklekSettings>(() => {
    const stored = loadSettings();
    return preselect ? { ...stored, province: preselect } : stored;
  });
  const [running, setRunning] = useState<EngklekSettings>(settings);
  const [phase, setPhase] = useState<'start' | 'play'>('start');
  // Phase 43: the back link's pause sheet and whether the round has ended (GameBackLink)
  const [backOpen, setBackOpen] = useState(false);
  const [over, setOver] = useState(false);
  const [seed, setSeed] = useState(0);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [withTutorial, setWithTutorial] = useState(false);
  // Phase 43: the guided first turn (first game, or "Main dengan panduan" in "Cara bermain")
  const [guided, setGuided] = useState(false);
  // re-read after every run (the end screen may have stored a new best)
  const [bestTick, setBestTick] = useState(0);
  const sound = useEngklekSound();

  const setSettings = (s: EngklekSettings) => {
    setSettingsState(s);
    saveSettings(s);
  };
  const start = (s: EngklekSettings = settings, withGuide: boolean = !guidedSeen()) => {
    sound.api.current?.unlock();
    setRunning(s);
    setGuided(withGuide);
    // the guided turn replaces the three tutorial cards
    setWithTutorial(!withGuide && !tutorialSeen());
    setSeed(newSeed());
    setOver(false);
    setPhase('play');
  };

  if (!mounted) return <div className="h-[calc(100dvh-4rem-1px)]" aria-busy="true" />;

  const shown = phase === 'play' ? running : settings;
  const backEl = (
    <div className="mb-3">
      <GameBackLink target={back} active={false} open={false} onOpenChange={setBackOpen} onRestart={() => start()} variant="start" testId="engklek-back" />
    </div>
  );

  const sheets = (
    <>
      <RulesSheet
        open={rulesOpen}
        onClose={() => setRulesOpen(false)}
        difficulty={shown.difficulty}
        onGuided={() => {
          setRulesOpen(false);
          start(phase === 'play' ? running : settings, true);
        }}
      />
      <AboutSheet open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </>
  );

  if (phase === 'start') {
    return (
      <>
        <StartScreen
          key={bestTick}
          settings={settings}
          onSettings={setSettings}
          onStart={() => start()}
          onRules={() => setRulesOpen(true)}
          onAbout={() => setAboutOpen(true)}
          best={readBest(settings.province, settings.difficulty)}
          backLink={backEl}
          player={<FlatCharacter province={settings.province} gender={character.gender} skinTone={character.skinTone} crop="bust" className="h-16 w-16 shrink-0 rounded-full bg-primary/10" label={UI.player} />}
        />
        {sheets}
      </>
    );
  }

  const title = (
    <>
      <GameBackLink target={back} active={!over} open={backOpen} onOpenChange={setBackOpen} onRestart={() => start(running)} testId="engklek-back" />
      <h1 className="min-w-0 truncate px-1 text-lg font-extrabold text-primary-text short:sr-only">
        {GAME_TITLE} <span className="text-sm font-semibold text-muted-foreground">· {PROVINCE_NAMES[running.province]}</span>
      </h1>
    </>
  );
  const tools = (
    <div className="ml-auto flex items-center gap-0.5">
      <SoundControls status={sound.status} onToggle={sound.toggle} onEnable={sound.enable} variant="site" />
      <button type="button" onClick={() => setRulesOpen(true)} className={iconButton} aria-label={UI.rules} title={UI.rules}>
        <BookOpen className="h-5 w-5" aria-hidden />
      </button>
      <button type="button" onClick={() => setAboutOpen(true)} className={iconButton} aria-label={UI.about} title={UI.about}>
        <Info className="h-5 w-5" aria-hidden />
      </button>
      <button type="button" onClick={() => start(running)} className={iconButton} aria-label={UI.restart} title={UI.restart} data-testid="engklek-restart">
        <RotateCcw className="h-5 w-5" aria-hidden />
      </button>
      <button
        type="button"
        onClick={() => {
          setBestTick((t) => t + 1);
          setPhase('start');
        }}
        className={iconButton}
        aria-label={UI.settingsAria}
        title={UI.settings}
      >
        <Settings2 className="h-5 w-5" aria-hidden />
      </button>
    </div>
  );

  return (
    <div className="relative mx-auto flex h-[calc(100dvh-4rem-1px)] w-full max-w-6xl flex-col px-2 pb-1 pt-1 sm:px-4" data-testid="engklek-game" data-reduced-motion={reducedMotion ? '1' : '0'}>
      <EngklekPlay
        key={seed}
        settings={running}
        seed={seed}
        character={character}
        reducedMotion={reducedMotion}
        debug={debug}
        dialogOpen={rulesOpen || aboutOpen || backOpen}
        onOver={setOver}
        showTutorial={withTutorial}
        onTutorialDone={() => {
          markTutorialSeen();
          setWithTutorial(false);
        }}
        guided={guided}
        onGuidedDone={() => {
          markGuidedSeen();
          markTutorialSeen();
        }}
        sound={sound.api}
        title={title}
        tools={tools}
        onRestart={() => start(running)}
        onChangeProvince={() => {
          setBestTick((t) => t + 1);
          setPhase('start');
        }}
      />
      {sheets}
    </div>
  );
}
