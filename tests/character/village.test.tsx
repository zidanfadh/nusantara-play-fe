/**
 * Phase 37, step 6: the character in the villages. The 3D player is the province's costume with the user's gender and
 * skin tone (full and lite builds), the Kenney player model is no longer downloaded, and the 2d tier shows the player
 * as a small badge. (Runtime checks: the phase's browser run with `window.__nlVillage.character()`.)
 */
import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ProvinceScene2D } from '@/components/jelajah/ProvinceScene2D';
import { findScene } from '@/lib/jelajah/scenes';
import { buildCharacterGeometry } from '@/lib/jelajah/three/character/build';
import { villageLights } from '@/lib/jelajah/engine/village-light';
import { ENTERABLE_PROVINCES } from '@/lib/jelajah/provinces';

const village = readFileSync('components/jelajah/three/VillageScene3D.tsx', 'utf8');

describe('the village player', () => {
  it('is built from the province slug and the user choice, lite on the lite tier, in metres (no scale)', () => {
    expect(village).toMatch(/buildCharacter\(\{ province: scene\.slug, gender: choice\.gender, skinTone: choice\.skinTone, lite: tier === 'lite', lights \}\)/);
    expect(village).not.toContain('PLAYER_SCALE');
    expect(village).not.toContain('useAnimations');
  });

  it('no longer downloads the Kenney player model', () => {
    expect(village).not.toMatch(/preload\(scene\.assets\.player/);
    expect(village).not.toMatch(/useGLTF\(scene\.assets\.player/);
  });

  it('animates from the real ground speed and turn rate; the keys walk, Shift runs (Phase 38)', () => {
    expect(village).toContain('animator.update(m.speed, m.turnRate, dt)');
    expect(village).toContain('keyboardInput(keysToVector(keys.current), shift.current)');
    expect(village).not.toMatch(/SHIFT_WALK/);
    const exp = readFileSync('components/jelajah/ProvinceExperience.tsx', 'utf8');
    expect(exp).toContain('tahan Shift untuk berlari');
    expect(exp).toContain('sedikit untuk berjalan, penuh untuk berlari');
  });

  it('ProvinceExperience passes the choice to both the 3D and the 2d scene', () => {
    const exp = readFileSync('components/jelajah/ProvinceExperience.tsx', 'utf8');
    expect(exp).toContain('useCharacterChoice()');
    expect(exp.match(/character=\{character\}/g)).toHaveLength(2);
  });

  it('every village builds its costume within budget under its own lights', () => {
    for (const p of ENTERABLE_PROVINCES) {
      const scene = findScene(p.slug)!;
      for (const lite of [false, true]) {
        const { triangles } = buildCharacterGeometry({ province: p.slug, gender: 'perempuan', lite, lights: villageLights(scene.colors) });
        expect(triangles).toBeLessThanOrEqual(lite ? 3000 : 6000);
      }
    }
  });
});

describe('the 2d tier', () => {
  it('shows the player as a small labelled badge in the province headwear', () => {
    const scene = findScene('aceh')!;
    const html = renderToString(
      <ProvinceScene2D nama="Aceh" stands={[]} onOpen={() => {}} scene={scene} character={{ gender: 'perempuan', skinTone: 2 }} />,
    );
    expect(html).toContain('data-testid="player-badge"');
    expect(html).toContain('aria-label="Karaktermu di Aceh"');
  });
});
