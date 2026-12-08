/**
 * The LIVE canvas layer of Dapur Rasa (Phase 39), drawn every frame over the static warung (warung-art.ts):
 * customers (the Phase 38 flat characters, clipped behind the counter, walking in and out, with expressions and
 * blinking), their order tickets (cached as images: a ticket never changes while its customer waits), patience bars,
 * the plate with its items, the stations' food with a progress ring and a state word, and the juice: steam, sizzle,
 * embers, a pop when an item lands, coins flying to the score, floating points. Reduced motion: no shake, a third of the
 * particles, no flying coins (the score still counts). Flat fills only.
 */
import { buildFlatCharacter, createFlatCanvasCache, drawFlatCharacter, loadFlatCostumes, refreshFlatCharacter, standPose, walkPose, type FlatCanvasCache, type FlatCharacter, type FlatPose } from '@/lib/character/flat/canvas';
import { createBlink, stepBlink, type BlinkState } from '@/lib/character/blink';
import { DIFFICULTY } from '@/lib/games/dapur-rasa/rules';
import { moodOf } from '@/lib/games/dapur-rasa/engine';
import { FEEDBACK, STATION_STATE, UI, dishName } from '@/lib/games/dapur-rasa/texts';
import type { SceneLayout, Rect } from '@/lib/games/dapur-rasa/layout';
import type { Customer, GameState, MenuDef, Mood, Station } from '@/lib/games/dapur-rasa/types';
import { drawDish, drawFood, drawPlate, shadeOf, type Ctx } from './food-art';
import { drawFlame } from './warung-art';

const FONT = 'Poppins, system-ui, sans-serif';
const INK = '#2A1A0E';
const PAPER = '#FFFDF7';
const GOLD = '#D3AF37';

// ---- per-customer looks -------------------------------------------------------------------------------------------------

interface Look {
  ch: FlatCharacter;
  cache: FlatCanvasCache;
  blink: BlinkState;
  frame: 0 | 1 | 2;
  ticket: { key: string; canvas: HTMLCanvasElement | OffscreenCanvas } | null;
}

export interface LiveArt {
  looks: Map<number, Look>;
  /** One cached image per plate (Sulit has two). */
  plates: ({ key: string; canvas: HTMLCanvasElement | OffscreenCanvas } | null)[];
}

export function createLiveArt(): LiveArt {
  return { looks: new Map(), plates: [] };
}

function lookOf(art: LiveArt, c: Customer): Look {
  let l = art.looks.get(c.id);
  if (!l) {
    // Phase 41: a guest from another province may need its costume chunk first (the plain outfit meanwhile)
    void loadFlatCostumes([c.costume]);
    l = {
      ch: buildFlatCharacter({ province: c.costume, gender: c.gender, skinTone: c.skinTone }),
      cache: createFlatCanvasCache({ bitmap: true }),
      blink: createBlink(c.id * 7919),
      frame: 0,
      ticket: null,
    };
    art.looks.set(c.id, l);
  }
  return l;
}

/** Blinks advance with real time (also while paused), and looks of customers who left are dropped. */
export function stepLooks(art: LiveArt, s: GameState, dt: number): void {
  const present = new Set<number>();
  for (const c of s.seats) if (c) present.add(c.id);
  for (const [id, l] of art.looks) {
    if (!present.has(id)) art.looks.delete(id);
    else {
      l.frame = stepBlink(l.blink, dt);
      const ch = refreshFlatCharacter(l.ch);
      if (ch !== l.ch) {
        l.ch = ch;
        l.cache = createFlatCanvasCache({ bitmap: true });
      }
    }
  }
}

function offscreen(w: number, h: number): HTMLCanvasElement | OffscreenCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h)));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, color: string): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
  ctx.fill();
}

/**
 * An order ticket (cached per customer): the dish picture, its name, a row of its component icons (with ×2 and the
 * flame mark of cooked parts), a gold star + "Istimewa" for a special customer, "Tamu" for a guest from another
 * province. Drawn at device pixels `px` per CSS pixel.
 */
