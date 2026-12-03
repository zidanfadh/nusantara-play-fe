'use client';

/**
 * "Kalibrasi ketukan" (Phase 36, optional, Batok): 4 kendang beats to listen to, then 8 to tap along with (a tap on
 * the big button, Space, ← / → or A / L). The median time between each tap and its beat AS HEARD (the beats are
 * scheduled to be heard at known performance.now() moments, like the race's) is stored per browser and taken off
 * every Batok tap in later races (lib/games/egrang/calibration.ts). Without sound the beats are a pulsing circle
 * (drawn for the moment the frame is shown). Reduced motion: the circle only changes colour, it does not grow.
 */
import { useEffect, useRef, useState } from 'react';
import { DemoDialog } from '@/components/jelajah/DemoDialog';
import { CALIBRATION, calibrationResult, clearBeatOffset, readBeatOffset, saveBeatOffset, type CalibrationResult } from '@/lib/games/egrang/calibration';
import { TUNING } from '@/lib/games/egrang/engine';
import { footFromKey } from '@/lib/games/egrang/input';
import { batokPulse } from '@/lib/games/egrang/sound';
import { CALIBRATION_TEXT as T } from '@/lib/games/egrang/texts';
import type { EgrangSound } from './use-egrang-sound';

type Phase = 'idle' | 'listen' | 'tap' | 'done' | 'failed';

interface Props {
  open: boolean;
  onClose: () => void;
  sound: EgrangSound;
  reducedMotion: boolean;
  /** Called with the stored offset after a save or a reset. */
  onChange?: (offsetMs: number) => void;
}

const BEAT_MS = TUNING.batok.beat * 1000;

export function CalibrationSheet({ open, onClose, sound, reducedMotion, onChange }: Props) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [result, setResult] = useState<CalibrationResult | null>(null);
  const [stored, setStored] = useState(() => readBeatOffset());
  const [taps, setTaps] = useState(0);
  const [saved, setSaved] = useState(false);
  const beatsRef = useRef<number[]>([]);
  const tapsRef = useRef<number[]>([]);
  const pulseRef = useRef<HTMLDivElement>(null);
  const runRef = useRef(0);

  // Stop a running calibration when the dialog closes.
  useEffect(() => {
    if (!open) runRef.current += 1;
  }, [open]);

  const start = () => {
    sound.unlockIfBlocked();
    const run = (runRef.current += 1);
    const t0 = performance.now() + 700;
    const n = CALIBRATION.listen + CALIBRATION.tap;
    beatsRef.current = Array.from({ length: n }, (_, i) => t0 + i * BEAT_MS);
    tapsRef.current = [];
    setTaps(0);
    setResult(null);
    setSaved(false);
    setPhase('listen');
    // The beats, scheduled to be HEARD at those moments (output latency compensated).
    beatsRef.current.forEach((at, i) => sound.api.current?.atHeard(at, batokPulse(i % 2 ? 2 : 1)));
    let last = performance.now();
    let frame = 1 / 60;
    let shownBeat = -1;
    const tick = (now: number) => {
      if (runRef.current !== run) return;
      frame += (Math.min(0.05, Math.max(1 / 144, (now - last) / 1000)) - frame) * 0.1;
      last = now;
      const shown = now + frame * 1000;
      const beats = beatsRef.current;
      let k = -1;
      for (let i = 0; i < beats.length; i += 1) if (shown >= beats[i]) k = i;
      if (k !== shownBeat) {
        shownBeat = k;
        if (k === CALIBRATION.listen) setPhase('tap');
      }
      const el = pulseRef.current;
      if (el) {
        const since = k >= 0 ? shown - beats[k] : Infinity;
        const on = since < 140;
        el.dataset.on = on ? '1' : '0';
        el.style.transform = reducedMotion || !on ? 'scale(1)' : `scale(${(1.25 - (since / 140) * 0.25).toFixed(3)})`;
      }
      if (shown > beats[beats.length - 1] + 500) {
        const r = calibrationResult(tapsRef.current, beats.slice(CALIBRATION.listen));
        setResult(r);
        setPhase(r ? 'done' : 'failed');
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  const tap = (ts: number) => {
    if (phase !== 'listen' && phase !== 'tap') return;
    tapsRef.current.push(ts);
    setTaps(tapsRef.current.length);
  };

  useEffect(() => {
    if (!open || (phase !== 'listen' && phase !== 'tap')) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || !(e.code === 'Space' || footFromKey(e.key))) return;
      e.preventDefault();
      tap(e.timeStamp);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // tap only reads refs and the phase
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, phase]);

  const save = () => {
    if (!result) return;
    saveBeatOffset(result.offsetMs);
    const v = readBeatOffset();
    setStored(v);
    setSaved(true);
    onChange?.(v);
  };
  const reset = () => {
    clearBeatOffset();
    setStored(0);
    setSaved(false);
    onChange?.(0);
  };
  const running = phase === 'listen' || phase === 'tap';
  const soundOn = sound.status === 'on';

  return (
    <DemoDialog open={open} onClose={onClose} title={T.title}>
      <div className="space-y-3 text-sm leading-relaxed" data-testid="egrang-calibration" data-phase={phase}>
        <p>{T.intro}</p>
        {!soundOn && <p className="rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">{T.soundOff}</p>}
        <button
          type="button"
          onPointerDown={(e) => {
            if (running) {
              e.preventDefault();
              tap(e.timeStamp);
            }
          }}
          onClick={() => {
            if (!running) start();
          }}
          className="flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-border bg-muted/60 py-5 font-bold focus:outline-none focus-visible:ring-4 focus-visible:ring-ring"
          data-testid="egrang-calibration-pad"
        >
          <div
            ref={pulseRef}
            className="h-14 w-14 rounded-full border-4 border-brand-brown bg-brand-cream transition-colors duration-75 data-[on='1']:bg-brand-amber"
            aria-hidden
          />
          <span>{running ? (phase === 'listen' ? T.listen : `${T.tap} (${taps})`) : phase === 'idle' ? T.start : T.retry}</span>
          {running && <span className="text-xs font-semibold text-muted-foreground">{T.tapArea}</span>}
        </button>
        <p aria-live="polite" className="min-h-[1.5rem] text-center font-semibold" data-testid="egrang-calibration-result">
          {phase === 'done' && result ? T.result(result.offsetMs) : phase === 'failed' ? T.failed : ''}
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground" data-testid="egrang-calibration-current">
            {saved ? `${T.current(stored)} ${T.saved}` : T.current(stored)}
          </span>
          <div className="flex gap-2">
            {stored !== 0 && (
              <button type="button" onClick={reset} className="rounded-xl border border-border px-3 py-2 text-xs font-semibold hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {T.reset}
              </button>
            )}
            {phase === 'done' && result && !saved && (
              <button type="button" onClick={save} className="rounded-xl bg-primary px-4 py-2 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus:outline-none focus-visible:ring-4 focus-visible:ring-ring" data-testid="egrang-calibration-save">
                {T.save}
              </button>
            )}
          </div>
        </div>
      </div>
    </DemoDialog>
  );
}
