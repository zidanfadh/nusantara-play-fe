import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { soundCore } from '@/lib/audio/core';
import { createGame, simulate, stationMethods } from '@/lib/games/dapur-rasa/engine';
import { DIFFICULTY, JAM_SIBUK_SECONDS, ROUND_SECONDS, starsFor } from '@/lib/games/dapur-rasa/rules';
import { createSimPlayer } from '@/lib/games/dapur-rasa/sim-player';
import {
  AMBIENCE,
  BEAT_SECONDS,
  JAM_BEAT_SECONDS,
  STOVE_SECONDS,
  TIME_UP_SECONDS,
  beatSeconds,
  dapurSoundList,
  endPhrase,
  eventSounds,
  musicBeat,
  roundCueSheet,
  stoveRef,
  timeUpSounds,
} from '@/lib/games/dapur-rasa/sound';
import { MENUS, PROVINCES } from '@/lib/games/dapur-rasa/texts';

const core = soundCore();
const root = fileURLToPath(new URL('../../', import.meta.url));

describe('Dapur Rasa sound (Phase 39)', () => {
  it('each stove has its own loop: goreng sizzles, rebus and kukus bubble, bakar crackles; long enough for Mudah', () => {
    expect(stoveRef('goreng').id).toBe('sizzle');
    expect(stoveRef('rebus').id).toBe('bubble');
    expect(stoveRef('kukus').id).toBe('bubble');
    expect(stoveRef('bakar').id).toBe('crackle');
    for (const d of Object.values(DIFFICULTY)) expect(STOVE_SECONDS).toBeGreaterThanOrEqual(d.cookSeconds + d.readyWindow);
  });

  it('a correct serve rings the bell and coins; a wrong one buzzes softly; burnt puffs', () => {
    const ok = eventSounds({ type: 'serveOk', seat: 0, dish: 'x', score: { base: 60, bonus: 20, multiplier: 1, tip: 0, total: 80 }, combo: 1, special: false, plate: 0 }).map((s) => s.ref.id);
    expect(ok).toEqual(['chime', 'coin']);
    expect(eventSounds({ type: 'serveOk', seat: 0, dish: 'x', score: { base: 60, bonus: 20, multiplier: 1, tip: 150, total: 230 }, combo: 1, special: true, plate: 0 }).map((s) => s.ref.id)).toContain('sparkle');
    expect(eventSounds({ type: 'serveWrong', seat: 0, dish: 'x', lives: 2, plate: 0 }).map((s) => s.ref.id)).toEqual(['buzz']);
    expect(eventSounds({ type: 'burnt', station: 0, component: 'x' }).map((s) => s.ref.id)).toEqual(['puff']);
    expect(eventSounds({ type: 'add', component: 'x', from: 'tray', index: 4, plate: 0 }).map((s) => s.ref.id)).toEqual(['clink']);
    expect(endPhrase(3).map((s) => s.ref.id)).toEqual(['gong', 'saron', 'saron', 'saron']);
    expect(endPhrase(1).map((s) => s.ref.id)).toEqual(['gong', 'bonang', 'bonang']);
  });

  it('the loop is kendang + saron and speeds up in Jam Sibuk', () => {
    expect(musicBeat(0, false).map((s) => s.ref.id)).toEqual(['dang', 'saron']);
    expect(musicBeat(2, false).map((s) => s.ref.id)).toContain('tak');
    expect(musicBeat(0, true).map((s) => s.ref.id)).toContain('bonang');
    expect(beatSeconds(10)).toBe(BEAT_SECONDS);
    expect(beatSeconds(ROUND_SECONDS - JAM_SIBUK_SECONDS + 1)).toBe(JAM_BEAT_SECONDS);
    expect(JAM_BEAT_SECONDS).toBeLessThan(BEAT_SECONDS);
    for (let k = 0; k < 16; k += 1) for (const s of musicBeat(k, true)) expect(s.bus).toBe('music');
    expect(AMBIENCE.ref.id).toBe('murmur');
  });

  it.each(PROVINCES)('%s: a whole simulated round only uses listed sounds, stove loops are cut, the music is denser in Jam Sibuk', (p) => {
    const g = createGame({ province: p, difficulty: 'sedang', seed: 3 });
    const { state, events } = simulate(g, createSimPlayer(4), undefined, true);
    const list = dapurSoundList(MENUS[p].stations);
    const keys = new Set(list.map((r) => core.soundKey(r)));
    const cues = roundCueSheet(events, MENUS[p].stations, starsFor(state.score, state.difficulty, state.served.length));
    for (const c of cues) expect(keys.has(core.soundKey(c.ref!)), core.soundKey(c.ref!)).toBe(true);
    for (let i = 1; i < cues.length; i += 1) expect(cues[i].at).toBeGreaterThanOrEqual(cues[i - 1].at);
    const stoves = cues.filter((c) => c.beat === 'stove');
    expect(stoves.length).toBeGreaterThan(5);
    for (const c of stoves) expect(c.dur!).toBeLessThanOrEqual(STOVE_SECONDS * 1000);
    const beats = (from: number, to: number) => cues.filter((c) => c.beat?.startsWith('beat') && c.at >= from * 1000 && c.at < to * 1000 && (c.ref?.id === 'dang' || c.ref?.id === 'tak')).length;
    expect(beats(140, 170)).toBeGreaterThan(beats(40, 70));
    // Phase 43: time up = the kentongan and the gong at the end, the phrase TIME_UP_SECONDS later
    expect(state.over).toBe('time');
    const end = events.find((e) => e.event.type === 'over')!.t * 1000;
    expect(cues.filter((c) => c.beat === 'timeUp' && c.ref?.id === 'bamboo')).toHaveLength(3);
    expect(cues.some((c) => c.beat === 'timeUp' && c.ref?.id === 'gong')).toBe(true);
    expect(Math.min(...cues.filter((c) => c.beat === 'end').map((c) => c.at))).toBeGreaterThanOrEqual(end + TIME_UP_SECONDS * 1000);
    expect(cues.some((c) => c.beat === 'end' && c.ref?.id === 'gong')).toBe(false);
  });

  it.each(PROVINCES)('%s Sulit: the third stove and the two-plate round use listed sounds only (Phase 43)', (p) => {
    const methods = stationMethods(MENUS[p], 'sulit');
    const { state, events } = simulate(createGame({ province: p, difficulty: 'sulit', seed: 3 }), createSimPlayer(4, undefined, 2), undefined, true);
    const keys = new Set(dapurSoundList(methods).map((r) => core.soundKey(r)));
    const cues = roundCueSheet(events, methods, starsFor(state.score, state.difficulty, state.served.length));
    for (const c of cues) expect(keys.has(core.soundKey(c.ref!)), core.soundKey(c.ref!)).toBe(true);
    expect(events.some((e) => e.event.type === 'cookStart' && e.event.station === 2)).toBe(true);
  });

  it('a round lost on lives keeps the gong in the end phrase (no time-up sounds)', () => {
    expect(endPhrase(1)[0].ref.id).toBe('gong');
    expect(endPhrase(1, false).some((x) => x.ref.id === 'gong')).toBe(false);
    expect(timeUpSounds().map((x) => x.ref.id)).toEqual(['bamboo', 'bamboo', 'bamboo', 'gong']);
  });

  it('the page loads the audio engine only with a dynamic import (no audio code in the initial JS)', () => {
    const dir = `${root}components/games/dapur-rasa/`;
    for (const f of readdirSync(dir)) {
      const src = readFileSync(dir + f, 'utf8');
      for (const m of src.matchAll(/^import\s+(type\s+)?[^;]*from\s+'(@\/lib\/audio\/[^']+)'/gm)) expect(m[1], `${f}: ${m[2]}`).toBeTruthy();
    }
    expect(readFileSync(`${dir}use-dapur-sound.ts`, 'utf8')).toContain("import('@/lib/audio/runtime')");
  });
});
