import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { alignLyrics, noteHz, parseKey, parseLyricLine, parseNotLine, parseToken } from '@/lib/games/lagu-daerah/notangka';
import { checkLine, compileSong, validateSong } from '@/lib/games/lagu-daerah/schema';
import { CUBLAK_CUBLAK_SUWENG } from '@/lib/games/lagu-daerah/songs/cublak-cublak-suweng';
import { SONG_SOURCES, songBySlug, songsOf } from '@/lib/games/lagu-daerah/songs';
import { parseSubmission } from '@/lib/games/lagu-daerah/submission';
import type { SongSource } from '@/lib/games/lagu-daerah/types';

const root = fileURLToPath(new URL('../../', import.meta.url));

describe('Lagu Daerah: not angka parser (Phase 42)', () => {
  it('reads notes, octave dots, rests, holds and shared beats', () => {
    expect(parseToken('5')).toEqual({ kind: 'note', degree: 5, octave: 0 });
    expect(parseToken('.5')).toEqual({ kind: 'note', degree: 5, octave: -1 });
    expect(parseToken('..5')).toEqual({ kind: 'note', degree: 5, octave: -2 });
    expect(parseToken('1.')).toEqual({ kind: 'note', degree: 1, octave: 1 });
    expect(parseToken("1'")).toEqual({ kind: 'note', degree: 1, octave: 1 });
    expect(parseToken('.')).toEqual({ kind: 'rest' });
    expect(parseToken('-')).toEqual({ kind: 'hold' });
    const p = parseNotLine('| [3 3] [5 3] 6 5 | 2 - - . |', 4);
    expect(p.errors).toEqual([]);
    expect(p.beats).toBe(8);
    expect(p.bars).toBe(2);
    expect(p.notes.map((n) => [n.degree, n.start, n.dur])).toEqual([
      [3, 0, 0.5],
      [3, 0.5, 0.5],
      [5, 1, 0.5],
      [3, 1.5, 0.5],
      [6, 2, 1],
      [5, 3, 1],
      [2, 4, 3],
      [0, 7, 1],
    ]);
    // four notes in one beat, a rest inside a beat, a hold inside a beat
    const q = parseNotLine('[1 2 3 4] [. 5] [6 -] 7', 4);
    expect(q.errors).toEqual([]);
    expect(q.notes.map((n) => [n.degree, n.start, n.dur])).toEqual([
      [1, 0, 0.25],
      [2, 0.25, 0.25],
      [3, 0.5, 0.25],
      [4, 0.75, 0.25],
      [0, 1, 0.5],
      [5, 1.5, 0.5],
      [6, 2, 1],
      [7, 3, 1],
    ]);
    // tokens glued to bar lines and brackets still split
    expect(parseNotLine('|[3 3]5 6 5|', 4).errors).toEqual([]);
  });

  it('allows a short pickup bar at the start and a short last bar only where the line has no bar line', () => {
    expect(parseNotLine('5 | 1 2 3 4 |', 4).errors).toEqual([]);
    expect(parseNotLine('| 1 2 3 4 | 5', 4).errors).toEqual([]);
    expect(parseNotLine('| 5 | 1 2 3 4 |', 4).errors[0].message).toBe('Birama 1 berisi 1 ketukan, seharusnya 4.');
    expect(parseNotLine('| 1 2 3 | 1 2 3 4 |', 4).errors[0]).toMatchObject({ col: 9, message: 'Birama 1 berisi 3 ketukan, seharusnya 4.' });
    expect(parseNotLine('| 1 2 3 [4 5 6] |', 3).errors[0].message).toBe('Birama 1 berisi 4 ketukan, seharusnya 3.');
    expect(parseNotLine('| 1 2 3 [4 5] - |', 4).errors[0].message).toBe('Birama 1 berisi 5 ketukan, seharusnya 4.');
    expect(parseNotLine('| 1 2 | |', 2).errors[0].message).toBe('Birama 2 berisi 0 ketukan, seharusnya 2.');
  });

  it('explains every invalid token in Indonesian with its column', () => {
    const cases: [string, RegExp, number][] = [
      ['| 1 2 8 4 |', /"8" bukan nada: not angka hanya memakai angka 1 sampai 7\./, 7],
      ['| 1 2 0 4 |', /"0" bukan nada/, 7],
      ['| 1 x 3 4 |', /"x" tidak dikenal\. Pakai angka 1–7/, 5],
      ['| .1. 2 3 4 |', /titik di bawah dan di atas sekaligus/, 3],
      ['- 1 2 3', /Tanda tahan "-" ada di awal baris/, 1],
      ['| [1 2 3 4 |', /Tanda "\[" tanpa "\]" penutupnya/, 3],
      ['| 1 2 ] 3 4 |', /Tanda "\]" tanpa "\[" pembukanya/, 7],
      ['| [1] 2 3 4 |', /paling sedikit dua nada/, 3],
    ];
    for (const [line, re, col] of cases) {
      const errs = parseNotLine(line, 4, 3).errors;
      expect(errs.length, line).toBeGreaterThan(0);
      expect(errs[0].message, line).toMatch(re);
      expect(errs[0].col, line).toBe(col);
      expect(errs[0].line).toBe(3);
    }
    expect(parseNotLine('| . . . . |', 4).errors[0].message).toBe('Baris ini tidak berisi nada.');
  });

  it('splits lyrics into syllables (hyphens stay for display) and melismas', () => {
    expect(parseLyricLine('Cu-blak cu-blak su-weng,')).toEqual(['Cu-', 'blak', 'cu-', 'blak', 'su-', 'weng,']);
    expect(parseLyricLine('a _ ku')).toEqual(['a', null, 'ku']);
    expect(parseLyricLine('  sir   sir  ')).toEqual(['sir', 'sir']);
  });

  it('aligns one syllable per sounding note; rests and holds take none; errors say how many are missing or extra', () => {
    const notes = parseNotLine('| [2 2] [3 5] [3 2] 1 | 2 - - . |', 4).notes;
    const ok = alignLyrics(notes, 'so-po nggu-yu ndhe-li-ka-ke.');
    expect(ok.error).toBeNull();
    expect(ok.syllables).toEqual(['so-', 'po', 'nggu-', 'yu', 'ndhe-', 'li-', 'ka-', 'ke.', null]);
    expect(alignLyrics(notes, 'so-po nggu-yu ndhe-li-ka', 4).error?.message).toMatch(/^Lirik tidak pas dengan nada: ada 8 nada tetapi 7 suku kata \(kurang 1 suku kata\)\./);
    expect(alignLyrics(notes, 'so-po nggu-yu ndhe-li-ka-ke la-gi', 4).error?.message).toMatch(/ada 8 nada tetapi 10 suku kata \(lebih 2 suku kata\)/);
    expect(alignLyrics(parseNotLine('1 2', 4).notes, '_ a').error?.message).toMatch(/tidak boleh diawali "_"/);
    // a melisma takes a note without a new syllable
    expect(alignLyrics(parseNotLine('1 2 3', 4).notes, 'a _ ku').syllables).toEqual(['a', null, 'ku']);
    expect(checkLine('| 1 2 3 4 |', 'a b c')[0].message).toMatch(/kurang 1/);
    expect(checkLine('| 1 2 3 4 |', 'a b c d')).toEqual([]);
  });

  it('keys and pitches: equal temperament from C4, octave dots double or halve', () => {
    expect(parseKey('Do = C')).toBe(0);
    expect(parseKey('do=G')).toBe(7);
    expect(parseKey('Do = Bes')).toBe(10);
    expect(parseKey('Do = F#')).toBe(6);
    expect(parseKey('Do = H')).toBeNull();
    expect(noteHz(1, 0, 0)).toBeCloseTo(261.63, 1);
    expect(noteHz(6, 0, 0)).toBeCloseTo(440, 6);
    expect(noteHz(1, 1, 0) / noteHz(1, 0, 0)).toBeCloseTo(2, 9);
    expect(noteHz(5, -1, 0)).toBeCloseTo(196, 0);
    expect(noteHz(0, 0, 0)).toBe(0);
  });
});

