/**
 * The song schema of Lagu Daerah (Phase 42): `validateSong` checks a song file (every field, every not angka line, the
 * lyrics' alignment) and `compileSong` turns a valid one into the note list the chart, the karaoke line and the sound use.
 * Errors are Indonesian sentences for the content team (docs/lagu-daerah/FORMAT.md). Pure.
 */
import { alignLyrics, beatsPerBarOf, noteHz, parseKey, parseNotLine, type NotAngkaError } from './notangka';
import type { CuratorStatus, KaraokeLine, ProvinceSlug, SectionSpan, Song, SongNote, SongSource } from './types';

export const SONG_PROVINCES: readonly ProvinceSlug[] = ['aceh', 'sumatera-selatan', 'kepulauan-riau', 'jawa-tengah', 'sulawesi-selatan'];
export const CURATOR_STATUSES: readonly CuratorStatus[] = ['menunggu tinjauan', 'sedang ditinjau', 'disetujui'];
export const TIME_SIGNATURES = ['2/4', '3/4', '4/4'] as const;
export const TEMPO_RANGE = [40, 200] as const;
const ORDER_KINDS = ['bait', 'ulang', 'reff', 'penutup'];

export interface SongError {
  /** Where: a field ("meta.pencipta") or a line ("bait, baris 2"). */
  where: string;
  message: string;
  col?: number;
}

const blank = (v: unknown) => typeof v !== 'string' || !v.trim();

/** Every problem of a song file (empty = valid). */
export function validateSong(src: SongSource): SongError[] {
  const errors: SongError[] = [];
  const e = (where: string, message: string, col?: number) => errors.push({ where, message, ...(col ? { col } : {}) });
  if (blank(src.slug) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(src.slug)) e('slug', 'Slug harus huruf kecil, angka dan tanda hubung (contoh: cublak-cublak-suweng).');
  if (blank(src.title)) e('title', 'Judul lagu wajib diisi.');
  if (!SONG_PROVINCES.includes(src.province)) e('province', `Provinsi "${String(src.province)}" belum ada di permainan (pilihan: ${SONG_PROVINCES.join(', ')}).`);
  if (typeof src.tempo !== 'number' || !Number.isFinite(src.tempo) || src.tempo < TEMPO_RANGE[0] || src.tempo > TEMPO_RANGE[1]) e('tempo', `Tempo harus angka antara ${TEMPO_RANGE[0]} dan ${TEMPO_RANGE[1]} ketukan per menit.`);
  if (!(TIME_SIGNATURES as readonly string[]).includes(src.timeSignature)) e('timeSignature', `Birama harus salah satu dari ${TIME_SIGNATURES.join(', ')}.`);
  if (parseKey(src.key) === null) e('key', `Nada dasar "${src.key}" tidak dikenali. Tulis seperti "Do = C" atau "Do = G".`);
  const ids = new Set<string>();
  if (!src.sections?.length) e('sections', 'Lagu harus punya paling sedikit satu bagian (misalnya [Bait]).');
  const bpb = beatsPerBarOf(src.timeSignature);
  for (const s of src.sections ?? []) {
    if (blank(s.id) || blank(s.label)) e('sections', 'Setiap bagian perlu id dan nama.');
    if (ids.has(s.id)) e(`bagian ${s.id}`, 'Id bagian dipakai dua kali.');
    ids.add(s.id);
    if (!s.lines?.length) e(`bagian ${s.id}`, 'Bagian ini tidak berisi baris.');
    (s.lines ?? []).forEach((l, i) => {
      const where = `${s.label || s.id}, baris ${i + 1}`;
      const parsed = parseNotLine(l.not ?? '', bpb, i + 1);
      for (const pe of parsed.errors) e(where, pe.message, pe.col || undefined);
      if (!parsed.errors.length) {
        const al = alignLyrics(parsed.notes, l.lirik ?? '', i + 1);
        if (al.error) e(where, al.error.message);
      }
    });
  }
  if (!src.order?.length) e('order', 'Urutan bagian (order) wajib diisi.');
  for (const o of src.order ?? []) {
    if (!ids.has(o.section)) e('order', `Urutan menyebut bagian "${o.section}" yang tidak ada.`);
    if (blank(o.label)) e('order', 'Setiap urutan perlu nama yang ditampilkan.');
    if (!ORDER_KINDS.includes(o.kind)) e('order', `Jenis urutan "${String(o.kind)}" tidak dikenal (${ORDER_KINDS.join(', ')}).`);
  }
  const m = src.meta;
  if (!m) e('meta', 'Keterangan lagu (meta) wajib diisi.');
  else {
    if (blank(m.origin)) e('meta.origin', 'Asal lagu wajib diisi.');
    if (blank(m.meaning)) e('meta.meaning', 'Makna lagu dalam kata sederhana wajib diisi.');
    if (blank(m.pencipta)) e('meta.pencipta', 'Pencipta wajib diisi ("Tradisional / NN" untuk lagu tradisional).');
    if (blank(m.melodySource)) e('meta.melodySource', 'Sumber melodi wajib diisi (buku lagu dan edisinya, pemusik, atau "ditulis dari ingatan").');
    if (blank(m.rights)) e('meta.rights', 'Hak pakai wajib diisi (lagu tradisional tanpa pencipta yang masih hidup, atau izin tertulis).');
    if (!CURATOR_STATUSES.includes(m.curatorStatus)) e('meta.curatorStatus', `Status kurator harus salah satu dari: ${CURATOR_STATUSES.join(', ')}.`);
    if (m.curatorStatus !== 'disetujui' && blank(m.checkNote)) e('meta.checkNote', 'Lagu yang belum disetujui perlu catatan pengecekan (contoh: "Melodi perlu dicek oleh pemusik/kurator.").');
    if (m.curatorStatus === 'disetujui' && blank(m.checkedBy)) e('meta.checkedBy', 'Lagu yang disetujui harus mencatat siapa yang mengecek melodinya.');
  }
  return errors;
}

