/**
 * A song as the content team submits it: one plain text in the shape of docs/lagu-daerah/FORMAT.md (header lines, then
 * the sections with `not:` / `lirik:` pairs) → a song file's data plus every problem, with the text's line numbers
 * (Phase 42). A developer pastes the result into `songs/<slug>.ts`; the game never parses submissions at runtime. Pure.
 */
import { beatsPerBarOf, parseNotLine, alignLyrics } from './notangka';
import { validateSong, type SongError } from './schema';
import type { OrderItem, ProvinceSlug, SongSectionSource, SongSource, TimeSignature } from './types';

const PROVINCE_BY_NAME: Readonly<Record<string, ProvinceSlug>> = {
  aceh: 'aceh',
  'sumatera selatan': 'sumatera-selatan',
  'kepulauan riau': 'kepulauan-riau',
  'jawa tengah': 'jawa-tengah',
  'sulawesi selatan': 'sulawesi-selatan',
};

const HEADERS: Readonly<Record<string, string>> = {
  judul: 'title',
  provinsi: 'province',
  'nada dasar': 'key',
  birama: 'timeSignature',
  tempo: 'tempo',
  pencipta: 'pencipta',
  'dikaitkan dengan': 'attribution',
  asal: 'origin',
  makna: 'meaning',
  'sumber melodi': 'melodySource',
  'dicek oleh': 'checkedBy',
  'hak pakai': 'rights',
  varian: 'variants',
  urutan: 'order',
};

export interface SubmissionResult {
  source: SongSource;
  errors: SongError[];
}

export function slugOf(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const kindOf = (name: string): OrderItem['kind'] => {
  const n = name.toLowerCase();
  if (n.startsWith('reff') || n.startsWith('refrain')) return 'reff';
  if (n.startsWith('penutup') || n.startsWith('coda')) return 'penutup';
  return 'bait';
};

/** Parses a submission text. Every new submission starts "menunggu tinjauan" with the "perlu dicek" note. */
export function parseSubmission(text: string): SubmissionResult {
  const errors: SongError[] = [];
  const fields: Record<string, string> = {};
  const sections: { id: string; label: string; lines: { not: string; lirik: string; at: number }[] }[] = [];
  let pendingNot: { text: string; at: number } | null = null;
  const lines = text.replace(/\r\n?/g, '\n').split('\n');

  lines.forEach((raw, i) => {
    const n = i + 1;
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const sec = /^\[(.+)\]$/.exec(line);
    if (sec) {
      if (pendingNot) errors.push({ where: `baris ${pendingNot.at}`, message: 'Baris "not:" ini tidak diikuti baris "lirik:".' });
      pendingNot = null;
      const label = sec[1].trim();
      sections.push({ id: slugOf(label) || `bagian-${sections.length + 1}`, label, lines: [] });
      return;
    }
    const kv = /^([A-Za-z ]+):\s*(.*)$/.exec(line);
    if (!kv) {
      errors.push({ where: `baris ${n}`, message: 'Baris ini tidak dikenali. Pakai "Nama: isi", "[Nama bagian]", "not: …" atau "lirik: …".' });
      return;
    }
    const key = kv[1].trim().toLowerCase();
    const value = kv[2].trim();
    if (key === 'not') {
      if (!sections.length) errors.push({ where: `baris ${n}`, message: 'Baris "not:" harus berada di dalam bagian, misalnya setelah [Bait].' });
      if (pendingNot) errors.push({ where: `baris ${pendingNot.at}`, message: 'Baris "not:" ini tidak diikuti baris "lirik:".' });
      pendingNot = { text: value, at: n };
      return;
    }
    if (key === 'lirik') {
      if (!pendingNot) {
        errors.push({ where: `baris ${n}`, message: 'Baris "lirik:" harus tepat di bawah baris "not:".' });
        return;
      }
      sections[sections.length - 1]?.lines.push({ not: pendingNot.text, lirik: value, at: pendingNot.at });
      pendingNot = null;
      return;
    }
    if (key === 'do') {
      fields.key = `Do = ${value.replace(/^=\s*/, '')}`;
      return;
    }
    const field = HEADERS[key];
    if (!field) {
      errors.push({ where: `baris ${n}`, message: `Judul baris "${kv[1].trim()}" tidak dikenal.` });
      return;
    }
    fields[field] = value;
  });
  if (pendingNot) errors.push({ where: `baris ${(pendingNot as { at: number }).at}`, message: 'Baris "not:" ini tidak diikuti baris "lirik:".' });

  const sig = (fields.timeSignature ?? '4/4') as TimeSignature;
  // line errors with the submission's own line numbers
  for (const s of sections)
    for (const l of s.lines) {
      const parsed = parseNotLine(l.not, beatsPerBarOf(sig), l.at);
      for (const e of parsed.errors) errors.push({ where: `baris ${l.at}`, message: e.message, ...(e.col ? { col: e.col } : {}) });
      if (!parsed.errors.length) {
        const al = alignLyrics(parsed.notes, l.lirik, l.at + 1);
        if (al.error) errors.push({ where: `baris ${l.at + 1}`, message: al.error.message });
      }
    }

  const provinceText = (fields.province ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  // an unknown name stays as written, so the schema reports it
  const province = (PROVINCE_BY_NAME[provinceText] ?? provinceText) as ProvinceSlug;
  const seen = new Set<string>();
  const order: OrderItem[] = (fields.order ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
    .map((item) => {
      const m = /^(.+?)\s*(?:\((.+)\))?$/.exec(item)!;
      const name = m[1].trim();
      const section = sections.find((s) => s.label.toLowerCase() === name.toLowerCase());
      const id = section?.id ?? slugOf(name);
      const repeat = seen.has(id);
      seen.add(id);
      return { section: id, label: (m[2] ?? name).trim(), kind: repeat ? 'ulang' : kindOf(name) };
    });

  const source: SongSource = {
    slug: slugOf(fields.title ?? ''),
    title: fields.title ?? '',
    province,
    tempo: Number(fields.tempo),
    timeSignature: sig,
    key: fields.key ?? '',
    sections: sections.map((s): SongSectionSource => ({ id: s.id, label: s.label, lines: s.lines.map(({ not, lirik }) => ({ not, lirik })) })),
    order: order.length ? order : sections.map((s) => ({ section: s.id, label: s.label, kind: kindOf(s.label) })),
    meta: {
      origin: fields.origin ?? '',
      meaning: fields.meaning ?? '',
      pencipta: fields.pencipta ?? '',
      ...(fields.attribution ? { attribution: fields.attribution } : {}),
      melodySource: fields.melodySource ?? '',
      checkedBy: fields.checkedBy && !/^\(?\s*(kosong|-)?\s*\)?$/i.test(fields.checkedBy) ? fields.checkedBy : null,
      curatorStatus: 'menunggu tinjauan',
      checkNote: 'Melodi perlu dicek oleh pemusik/kurator.',
      rights: fields.rights ?? '',
      ...(fields.variants ? { variants: fields.variants.split(';').map((v) => v.trim()).filter(Boolean) } : {}),
    },
  };
  // the field checks of the schema (the line checks above carry the text's own line numbers)
  for (const e of validateSong(source)) if (!/, baris \d+$/.test(e.where)) errors.push(e);
  return { source, errors };
}
