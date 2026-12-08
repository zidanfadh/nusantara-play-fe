/**
 * The live layer of Lagu Daerah (Phase 42), drawn every frame: beat lines, the falling notes (each labelled with its not
 * angka digit and octave dots, so colour is never the only cue), hold tails, hit flashes, sparkles, the judgement words,
 * the combo pop, the gong swinging at a section's end, the player and the clapping audience. Reduced motion: no swing,
 * no pop growth, a third of the sparkles.
 */
import type { StageLayout } from '@/lib/games/lagu-daerah/layout';
import { noteY } from '@/lib/games/lagu-daerah/layout';
import type { InstrumentId } from '@/lib/games/lagu-daerah/sound';
import { JUDGEMENT_TEXTS } from '@/lib/games/lagu-daerah/texts';
import type { Chart, GameState, Judgement, Song } from '@/lib/games/lagu-daerah/types';
import { audiencePose, drawFigure, playerPose, type Cast, type PlayerAct } from './figures';
import { INSTRUMENT_COLOURS, gongFrame, pendopoFrame, roundRect } from './stage-art';

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  col: string;
}

interface FloatWord {
  lane: number;
  text: string;
  col: string;
  life: number;
}

export interface Effects {
  reduced: boolean;
  /** Per lane: seconds left of the flash (a hit) and of the press glow. */
  flash: number[];
  press: number[];
  /** A fixed pool (Phase 43: no allocation per hit or per frame); a spark with life ≤ 0 is free. */
  sparks: Spark[];
  /** The next pool slot to reuse when every spark is alive. */
  sparkNext: number;
  words: FloatWord[];
  combo: { n: number; life: number } | null;
  /** Seconds since the last gong (Infinity = none yet). */
  sinceGong: number;
  sinceHit: number;
  hitSide: 'L' | 'R';
  sinceMiss: number;
  /** Seconds since the song ended (cheer / sad), −1 while playing. */
  sinceEnd: number;
}

export function createEffects(lanes: number, reduced: boolean): Effects {
  return {
    reduced,
    flash: new Array(lanes).fill(0),
    press: new Array(lanes).fill(0),
    sparks: Array.from({ length: SPARK_POOL }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, col: '#FEF3E2' })),
    sparkNext: 0,
    words: [],
    combo: null,
    sinceGong: Infinity,
    sinceHit: Infinity,
    hitSide: 'L',
    sinceMiss: Infinity,
    sinceEnd: -1,
  };
}

export const SPARK_POOL = 120;

const WORD_COLOURS: Readonly<Record<Judgement, string>> = { pas: '#F7D36A', bagus: '#BFE3A0', meleset: '#F2B8A8' };

/** A judged tap: lane flash, sparkles (fewer with reduced motion), the word above the hit line. */
export function onJudge(fx: Effects, L: StageLayout, lane: number, j: Judgement, instruments: readonly InstrumentId[]): void {
  fx.words.push({ lane, text: JUDGEMENT_TEXTS[j], col: WORD_COLOURS[j], life: 0.6 });
  if (fx.words.length > 8) fx.words.shift();
  if (j === 'meleset') {
    fx.sinceMiss = 0;
    return;
  }
  fx.flash[lane] = 0.16;
  fx.sinceHit = 0;
  fx.hitSide = lane < L.lanes / 2 ? 'L' : 'R';
  const n = (j === 'pas' ? 10 : 6) * (fx.reduced ? 0.34 : 1);
  const cx = L.laneX[lane] + L.laneW / 2;
  const col = INSTRUMENT_COLOURS[instruments[lane] ?? 'saron'].note;
  for (let i = 0; i < n; i += 1) {
    const a = -Math.PI / 2 + (i / Math.max(1, n - 1) - 0.5) * 2.2;
    const sp = 90 + ((i * 37) % 60);
    const s = fx.sparks[fx.sparkNext];
    fx.sparkNext = (fx.sparkNext + 1) % fx.sparks.length;
    s.x = cx;
    s.y = L.hitY;
    s.vx = Math.cos(a) * sp;
    s.vy = Math.sin(a) * sp;
    s.life = 0.45;
    s.max = 0.45;
    s.col = i % 2 ? '#FEF3E2' : col;
  }
}

