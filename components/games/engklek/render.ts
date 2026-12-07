/**
 * The LIVE canvas layer of Engklek (Phase 41), drawn every frame over the static court (court-art.ts): the target box's
 * soft highlight, the gacuk (a terracotta tile shard: in the hand, flying with its shadow, sliding, lying in its box),
 * the slingshot band and the aim guide while aiming, the player and the friends (flat 2D characters from their sprite
 * banks, figures.ts, back to front), the wobble meter over the player on one foot, the sawah flag, chalk dust and
 * floating points. Reduced motion: no landing squash, a third of the particles (the shake is the page's, switched off).
 */
import { BALANCE, BEND_SECONDS, THROW_ORIGIN, TURN_SECONDS } from '@/lib/games/engklek/rules';
import { HEAD, boxCenter, boxRect } from '@/lib/games/engklek/court';
import { flightDistance, gacukPoint, playerPoint, throwDir, wobbleOf } from '@/lib/games/engklek/engine';
import { toScreen, type CourtLayout } from '@/lib/games/engklek/layout';
import type { GameState } from '@/lib/games/engklek/types';
import { drawFigure, friendPose, playerPose, type Cast, type PlayerAct } from './figures';

/** The player's ring: red with dots (as Galasin's player; never colour alone: it is the only ringed figure). */
export const PLAYER_MARK = { colour: '#c8382c', ink: '#ffe7b0' } as const;
/** The gacuk: a terracotta tile shard. */
export const GACUK_LOOK = { top: '#D9774A', side: '#A9471F' } as const;
/** The wobble meter: green while steady, amber, red near the fall (with the clean tick: not colour alone). */
export const WOBBLE_COLOURS = { steady: '#3F9B4E', unsteady: '#E0A030', falling: '#C8382C', back: 'rgba(42,26,14,0.72)', tick: '#FEF3E2' } as const;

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
  /** Real-time clock (s) and the seconds since the last landing / throw / clear / Meleset. */
  clock: number;
  sinceLand: number;
  sinceThrow: number;
  sinceClear: number;
  sinceMiss: number;
  seed: number;
}

export function createEffects(reduced: boolean): Effects {
  return { reduced, parts: [], texts: [], clock: 0, sinceLand: 9, sinceThrow: 9, sinceClear: 9, sinceMiss: 9, seed: 1 };
}

function rnd(fx: Effects): number {
  fx.seed = (fx.seed * 16807) % 2147483647;
  return (fx.seed - 1) / 2147483646;
}

/** Chalk (or sand) dust at a screen point. */
export function dustPuff(fx: Effects, x: number, y: number, n: number, color: string): void {
  const count = fx.reduced ? Math.ceil(n / 3) : n;
  for (let i = 0; i < count; i += 1) {
    const a = Math.PI + rnd(fx) * Math.PI;
    const sp = 18 + rnd(fx) * 40;
    fx.parts.push({ x: x + (rnd(fx) - 0.5) * 10, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.4, life: 0, max: 0.3 + rnd(fx) * 0.25, r: 2 + rnd(fx) * 2.6, color });
  }
}

export function floatText(fx: Effects, x: number, y: number, text: string, color: string): void {
  fx.texts.push({ x, y, text, color, life: 0 });
  if (fx.texts.length > 6) fx.texts.shift();
}

