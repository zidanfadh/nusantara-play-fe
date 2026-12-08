'use client';

/**
 * Lagu Daerah (Phase 42), the seventh game hosted on the site, built like the others: public, no login, nothing recorded
 * or sent anywhere; only the local settings (province, song, difficulty, lyrics, Mode dengar, this device's
 * calibration), "tutorial seen" and the best score per song and mode stay in this browser. Song select → song (LaguPlay)
 * → end screen. `?provinsi=<slug>` preselects the province (one without a song shows "segera hadir" and keeps Jawa
 * Tengah's song), `?from=` adds the allowlisted back link, `?debug=1` adds the fps overlay and the test hook
 * `window.__nlLagu`.
 */
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import { ArrowLeft, BookOpen, Info, ListMusic, RotateCcw } from 'lucide-react';
import { SoundControls } from '@/components/audio/SoundControls';
import { FlatCharacter } from '@/components/character/FlatCharacter';
import { useCharacterChoice } from '@/lib/character/use-character-choice';
import { backLinkFor } from '@/lib/games/lagu-daerah/from-link';
import { DEFAULT_SONG, loadSettings, markCalibrationSuggested, markTutorialSeen, shouldSuggestCalibration, parseProvinceParam, playModeOf, readBest, saveSettings, tutorialSeen, type LaguSettings } from '@/lib/games/lagu-daerah/settings';
import { songBySlug, songsOf } from '@/lib/games/lagu-daerah/songs';
import { PROVINCE_NAMES, UI } from '@/lib/games/lagu-daerah/texts';
import { useReducedMotion } from '@/lib/jelajah/use-reduced-motion';
import { CalibrationSheet } from './CalibrationSheet';
import { AboutSongSheet, RulesSheet } from './InfoSheets';
import { LaguPlay } from './LaguPlay';
import { SongSelect } from './SongSelect';
import { useLaguSound } from './use-lagu-sound';

const noopSubscribe = () => () => {};

function newSeed(): number {
  return Math.floor(Math.random() * 4294967296) | 0;
}

const iconButton =
  'inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring';

/** A song that exists, else the province's first, else the default one. */
function validSong(s: LaguSettings): LaguSettings {
  if (songBySlug(s.song)?.source.province === s.province) return s;
  const own = songsOf(s.province)[0];
  if (own) return { ...s, song: own.slug };
  const def = songBySlug(DEFAULT_SONG)!;
  return { ...s, province: def.source.province, song: def.source.slug };
}

