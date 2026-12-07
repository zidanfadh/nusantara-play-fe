/**
 * Not angka (numbered notation, the way Indonesian school songbooks write songs) → notes (Phase 42). Pure.
 *
 * One `not` line, tokens separated by spaces (docs/lagu-daerah/FORMAT.md has the same rules in Indonesian):
 *
 *   1 … 7     a note (do re mi fa sol la si), one beat
 *   .5        a dot BEFORE the digit: one octave lower (two dots: two octaves)
 *   1.  1'    a dot (or ') AFTER the digit: one octave higher
 *   .         alone: a rest of one beat
 *   -         holds the previous note (or rest) one beat longer
 *   [3 5]     two or more notes sharing ONE beat (the "garis paro" under the notes); inside: notes, `.` and `-`
 *   |         a bar line; every bar between two bar lines must have the time signature's beats. A line that does not
 *             start with `|` may begin with a shorter pickup bar, and one that does not end with `|` may end with a
 *             shorter bar.
 *
 * The lyrics of a line: syllables separated by spaces or hyphens ("Cu-blak cu-blak su-weng"); `_` lets the previous
 * syllable go on over the next note (a melisma). Each NOTE that sounds (not a rest, not a hold) takes one syllable or `_`.
 *
 * Errors are collected (not thrown) with the line and column, in Indonesian, so the content team can fix a whole
 * submission at once.
 */
import type { ParsedNote } from './types';

export interface NotAngkaError {
  /** 1-based line number (the caller's numbering), 0 when not known. */
  line: number;
  /** 1-based column in that line, 0 for the whole line. */
  col: number;
  message: string;
}

export interface ParsedLine {
  notes: ParsedNote[];
  beats: number;
  bars: number;
  errors: NotAngkaError[];
}

const NOTE_RE = /^(\.{0,2})([1-7])(\.{0,2}|'{1,2})$/;

interface Token {
  text: string;
  col: number;
}

/** Splits a line into tokens, keeping `[`, `]` and `|` as their own tokens even without spaces around them. */
function tokenize(text: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === ' ' || c === '\t') {
      i += 1;
      continue;
    }
    if (c === '[' || c === ']' || c === '|') {
      out.push({ text: c, col: i + 1 });
      i += 1;
      continue;
    }
    let j = i;
    while (j < text.length && !' \t[]|'.includes(text[j])) j += 1;
    out.push({ text: text.slice(i, j), col: i + 1 });
    i = j;
  }
  return out;
}

/** A single note / rest / hold token → its parts, or an error message. */
export function parseToken(text: string): { kind: 'note'; degree: number; octave: number } | { kind: 'rest' } | { kind: 'hold' } | { error: string } {
  if (text === '.') return { kind: 'rest' };
  if (text === '-') return { kind: 'hold' };
  const m = NOTE_RE.exec(text);
  if (!m) {
    if (/^[0-9]$/.test(text) || /[089]/.test(text)) return { error: `"${text}" bukan nada: not angka hanya memakai angka 1 sampai 7.` };
    return { error: `"${text}" tidak dikenal. Pakai angka 1–7, "." untuk istirahat, "-" untuk menahan nada, "[ ]" untuk dua nada dalam satu ketukan, "|" untuk garis birama.` };
  }
  const down = m[1].length;
  const up = m[3].length;
  if (down && up) return { error: `"${text}": titik di bawah dan di atas sekaligus tidak bisa; pilih salah satu.` };
  return { kind: 'note', degree: Number(m[2]), octave: up - down };
}

/**
 * Parses one `not` line. `beatsPerBar` from the time signature; `line` is used in error messages only.
 */
export function parseNotLine(text: string, beatsPerBar: number, line = 0): ParsedLine {
  const errors: NotAngkaError[] = [];
  const err = (col: number, message: string) => errors.push({ line, col, message });
  const notes: ParsedNote[] = [];
  const tokens = tokenize(text);
  let beat = 0;
  let bar = 0;
  let barStart = 0;
  /** Bar lines seen so far (the first segment before any `|` is a pickup unless the line starts with `|`). */
  let barLines = 0;
  const startsWithBar = tokens.length > 0 && tokens[0].text === '|';
  const endsWithBar = tokens.length > 0 && tokens[tokens.length - 1].text === '|';

  const place = (kind: ReturnType<typeof parseToken>, col: number, dur: number) => {
    if ('error' in kind) {
      err(col, kind.error);
      beat += dur;
      return;
    }
    if (kind.kind === 'hold') {
      const prev = notes[notes.length - 1];
      if (!prev) err(col, 'Tanda tahan "-" ada di awal baris, padahal belum ada nada yang bisa ditahan.');
      else prev.dur += dur;
    } else if (kind.kind === 'rest') {
      notes.push({ degree: 0, octave: 0, start: beat, dur, bar, col });
    } else {
      if (Math.abs(kind.octave) > 2) err(col, 'Paling banyak dua titik oktaf.');
      notes.push({ degree: kind.degree, octave: kind.octave, start: beat, dur, bar, col });
    }
    beat += dur;
  };

  const closeBar = (col: number, final: boolean) => {
    const len = beat - barStart;
    const firstSegment = barLines === 0 && !startsWithBar;
    const lastSegment = final && !endsWithBar;
    if (len > 1e-9 || (!firstSegment && !lastSegment)) {
      const ok = Math.abs(len - beatsPerBar) < 1e-6;
      const shortAllowed = (firstSegment || lastSegment) && len < beatsPerBar + 1e-6;
      if (!ok && !shortAllowed) {
        err(col, `Birama ${bar + 1} berisi ${fmtBeats(len)} ketukan, seharusnya ${beatsPerBar}.`);
      }
    }
    if (len > 1e-9) bar += 1;
    barStart = beat;
  };

  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (t.text === '|') {
      if (i === 0) {
        barLines += 1;
        continue;
      }
      closeBar(t.col, false);
      barLines += 1;
      continue;
    }
    if (t.text === ']') {
      err(t.col, 'Tanda "]" tanpa "[" pembukanya.');
      continue;
    }
    if (t.text === '[') {
      const items: Token[] = [];
      let j = i + 1;
      while (j < tokens.length && tokens[j].text !== ']') {
        if (tokens[j].text === '[' || tokens[j].text === '|') break;
        items.push(tokens[j]);
        j += 1;
      }
      if (j >= tokens.length || tokens[j].text !== ']') {
        err(t.col, 'Tanda "[" tanpa "]" penutupnya.');
        i = j - 1;
        continue;
      }
      if (items.length < 2) err(t.col, 'Di dalam "[ ]" harus ada paling sedikit dua nada (satu ketukan dibagi).');
      const share = items.length ? 1 / items.length : 1;
      if (!items.length) beat += 1;
      for (const it of items) place(parseToken(it.text), it.col, share);
      i = j;
      continue;
    }
    place(parseToken(t.text), t.col, 1);
  }
  if (beat - barStart > 1e-9 || !endsWithBar) closeBar(text.length + 1, true);
  if (!notes.some((n) => n.degree > 0) && !errors.length) err(0, 'Baris ini tidak berisi nada.');
  return { notes, beats: beat, bars: bar, errors };
}