export function updateEffects(fx: Effects, dt: number, paused: boolean): void {
  fx.clock += dt;
  fx.sinceLand += dt;
  fx.sinceThrow += dt;
  fx.sinceClear += dt;
  fx.sinceMiss += dt;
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

/** What the UI's aim looks like right now (pointer drag or keyboard). */
export interface AimView {
  active: boolean;
  angle: number;
  power: number;
  /** The guide's share of the predicted flight (0 = no guide). */
  guide: number;
  /** The slingshot band: the pull in screen px from the gacuk (pointer drags only). */
  pull: [number, number] | null;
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

function gacukShape(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.fillStyle = GACUK_LOOK.side;
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.18, r, r * 0.62, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = GACUK_LOOK.top;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.95, y - r * 0.05);
  ctx.lineTo(x - r * 0.35, y - r * 0.55);
  ctx.lineTo(x + r * 0.7, y - r * 0.45);
  ctx.lineTo(x + r * 0.95, y + r * 0.05);
  ctx.lineTo(x + r * 0.2, y + r * 0.42);
  ctx.lineTo(x - r * 0.7, y + r * 0.32);
  ctx.closePath();
  ctx.fill();
}

/** The outline of a box as screen points (the head: its half disc). */
function boxOutline(L: CourtLayout, box: number): [number, number][] {
  if (box === 9) {
    const pts: [number, number][] = [];
    for (let i = 0; i <= 16; i += 1) {
      const a = (i / 16) * Math.PI;
      pts.push(toScreen(L, HEAD.x + Math.cos(a) * HEAD.r, HEAD.y + Math.sin(a) * HEAD.r));
    }
    return pts;
  }
  const r = boxRect(box);
  return [toScreen(L, r.x0, r.y0), toScreen(L, r.x1, r.y0), toScreen(L, r.x1, r.y1), toScreen(L, r.x0, r.y1)];
}

function fillPoly(ctx: CanvasRenderingContext2D, pts: [number, number][], color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

/** The sawah flag: a pole and a red pennant with cream dots. */
function flag(ctx: CanvasRenderingContext2D, x: number, y: number, h: number): void {
  ctx.fillStyle = '#6E4A2A';
  ctx.fillRect(x - h * 0.03, y - h, h * 0.06, h);
  ctx.fillStyle = PLAYER_MARK.colour;
  ctx.beginPath();
  ctx.moveTo(x + h * 0.03, y - h);
  ctx.lineTo(x + h * 0.6, y - h * 0.82);
  ctx.lineTo(x + h * 0.03, y - h * 0.62);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PLAYER_MARK.ink;
  for (const [dx, dy] of [[0.15, 0.88], [0.3, 0.8], [0.15, 0.72]] as const) {
    ctx.beginPath();
    ctx.arc(x + h * dx, y - h * dy, Math.max(1, h * 0.03), 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The player's act from the game state and the effects' clocks. */
export function playerAct(s: Readonly<GameState>, fx: Effects, aim: AimView): PlayerAct {
  switch (s.phase) {
    case 'aim':
    case 'sawahAim':
      return aim.active ? { kind: 'aim', power: aim.power } : { kind: 'idle' };
    case 'flight':
    case 'sawahFlight':
      return fx.sinceThrow < 0.3 ? { kind: 'release', t: fx.sinceThrow } : { kind: 'idle' };
    case 'trip': {
      const t = s.trip!;
      if (t.hop) return { kind: 'hop', u: t.hop.t / t.hop.dur, feet: t.hop.feet };
      if (t.turning > 0) return { kind: 'turn', u: 1 - t.turning / TURN_SECONDS };
      if (t.bending > 0) return { kind: 'bend', k: Math.sin(Math.PI * (1 - t.bending / BEND_SECONDS)), oneFoot: t.feet === 1 };
      if (t.feet === 1) return { kind: 'oneFoot', wobble: wobbleOf(s), t: fx.clock };
      return { kind: 'land', k: Math.max(0, 1 - t.stance / 0.18) };
    }
    case 'pause':
      if (fx.sinceClear < fx.sinceMiss) return { kind: 'cheer', t: fx.sinceClear };
      return s.lastCause === 'balance' ? { kind: 'footDown', t: fx.sinceMiss } : { kind: 'miss', t: fx.sinceMiss };
    case 'over':
      return s.complete ? { kind: 'cheer', t: fx.sinceClear } : { kind: 'sad', t: fx.sinceMiss };
  }
}

/** One frame of the live layer. */
export function drawLive(ctx: CanvasRenderingContext2D, s: Readonly<GameState>, L: CourtLayout, cast: Cast, fx: Effects, aim: AimView): void {
  ctx.clearRect(0, 0, L.w, L.h);
  const unit = L.figH / 100;
  const shadowW = L.figH * 0.2;

  // the target box (aiming, flying): a soft pulsing fill
  if ((s.phase === 'aim' || s.phase === 'flight') && s.target <= 9) {
    const a = fx.reduced ? 0.22 : 0.16 + 0.1 * (0.5 + 0.5 * Math.sin(fx.clock * 4));
    fillPoly(ctx, boxOutline(L, s.target), `rgba(255,236,170,${a.toFixed(3)})`);
  }
  // the sawah flag
  if (s.sawah) {
    const [cx, cy] = boxCenter(s.sawah);
    const [x, y] = toScreen(L, cx + 0.25, cy);
    flag(ctx, x, y, L.figH * 0.55);
  }

  // the gacuk lying in its box (until it is picked up), or flying / sliding
  const gr = Math.max(5, L.scale * 0.13);
  const holding = !!s.trip?.holding;
  if (s.gacuk && !holding) {
    const g = gacukPoint(s.gacuk);
    const [x, y] = toScreen(L, g.x, g.y);
    const lift = g.air * L.scale * 0.9;
    shadow(ctx, x, y + gr * 0.3, gr * (1 - g.air * 0.3));
    gacukShape(ctx, x, y - lift, gr * (1 + g.air * 0.35));
  }

  type Item = { y: number; draw: () => void };
  const items: Item[] = [];

  // friends
  cast.friends.forEach((f, i) => {
    const spot = L.friends[i];
    if (!spot) return;
    const [x, y] = toScreen(L, spot[0], spot[1]);
    const state = fx.sinceClear < 1.6 && fx.sinceClear < fx.sinceMiss ? 'cheer' : fx.sinceMiss < 1.6 ? 'gasp' : 'idle';
    const t = state === 'cheer' ? fx.sinceClear : fx.sinceMiss;
    items.push({
      y,
      draw: () => {
        shadow(ctx, x, y, shadowW * 0.9);
        const { pose, key } = friendPose(state, t, f.frame, i);
        drawFigure(ctx, f, pose, key, x, y, unit, spot[0] > 0);
      },
    });
  });

  // the player
  {
    const p = playerPoint(s);
    const [x, y] = toScreen(L, p.x, p.y);
    const air = p.air * L.scale * 0.42;
    const act = playerAct(s, fx, aim);
    items.push({
      y,
      draw: () => {
        playerRing(ctx, x, y, shadowW * 1.05);
        const f = cast.player;
        const { pose, key, flip } = playerPose(act, f.frame);
        const facingDown = s.trip?.dir === -1 && act.kind !== 'turn';
        if (act.kind === 'land' && fx.sinceLand < 0.08 && !fx.reduced) {
          ctx.save();
          ctx.translate(x, y);
          ctx.scale(1.07, 0.92);
          drawFigure(ctx, f, pose, key, 0, 0, unit, facingDown);
          ctx.restore();
        } else drawFigure(ctx, f, pose, key, x, y - air, unit, flip || facingDown);
        // the gacuk in the hand while aiming (home) and while carrying it home
        if (s.phase === 'aim' || s.phase === 'sawahAim') {
          const up = aim.active ? 0.5 + aim.power * 0.35 : 0.42;
          gacukShape(ctx, x - L.figH * 0.24, y - L.figH * up, gr);
        }
        // the wobble meter on one foot
        if (act.kind === 'oneFoot' || (act.kind === 'bend' && act.oneFoot)) {
          const w = Math.min(1, wobbleOf(s));
          const bw = Math.max(36, L.figH * 0.7);
          const bh = Math.max(6, L.figH * 0.07);
          const bx = x - bw / 2;
          const by = y - L.figH * 1.16 - bh;
          ctx.fillStyle = WOBBLE_COLOURS.back;
          ctx.beginPath();
          ctx.roundRect(bx - 2, by - 2, bw + 4, bh + 4, (bh + 4) / 2);
          ctx.fill();
          ctx.fillStyle = w < BALANCE.CLEAN_WOBBLE ? WOBBLE_COLOURS.steady : w < 0.8 ? WOBBLE_COLOURS.unsteady : WOBBLE_COLOURS.falling;
          ctx.beginPath();
          ctx.roundRect(bx, by, Math.max(bh, bw * w), bh, bh / 2);
          ctx.fill();
          ctx.fillStyle = WOBBLE_COLOURS.tick;
          ctx.fillRect(bx + bw * BALANCE.CLEAN_WOBBLE - 1, by - 1, 2, bh + 2);
        }
      },
    });
  }

  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();

  // the slingshot band and the aim guide (over the figures)
  if (aim.active && (s.phase === 'aim' || s.phase === 'sawahAim')) {
    const [hx, hy] = toScreen(L, THROW_ORIGIN[0], THROW_ORIGIN[1]);
    const handY = hy - L.figH * (0.5 + aim.power * 0.35);
    const handX = hx - L.figH * 0.24;
    if (aim.pull) {
      ctx.strokeStyle = 'rgba(42,26,14,0.55)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(handX, handY);
      ctx.lineTo(handX + aim.pull[0], handY + aim.pull[1]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (aim.guide > 0 && s.phase === 'aim') {
      const [dx, dy] = throwDir(aim.angle);
      const len = flightDistance(aim.power) * aim.guide;
      const r = Math.max(2.5, L.scale * 0.05);
      for (let d = 0.35; d <= len; d += 0.28) {
        const [x, y] = toScreen(L, THROW_ORIGIN[0] + dx * d, THROW_ORIGIN[1] + dy * d);
        // a dark rim and a cream dot: visible on earth, sand and chalk
        ctx.fillStyle = 'rgba(42,26,14,0.75)';
        ctx.beginPath();
        ctx.arc(x, y, r + 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFF8E1';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // the power ring around the hand (every difficulty: it shows the input, not the target)
    const pr = Math.max(14, L.figH * 0.22);
    ctx.lineWidth = Math.max(3, pr * 0.22);
    ctx.strokeStyle = 'rgba(42,26,14,0.45)';
    ctx.beginPath();
    ctx.arc(handX, handY, pr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#F7D36A';
    ctx.beginPath();
    ctx.arc(handX, handY, pr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, aim.power));
    ctx.stroke();
  }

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
    ctx.globalAlpha = Math.max(0, 1 - t.life);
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
