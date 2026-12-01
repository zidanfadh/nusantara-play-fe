/**
 * Phase 34: the "Reset kamera" button and the one-time orbit hint.
 */
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CameraResetButton, CAMERA_RESET_LABEL } from '@/components/jelajah/CameraResetButton';
import { HELP_HINT_STORAGE_KEY } from '@/lib/jelajah/engine/help-hint';
import { hasSeenOrbitHint, markOrbitHintSeen, ORBIT_HINT_STORAGE_KEY, ORBIT_HINT_TEXT } from '@/lib/jelajah/engine/orbit-hint';

function memoryStorage() {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), map };
}

describe('CameraResetButton', () => {
  it('is a 44 px button with the accessible name "Reset kamera", the R shortcut and a compass icon', () => {
    const html = renderToStaticMarkup(<CameraResetButton onReset={() => {}} />);
    expect(CAMERA_RESET_LABEL).toBe('Reset kamera');
    expect(html).toContain('aria-label="Reset kamera"');
    expect(html).toContain('aria-keyshortcuts="R"');
    expect(html).toMatch(/class="[^"]*\bh-11\b[^"]*\bw-11\b/); // 2.75rem = 44 px
    expect(html).toContain('lucide-compass');
    expect(html).toContain('type="button"');
  });
});

describe('orbit hint (once per browser)', () => {
  it('has the brief\'s text and its own storage key', () => {
    expect(ORBIT_HINT_TEXT).toBe('Geser layar untuk melihat sekeliling');
    expect(ORBIT_HINT_STORAGE_KEY).toBe('jelajah.orbitHintSeen.v1');
    expect(ORBIT_HINT_STORAGE_KEY).not.toBe(HELP_HINT_STORAGE_KEY);
  });

  it('is shown until marked as seen', () => {
    const storage = memoryStorage();
    expect(hasSeenOrbitHint(storage)).toBe(false);
    markOrbitHintSeen(storage);
    expect(hasSeenOrbitHint(storage)).toBe(true);
    expect(storage.map.get(ORBIT_HINT_STORAGE_KEY)).toBe('1');
  });

  it('never throws when storage is missing or blocked (the hint shows again)', () => {
    const throwing = {
      getItem: vi.fn(() => {
        throw new Error('blocked');
      }),
      setItem: vi.fn(() => {
        throw new Error('blocked');
      }),
    };
    expect(hasSeenOrbitHint(throwing)).toBe(false);
    expect(() => markOrbitHintSeen(throwing)).not.toThrow();
    expect(hasSeenOrbitHint(null)).toBe(false);
  });

  it('the province page shows it after the controls hint and closes it when the camera is turned', () => {
    const src = readFileSync('components/jelajah/ProvinceExperience.tsx', 'utf8');
    expect(src).toContain('ready && !showHelp && showOrbitHint');
    expect(src).toMatch(/onUserOrbit = dismissOrbitHint/);
    expect(src).toContain('<CameraResetButton onReset={resetCamera}');
  });
});
