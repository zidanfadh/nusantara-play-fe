'use client';

/**
 * Dapur Rasa (Phase 39), the fourth game hosted on the site, built like congklak, gasing and egrang: public, no login,
 * nothing recorded or sent anywhere; only the local settings (province, difficulty), "tutorial seen" and the best score
 * per province and difficulty stay in this browser. Start screen → round (DapurRasaPlay: engine, canvas, controls) →
 * end screen. `?provinsi=<slug>` preselects the warung (default: the last chosen, else Jawa Tengah), `?from=` adds the
 * allowlisted back link, `?debug=1` adds the fps overlay and the test hook `window.__nlDapur`.
 */
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import { ArrowLeft, BookOpen, RotateCcw, Settings2, Soup } from 'lucide-react';
import { SoundControls } from '@/components/audio/SoundControls';
import { FlatCharacter } from '@/components/character/FlatCharacter';
import { useCharacterChoice } from '@/lib/character/use-character-choice';
import { backLinkFor } from '@/lib/games/dapur-rasa/from-link';
import { loadSettings, markTutorialSeen, parseProvinceParam, readBest, saveSettings, tutorialSeen, type DapurSettings } from '@/lib/games/dapur-rasa/settings';
import { GAME_TITLE, MENUS, UI } from '@/lib/games/dapur-rasa/texts';
import { useReducedMotion } from '@/lib/jelajah/use-reduced-motion';
import { DapurRasaPlay } from './DapurRasaPlay';
import { MenuSheet, RulesSheet } from './InfoSheets';
import { StartScreen } from './StartScreen';
import { useDapurSound } from './use-dapur-sound';

const noopSubscribe = () => () => {};

function newSeed(): number {
  return Math.floor(Math.random() * 4294967296) | 0;
}

const iconButton =
  'inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export function DapurRasaGame() {
  const params = useSearchParams();
  const back = backLinkFor(params.get('from'));
  const debug = params.get('debug') === '1';
  const preselect = parseProvinceParam(params.get('provinsi'));
  const reducedMotion = useReducedMotion();
  const { choice: character } = useCharacterChoice();
  // Settings come from localStorage, so the page renders only after hydration (like the other games).
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);

  const [settings, setSettingsState] = useState<DapurSettings>(() => {
    const stored = loadSettings();
    return preselect ? { ...stored, province: preselect } : stored;
  });
  const [running, setRunning] = useState<DapurSettings>(settings);
  const [phase, setPhase] = useState<'start' | 'play'>('start');
  const [seed, setSeed] = useState(0);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [withTutorial, setWithTutorial] = useState(false);
  const sound = useDapurSound(MENUS[phase === 'play' ? running.province : settings.province].stations);

  const setSettings = (s: DapurSettings) => {
    setSettingsState(s);
    saveSettings(s);
  };
  const start = (s: DapurSettings = settings) => {
    sound.api.current?.unlock();
    setRunning(s);
    setWithTutorial(!tutorialSeen());
    setSeed(newSeed());
    setPhase('play');
  };

  if (!mounted) return <div className="h-[calc(100dvh-4rem-1px)]" aria-busy="true" />;

  const shown = phase === 'play' ? running : settings;
  const backEl = back ? (
    <Link
      href={back.href}
      prefetch={false}
      data-testid="dapur-back"
      className="mb-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden /> {back.label}
    </Link>
  ) : null;

  const sheets = (
    <>
      <RulesSheet open={rulesOpen} onClose={() => setRulesOpen(false)} difficulty={shown.difficulty} />
      <MenuSheet open={menuOpen} onClose={() => setMenuOpen(false)} province={shown.province} />
    </>
  );

  if (phase === 'start') {
    return (
      <>
        <StartScreen
          settings={settings}
          onSettings={setSettings}
          onStart={() => start()}
          onRules={() => setRulesOpen(true)}
          onMenu={() => setMenuOpen(true)}
          best={readBest(settings.province, settings.difficulty)}
          backLink={backEl}
          cook={<FlatCharacter province={settings.province} gender={character.gender} skinTone={character.skinTone} crop="bust" className="h-16 w-16 shrink-0 rounded-full bg-primary/10" label={UI.cook} />}
        />
        {sheets}
      </>
    );
  }

  const title = back ? (
    <Link
      href={back.href}
      prefetch={false}
      data-testid="dapur-back"
      className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden /> <span className="short:sr-only">{back.label}</span>
    </Link>
  ) : (
    <h1 className="truncate px-1 text-lg font-extrabold text-primary-text short:sr-only">
      {GAME_TITLE} <span className="text-sm font-semibold text-muted-foreground">· {MENUS[running.province].provinceName}</span>
    </h1>
  );
  const tools = (
    <div className="ml-auto flex items-center gap-0.5">
      <SoundControls status={sound.status} onToggle={sound.toggle} onEnable={sound.enable} variant="site" />
      <button type="button" onClick={() => setRulesOpen(true)} className={iconButton} aria-label={UI.rules} title={UI.rules}>
        <BookOpen className="h-5 w-5" aria-hidden />
      </button>
      <button type="button" onClick={() => setMenuOpen(true)} className={iconButton} aria-label={UI.menu} title={UI.menu}>
        <Soup className="h-5 w-5" aria-hidden />
      </button>
      <button type="button" onClick={() => start(running)} className={iconButton} aria-label={UI.restart} title={UI.restart} data-testid="dapur-restart">
        <RotateCcw className="h-5 w-5" aria-hidden />
      </button>
      <button type="button" onClick={() => setPhase('start')} className={iconButton} aria-label={UI.settingsAria} title={UI.settings}>
        <Settings2 className="h-5 w-5" aria-hidden />
      </button>
    </div>
  );

  return (
    <div className="relative mx-auto flex h-[calc(100dvh-4rem-1px)] w-full max-w-6xl flex-col px-2 pb-1 pt-1 sm:px-4" data-testid="dapur-game" data-reduced-motion={reducedMotion ? '1' : '0'}>
      <DapurRasaPlay
        key={seed}
        settings={running}
        seed={seed}
        character={character}
        reducedMotion={reducedMotion}
        debug={debug}
        dialogOpen={rulesOpen || menuOpen}
        showTutorial={withTutorial}
        onTutorialDone={() => {
          markTutorialSeen();
          setWithTutorial(false);
        }}
        sound={sound.api}
        title={title}
        tools={tools}
        onRestart={() => start(running)}
        onChangeProvince={() => setPhase('start')}
      />
      {sheets}
    </div>
  );
}
