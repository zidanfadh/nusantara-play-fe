/**
 * The song catalogue of Lagu Daerah (Phase 42). SONG RIGHTS RULE: only songs the project has cleared go in here (Phase
 * 42: ONLY "Cublak-Cublak Suweng"); never a placeholder melody or lyric. A province without a song shows a "Lagu segera
 * hadir" card (no title, no melody). Adding a song: docs/lagu-daerah/FORMAT.md (the checklist), then one file in this
 * folder and one entry below; `tests/games/lagu-daerah-songs.test.ts` validates every entry.
 */
import { compileSong } from '../schema';
import type { ProvinceSlug, Song, SongSource } from '../types';
import { CUBLAK_CUBLAK_SUWENG } from './cublak-cublak-suweng';

export const SONG_SOURCES: readonly SongSource[] = [CUBLAK_CUBLAK_SUWENG];

const compiled = new Map<string, Song>();

/** The compiled song (cached), or null for an unknown slug. */
export function songBySlug(slug: string | null | undefined): Song | null {
  const src = SONG_SOURCES.find((s) => s.slug === slug);
  if (!src) return null;
  let s = compiled.get(src.slug);
  if (!s) {
    s = compileSong(src);
    compiled.set(src.slug, s);
  }
  return s;
}

/** The songs of a province (none = "Lagu segera hadir"). */
export function songsOf(province: ProvinceSlug): readonly SongSource[] {
  return SONG_SOURCES.filter((s) => s.province === province);
}
