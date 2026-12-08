/**
 * The `?debug=1` diagnostics of Lagu Daerah (Phase 43): what a tester on a real phone copies with "Salin info" and
 * sends back. Pure: the page collects a snapshot, this turns it into plain text. No personal data: the user agent's
 * platform part, the audio numbers, the clock's events.
 */

export interface DiagnosticsSnapshot {
  /** performance.now() ms when taken. */
  at: number;
  userAgent: string;
  status: string;
  state: string;
  sampleRate: number | null;
  baseLatency: number | null;
  outputLatency: number | null;
  activeVoices: number;
  maxVoices: number | null;
  peakVoices: number;
  phase: string;
  kind: string;
  song: number | null;
  lite: boolean;
  /** Long tasks in the last 5 s, in total, and the longest (ms). */
  longTasks5s: number;
  longTasksTotal: number;
  longestTaskMs: number;
  fps: number;
  /** Last tap: event → sound heard (ms), null before a tap with sound. */
  tapToSoundMs: number | null;
  offsetMs: number;
  /** Merged audio and clock events, oldest first, at most 20. */
  events: readonly string[];
}

const ms = (s: number | null) => (s === null ? '–' : `${Math.round(s * 1000)} ms`);

export function diagnosticsLines(d: DiagnosticsSnapshot): string[] {
  return [
    `Konteks: ${d.state} (suara ${d.status}) · ${d.sampleRate ?? '–'} Hz`,
    `Latensi: base ${ms(d.baseLatency)} · output ${ms(d.outputLatency)}`,
    `Suara aktif: ${d.activeVoices}/${d.maxVoices ?? '–'} (puncak ${d.peakVoices})${d.lite ? ' · mode ringan' : ''}`,
    `Jam: ${d.phase} · ${d.kind} · lagu ${d.song === null ? '–' : d.song.toFixed(2)} s`,
    `Long task: ${d.longTasks5s} / 5 s (total ${d.longTasksTotal}, terlama ${Math.round(d.longestTaskMs)} ms) · ${d.fps.toFixed(1)} fps`,
    `Ketuk → suara: ${d.tapToSoundMs === null ? '–' : `${Math.round(d.tapToSoundMs)} ms`} · kalibrasi ${d.offsetMs > 0 ? '+' : ''}${Math.round(d.offsetMs)} ms`,
  ];
}

/** The text "Salin info" copies. */
export function diagnosticsText(d: DiagnosticsSnapshot): string {
  return ['Lagu Daerah · info suara', `Perangkat: ${d.userAgent}`, ...diagnosticsLines(d), `Kejadian terakhir (${d.events.length}):`, ...d.events.map((e) => `  ${e}`)].join('\n');
}

/** Merges the sound log ("<ms> <text>") and the clock events into one list, oldest first, the last `max`. */
export function mergeEvents(audio: readonly string[], clock: readonly { at: number; type: string; detail?: string }[], max = 20): string[] {
  const rows: { at: number; text: string }[] = [];
  for (const a of audio) {
    const sp = a.indexOf(' ');
    rows.push({ at: Number(a.slice(0, sp)) || 0, text: a.slice(sp + 1) });
  }
  for (const c of clock) rows.push({ at: c.at, text: `jam ${c.type}${c.detail ? ` (${c.detail})` : ''}` });
  rows.sort((a, b) => a.at - b.at);
  return rows.slice(-max).map((r) => `${(r.at / 1000).toFixed(2)} s ${r.text}`);
}
