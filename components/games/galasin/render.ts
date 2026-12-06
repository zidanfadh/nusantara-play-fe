/**
 * The LIVE canvas layer of Galasin (Phase 40), drawn every frame over the static court (court-art.ts): the guards, the
 * player and the teammates (flat 2D characters from their sprite banks, figures.ts), back to front, each with a soft
 * shadow; the player's red dotted ring and "Kamu" tag; the foot-stamp telegraph (dust at the stamping foot);
 * dust puffs, floating points and "Nyaris!". Reduced motion: a third of the particles (the shake and the camera nudge
 * are CSS transforms of the canvas layer, switched off by the page).
 */
import { lineY, playerY } from '@/lib/games/galasin/engine';
import { HOP_SECONDS, STAMP_SECONDS } from '@/lib/games/galasin/rules';
import { toScreen, type CourtLayout } from '@/lib/games/galasin/layout';
import { UI } from '@/lib/games/galasin/texts';
import type { GameState } from '@/lib/games/galasin/types';
import { CHEER_SECONDS, WALK_FRAMES, drawFigure, guardPose, guardStill, playerHop, playerOut, playerReady, teamPose, type Cast } from './figures';

/** The player's ring and the HUD's player swatch: red with dots (never colour alone: the "Kamu" tag too). */
export const PLAYER_MARK = { colour: '#c8382c', ink: '#ffe7b0' } as const;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  r: number;
  color: string;
}

interface FloatText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

export interface Effects {
  reduced: boolean;
  parts: Particle[];
  texts: FloatText[];
  /** Seconds since the last landing (the squash), since "Pulang!" (the cheer). */
  sinceLand: number;
  sinceLap: number;
  seed: number;
}

export function createEffects(reduced: boolean): Effects {
  return { reduced, parts: [], texts: [], sinceLand: 9, sinceLap: 9, seed: 1 };
}

function rnd(fx: Effects): number {
  fx.seed = (fx.seed * 16807) % 2147483647;
  return (fx.seed - 1) / 2147483646;
}

export function dustPuff(fx: Effects, x: number, y: number, n: number, color = 'rgba(200,170,120,0.7)'): void {
  const count = fx.reduced ? Math.ceil(n / 3) : n;
  for (let i = 0; i < count; i += 1) {
    const a = Math.PI + rnd(fx) * Math.PI;
    const sp = 20 + rnd(fx) * 45;
    fx.parts.push({ x: x + (rnd(fx) - 0.5) * 10, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.4, life: 0, max: 0.35 + rnd(fx) * 0.25, r: 2.5 + rnd(fx) * 3, color });
  }
}

export function floatText(fx: Effects, x: number, y: number, text: string, color: string): void {
  fx.texts.push({ x, y, text, color, life: 0 });
  if (fx.texts.length > 6) fx.texts.shift();
}

export function updateEffects(fx: Effects, dt: number, paused: boolean): void {
  fx.sinceLand += dt;
  fx.sinceLap += dt;
  if (paused) return;
  for (const p of fx.parts) {
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.9;
    p.vy *= 0.9;
  }
  fx.parts = fx.parts.filter((p) => p.life < p.max);
  for (const t of fx.texts) t.life += dt;
  fx.texts = fx.texts.filter((t) => t.life < 1);
}