/** Turns a VALID song file into the playable song (throws on an invalid one: run `validateSong` first). */
export function compileSong(src: SongSource): Song {
  const errors = validateSong(src);
  if (errors.length) throw new Error(`Lagu "${src.title}" tidak valid: ${errors.map((x) => `${x.where}: ${x.message}`).join(' · ')}`);
  const bpb = beatsPerBarOf(src.timeSignature);
  const spb = 60 / src.tempo;
  const key = parseKey(src.key) ?? 0;
  const notes: SongNote[] = [];
  const lines: KaraokeLine[] = [];
  const sections: SectionSpan[] = [];
  let beat = 0;
  src.order.forEach((o, orderIdx) => {
    const section = src.sections.find((s) => s.id === o.section)!;
    const sectionStart = beat;
    for (const l of section.lines) {
      const parsed = parseNotLine(l.not, bpb);
      const { syllables } = alignLyrics(parsed.notes, l.lirik);
      const lineIdx = lines.length;
      const shown: string[] = [];
      let sylIdx = -1;
      // the position in the bar: a pickup bar ends at the first full bar's downbeat
      const pickup = parsed.notes.length && parsed.notes[0].bar === 0 && !l.not.trim().startsWith('|') ? barLength(parsed.notes, 0) : 0;
      const firstBarStart = pickup > 0 && pickup < bpb ? pickup - bpb : 0;
      parsed.notes.forEach((n, k) => {
        if (n.degree === 0) return;
        const syl = syllables[k];
        if (syl !== null) {
          sylIdx += 1;
          shown.push(syl);
        }
        const abs = beat + n.start;
        notes.push({
          index: notes.length,
          degree: n.degree,
          octave: n.octave,
          rank: n.octave * 7 + n.degree - 1,
          hz: noteHz(n.degree, n.octave, key),
          beat: abs,
          beats: n.dur,
          time: abs * spb,
          dur: n.dur * spb,
          order: orderIdx,
          line: lineIdx,
          syllable: syl,
          syllableIndex: Math.max(0, sylIdx),
          inBar: ((((n.start - firstBarStart) % bpb) + bpb) % bpb),
        });
      });
      const own = notes.filter((n) => n.line === lineIdx);
      lines.push({ order: orderIdx, syllables: shown, start: own.length ? own[0].time : beat * spb, end: own.length ? own[own.length - 1].time + own[own.length - 1].dur : (beat + parsed.beats) * spb });
      beat += parsed.beats;
    }
    sections.push({ order: orderIdx, label: o.label, kind: o.kind, start: sectionStart * spb, end: beat * spb });
  });
  return { source: src, beatsPerBar: bpb, spb, notes, lines, sections, duration: beat * spb, totalBeats: beat };
}

function barLength(notes: readonly { bar: number; start: number; dur: number }[], bar: number): number {
  let end = 0;
  for (const n of notes) if (n.bar === bar) end = Math.max(end, n.start + n.dur);
  return end;
}

/** Errors of a single not angka line with its lyrics (the editor / tests). */
export function checkLine(not: string, lirik: string, timeSignature = '4/4'): NotAngkaError[] {
  const parsed = parseNotLine(not, beatsPerBarOf(timeSignature), 1);
  if (parsed.errors.length) return parsed.errors;
  const al = alignLyrics(parsed.notes, lirik, 1);
  return al.error ? [al.error] : [];
}