function fmtBeats(b: number): string {
  return Number.isInteger(b) ? String(b) : b.toFixed(2).replace(/0+$/, '').replace('.', ',');
}

/**
 * The syllables of a lyric line: words split at spaces, then at hyphens (the hyphen stays on the left part for display:
 * "Cu-blak" → "Cu-", "blak"); `_` is a melisma (returned as null: the previous syllable continues).
 */
export function parseLyricLine(text: string): (string | null)[] {
  const out: (string | null)[] = [];
  for (const word of text.trim().split(/\s+/)) {
    if (!word) continue;
    if (word === '_') {
      out.push(null);
      continue;
    }
    const parts = word.split('-');
    parts.forEach((p, i) => {
      if (p === '_') out.push(null);
      else if (p) out.push(i < parts.length - 1 ? `${p}-` : p);
    });
  }
  return out;
}

/**
 * Aligns a line's lyrics to its notes: every sounding note takes one syllable slot (a syllable or `_`). Returns the
 * syllable per note (null for rests and melismas) or an error that says how many are missing or extra.
 */
export function alignLyrics(notes: readonly ParsedNote[], lyric: string, line = 0): { syllables: (string | null)[]; error: NotAngkaError | null } {
  const slots = parseLyricLine(lyric);
  const sounding = notes.filter((n) => n.degree > 0).length;
  if (slots.length !== sounding) {
    const diff = slots.length - sounding;
    const what = diff < 0 ? `kurang ${-diff} suku kata` : `lebih ${diff} suku kata`;
    return {
      syllables: [],
      error: {
        line,
        col: 0,
        message: `Lirik tidak pas dengan nada: ada ${sounding} nada tetapi ${slots.length} suku kata (${what}). Pisahkan suku kata dengan tanda hubung (Cu-blak), pakai "_" bila satu suku kata dinyanyikan di beberapa nada.`,
      },
    };
  }
  if (slots[0] === null) return { syllables: [], error: { line, col: 0, message: 'Lirik tidak boleh diawali "_": belum ada suku kata yang bisa disambung.' } };
  let k = 0;
  const syllables = notes.map((n) => (n.degree > 0 ? slots[k++] : null));
  return { syllables, error: null };
}

/** Beats per bar of a time signature ("4/4" → 4). */
export function beatsPerBarOf(sig: string): number {
  const m = /^(\d)\/(\d)$/.exec(sig);
  return m ? Number(m[1]) : 4;
}

const KEY_SEMITONES: Readonly<Record<string, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const DEGREE_SEMITONES = [0, 2, 4, 5, 7, 9, 11];

/** "Do = C", "Do = Bes", "Do = F#" → semitones above C (0..11), or null. */
export function parseKey(key: string): number | null {
  const m = /^\s*do\s*=\s*([A-Ga-g])(is|#|es|s|b)?\s*$/i.exec(key);
  if (!m) return null;
  let s = KEY_SEMITONES[m[1].toUpperCase()];
  const acc = (m[2] ?? '').toLowerCase();
  if (acc === 'is' || acc === '#') s += 1;
  else if (acc === 'es' || acc === 's' || acc === 'b') s -= 1;
  return (s + 12) % 12;
}

/**
 * Frequency (Hz) of a not angka degree in a key: equal temperament, do in the octave from C4 (261.6 Hz) upwards, so a
 * song in "Do = C" sits around middle C. Degree 0 (a rest) → 0.
 */
export function noteHz(degree: number, octave: number, keySemitones: number): number {
  if (degree < 1 || degree > 7) return 0;
  const midi = 60 + keySemitones + DEGREE_SEMITONES[degree - 1] + 12 * octave;
  return 440 * 2 ** ((midi - 69) / 12);
}
