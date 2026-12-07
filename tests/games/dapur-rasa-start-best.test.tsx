import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StartScreen } from '@/components/games/dapur-rasa/StartScreen';

/** Phase 40 (Phase 39 open question 4): the start screen shows the local best of the selected warung and difficulty. */
describe('Dapur Rasa start screen: local best', () => {
  const base = { settings: { province: 'aceh', difficulty: 'sulit' } as const, onSettings: () => {}, onStart: () => {}, onRules: () => {}, onMenu: () => {} };
  it('shows the stored best for the selection', () => {
    const html = renderToStaticMarkup(<StartScreen {...base} best={4321} />);
    expect(html).toContain('data-testid="dapur-start-best"');
    expect(html).toMatch(/Skor terbaik di perangkat ini \(Warung Serambi, Sulit\)/);
    expect(html).toContain('4.321');
  });
  it('says there is none yet', () => {
    const html = renderToStaticMarkup(<StartScreen {...base} best={null} />);
    expect(html).toContain('Belum ada skor terbaik untuk warung dan tingkat ini');
  });
});

/** Phase 40, step 5: the live canvas's backing store is capped (CSS size unchanged). */
describe('Dapur Rasa live canvas cap', () => {
  it('leaves phones and a 1440x900 desktop alone, caps big HiDPI canvases at LIVE_CANVAS_MAX_MP', async () => {
    const { LIVE_CANVAS_MAX_MP, liveRatio } = await import('@/components/games/dapur-rasa/DapurRasaPlay');
    expect(LIVE_CANVAS_MAX_MP).toBe(1.6);
    expect(liveRatio(374, 675, 2)).toBe(2);
    expect(liveRatio(1120, 731, 1)).toBe(1);
    const r = liveRatio(1700, 950, 2);
    expect(r).toBeLessThan(2);
    expect(1700 * r * 950 * r).toBeLessThanOrEqual(1.6e6 + 1);
    expect(liveRatio(1120, 731, 1, 0.4)).toBeCloseTo(Math.sqrt(0.4e6 / (1120 * 731)));
  });
});