function buildTicket(menu: MenuDef, c: Customer, w: number, h: number, px: number, dark: boolean, tail: 'down' | 'left'): HTMLCanvasElement | OffscreenCanvas {
  // 8 px of room for the tail below (down) or on the left (left)
  const cv = offscreen((w + 8) * px, (h + 8) * px);
  const ctx = cv.getContext('2d') as Ctx | null;
  if (!ctx) return cv;
  ctx.scale(px, px);
  if (tail === 'left') ctx.translate(8, 0);
  const paper = dark ? '#F3E7D2' : PAPER;
  if (c.special) roundRect(ctx, 0, 0, w, h, 10, GOLD);
  roundRect(ctx, c.special ? 2.5 : 0, c.special ? 2.5 : 0, w - (c.special ? 5 : 0), h - (c.special ? 5 : 0), 9, paper);
  // tail
  ctx.fillStyle = c.special ? GOLD : paper;
  ctx.beginPath();
  if (tail === 'down') {
    ctx.moveTo(w / 2 - 7, h - 1);
    ctx.lineTo(w / 2 + 7, h - 1);
    ctx.lineTo(w / 2, h + 7);
  } else {
    ctx.moveTo(1, h * 0.55 - 7);
    ctx.lineTo(1, h * 0.55 + 7);
    ctx.lineTo(-7, h * 0.55);
  }
  ctx.closePath();
  ctx.fill();
  const dish = menu.dishes.find((d) => d.id === c.dish);
  if (!dish) return cv;
  const inset = c.special ? 4 : 2;
  // the name across the top
  const fs = Math.max(10, Math.min(14, w * 0.11, h * 0.17));
  // special customer / guest badge on the top right corner: the name keeps clear of it
  const badge = c.special ? '★' : c.costume !== menu.province ? 'Tamu' : null;
  ctx.font = `800 ${Math.max(9, fs * 0.75)}px ${FONT}`;
  const badgeW = badge ? (ctx.measureText?.(badge).width ?? badge.length * 7) + 10 : 0;
  ctx.fillStyle = INK;
  ctx.font = `800 ${fs}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const nameRoom = w - 2 * inset - 6 - (badge ? badgeW + 2 : 0);
  ctx.fillText(dishName(menu.province, dish.id), inset + 3 + nameRoom / 2, inset + 3, nameRoom);
  const top = inset + fs * 1.3 + 4;
  const room = h - top - inset - 3;
  // the dish picture on the left, the components in a 2x2 grid on the right
  const pic = Math.min(room, w * 0.44);
  drawDish(ctx, menu, dish.id, inset + 3 + pic / 2, top + room / 2, pic);
  const counts = new Map<string, number>();
  for (const id of dish.components) counts.set(id, (counts.get(id) ?? 0) + 1);
  const ids = [...counts.keys()];
  const cooked = new Set(menu.trays.filter((t) => t.cook).map((t) => t.component));
  const gx = inset + 6 + pic;
  const gw = w - gx - inset - 3;
  const cols = ids.length > 2 ? 2 : ids.length === 2 && gw > room * 1.6 ? 2 : 1;
  const rows = Math.ceil(ids.length / cols);
  const icon = Math.max(12, Math.min((gw - (cols - 1) * 3) / cols, (room - (rows - 1) * 3) / rows));
  ids.forEach((id, i) => {
    const comp = menu.components.find((x) => x.id === id);
    if (!comp) return;
    const ix = gx + (i % cols) * (icon + 3) + icon / 2;
    const iy = top + Math.floor(i / cols) * (icon + 3) + icon / 2 + (room - rows * icon - (rows - 1) * 3) / 2;
    roundRect(ctx, ix - icon / 2, iy - icon / 2, icon, icon, 5, dark ? '#E6D6BA' : '#F1E6D4');
    drawFood(ctx, comp.art, ix, iy, icon * 0.98);
    if (cooked.has(id)) drawFlame(ctx, ix + icon * 0.33, iy - icon * 0.3, icon * 0.34);
    const n = counts.get(id) ?? 1;
    if (n > 1) {
      roundRect(ctx, ix - icon * 0.02, iy + icon * 0.1, icon * 0.52, icon * 0.4, 4, INK);
      ctx.fillStyle = '#FEF3E2';
      ctx.font = `800 ${Math.max(9, icon * 0.3)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`×${n}`, ix + icon * 0.24, iy + icon * 0.31);
    }
  });
  // special customer / guest: a badge on the top corner (a shape and a word, not colour alone)
  if (badge) {
    ctx.font = `800 ${Math.max(9, fs * 0.75)}px ${FONT}`;
    roundRect(ctx, w - badgeW - 1, -1, badgeW, fs * 1.25, 6, c.special ? '#7A5A00' : '#3F6E9E');
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badge, w - badgeW / 2 - 1, fs * 0.6);
  }
  return cv;
}