function shadow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number): void {
  ctx.fillStyle = 'rgba(40,25,10,0.22)';
  ctx.beginPath();
  ctx.ellipse(x, y, w, w * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
}

function playerRing(ctx: CanvasRenderingContext2D, x: number, y: number, w: number): void {
  ctx.fillStyle = PLAYER_MARK.colour;
  ctx.beginPath();
  ctx.ellipse(x, y, w, w * 0.34, 0, 0, Math.PI * 2);
  ctx.ellipse(x, y, w * 0.72, w * 0.22, 0, 0, Math.PI * 2, true);
  ctx.fill('evenodd');
  ctx.fillStyle = PLAYER_MARK.ink;
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * w * 0.86, y + Math.sin(a) * w * 0.28, Math.max(1.2, w * 0.05), 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The "Kamu" tag: a dark pill above the player's head. */
export function drawTag(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, fs: number): void {
  ctx.font = `700 ${fs}px Poppins, system-ui, sans-serif`;
  const w = ctx.measureText(text).width + fs;
  const h = fs * 1.45;
  ctx.fillStyle = 'rgba(42,26,14,0.86)';
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = '#FEF3E2';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y - h / 2 + 0.5);
}

export interface LiveOptions {
  /** Seconds of game time since the run ended (the fall), or null. */
  outFor: number | null;
}

/** One frame of the live layer. */
export function drawLive(ctx: CanvasRenderingContext2D, s: Readonly<GameState>, L: CourtLayout, cast: Cast, fx: Effects, o: LiveOptions): void {
  ctx.clearRect(0, 0, L.w, L.h);
  const unit = L.figH / 100;
  const shadowW = L.figH * 0.2;
  type Item = { y: number; draw: () => void };
  const items: Item[] = [];
  const over = s.over;

  // teammates at the home line
  const cheer = fx.sinceLap < CHEER_SECONDS ? fx.sinceLap : null;
  cast.team.forEach((f, i) => {
    const [x, y] = toScreen(L, i === 0 ? -0.36 : 0.36, -0.06);
    items.push({
      y,
      draw: () => {
        // the player's team: the same dotted ring, smaller (no tag)
        playerRing(ctx, x, y, shadowW * 0.8);
        const { pose, key } = teamPose(cheer, f.frame);
        drawFigure(ctx, f, pose, key, x, y, unit);
      },
    });
  });

  // guards
  for (const g of s.guards) {
    const f = cast.guards[g.id];
    if (!f) continue;
    const pair = s.lineStates[g.line - 1]?.pattern === 'pair';
    // a pair's two guards stand a little apart in depth, so they can pass each other
    const dy = pair ? (g.id >= s.lines ? 0.022 : -0.022) : 0;
    const [x, y] = toScreen(L, g.x, lineY(g.line) + dy);
    const expr = over ? 'happy' : 'neutral';
    items.push({
      y,
      draw: () => {
        shadow(ctx, x, y, shadowW * 1.1);
        if (g.stamp > 0) {
          const k = Math.min(1, g.stamp / STAMP_SECONDS);
          const q = Math.round(k * 4) / 4;
          drawFigure(ctx, f, guardPose(0, g.dir, q, expr, f.frame), `st${q}:${g.dir}:${f.frame}`, x, y, unit);
          // dust at the stamping foot (the telegraph is also a sound)
          if (q <= 0.5) {
            ctx.fillStyle = 'rgba(200,170,120,0.55)';
            const fxX = x + g.dir * L.figH * 0.1;
            for (let i = 0; i < 3; i += 1) {
              ctx.beginPath();
              ctx.ellipse(fxX + (i - 1) * L.figH * 0.06, y - 1, L.figH * 0.05, L.figH * 0.02, 0, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        } else if (g.hold > 0 || g.pause > 0 || g.speed === 0 || over) {
          drawFigure(ctx, f, guardStill(expr, f.frame), `still:${expr}:${f.frame}`, x, y, unit);
        } else {
          const fr = Math.floor(g.walk * WALK_FRAMES) % WALK_FRAMES;
          drawFigure(ctx, f, guardPose(fr, g.dir, 0, expr, f.frame), `w${fr}:${g.dir}:${f.frame}`, x, y, unit);
        }
      },
    });
  }

  // the player
  {
    const py = playerY(s);
    const [x, y] = toScreen(L, 0, py);
    const [, groundY] = s.hop ? toScreen(L, 0, py) : [0, y];
    items.push({
      y: groundY,
      draw: () => {
        playerRing(ctx, x, groundY, shadowW * 1.05);
        const f = cast.player;
        if (over && o.outFor !== null) {
          const q = Math.min(4, Math.floor(o.outFor / 0.09));
          drawFigure(ctx, f, playerOut(q * 0.09, f.frame), `out${q}:${f.frame}`, x, y, unit);
        } else if (s.hop) {
          const q = Math.round((s.hop.t / HOP_SECONDS) * 8);
          drawFigure(ctx, f, playerHop(q / 8, f.frame), `hop${q}:${f.frame}`, x, y, unit);
        } else if (fx.sinceLand < 0.09 && !fx.reduced) {
          // the landing squash
          ctx.save();
          ctx.translate(x, y);
          ctx.scale(1.08, 0.9);
          drawFigure(ctx, f, playerReady('neutral', f.frame), `squash:${f.frame}`, 0, 0, unit);
          ctx.restore();
        } else {
          drawFigure(ctx, f, playerReady(s.semangat < 0.25 ? 'tired' : 'neutral', f.frame), `ready${s.semangat < 0.25 ? 't' : ''}:${f.frame}`, x, y, unit);
        }
        const fs = Math.max(10, Math.min(14, L.figH * 0.16));
        drawTag(ctx, UI.player, x, y - L.figH * 1.02 - (s.hop ? Math.sin(Math.PI * (s.hop.t / HOP_SECONDS)) * 14 * unit : 0), fs);
      },
    });
  }

  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();

  // effects
  for (const p of fx.parts) {
    ctx.globalAlpha = Math.max(0, 1 - p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const t of fx.texts) {
    const a = Math.max(0, 1 - t.life);
    ctx.globalAlpha = a;
    const fs = Math.max(13, Math.min(20, L.figH * 0.22));
    ctx.font = `800 ${fs}px Poppins, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(42,26,14,0.8)';
    const y = t.y - t.life * 30;
    const w = ctx.measureText(t.text).width + fs * 0.8;
    ctx.beginPath();
    ctx.roundRect(t.x - w / 2, y - fs * 0.75, w, fs * 1.5, fs * 0.75);
    ctx.fill();
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, t.x, y + 1);
  }
  ctx.globalAlpha = 1;
}