export function onCombo(fx: Effects, n: number): void {
  fx.combo = { n, life: 1.1 };
}

export function updateEffects(fx: Effects, dt: number, paused: boolean): void {
  if (paused) return;
  for (let i = 0; i < fx.flash.length; i += 1) {
    fx.flash[i] = Math.max(0, fx.flash[i] - dt);
    fx.press[i] = Math.max(0, fx.press[i] - dt);
  }
  for (const s of fx.sparks) {
    if (s.life <= 0) continue;
    s.life -= dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 260 * dt;
  }
  let k = 0;
  for (const w of fx.words) {
    w.life -= dt;
    if (w.life > 0) fx.words[k++] = w;
  }
  fx.words.length = k;
  if (fx.combo) {
    fx.combo.life -= dt;
    if (fx.combo.life <= 0) fx.combo = null;
  }
  fx.sinceGong += dt;
  fx.sinceHit += dt;
  fx.sinceMiss += dt;
  if (fx.sinceEnd >= 0) fx.sinceEnd += dt;
}

export interface LiveView {
  song: Song;
  chart: Chart;
  /** Song time the frame shows. */
  now: number;
  instruments: readonly InstrumentId[];
  /** Beat phase 0 … 1 (0 = on a beat) for the audience and the player's nod. */
  beat: number;
  playing: boolean;
  failed: boolean | null;
}

/** Draws the highway's live layer (the canvas is cleared first): every frame. */
export function drawLive(ctx: CanvasRenderingContext2D, s: Readonly<GameState>, L: StageLayout, fx: Effects, v: LiveView): void {
  // the canvas covers the highway only (LaguPlay translates by its origin)
  ctx.clearRect(L.highway.x, L.highway.y, L.highway.w, L.highway.h);
  drawHighwayLive(ctx, s, L, fx, v);
}

interface FigureOp {
  fig: Cast['player'];
  pose: ReturnType<typeof playerPose>['pose'];
  key: string;
  x: number;
  y: number;
  scale: number;
  flip: boolean;
}

/** What the stage layer shows now (the cast's poses and the gong): `sig` changes only when the picture does. */
export interface StageFrame {
  sig: string;
  ops: FigureOp[];
  gongSwing: number;
  gongGlow: number;
}

/** The player's scale: standing under the pendopo's roof (about half the hall's height), and the audience's. */
export function castScales(L: StageLayout): { player: number; audience: number } {
  const p = pendopoFrame(L);
  const player = Math.max(0.45, ((p.floorY - p.roofY) * 0.5) / 100);
  // the audience stands in front (closer to us), so it may be a little larger than the player, never much
  const audience = Math.max(0.4, Math.min(player * 1.25, (L.orient === 'wide' ? L.stage.h * 0.2 : L.stage.h * 0.3) / 100));
  return { player, audience };
}

/**
 * Phase 43: every pose the cast shows while a song plays (audience clapping, the player singing, striking, the "oops"),
 * most frequent first, with the scale it is drawn at. LaguPlay bakes them into the sprite banks in idle time, so a pose
 * seen for the first time mid-song is never rasterised inside a frame (that was the phones' long tasks).
 */
