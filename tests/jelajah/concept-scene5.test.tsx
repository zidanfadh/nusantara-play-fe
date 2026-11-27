/**
 * Phase 30: concept film scene 5 ("jelajah") in the paper map's look (green faceted islands on brown earth edges,
 * cream paper) instead of cream provinces on a blue sea; the dive into Sumatera Selatan, BEATS, timings and the sound
 * cues are unchanged (the values below were recorded on `main` before the restyle).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BEATS, CONCEPT_SCENES } from '@/lib/jelajah/concept/script';
import { buildConceptCues } from '@/lib/jelajah/concept/sound-cues';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (p: string) => readFileSync(`${root}${p}`, 'utf8');
const src = read('components/jelajah/concept/scenes/JelajahScene.tsx');

describe('film scene 5 paper look (Phase 30)', () => {
  it('cream paper, faceted green islands on earth edges with a soft shadow; no blue sea', () => {
    expect(src).not.toMatch(/#CFE6EA|#9CC6CF|#F3E3C3|#B9AE9C/i);
    expect(src).toContain('<PaperIslands');
    expect(src).toContain('fill="url(#cv-island-facets)"');
    expect(src).toContain("centre: '#FDF0DC', edge: '#F0DDC3'"); // the light paper of lib/jelajah/palette.ts
    expect(src).toContain('shadow={PAPER.shadow}');
    expect(read('components/jelajah/concept/scene-kit.tsx')).toContain('id="cv-island-facets"');
  });

  it('the pilot (Sumatera Selatan) stands lifted in terracotta with the amber rim, the dive still targets it', () => {
    expect(src).toContain('fill="#D4621A"');
    expect(src).toContain('stroke="#F4AE52"');
    expect(src).toContain('const DIVE_SCALE = 6;');
    expect(src).toMatch(/mapToStage\(layout, PILOT\.cx, PILOT\.cy\)/);
  });

  it('still one static map layer: only the dive (transform) and the pulse layer move', () => {
    // The map Stage has no `live`; the pulse has its own live Stage inside the dive.
    expect((src.match(/<Stage layout=\{layout\} live>/g) ?? []).length).toBe(2);
    expect(src).toContain('style={LIVE}');
  });

  it('timings and BEATS are unchanged', () => {
    const scene = CONCEPT_SCENES.find((s) => s.id === 'jelajah')!;
    expect({ start: scene.start, duration: scene.duration, fadeIn: scene.fadeIn, still: scene.still }).toEqual({
      start: 25000,
      duration: 7000,
      fadeIn: 800,
      still: 0.8,
    });
    expect(BEATS.jelajah).toEqual({ diveFrom: 300, diveTo: 3000, villageAt: 2400, ringPeriod: 1400, ringStagger: 230, stands: 6, pavilionRing: 7 });
  });

  it('the sound cues of the scene are the ones recorded on main', () => {
    const fingerprint = buildConceptCues()
      .filter((c) => c.scene === 'jelajah')
      .map((c) => `${Math.round(c.at)}:${c.beat}`)
      .join(',');
    expect(fingerprint).toBe(
      '25300:dive into Sumatera Selatan,25300:village pad,27400:village wind,27708:village birds,27800:stand glow pulses,' +
        '28050:stand glow pulses,28280:stand glow pulses,28510:stand glow pulses,28740:stand glow pulses,28770:village birds,' +
        '28970:stand glow pulses,28990:pavilion glow pulses,30106:village birds,30390:pavilion glow pulses,' +
        '31245:village birds,31790:pavilion glow pulses',
    );
  });
});