describe('Lagu Daerah: songs and the rights rule (Phase 42)', () => {
  it('SONG RIGHTS: the catalogue holds exactly one song, Cublak-Cublak Suweng (Jawa Tengah); no other song file exists', () => {
    expect(SONG_SOURCES.map((s) => s.slug)).toEqual(['cublak-cublak-suweng']);
    expect(songsOf('jawa-tengah').map((s) => s.title)).toEqual(['Cublak-Cublak Suweng']);
    for (const p of ['aceh', 'sumatera-selatan', 'kepulauan-riau', 'sulawesi-selatan'] as const) expect(songsOf(p)).toEqual([]);
    expect(readdirSync(`${root}lib/games/lagu-daerah/songs`).sort()).toEqual(['cublak-cublak-suweng.ts', 'index.ts']);
  });

  it('every song validates and carries the required metadata; attribution is never stated as certain', () => {
    for (const s of SONG_SOURCES) {
      expect(validateSong(s), s.slug).toEqual([]);
      expect(s.meta.pencipta).toMatch(/^Tradisional \/ NN$/);
      expect(s.meta.curatorStatus).toBe('menunggu tinjauan');
      expect(s.meta.checkNote).toBe('Melodi perlu dicek oleh pemusik/kurator.');
      expect(s.meta.checkedBy).toBeNull();
      if (s.meta.attribution) expect(s.meta.attribution).toMatch(/sering dikaitkan|belum dapat dipastikan/i);
    }
    expect(CUBLAK_CUBLAK_SUWENG.meta.attribution).toBe('Sering dikaitkan dengan Sunan Giri; hal ini belum dapat dipastikan.');
    // Phase 43 (A4): the melody comes from the content team's submission (a published not angka), not from memory
    expect(CUBLAK_CUBLAK_SUWENG.meta.melodySource).toMatch(/^Not angka pianika yang dimuat Tribun Jateng/);
    expect(CUBLAK_CUBLAK_SUWENG.meta.melodySource).not.toMatch(/ditulis dari ingatan/i);
  });

  it('Cublak-Cublak Suweng compiles: 3 sections of 14 bars, 49 sung notes each, syllables in order', () => {
    const song = songBySlug('cublak-cublak-suweng')!;
    expect(song.beatsPerBar).toBe(4);
    // Phase 43 (A4): 56 beats per verse; each line's pickup completes the previous line's last bar
    expect(song.totalBeats).toBe(3 * 56);
    expect(song.duration).toBeCloseTo((3 * 56 * 60) / 96, 9);
    expect(song.sections.map((s) => s.label)).toEqual(['Bait', 'Ulang 1', 'Ulang 2']);
    expect(song.notes.length).toBe(3 * 49);
    expect(song.lines.length).toBe(21);
    expect(song.lines[0].syllables.join('')).toBe('Cu-blakcu-blaksu-weng,');
    expect(song.notes.slice(0, 6).map((n) => n.syllable)).toEqual(['Cu-', 'blak', 'cu-', 'blak', 'su-', 'weng,']);
    // times are increasing; every note lies inside its section
    for (let i = 1; i < song.notes.length; i += 1) expect(song.notes[i].time).toBeGreaterThan(song.notes[i - 1].time);
    for (const n of song.notes) {
      const sec = song.sections[n.order];
      expect(n.time).toBeGreaterThanOrEqual(sec.start);
      expect(n.time + n.dur).toBeLessThanOrEqual(sec.end + 1e-9);
    }
    // the downbeat positions: a one-beat pickup, then a full bar
    expect(song.notes.slice(0, 6).map((n) => n.inBar)).toEqual([3, 0, 1, 2, 3, 0]);
    expect(songBySlug('lagu-lain')).toBeNull();
  });

  it('validateSong reports every missing field in Indonesian', () => {
    const bad: SongSource = {
      ...CUBLAK_CUBLAK_SUWENG,
      slug: 'Bad Slug',
      title: ' ',
      province: 'jawa-barat' as never,
      tempo: 500,
      timeSignature: '5/4' as never,
      key: 'Do = H',
      sections: [{ id: 'bait', label: 'Bait', lines: [{ not: '| 1 2 3 |', lirik: 'a b c' }] }],
      order: [{ section: 'reff', label: 'Reff', kind: 'reff' }],
      meta: { ...CUBLAK_CUBLAK_SUWENG.meta, pencipta: '', rights: '', curatorStatus: 'disetujui', checkedBy: null },
    };
    const where = validateSong(bad).map((e) => e.where);
    expect(where).toEqual(expect.arrayContaining(['slug', 'title', 'province', 'tempo', 'timeSignature', 'key', 'Bait, baris 1', 'order', 'meta.pencipta', 'meta.rights', 'meta.checkedBy']));
    expect(() => compileSong(bad)).toThrow(/tidak valid/);
  });

  it('the song is the content team\'s submission (Phase 43, A4); errors carry the text line numbers', () => {
    const s = CUBLAK_CUBLAK_SUWENG;
    const text = readFileSync(`${root}docs/lagu-daerah/submissions/cublak-cublak-suweng.txt`, 'utf8');
    const r = parseSubmission(text);
    expect(r.errors).toEqual([]);
    expect(r.source.slug).toBe(s.slug);
    expect(r.source.province).toBe('jawa-tengah');
    expect([r.source.tempo, r.source.timeSignature, r.source.key]).toEqual([s.tempo, s.timeSignature, s.key]);
    // melody and lyrics exactly as submitted (never "corrected" by the developers); the source from the file
    expect(r.source.sections).toEqual(s.sections);
    expect(r.source.order).toEqual(s.order);
    expect(r.source.meta.melodySource).toBe(s.meta.melodySource);
    expect(r.source.meta.curatorStatus).toBe('menunggu tinjauan');
    expect(r.source.meta.checkedBy).toBeNull(); // "Dicek oleh" is empty: the melody still waits for a musician
    expect(compileSong(r.source).notes.length).toBe(147);

    const lines = text.split(/\r?\n/);
    const second = lines.findIndex((l, i) => i > lines.findIndex((x) => x.startsWith('not:')) && l.startsWith('not:'));
    lines[second] = lines[second].replace('| 2 5 3 2 |', '| 2 5 3 |');
    const broken = lines.join('\n').replace('Provinsi: Jawa Tengah', 'Provinsi: Jawa Barat').trimEnd() + '\nnot: | 1 2 3 4 |';
    const last = broken.split('\n').length;
    const b = parseSubmission(broken);
    expect(b.errors.map((e) => e.where)).toEqual(expect.arrayContaining([`baris ${second + 1}`, `baris ${last}`, 'province']));
    expect(b.errors.find((e) => e.where === `baris ${second + 1}`)?.message).toBe('Birama 2 berisi 3 ketukan, seharusnya 4.'); // bar 1 is the pickup
    expect(b.errors.find((e) => e.where === `baris ${last}`)?.message).toMatch(/tidak diikuti baris "lirik:"/);
  });

  it('FORMAT.md exists in Indonesian with the worked example, the rights rule and the checklist', () => {
    const doc = readFileSync(`${root}docs/lagu-daerah/FORMAT.md`, 'utf8');
    for (const s of ['Aturan hak lagu', 'Daftar periksa', 'Hak pakai jelas', 'Melodi sudah dicek', 'not:   | [2 2] [3 5] [3 2] 1 | 2 - - . |', 'menunggu tinjauan']) expect(doc).toContain(s);
    // the worked example in the doc parses
    const parsed = parseNotLine('| [2 2] [3 5] [3 2] 1 | 2 - - . |', 4);
    expect(alignLyrics(parsed.notes, 'so-po nggu-yu ndhe-li-ka-ke.').error).toBeNull();
  });
});
