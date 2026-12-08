'use client';

/**
 * "Kalibrasi" of Lagu Daerah (Phase 42): 4 kendang beats to listen to, then 8 to tap along with (the big button, Space
 * or D F J K). The beats are scheduled to be HEARD at known performance.now() moments (the song clock's heard time), so
 * the median tap − beat difference is this device's whole input + output delay; it is stored in the game's settings and
 * taken off every tap (lib/games/lagu-daerah/calibration.ts). Without sound the beats are a pulsing circle drawn for the
 * moment the frame is shown. Reduced motion: the circle only changes colour.
 */
import { useEffect, useRef, useState } from 'react';
import { DemoDialog } from '@/components/jelajah/DemoDialog';
import { CALIBRATION, calibrationResult, type CalibrationResult } from '@/lib/games/lagu-daerah/calibration';
import { CALIBRATION_TEXT as T } from '@/lib/games/lagu-daerah/texts';
import type { LaguSound } from './use-lagu-sound';

type Phase = 'idle' | 'listen' | 'tap' | 'done' | 'failed';

interface Props {
  open: boolean;
  onClose: () => void;
  sound: LaguSound;
  reducedMotion: boolean;
  stored: number | null;
  /** Called with the new offset (ms) after a calibration, or null after "Hapus kalibrasi". */
  onChange: (offsetMs: number | null) => void;
}

const BEAT_MS = CALIBRATION.beat * 1000;
const TAP_KEYS = new Set(['d', 'f', 'j', 'k', ' ']);

export function CalibrationSheet({ open, onClose, sound, reducedMotion, stored, onChange }: Props) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [result, setResult] = useState<CalibrationResult | null>(null);
  const [taps, setTaps] = useState(0);
  const beatsRef = useRef<number[]>([]);
  const tapsRef = useRef<number[]>([]);
  const pulseRef = useRef<HTMLDivElement>(null);
  const runRef = useRef(0);

  useEffect(() => {
    if (!open) runRef.current += 1;
  }, [open]);

  const start = () => {
    sound.api.current?.unlock();
    const run = (runRef.current += 1);
    const t0 = performance.now() + 700;
    const n = CALIBRATION.listen + CALIBRATION.tap;
    beatsRef.current = Array.from({ length: n }, (_, i) => t0 + i * BEAT_MS);
    tapsRef.current = [];
    setTaps(0);
    setResult(null);
    setPhase('listen');
    // the beats, scheduled to be HEARD at those moments, each about 0.3 s ahead (Phase 43: a phone's context may only
    // start playing after this tap, so nothing is scheduled before it really plays; a beat that cannot be heard in time
    // is skipped, the pulsing circle still shows it)
    const scheduled = new Set<number>();
    const scheduleBeats = (now: number) => {
      const api = sound.api.current;
      beatsRef.current.forEach((at, i) => {
        if (scheduled.has(i) || at - now > 300) return;
        scheduled.add(i);
        if (at < now + 15) return;
        const when = api?.heard(at);
        if (when !== null && when !== undefined) api?.play({ ref: { id: i % 4 === 0 ? 'dang' : 'tak' }, gain: 0.45, bus: 'sfx' }, when);
      });
    };
    let last = performance.now();
    let frame = 1 / 60;
    let shownBeat = -1;
    const tick = (now: number) => {
      if (runRef.current !== run) return;
      scheduleBeats(performance.now());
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
        if (r) onChange(r.offsetMs);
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
      if (e.repeat || !TAP_KEYS.has(e.key.toLowerCase())) return;
      e.preventDefault();
      tap(e.timeStamp);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // tap only reads refs and the phase
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, phase]);

  const running = phase === 'listen' || phase === 'tap';
  const soundOn = sound.status === 'on';

  return (
    <DemoDialog open={open} onClose={onClose} title={T.title}>
      <div className="space-y-3 text-sm leading-relaxed" data-testid="lagu-calibration" data-phase={phase}>
        <p>{T.intro}</p>
        {!soundOn && <p className="rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">{T.noSound}</p>}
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
          data-testid="lagu-calibration-pad"
        >
          <div ref={pulseRef} className="h-14 w-14 rounded-full border-4 border-brand-brown bg-brand-cream transition-colors duration-75 data-[on='1']:bg-brand-amber" aria-hidden />
          <span>{running ? (phase === 'listen' ? T.listen : `${T.tap} (${taps})`) : phase === 'idle' ? T.start : T.retry}</span>
        </button>
        <p aria-live="polite" className="min-h-[1.5rem] text-center font-semibold" data-testid="lagu-calibration-result">
          {phase === 'done' && result ? T.done(result.offsetMs, result.matched) : phase === 'failed' ? T.failed : ''}
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground" data-testid="lagu-calibration-current">
            {T.current(stored)}
          </span>
          {stored !== null && (
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setPhase('idle');
                setResult(null);
              }}
              className="min-h-[44px] rounded-xl border border-border px-3 text-xs font-semibold hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              data-testid="lagu-calibration-reset"
            >
              {T.reset}
            </button>
          )}
        </div>
      </div>
    </DemoDialog>
  );
}
