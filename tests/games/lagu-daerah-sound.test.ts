import { describe, expect, it } from 'vitest';
import { buildChart } from '@/lib/games/lagu-daerah/chart';
import { COUNT_IN_BEATS } from '@/lib/games/lagu-daerah/rules';
import { songBySlug } from '@/lib/games/lagu-daerah/songs';
import { LANE_INSTRUMENTS, hitSound, laguSoundList, lanePan, nearestPitch, planSounds, roundCueSheet } from '@/lib/games/lagu-daerah/sound';
import type { Song } from '@/lib/games/lagu-daerah/types';

const song = songBySlug('cublak-cublak-suweng') as Song;

describe('Lagu Daerah: sound plan (Phase 42)', () => {
  it('lanes are instruments low to high; a tap plays the note pitch in its lane instrument', () => {
    expect(LANE_INSTRUMENTS[4]).toEqual(['gambang', 'bonang', 'saron', 'siter']);
    expect(LANE_INSTRUMENTS[2]).toEqual(['bonang', 'saron']);
    expect(LANE_INSTRUMENTS[1]).toEqual(['kendang']);
    expect(hitSound(0, 4, 261.6256).ref).toEqual({ id: 'gambang', hz: 261.63 });
    expect(hitSound(3, 4, 440).ref).toEqual({ id: 'kecapi', hz: 440 });
    expect(hitSound(0, 1, 440).ref).toEqual({ id: 'dang' });
    expect(hitSound(1, 3, 440, true).gain).toBeLessThan(hitSound(1, 3, 440).gain);
    expect([lanePan(0, 3), lanePan(1, 3), lanePan(2, 3)]).toEqual([-0.45, 0, 0.45]);
    const chart = buildChart(song, 'sedang');
    expect(nearestPitch(chart, chart.notes[0].lane, chart.notes[0].time + 0.01)).toBe(chart.notes[0].hz);
  });

  it('plans the count-in, kendang, claps, one guide note per sung note and a gong at every section end; windows do not overlap', () => {
    const chart = buildChart(song, 'sedang');
    const all = planSounds(song, chart, -10, song.duration + 1);
    expect(all.filter((p) => p.kind === 'countIn')).toHaveLength(COUNT_IN_BEATS);
    expect(all.filter((p) => p.kind === 'countIn').every((p) => p.at < 0)).toBe(true);
    expect(all.filter((p) => p.kind === 'guide')).toHaveLength(song.notes.length);
    expect(all.filter((p) => p.kind === 'gong').map((p) => p.at)).toEqual(song.sections.map((s) => s.end));
    expect(all.filter((p) => p.kind === 'kendang')).toHaveLength((song.totalBeats / 4) * 2);
    // the same sounds when planned in small windows (live scheduling) as in one go; never twice
    const pieces = [];
    for (let t = -10; t < song.duration + 1; t += 0.25) pieces.push(...planSounds(song, chart, t, t + 0.25));
    expect(pieces.map((p) => p.key)).toEqual(all.map((p) => p.key));
    expect(new Set(all.map((p) => p.key)).size).toBe(all.length);
    // guide notes are cut to their note and never longer than the flute buffer
    for (const g of all.filter((p) => p.kind === 'guide')) expect(g.sound.dur).toBeLessThanOrEqual(2);
  });

  it('the offline cue sheet: WAV time 0 = the first count-in tap; hit notes lose their guide; hits-only renders hits alone', () => {
    const chart = buildChart(song, 'sedang');
    const hits = chart.notes.slice(0, 10).map((n) => ({ at: n.time, lane: n.lane, hz: n.hz, stray: false, note: n.note }));
    const full = roundCueSheet(song, chart, hits, { at: song.duration, failed: false });
    expect(full[0].at).toBe(0);
    const t0 = COUNT_IN_BEATS * song.spb * 1000;
    expect(full.filter((c) => c.beat === 'hit').map((c) => c.at)).toEqual(hits.map((h) => Math.round(h.at * 1000 + t0)));
    expect(full.filter((c) => c.beat === 'guide')).toHaveLength(song.notes.length - 10);
    expect(full.some((c) => c.beat === 'end')).toBe(true);
    const only = roundCueSheet(song, chart, hits, null, 'hits');
    expect(only.every((c) => c.beat === 'hit')).toBe(true);
    expect(only).toHaveLength(10);
  });

  it('the sound list covers every planned and playable sound', () => {
    for (const mode of ['mudah', 'sedang', 'sulit', 'dengar'] as const) {
      const chart = buildChart(song, mode);
      const keys = new Set(laguSoundList(song, chart).map((r) => JSON.stringify(r)));
      for (const p of planSounds(song, chart, -10, song.duration + 1)) expect(keys.has(JSON.stringify(p.sound.ref)), JSON.stringify(p.sound.ref)).toBe(true);
      for (const n of chart.notes) expect(keys.has(JSON.stringify(hitSound(n.lane, chart.lanes, n.hz).ref))).toBe(true);
    }
  });
});
