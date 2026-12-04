/**
 * Phase 36 (owner): the finish banner and label read "JUARA" in gold #D3AF37, readable through a dark-brown #2A1A0E
 * outline (and, for the large label over the track, a dark-brown pill). No game shows "FINIS" any more.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { drawJuaraLabel, JUARA_COLORS } from '@/components/games/egrang/render';
import { FINISH_LABEL, UI } from '@/lib/games/egrang/texts';
import { contrastRatio } from '@/lib/theme/tokens';

const root = fileURLToPath(new URL('../../', import.meta.url));

/** `top` at `alpha` over `bottom` (#RRGGBB). */
function over(top: string, alpha: number, bottom: string): string {
  const c = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  const m = [0, 1, 2].map((i) => Math.round(c(top, i) * alpha + c(bottom, i) * (1 - alpha)));
  return `#${m.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

describe('JUARA', () => {
  it('the banner text is "JUARA" in exactly #D3AF37 with the brand dark-brown outline', () => {
    expect(FINISH_LABEL).toBe('JUARA');
    expect(UI.finish).toBe('JUARA!');
    expect(JUARA_COLORS).toEqual({ fill: '#D3AF37', outline: '#2A1A0E' });
  });

  it('is readable: the gold on its outline and the outline on the banner reach 3:1 (large text) and more', () => {
    const gold = JUARA_COLORS.fill;
    const brown = JUARA_COLORS.outline;
    expect(contrastRatio(gold, brown)).toBeGreaterThan(7.9);
    // The banner's red and white halves, against the outline around every letter.
    expect(contrastRatio(brown, '#d4302a')).toBeGreaterThan(3);
    expect(contrastRatio(brown, '#ffffff')).toBeGreaterThan(16);
    // The large label over the track sits on an 85 % dark-brown pill: worst case over a white sky.
    expect(contrastRatio(gold, over(brown, 0.85, '#ffffff'))).toBeGreaterThan(5);
    // Without the outline the gold alone would fail on the white half (why the outline is there).
    expect(contrastRatio(gold, '#ffffff')).toBeLessThan(3);
  });

  it('draws the outline first, then the gold fill', () => {
    const calls: string[] = [];
    const ctx = {
      font: '',
      textAlign: '',
      textBaseline: '',
      lineJoin: '',
      lineWidth: 0,
      strokeStyle: '',
      fillStyle: '',
      strokeText(t: string) {
        calls.push(`stroke ${t} ${this.strokeStyle} ${this.lineWidth}`);
      },
      fillText(t: string) {
        calls.push(`fill ${t} ${this.fillStyle}`);
      },
    };
    drawJuaraLabel(ctx as unknown as CanvasRenderingContext2D, 10, 10, 30);
    expect(calls).toEqual(['stroke JUARA #2A1A0E 6', 'fill JUARA #D3AF37']);
  });

  it('no game shows "FINIS" or "Finis!" as a banner or label any more', () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(name)) files.push(p);
      }
    };
    for (const d of ['components/games', 'lib/games', 'app/main']) walk(join(root, d));
    expect(files.length).toBeGreaterThan(20);
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/['"`]FINIS['"`]|Finis!|>\s*Finis/);
  });

  it('"JUARA!" flashes only for the racer who crossed first', () => {
    const src = readFileSync(join(root, 'components/games/egrang/EgrangRace.tsx'), 'utf8');
    expect(src).toContain("if (w.racers[1].finishT === null) showFlash(UI.finish, 'juara');");
  });
});