// ---- effects ------------------------------------------------------------------------------------------------------------

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  kind: 'steam' | 'spark' | 'ember' | 'smoke' | 'pop';
}

interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

interface Coin {
  x: number;
  y: number;
  tx: number;
  ty: number;
  t: number;
  delay: number;
}

export interface Effects {
  particles: Particle[];
  floaters: Floater[];
  coins: Coin[];
  /** Plate pop scale (1 = rest) and the plate it pops (Phase 43: two plates on Sulit). */
  platePop: number;
  popPlate: number;
  shake: number;
  reduced: boolean;
  /** A deterministic jitter source (no Math.random needed for looks). */
  seed: number;
}

export function createEffects(reduced: boolean): Effects {
  return { particles: [], floaters: [], coins: [], platePop: 0, popPlate: 0, shake: 0, reduced, seed: 1 };
}

function jitter(fx: Effects): number {
  fx.seed = (Math.imul(fx.seed, 1103515245) + 12345) | 0;
  return ((fx.seed >>> 8) & 0xffff) / 0xffff;
}

const MAX_PARTICLES = 140;

function emit(fx: Effects, p: Omit<Particle, 'life'>): void {
  if (fx.particles.length >= (fx.reduced ? MAX_PARTICLES / 3 : MAX_PARTICLES)) return;
  fx.particles.push({ ...p, life: p.max });
}

export function popAt(fx: Effects, x: number, y: number, color = '#FEF3E2', plate = 0): void {
  fx.platePop = 1;
  fx.popPlate = plate;
  const n = fx.reduced ? 3 : 8;
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2;
    emit(fx, { x, y, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60 - 20, max: 0.35, size: 3, color, kind: 'pop' });
  }
}

export function floatText(fx: Effects, x: number, y: number, text: string, color: string): void {
  fx.floaters.push({ x, y, text, color, life: 1.1 });
}

/** Coins from a served customer to the score (the HUD's top-left corner, `tx`, `ty` in canvas pixels). */
export function coinsTo(fx: Effects, x: number, y: number, tx: number, ty: number, n: number): void {
  if (fx.reduced) return;
  for (let i = 0; i < n; i += 1) fx.coins.push({ x: x + (jitter(fx) - 0.5) * 30, y: y + (jitter(fx) - 0.5) * 16, tx, ty, t: 0, delay: i * 0.06 });
}

export function shake(fx: Effects): void {
  if (!fx.reduced) fx.shake = 0.25;
}

