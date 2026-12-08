import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { GAME_BACK_TEXT, guardAction, isGuardState, resolveGameBack, GUARD_KEY } from '@/lib/games/game-back';
import { backLinkFor } from '@/lib/games/links';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {}, replace: () => {} }) }));
const { GameBackLink } = await import('@/components/games/shared/GameBackLink');

const root = `${process.cwd()}/`;
const GAMES = [
  ['congklak', 'components/games/congklak/CongklakGame.tsx'],
  ['gasing', 'components/games/gasing/GasingGame.tsx'],
  ['egrang', 'components/games/egrang/EgrangGame.tsx'],
  ['dapur', 'components/games/dapur-rasa/DapurRasaGame.tsx'],
  ['galasin', 'components/games/galasin/GalasinGame.tsx'],
  ['engklek', 'components/games/engklek/EngklekGame.tsx'],
  ['lagu', 'components/games/lagu-daerah/LaguDaerahGame.tsx'],
] as const;

describe('game back link (Phase 43)', () => {
  it('without a valid from= it goes to the games list', () => {
    for (const from of [null, '', 'https://evil.example', 'jelajah-nowhere', '/main']) {
      const t = resolveGameBack(backLinkFor(from, 'engklek'));
      expect(t).toMatchObject({ href: '/main', label: 'Semua game', kind: 'list', exitLabel: 'Keluar ke daftar game' });
    }
  });

  it('keeps the allowlisted village and map links', () => {
    expect(resolveGameBack(backLinkFor('jelajah-jawa-tengah', 'engklek'))).toMatchObject({ href: '/jelajah/jawa-tengah', label: 'Kembali ke desa', kind: 'village', exitLabel: 'Kembali ke desa' });
    expect(resolveGameBack(backLinkFor('jelajah', 'galasin'))).toMatchObject({ href: '/jelajah', kind: 'map', label: 'Kembali ke peta' });
  });

  it('the history guard: one entry while a round runs, never one per round', () => {
    // a round starts: push once; already on top (e.g. "Main ulang"): nothing
    expect(guardAction('start', { active: true, guardOnTop: false, exiting: false })).toBe('push');
    expect(guardAction('start', { active: true, guardOnTop: true, exiting: false })).toBe('none');
    // back gesture during the round: put the guard back and open the sheet
    expect(guardAction('pop', { active: true, guardOnTop: false, exiting: false })).toBe('push+open');
    // after the round, or while leaving through the sheet: let the browser go
    expect(guardAction('pop', { active: false, guardOnTop: false, exiting: false })).toBe('none');
    expect(guardAction('pop', { active: true, guardOnTop: false, exiting: true })).toBe('none');
    // the round ends: take the guard off; leaving through the sheet replaces it instead
    expect(guardAction('stop', { active: false, guardOnTop: true, exiting: false })).toBe('back');
    expect(guardAction('stop', { active: false, guardOnTop: true, exiting: true })).toBe('none');
    expect(guardAction('stop', { active: false, guardOnTop: false, exiting: false })).toBe('none');
    expect(isGuardState({ [GUARD_KEY]: true, __NA: true })).toBe(true);
    expect(isGuardState(null)).toBe(false);
  });

  it('a simulated session of three rounds with back gestures leaves the history as it found it', () => {
    const stack: unknown[] = [{ __NA: true }];
    let opened = 0;
    const top = () => stack[stack.length - 1];
    const run = (a: string) => {
      if (a === 'push' || a === 'push+open') stack.push({ ...(top() as object), [GUARD_KEY]: true });
      if (a === 'push+open') opened++;
      if (a === 'back') stack.pop();
    };
    for (let round = 0; round < 3; round++) {
      run(guardAction('start', { active: true, guardOnTop: isGuardState(top()), exiting: false }));
      expect(stack.length).toBe(2);
      stack.pop(); // the user goes back
      run(guardAction('pop', { active: true, guardOnTop: false, exiting: false }));
      expect(stack.length).toBe(2);
      run(guardAction('stop', { active: false, guardOnTop: isGuardState(top()), exiting: false }));
      expect(stack.length).toBe(1);
    }
    expect(opened).toBe(3);
  });

  it('renders a labelled link outside a round and a 44 px button during one', () => {
    const target = resolveGameBack(null);
    const props = { target, open: false, onOpenChange: () => {}, onRestart: () => {}, testId: 'x-back' };
    const link = renderToStaticMarkup(<GameBackLink {...props} active={false} variant="start" />);
    expect(link).toContain('href="/main"');
    expect(link).toContain('Semua game');
    expect(link).toContain('min-h-[44px]');
    expect(link).toContain('min-w-[44px]');
    const button = renderToStaticMarkup(<GameBackLink {...props} active />);
    expect(button).toMatch(/<button[^>]*data-testid="x-back"/);
    expect(button).toContain('aria-haspopup="dialog"');
    // the label stays in the accessible name on phones (sr-only there)
    expect(button).toContain('max-sm:sr-only');
    expect(button).toContain('Semua game');
  });

  it('every game uses the shared back link with its pause sheet, and pauses while it is open', () => {
    for (const [id, f] of GAMES) {
      const src = readFileSync(`${root}${f}`, 'utf8');
      expect(src, f).toContain('resolveGameBack(backLinkFor(');
      expect(src.match(/<GameBackLink\b/g)?.length, f).toBe(2); // start screen + play toolbar
      expect(src, f).toContain(`testId="${id}-back"`);
      expect(src, f).not.toMatch(/<Link[^>]*data-testid="[a-z-]+-back"/);
      if (id !== 'congklak') expect(src, f).toMatch(/dialogOpen=\{[^}]*backOpen\}/);
    }
    expect(Object.values(GAME_BACK_TEXT).every((t) => t.length > 0)).toBe(true);
  });
});