export function LaguDaerahGame() {
  const params = useSearchParams();
  const back = backLinkFor(params.get('from'));
  const debug = params.get('debug') === '1';
  const requested = parseProvinceParam(params.get('provinsi'));
  const requestedSoon = requested && !songsOf(requested).length ? requested : null;
  const reducedMotion = useReducedMotion();
  const { choice: character } = useCharacterChoice();
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);

  const [settings, setSettingsState] = useState<LaguSettings>(() => {
    const stored = loadSettings();
    return validSong(requested && songsOf(requested).length ? { ...stored, province: requested } : stored);
  });
  const [running, setRunning] = useState<LaguSettings>(settings);
  const [phase, setPhase] = useState<'start' | 'play'>('start');
  const [seed, setSeed] = useState(0);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [calOpen, setCalOpen] = useState(false);
  const [withTutorial, setWithTutorial] = useState(false);
  const [bestTick, setBestTick] = useState(0);
  const sound = useLaguSound();
  // Phase 43: suggest the calibration once on a touch device (read after mount: no server/client mismatch)
  const touch = useSyncExternalStore(noopSubscribe, () => typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches, () => false);
  const [suggestDone, setSuggestDone] = useState(false);
  const suggestCalibration = !suggestDone && shouldSuggestCalibration(touch, settings.offsetMs);
  const dismissSuggestion = () => {
    markCalibrationSuggested();
    setSuggestDone(true);
  };

  const setSettings = (s: LaguSettings) => {
    const v = validSong(s);
    setSettingsState(v);
    saveSettings(v);
  };
  const start = (s: LaguSettings = settings) => {
    sound.api.current?.unlock();
    setRunning(s);
    setWithTutorial(!tutorialSeen());
    setSeed(newSeed());
    setPhase('play');
  };

  if (!mounted) return <div className="h-[calc(100dvh-4rem-1px)]" aria-busy="true" />;

  const shown = phase === 'play' ? running : settings;
  const song = songBySlug(shown.song) ?? songBySlug(DEFAULT_SONG)!;
  const backEl = back ? (
    <Link
      href={back.href}
      prefetch={false}
      data-testid="lagu-back"
      className="mb-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden /> {back.label}
    </Link>
  ) : null;

  const sheets = (
    <>
      <RulesSheet open={rulesOpen} onClose={() => setRulesOpen(false)} mode={playModeOf(shown)} />
      <AboutSongSheet open={aboutOpen} onClose={() => setAboutOpen(false)} song={song} />
      <CalibrationSheet
        open={calOpen}
        onClose={() => setCalOpen(false)}
        sound={sound}
        reducedMotion={reducedMotion}
        stored={settings.offsetMs}
        onChange={(ms) => setSettings({ ...settings, offsetMs: ms })}
      />
    </>
  );

  if (phase === 'start') {
    return (
      <>
        <SongSelect
          key={bestTick}
          settings={settings}
          onSettings={setSettings}
          onStart={() => start()}
          onRules={() => setRulesOpen(true)}
          onAbout={() => setAboutOpen(true)}
          onCalibrate={() => {
            if (suggestCalibration) dismissSuggestion();
            setCalOpen(true);
          }}
          suggestCalibration={suggestCalibration}
          onDismissSuggestion={dismissSuggestion}
          best={readBest(settings.song, playModeOf(settings))}
          requestedSoon={requestedSoon}
          backLink={backEl}
          player={<FlatCharacter province={settings.province} gender={character.gender} skinTone={character.skinTone} crop="bust" className="h-16 w-16 shrink-0 rounded-full bg-primary/10" label={UI.player} />}
        />
        {sheets}
      </>
    );
  }

  const title = back ? (
    <Link
      href={back.href}
      prefetch={false}
      data-testid="lagu-back"
      className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden /> <span className="short:sr-only">{back.label}</span>
    </Link>
  ) : (
    <h1 className="truncate px-1 text-lg font-extrabold text-primary-text short:sr-only">
      {song.source.title} <span className="text-sm font-semibold text-muted-foreground">· {PROVINCE_NAMES[song.source.province]}</span>
    </h1>
  );
  const choose = () => {
    setBestTick((t) => t + 1);
    setPhase('start');
  };
  const tools = (
    <div className="ml-auto flex items-center gap-0.5">
      <SoundControls status={sound.status} onToggle={sound.toggle} onEnable={sound.enable} variant="site" />
      <button type="button" onClick={() => setRulesOpen(true)} className={iconButton} aria-label={UI.rules} title={UI.rules}>
        <BookOpen className="h-5 w-5" aria-hidden />
      </button>
      <button type="button" onClick={() => setAboutOpen(true)} className={iconButton} aria-label={UI.about} title={UI.about}>
        <Info className="h-5 w-5" aria-hidden />
      </button>
      <button type="button" onClick={() => start(running)} className={iconButton} aria-label={UI.restart} title={UI.restart} data-testid="lagu-restart">
        <RotateCcw className="h-5 w-5" aria-hidden />
      </button>
      <button type="button" onClick={choose} className={iconButton} aria-label={UI.settingsAria} title={UI.settings}>
        <ListMusic className="h-5 w-5" aria-hidden />
      </button>
    </div>
  );

  return (
    <div className="relative mx-auto flex h-[calc(100dvh-4rem-1px)] w-full max-w-6xl flex-col px-2 pb-1 pt-1 sm:px-4" data-testid="lagu-game" data-reduced-motion={reducedMotion ? '1' : '0'}>
      <LaguPlay
        key={seed}
        settings={running}
        song={song}
        seed={seed}
        character={character}
        reducedMotion={reducedMotion}
        debug={debug}
        liteParam={params.get('lite')}
        dprParam={params.get('dpr')}
        stageDprParam={params.get('sdpr')}
        diagnostics={params.get('diag') !== '0'}
        dialogOpen={rulesOpen || aboutOpen || calOpen}
        showTutorial={withTutorial}
        onTutorialDone={() => {
          markTutorialSeen();
          setWithTutorial(false);
        }}
        sound={sound.api}
        title={title}
        tools={tools}
        onRestart={() => start(running)}
        onChoose={choose}
        onAbout={() => setAboutOpen(true)}
      />
      {sheets}
    </div>
  );
}