/** Steam / sizzle / embers over the cooking stations, then the particles' motion. */
export function updateEffects(fx: Effects, s: GameState, L: SceneLayout, dt: number, paused: boolean): void {
  if (!paused) {
    s.stations.forEach((st, j) => {
      const r = L.stations[j];
      if (!r || st.phase === 'idle') return;
      const cx = r.x + r.w / 2;
      const cy = r.y + r.h * 0.45;
      const rate = (st.phase === 'burnt' ? 10 : st.phase === 'cooking' ? 14 : 6) * (fx.reduced ? 0.33 : 1);
      if (jitter(fx) > rate * dt) return;
      if (st.phase === 'burnt') emit(fx, { x: cx + (jitter(fx) - 0.5) * r.w * 0.4, y: cy, vx: (jitter(fx) - 0.5) * 10, vy: -30, max: 1.4, size: 7 + jitter(fx) * 5, color: '#4A4440', kind: 'smoke' });
      else if (st.method === 'goreng') emit(fx, { x: cx + (jitter(fx) - 0.5) * r.w * 0.6, y: cy + 4, vx: (jitter(fx) - 0.5) * 80, vy: -60 - jitter(fx) * 50, max: 0.35, size: 2, color: '#FFE08A', kind: 'spark' });
      else if (st.method === 'bakar') emit(fx, { x: cx + (jitter(fx) - 0.5) * r.w * 0.6, y: cy + 6, vx: (jitter(fx) - 0.5) * 20, vy: -40 - jitter(fx) * 30, max: 0.8, size: 2.2, color: jitter(fx) > 0.5 ? '#F2A23A' : '#E8642A', kind: 'ember' });
      else emit(fx, { x: cx + (jitter(fx) - 0.5) * r.w * 0.5, y: cy - 4, vx: (jitter(fx) - 0.5) * 12, vy: -26 - jitter(fx) * 16, max: 1.2, size: 6 + jitter(fx) * 6, color: 'rgba(255,255,255,0.55)', kind: 'steam' });
    });
  }
  for (let i = fx.particles.length - 1; i >= 0; i -= 1) {
    const p = fx.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      fx.particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'spark') p.vy += 260 * dt;
    if (p.kind === 'steam' || p.kind === 'smoke') p.size += 8 * dt;
  }
  for (let i = fx.floaters.length - 1; i >= 0; i -= 1) {
    const f = fx.floaters[i];
    f.life -= dt;
    f.y -= 34 * dt;
    if (f.life <= 0) fx.floaters.splice(i, 1);
  }
  for (let i = fx.coins.length - 1; i >= 0; i -= 1) {
    const c = fx.coins[i];
    if (c.delay > 0) c.delay -= dt;
    else c.t += dt / 0.6;
    if (c.t >= 1) fx.coins.splice(i, 1);
  }
  fx.platePop = Math.max(0, fx.platePop - dt * 5);
  fx.shake = Math.max(0, fx.shake - dt);
}

// ---- drawing ------------------------------------------------------------------------------------------------------------

export interface LiveOptions {
  dark: boolean;
  /** Device pixels per CSS pixel (ticket and plate caches). */
  px: number;
  selectedSeat: number | null;
  /** A plate is being dragged: drawn at this point instead. */
  drag: { x: number; y: number; plate: number } | null;
  time: number;
}

const EXPRESSION: Readonly<Record<Mood, 'neutral' | 'tired' | 'happy' | 'surprised'>> = { neutral: 'neutral', tired: 'tired', happy: 'happy', surprised: 'surprised' };

function customerPose(c: Customer, mood: Mood, blink: 0 | 1 | 2): { pose: FlatPose; dx: number } {
  const walkIn = 0.5;
  if (c.state === 'waiting' && c.age < walkIn) {
    const k = 1 - c.age / walkIn;
    return { pose: walkPose(c.age * 2.2, EXPRESSION[mood], blink, 0.8), dx: -k * 60 };
  }
  if (c.state === 'leaving') {
    const k = Math.min(1, c.leaveAge / 0.9);
    if (c.leaveAge < 0.35) return { pose: standPose(EXPRESSION[mood], blink), dx: 0 };
    return { pose: walkPose(c.leaveAge * 2.2, EXPRESSION[mood], blink, 0.8), dx: k * 70 };
  }
  const p = standPose(EXPRESSION[mood], blink);
  if (mood === 'tired') p.angles = { ...p.angles, upperArmL: -0.05, upperArmR: 0.05 };
  return { pose: p, dx: 0 };
}