export function stagePrewarm(L: StageLayout, cast: Cast, reduced: boolean): FigureOp[] {
  const sc = castScales(L);
  const out: FigureOp[] = [];
  const blinks = [0, 1, 2] as const;
  const add = (fig: FigureOp['fig'], p: { pose: FigureOp['pose']; key: string }, scale: number) => {
    if (!fig.bank.has(p.key)) out.push({ fig, pose: p.pose, key: p.key, x: 0, y: 0, scale, flip: false });
  };
  for (const blink of blinks) {
    cast.audience.forEach((fig, i) => {
      for (let q = 0; q < (reduced ? 1 : 4); q += 1) add(fig, audiencePose(reduced ? 'still' : 'clap', q / 4, 0, blink, i), sc.audience);
    });
    for (const happy of [false, true]) {
      for (let q = 0; q < 4; q += 1) add(cast.player, playerPose({ kind: 'sing', beat: reduced ? 0.5 : q / 4, happy }, blink), sc.player);
    }
  }
  for (const happy of [false, true])
    for (const side of ['L', 'R'] as const) for (let k = 0; k <= 4; k += 1) add(cast.player, playerPose({ kind: 'strike', side, k: k / 4, happy }, 0), sc.player);
  add(cast.player, playerPose({ kind: 'oops', t: 0 }, 0), sc.player);
  // de-duplicate (reduced motion maps several frames onto one key)
  const seen = new Set<string>();
  return out.filter((o) => {
    const k = `${cast.audience.indexOf(o.fig)}|${o.key}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function stageFrame(s: Readonly<GameState>, L: StageLayout, cast: Cast, fx: Effects, v: LiveView): StageFrame {
  const p = pendopoFrame(L);
  const sc = castScales(L);
  const ops: FigureOp[] = [];
  let act: PlayerAct;
  const happy = s.combo >= 10;
  if (v.failed === true) act = { kind: 'sad' };
  else if (v.failed === false) act = { kind: 'cheer', t: Math.max(0, fx.sinceEnd) };
  else if (fx.sinceMiss < 0.35) act = { kind: 'oops', t: fx.sinceMiss };
  else if (fx.sinceHit < 0.22) act = { kind: 'strike', side: fx.hitSide, k: fx.sinceHit / 0.22, happy };
  else act = { kind: 'sing', beat: fx.reduced ? 0.5 : v.beat, happy };
  const pp = playerPose(act, cast.player.frame);
  ops.push({ fig: cast.player, pose: pp.pose, key: pp.key, x: p.cx, y: p.floorY - (p.floorY - p.roofY) * 0.06, scale: sc.player, flip: false });
  const n = cast.audience.length;
  const state: 'clap' | 'still' | 'cheer' | 'sad' = v.failed === false ? 'cheer' : v.failed === true ? 'sad' : fx.reduced || !v.playing ? 'still' : 'clap';
  for (let i = 0; i < n; i += 1) {
    let x: number;
    let y: number;
    if (L.orient === 'wide') {
      const left = L.highway.x + L.highway.w + 30;
      const span = Math.max(80, L.w - left - 30);
      x = left + (span * (i + 0.5)) / n;
      y = p.floorY + (i % 2 ? 22 : 6) * sc.audience;
    } else {
      const left = L.stage.x + L.stage.w * 0.06;
      const span = L.stage.w * 0.88;
      x = left + (span * (i + 0.5)) / n;
      // in front of the pendopo: feet at the stage's bottom edge, two rows
      y = L.stage.y + L.stage.h - 2 - (i % 2 ? 0 : 6);
    }
    const ap = audiencePose(state, v.beat, Math.max(0, fx.sinceEnd), cast.audience[i].frame, i);
    ops.push({ fig: cast.audience[i], pose: ap.pose, key: ap.key, x, y, scale: sc.audience, flip: i >= n / 2 });
  }
  const t = fx.sinceGong;
  const gongSwing = !fx.reduced && Number.isFinite(t) && t < 3 ? Math.round(Math.sin(t * 7) * 0.22 * Math.exp(-t * 1.6) * 50) / 50 : 0;
  const gongGlow = Number.isFinite(t) && t < 0.9 ? Math.round((1 - t / 0.9) * 10) / 10 : 0;
  const sig = `${ops.map((o) => o.key).join('|')}#${gongSwing}#${gongGlow}`;
  return { sig, ops, gongSwing, gongGlow };
}

/** Draws the stage layer (cleared first): only when its frame's `sig` changed. */
export function drawStageLive(ctx: CanvasRenderingContext2D, L: StageLayout, f: StageFrame): void {
  // the canvas covers the stage only (LaguPlay translates by its origin)
  ctx.clearRect(L.stage.x, L.stage.y, L.stage.w, L.stage.h);
  drawGong(ctx, L, f.gongSwing, f.gongGlow);
  for (const o of f.ops) drawFigure(ctx, o.fig, o.pose, o.key, o.x, o.y, o.scale, o.flip);
}

function drawGong(ctx: CanvasRenderingContext2D, L: StageLayout, swing: number, glow: number): void {
  const g = gongFrame(L);
  ctx.save();
  ctx.translate(g.x, g.y - g.r * 1.3);
  ctx.rotate(swing);
  ctx.fillStyle = '#5A3420';
  ctx.fillRect(-0.8, 0, 1.6, g.r * 0.3);
  ctx.translate(0, g.r * 1.3);
  ctx.fillStyle = '#B8862E';
  ctx.beginPath();
  ctx.arc(0, 0, g.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#D9A94A';
  ctx.beginPath();
  ctx.arc(0, 0, g.r * 0.72, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8A5E1E';
  ctx.beginPath();
  ctx.arc(0, 0, g.r * 0.26, 0, Math.PI * 2);
  ctx.fill();
  if (glow > 0) {
    // the shimmer of a struck gong (also with reduced motion: a still glow, no movement)
    ctx.globalAlpha = 0.45 * glow;
    ctx.strokeStyle = '#FEF3E2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, g.r * (1.15 + (1 - glow) * 0.4), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHighwayLive(ctx: CanvasRenderingContext2D, s: Readonly<GameState>, L: StageLayout, fx: Effects, v: LiveView): void {
  const hw = L.highway;
  const now = v.now;
  ctx.save();
  ctx.beginPath();
  // below the karaoke band at the top of the highway
  ctx.rect(hw.x, L.topY - 14, hw.w, L.hitY - L.topY + 16);
  ctx.clip();
  // beat lines (bar lines stronger)
  const bpb = v.song.beatsPerBar;
  for (let b = Math.max(0, Math.floor((now - 0.2) / v.song.spb)); b < v.chart.beats.length; b += 1) {
    const t = v.chart.beats[b];
    if (t > now + L.lead) break;
    const y = noteY(L, t, now);
    ctx.fillStyle = b % bpb === 0 ? 'rgba(254,243,226,0.22)' : 'rgba(254,243,226,0.08)';
    ctx.fillRect(hw.x + 6, Math.round(y), hw.w - 12, b % bpb === 0 ? 2 : 1);
  }
  // lane flashes and press glows
  for (let i = 0; i < L.lanes; i += 1) {
    const f = Math.max(fx.flash[i] / 0.16, fx.press[i] / 0.12 * 0.5);
    if (f <= 0) continue;
    const g = ctx.createLinearGradient(0, L.hitY, 0, L.hitY - (L.hitY - hw.y) * 0.5);
    const col = INSTRUMENT_COLOURS[v.instruments[i] ?? 'saron'].flash;
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = Math.min(1, f);
    ctx.fillStyle = g;
    ctx.fillRect(L.laneX[i] + 2, hw.y, L.laneW - 4, L.hitY - hw.y);
    ctx.globalAlpha = 1;
  }
  // notes
  const noteH = Math.max(18, Math.min(30, L.laneW * 0.32));
  const noteW = L.laneW * 0.78;
  const font = `800 ${Math.round(noteH * 0.66)}px Poppins, system-ui, sans-serif`;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const notes = v.chart.notes;
  // the first note that may be visible: binary search on time
  let lo = 0;
  let hi = notes.length;
  const from = now - 0.6;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (notes[mid].time + notes[mid].hold < from) lo = mid + 1;
    else hi = mid;
  }
  for (let i = lo; i < notes.length; i += 1) {
    const n = notes[i];
    if (n.time > now + L.lead + 0.1) break;
    const res = s.results[i];
    const held = s.holding[n.lane] === i;
    if (res !== undefined && res !== 'meleset' && !(n.hold > 0 && held)) continue; // hit: gone (a held hold stays)
    const col = INSTRUMENT_COLOURS[v.instruments[n.lane] ?? 'saron'];
    const cx = L.laneX[n.lane] + L.laneW / 2;
    let y = noteY(L, n.time, now);
    const missed = res === 'meleset';
    ctx.globalAlpha = missed ? 0.3 : 1;
    if (n.hold > 0) {
      const yEnd = noteY(L, n.time + n.hold, now);
      const headY = held ? L.hitY : y;
      const lost = s.holdResults[i] === 'lepas';
      ctx.fillStyle = lost ? 'rgba(200,190,170,0.35)' : col.note;
      ctx.globalAlpha = missed || lost ? 0.3 : 0.55;
      ctx.fillRect(cx - noteW * 0.18, Math.min(yEnd, headY), noteW * 0.36, Math.abs(headY - yEnd));
      ctx.globalAlpha = missed ? 0.3 : 1;
      if (held) y = L.hitY;
    }
    roundRect(ctx, cx - noteW / 2, y - noteH / 2, noteW, noteH, noteH / 2);
    ctx.fillStyle = missed ? '#9A8E80' : col.note;
    ctx.fill();
    // a darker rim at the bottom (depth)
    ctx.fillStyle = 'rgba(42,26,14,0.28)';
    ctx.fillRect(cx - noteW / 2 + noteH / 2, y + noteH * 0.3, noteW - noteH, noteH * 0.12);
    // the label: the not angka digit with its octave dots, or the kendang's "dang" ring in Mode dengar
    ctx.fillStyle = '#2A1A0E';
    if (n.note >= 0) {
      const sn = v.song.notes[n.note];
      ctx.fillText(String(sn.degree), cx, y + 1);
      const dotR = Math.max(1.6, noteH * 0.08);
      for (let k = 0; k < Math.abs(sn.octave); k += 1) {
        const dy = sn.octave > 0 ? -noteH * 0.34 - k * dotR * 2.4 : noteH * 0.36 + k * dotR * 2.4;
        ctx.beginPath();
        ctx.arc(cx + noteH * 0.42, y + dy, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.beginPath();
      ctx.arc(cx, y, noteH * 0.26, 0, Math.PI * 2);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#2A1A0E';
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  // sparkles
  for (const sp of fx.sparks) {
    if (sp.life <= 0) continue;
    ctx.globalAlpha = Math.max(0, sp.life / sp.max);
    ctx.fillStyle = sp.col;
    ctx.fillRect(sp.x - 2, sp.y - 2, 4, 4);
  }
  ctx.globalAlpha = 1;
  // judgement words above the hit line
  ctx.font = `800 ${Math.round(Math.max(14, Math.min(22, L.laneW * 0.24)))}px Poppins, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  for (const w of fx.words) {
    const k = 1 - w.life / 0.6;
    const x = L.laneX[w.lane] + L.laneW / 2;
    const y = L.hitY - 26 - (fx.reduced ? 0 : k * 18);
    ctx.globalAlpha = Math.min(1, w.life / 0.25);
    ctx.fillStyle = 'rgba(20,12,6,0.75)';
    const tw = ctx.measureText(w.text).width;
    roundRect(ctx, x - tw / 2 - 6, y - 13, tw + 12, 24, 8);
    ctx.fill();
    ctx.fillStyle = w.col;
    ctx.fillText(w.text, x, y);
  }
  ctx.globalAlpha = 1;
  // the combo pop
  if (fx.combo) {
    const k = 1 - fx.combo.life / 1.1;
    const grow = fx.reduced ? 1 : 1 + 0.25 * Math.max(0, 1 - k * 4);
    ctx.globalAlpha = Math.min(1, fx.combo.life / 0.3);
    ctx.font = `900 ${Math.round(28 * grow)}px Poppins, system-ui, sans-serif`;
    ctx.fillStyle = '#F7D36A';
    ctx.fillText(`${fx.combo.n} kombo!`, hw.x + hw.w / 2, hw.y + (L.hitY - hw.y) * 0.3);
    ctx.globalAlpha = 1;
  }
}