function patienceColor(share: number): string {
  return share > 0.55 ? '#3E9B4F' : share > 0.3 ? '#E0A21B' : '#C8321F';
}

function drawStation(ctx: Ctx, menu: MenuDef, st: Station, r: Rect, ready: number, window: number): void {
  if (!st.item || st.phase === 'idle') return;
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h * 0.46;
  const size = Math.min(r.w, r.h) * 0.5;
  if (st.phase === 'burnt') {
    ctx.fillStyle = '#2E2622';
    ctx.beginPath();
    ctx.ellipse(cx, cy, size * 0.34, size * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4A3E36';
    ctx.beginPath();
    ctx.ellipse(cx - size * 0.1, cy - size * 0.05, size * 0.12, size * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const tray = menu.trays.find((t) => t.component === st.item);
    const comp = menu.components.find((c) => c.id === st.item);
    const art = st.phase === 'cooking' && tray?.rawArt ? tray.rawArt : comp?.art;
    if (art) drawFood(ctx, art, cx, cy, size);
  }
  // progress ring (cooking: filling clockwise; ready: the window running out) + the state word
  const rr = Math.min(r.w, r.h) * 0.14;
  const rx = r.x + r.w - rr - 4;
  const ry = r.y + rr + 4;
  ctx.fillStyle = 'rgba(42,26,14,0.75)';
  ctx.beginPath();
  ctx.ellipse(rx, ry, rr, rr, 0, 0, Math.PI * 2);
  ctx.fill();
  let share = 0;
  let color = '#F2A23A';
  if (st.phase === 'cooking') share = Math.min(1, st.t / ready);
  else if (st.phase === 'ready') {
    share = Math.max(0, 1 - st.t / window);
    color = '#3E9B4F';
  } else share = 1;
  if (st.phase === 'burnt') color = '#6B6B70';
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(rx, ry);
  ctx.arc(rx, ry, rr * 0.82, -Math.PI / 2, -Math.PI / 2 + share * Math.PI * 2);
  ctx.closePath();
  ctx.fill();
  const word = st.phase === 'cooking' ? STATION_STATE.cooking : st.phase === 'ready' ? FEEDBACK.ready : FEEDBACK.burnt;
  const fs = Math.max(10, Math.min(14, r.h * 0.12));
  ctx.font = `800 ${fs}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tw = Math.min(r.w - 6, (ctx.measureText?.(word).width ?? word.length * fs * 0.6) + fs);
  const bg = st.phase === 'ready' ? '#2F7A3D' : st.phase === 'burnt' ? '#3A3A3E' : 'rgba(42,26,14,0.8)';
  roundRect(ctx, cx - tw / 2, r.y + 3, tw, fs * 1.5, 6, bg);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(word, cx, r.y + 3 + fs * 0.78, tw - 4);
}

/** One frame of the live layer (CSS-pixel coordinates; the caller has set the device-pixel transform). */
export function drawLive(ctx: Ctx, s: GameState, menu: MenuDef, L: SceneLayout, art: LiveArt, fx: Effects, o: LiveOptions): void {
  ctx.clearRect(0, 0, L.w, L.h);
  ctx.save();
  if (fx.shake > 0) ctx.translate(Math.sin(o.time * 90) * 4 * fx.shake * 4, 0);

  // customers, clipped to the area above the counter (the counter hides their legs)
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, L.back.y, L.w, L.counter.y - L.back.y);
  ctx.clip();
  s.seats.forEach((c, k) => {
    if (!c) return;
    const seat = L.seats[k];
    const look = lookOf(art, c);
    const mood = moodOf(c);
    const { pose, dx } = customerPose(c, mood, look.frame);
    drawFlatCharacter(ctx as CanvasRenderingContext2D, look.ch, pose, { x: seat.x + dx, y: seat.y, scale: seat.scale }, look.cache);
  });
  ctx.restore();

  // tickets and patience bars
  s.seats.forEach((c, k) => {
    if (!c) return;
    const seat = L.seats[k];
    const look = lookOf(art, c);
    const fade = c.state === 'leaving' ? Math.max(0, 1 - c.leaveAge / 0.4) : Math.min(1, c.age / 0.3);
    if (fade <= 0) return;
    const b = seat.bubble;
    const key = `${c.id}:${b.w}x${b.h}:${o.px}:${o.dark ? 1 : 0}:${seat.tail}`;
    if (!look.ticket || look.ticket.key !== key) look.ticket = { key, canvas: buildTicket(menu, c, b.w, b.h, o.px, o.dark, seat.tail) };
    ctx.globalAlpha = fade;
    if (o.selectedSeat === k && c.state === 'waiting') roundRect(ctx, b.x - 4, b.y - 4, b.w + 8, b.h + 8, 12, o.dark ? '#F4AE52' : '#B4500F');
    ctx.drawImage(look.ticket.canvas as CanvasImageSource, b.x - (seat.tail === 'left' ? 8 : 0), b.y, b.w + 8, b.h + 8);
    if (c.state === 'waiting') {
      const share = Math.max(0, c.left / c.patience);
      const bar = seat.bar;
      roundRect(ctx, bar.x, bar.y + 4, bar.w, bar.h, 4, 'rgba(42,26,14,0.55)');
      roundRect(ctx, bar.x + 1, bar.y + 5, Math.max(0, (bar.w - 2) * share), bar.h - 2, 3, patienceColor(share));
    }
    ctx.globalAlpha = 1;
    // reactions over the head
    if (c.state === 'leaving' && c.outcome === 'timeout') floatBadge(ctx, seat.x, b.y + b.h + 22, '…', '#6B5A48');
    if (c.reaction > 0) floatBadge(ctx, seat.x, b.y + b.h + 22, '!', '#C8321F');
  });

  // stations
  const d = DIFFICULTY[s.difficulty];
  s.stations.forEach((st, j) => L.stations[j] && drawStation(ctx, menu, st, L.stations[j], d.cookSeconds, d.readyWindow));

  // the plates (cached image of their items; drawn at the pointer while dragged). Phase 43: with two plates the
  // active one stands on a gold mat (its DOM label says "▸ Piring n", so colour is not the only cue).
  const two = s.plates.length > 1;
  let dragged: { img: CanvasImageSource; p: Rect } | null = null;
  s.plates.forEach((items, i) => {
    const p = L.plates[i];
    if (!p) return;
    const pkey = `${items.join(',')}:${p.w}x${p.h}:${o.px}`;
    let cached = art.plates[i];
    if (!cached || cached.key !== pkey) {
      const size = Math.min(p.w, p.h * 1.35);
      const cv = offscreen(p.w * o.px, p.h * o.px);
      const pc = cv.getContext('2d') as Ctx | null;
      if (pc) {
        pc.scale(o.px, o.px);
        drawPlate(pc, menu, items, p.w / 2, p.h / 2, size);
      }
      cached = { key: pkey, canvas: cv };
      art.plates[i] = cached;
    }
    if (two && i === s.active) {
      roundRect(ctx, p.x - 4, p.y - 4, p.w + 8, p.h + 8, 12, o.dark ? 'rgba(247,211,106,0.55)' : 'rgba(211,175,55,0.6)');
      roundRect(ctx, p.x - 1, p.y - 1, p.w + 2, p.h + 2, 10, o.dark ? 'rgba(42,26,14,0.55)' : 'rgba(254,243,226,0.7)');
    }
    const img = cached.canvas as CanvasImageSource;
    const dragging = o.drag && o.drag.plate === i;
    if (dragging) {
      ctx.globalAlpha = 0.35;
      ctx.drawImage(img, p.x, p.y, p.w, p.h);
      ctx.globalAlpha = 1;
      dragged = { img, p };
      return;
    }
    const pop = 1 + (fx.popPlate === i ? fx.platePop : 0) * 0.08;
    ctx.drawImage(img, p.x + (p.w * (1 - pop)) / 2, p.y + (p.h * (1 - pop)) / 2, p.w * pop, p.h * pop);
    if (items.length === 0) {
      ctx.fillStyle = o.dark ? 'rgba(254,243,226,0.8)' : 'rgba(42,26,14,0.55)';
      ctx.font = `600 ${Math.max(10, Math.min(13, p.h * 0.12))}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(UI.plateEmpty, p.x + p.w / 2, p.y + p.h * (two ? 0.6 : 0.5), p.w * 0.8);
    }
  });

  // the bin
  drawBin(ctx, L.trash, o.dark);

  // the dragged plate on top of everything but the effects
  if (dragged && o.drag) {
    const { img, p } = dragged as { img: CanvasImageSource; p: Rect };
    ctx.drawImage(img, o.drag.x - p.w / 2, o.drag.y - p.h / 2, p.w, p.h);
  }

  // particles, coins, floating points
  for (const q of fx.particles) {
    const a = Math.max(0, q.life / q.max);
    ctx.globalAlpha = q.kind === 'steam' || q.kind === 'smoke' ? a * 0.7 : a;
    ctx.fillStyle = q.color;
    ctx.beginPath();
    ctx.ellipse(q.x, q.y, q.size, q.size * (q.kind === 'spark' ? 0.6 : 1), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const c of fx.coins) {
    if (c.delay > 0) continue;
    const t = c.t;
    const x = c.x + (c.tx - c.x) * t;
    const y = c.y + (c.ty - c.y) * t - Math.sin(t * Math.PI) * 60;
    ctx.fillStyle = '#A8801E';
    ctx.beginPath();
    ctx.ellipse(x, y + 1, 7, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.ellipse(x, y, 7, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const f of fx.floaters) {
    ctx.globalAlpha = Math.min(1, f.life * 2);
    ctx.font = `800 18px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tw = (ctx.measureText?.(f.text).width ?? f.text.length * 10) + 14;
    roundRect(ctx, f.x - tw / 2, f.y - 13, tw, 26, 13, 'rgba(42,26,14,0.85)');
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y + 1);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function floatBadge(ctx: Ctx, x: number, y: number, text: string, color: string): void {
  roundRect(ctx, x - 13, y - 13, 26, 26, 13, color);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 16px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 1);
}

function drawBin(ctx: Ctx, r: Rect, dark: boolean): void {
  const body = dark ? '#8A8F96' : '#6B7078';
  const cx = r.x + r.w / 2;
  const w = r.w * 0.56;
  const h = r.h * 0.56;
  const top = r.y + r.h * 0.26;
  roundRect(ctx, r.x, r.y, r.w, r.h, 8, dark ? '#4A3524' : '#FBF3E4');
  roundRect(ctx, cx - w / 2 - 3, top - 4, w + 6, 6, 3, shadeOf(body, -0.2));
  roundRect(ctx, cx - 5, top - 9, 10, 6, 2, shadeOf(body, -0.2));
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, top + 3);
  ctx.lineTo(cx + w / 2, top + 3);
  ctx.lineTo(cx + w * 0.4, top + h);
  ctx.lineTo(cx - w * 0.4, top + h);
  ctx.closePath();
  ctx.fill();
  for (const k of [-1, 0, 1]) roundRect(ctx, cx + k * w * 0.2 - 1.5, top + 8, 3, h - 13, 1.5, shadeOf(body, 0.25));
  ctx.fillStyle = dark ? '#FEF3E2' : INK;
  ctx.font = `700 ${Math.max(9, Math.min(11, r.h * 0.2))}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(UI.trashShort, cx, r.y + r.h - 2, r.w);
}

