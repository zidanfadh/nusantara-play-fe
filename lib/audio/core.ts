/**
 * The synthesis core of the sound engine (Phase 21) in ONE self-contained function: seeded random
 * numbers, DSP helpers and every instrument and effect renderer. It renders into Float32Arrays sample
 * by sample (no Web Audio involved), so a sound is computed once, is identical in every browser and in
 * Node tests, and becomes an AudioBuffer only in `buffers.ts`.
 *
 * Why one function: the buffers are rendered in a Web Worker started from a Blob of
 * `soundCore.toString()` (`render-worker-source.ts`), like the congklak AI (lib/games/congklak/core.ts:
 * this Next.js version's Turbopack does not bundle `new Worker(new URL(...))`). The function must
 * therefore reference NOTHING outside its own body (only `import type` and plain globals like Math) and
 * keep to plain syntax: functions, objects, arrays; no classes, no async, no generators.
 * tests/audio/sound-core.test.ts runs the worker text in isolation.
 *
 * Every renderer returns 1 (mono) or 2 (stereo) channels normalized to a 0.9 peak; the cue sets the level.
 */

/** Every sound the engine can render. */
export type SoundId =
  | 'saron'
  | 'bonang'
  | 'gong'
  | 'dang'
  | 'tak'
  | 'kecapi'
  | 'pad'
  | 'drone'
  | 'whoosh'
  | 'wind'
  | 'gust'
  | 'dust'
  | 'paper'
  | 'tap'
  | 'stamp'
  | 'seed'
  | 'gasing'
  | 'cricket'
  | 'bird'
  | 'chime'
  | 'sparkle'
  | 'shimmer'
  | 'swell'
  | 'tick'
  // Phase 23 (egrang)
  | 'bamboo'
  | 'batok'
  | 'thud'
  // Phase 39 (dapur rasa)
  | 'sizzle'
  | 'bubble'
  | 'crackle'
  | 'clink'
  | 'coin'
  | 'buzz'
  | 'puff'
  | 'murmur'
  // Phase 40 (galasin)
  | 'step'
  | 'whistle'
  | 'cheer'
  // Phase 41 (engklek)
  | 'gacuk'
  | 'slide'
  | 'plok'
  | 'aduh'
  // Phase 42 (lagu daerah)
  | 'gambang'
  | 'suling'
  | 'clap'
  // Phase 45 (congklak and gasing)
  | 'biji'
  | 'dug'
  | 'rattle'
  | 'dengung'
  | 'tali'
  | 'kayu'
  | 'ooh'
  | 'clatter';

/**
 * A sound and its parameters: `hz` pitch, `notes` chord or arpeggio (Hz), `len` length in seconds (beds,
 * whooshes, pads), `v` variant number (clicks, chirps), `up` direction of a whoosh.
 */
export interface SoundRef {
  id: SoundId;
  hz?: number;
  notes?: readonly number[];
  len?: number;
  v?: number;
  up?: boolean;
}

export type Channels = Float32Array[];

export function soundCore() {
  // ---- random ---------------------------------------------------------------------------------------
  /** mulberry32: small, fast, seeded; numbers in [0, 1). */
  function seededRng(seed: number): () => number {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** A stable 32-bit seed from a string (FNV-1a). */
  function seedFrom(text: string): number {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i += 1) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  /** The cache key of a sound: the id and its parameters, rounded so equal sounds share one buffer. */
  function soundKey(ref: SoundRef): string {
    const parts: string[] = [ref.id];
    if (ref.hz !== undefined) parts.push('h' + ref.hz.toFixed(2));
    if (ref.notes) parts.push('n' + ref.notes.map((n) => n.toFixed(1)).join(','));
    if (ref.len !== undefined) parts.push('l' + ref.len.toFixed(2));
    if (ref.v !== undefined) parts.push('v' + ref.v);
    if (ref.up !== undefined) parts.push(ref.up ? 'up' : 'down');
    return parts.join('|');
  }

  // ---- DSP helpers ----------------------------------------------------------------------------------
  function samples(sr: number, seconds: number): Float32Array {
    return new Float32Array(Math.max(1, Math.ceil(sr * seconds)));
  }

  /**
   * Adds a decaying sine ("mode"): amp · e^(−t/decay) · sin(2πft + phase) from `start` s, with a linear
   * attack. A damped-resonator recurrence (two multiplies per sample). Skipped at or above Nyquist.
   */
  function addMode(out: Float32Array, sr: number, freq: number, amp: number, decay: number, start?: number, attack?: number, phase?: number): void {
    if (freq <= 0 || freq >= sr * 0.48 || amp === 0) return;
    const s0 = Math.round((start || 0) * sr);
    const att = Math.max(1, Math.round((attack === undefined ? 0.002 : attack) * sr));
    const w = (2 * Math.PI * freq) / sr;
    const r = Math.exp(-1 / (decay * sr));
    const c = 2 * r * Math.cos(w);
    const r2 = r * r;
    const ph = phase || 0;
    let y2 = (amp * Math.sin(ph - w)) / r;
    let y1 = amp * Math.sin(ph);
    const end = Math.min(out.length, s0 + Math.ceil(decay * sr * 9.3));
    for (let i = s0; i < end; i += 1) {
      const n = i - s0;
      out[i] += n < att ? (y1 * n) / att : y1;
      const y = c * y1 - r2 * y2;
      y2 = y1;
      y1 = y;
    }
  }

  type FilterType = 'lowpass' | 'highpass' | 'bandpass';

  function coefficients(type: FilterType, freq: number, q: number, sr: number): number[] {
    const f = Math.min(Math.max(freq, 10), sr * 0.45);
    const w = (2 * Math.PI * f) / sr;
    const cos = Math.cos(w);
    const alpha = Math.sin(w) / (2 * q);
    let b0 = alpha;
    let b1 = 0;
    let b2 = -alpha;
    if (type === 'lowpass') {
      b0 = (1 - cos) / 2;
      b1 = 1 - cos;
      b2 = b0;
    } else if (type === 'highpass') {
      b0 = (1 + cos) / 2;
      b1 = -(1 + cos);
      b2 = b0;
    }
    const a0 = 1 + alpha;
    return [b0 / a0, b1 / a0, b2 / a0, (-2 * cos) / a0, (1 - alpha) / a0];
  }

  /** RBJ biquad in place; `freq` may be a function of time in seconds (coefficients every 32 samples). */
  function filter(data: Float32Array, sr: number, type: FilterType, freq: number | ((t: number) => number), q?: number): Float32Array {
    const qq = q || 0.707;
    const sweep = typeof freq === 'function';
    let k = coefficients(type, sweep ? (freq as (t: number) => number)(0) : (freq as number), qq, sr);
    let x1 = 0;
    let x2 = 0;
    let y1 = 0;
    let y2 = 0;
    for (let i = 0; i < data.length; i += 1) {
      if (sweep && (i & 31) === 0) k = coefficients(type, (freq as (t: number) => number)(i / sr), qq, sr);
      const x = data[i];
      const y = k[0] * x + k[1] * x1 + k[2] * x2 - k[3] * y1 - k[4] * y2;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
      data[i] = y;
    }
    return data;
  }

  function noise(n: number, rnd: () => number): Float32Array {
    const out = new Float32Array(n);
    for (let i = 0; i < n; i += 1) out[i] = rnd() * 2 - 1;
    return out;
  }

  function shape(data: Float32Array, sr: number, env: (t: number) => number): Float32Array {
    for (let i = 0; i < data.length; i += 1) data[i] *= env(i / sr);
    return data;
  }

  function mix(out: Float32Array, src: Float32Array, gain: number, atSec?: number, sr?: number): void {
    const at = atSec && sr ? Math.round(atSec * sr) : 0;
    const n = Math.min(src.length, out.length - at);
    for (let i = 0; i < n; i += 1) out[at + i] += src[i] * gain;
  }

  /** Linear attack over `a` s, then exponential decay with time constant `d` s. */
  function ad(a: number, d: number) {
    return function (t: number) {
      return t < a ? t / a : Math.exp(-(t - a) / d);
    };
  }

  /** sin² rise over `rise` s, hold, sin² fall over `fall` s; total `len` s. */
  function swell(len: number, rise: number, fall: number) {
    return function (t: number) {
      if (t < rise) return Math.pow(Math.sin((Math.PI / 2) * (t / rise)), 2);
      if (t > len - fall) return Math.pow(Math.sin((Math.PI / 2) * Math.max(0, (len - t) / fall)), 2);
      return 1;
    };
  }

  /** Mallet or slap: a short bandpassed noise burst. */
  function burst(sr: number, rnd: () => number, seconds: number, centre: number, q: number, decay: number): Float32Array {
    const b = noise(Math.ceil(seconds * sr), rnd);
    filter(b, sr, 'bandpass', centre, q);
    return shape(b, sr, ad(0.0006, decay));
  }

  /** A sine whose frequency follows `freq(t)` (phase accumulation). */
  function glide(sr: number, seconds: number, freq: (t: number) => number, env: (t: number) => number): Float32Array {
    const out = samples(sr, seconds);
    let phase = 0;
    for (let i = 0; i < out.length; i += 1) {
      const t = i / sr;
      phase += (2 * Math.PI * freq(t)) / sr;
      out[i] = Math.sin(phase) * env(t);
    }
    return out;
  }

  /** Two decorrelated noise channels through the same filter and envelope (wide stereo beds). */
  function stereoNoise(sr: number, len: number, rnd: () => number, process: (ch: Float32Array) => void): Channels {
    const n = Math.ceil(len * sr);
    const l = noise(n, rnd);
    const r = noise(n, rnd);
    process(l);
    process(r);
    return [l, r];
  }

  function peakOf(chs: Channels): number {
    let peak = 0;
    for (let c = 0; c < chs.length; c += 1) {
      const ch = chs[c];
      for (let i = 0; i < ch.length; i += 1) {
        const a = ch[i] < 0 ? -ch[i] : ch[i];
        if (a > peak) peak = a;
      }
    }
    return peak;
  }

  /** Fades the last `fadeSec` to zero and scales to a 0.9 peak. */
  function finish(chs: Channels, sr: number, fadeSec?: number): Channels {
    const fade = Math.min(Math.round((fadeSec || 0.04) * sr), chs[0].length);
    for (let c = 0; c < chs.length; c += 1) {
      const ch = chs[c];
      for (let i = 0; i < fade; i += 1) ch[ch.length - 1 - i] *= i / fade;
    }
    const peak = peakOf(chs);
    if (peak > 0) {
      const k = 0.9 / peak;
      for (let c = 0; c < chs.length; c += 1) {
        const ch = chs[c];
        for (let i = 0; i < ch.length; i += 1) ch[i] *= k;
      }
    }
    return chs;
  }

  // ---- instruments ----------------------------------------------------------------------------------

  /**
   * Metallophone bar (saron) or kettle (bonang): additive inharmonic partials with exponential decays and
   * a mallet burst; two voices a few Hz apart beat against each other ("ombak", the gamelan shimmer).
   */
  function metallophone(sr: number, hz: number, rnd: () => number, kind: 'saron' | 'bonang'): Channels {
    const saron = kind === 'saron';
    const len = saron ? 2.6 : 2.0;
    const ratios = saron ? [1, 2.76, 5.4, 8.93] : [1, 2.01, 2.76, 4.1];
    const amps = saron ? [1, 0.38, 0.14, 0.05] : [1, 0.22, 0.16, 0.05];
    const decays = saron ? [1.7, 0.75, 0.32, 0.16] : [1.25, 0.6, 0.4, 0.22];
    const ombak = saron ? 4.6 : 3.2;
    const l = samples(sr, len);
    const r = samples(sr, len);
    for (let p = 0; p < ratios.length; p += 1) {
      const ph = rnd() * 6.28;
      addMode(l, sr, hz * ratios[p], amps[p], decays[p], 0, 0.0025, ph);
      addMode(r, sr, (hz + ombak) * ratios[p], amps[p] * 0.9, decays[p], 0, 0.0025, ph + 1);
      addMode(l, sr, (hz + ombak) * ratios[p], amps[p] * 0.35, decays[p], 0, 0.0025, ph + 2);
      addMode(r, sr, hz * ratios[p], amps[p] * 0.35, decays[p], 0, 0.0025, ph + 3);
    }
    const mallet = burst(sr, rnd, 0.03, saron ? 2600 : 1500, 1.2, 0.006);
    mix(l, mallet, 0.18);
    mix(r, mallet, 0.18);
    filter(l, sr, 'lowpass', 6500);
    filter(r, sr, 'lowpass', 6500);
    return finish([l, r], sr, 0.2);
  }

  /**
   * Gong ageng: a low fundamental (~65 Hz) and its partials, each pair a fraction of a Hz apart (slow
   * beating), a soft mallet thump and a ~6 s decay. The hero hit.
   */
  function gong(sr: number, hz: number, rnd: () => number): Channels {
    const len = 7.5;
    const l = samples(sr, len);
    const r = samples(sr, len);
    const ratios = [1, 1.49, 2.0, 2.44, 2.98, 4.1, 5.3];
    const amps = [1, 0.22, 0.55, 0.16, 0.2, 0.08, 0.05];
    const decays = [2.6, 1.3, 2.0, 1.0, 0.9, 0.5, 0.35];
    const beats = [0.75, 0.4, 1.3, 0.6, 0.9, 1.1, 1.4];
    for (let p = 0; p < ratios.length; p += 1) {
      const f = hz * ratios[p];
      const ph = rnd() * 6.28;
      addMode(l, sr, f, amps[p] * 0.6, decays[p], 0, 0.018, ph);
      addMode(l, sr, f + beats[p], amps[p] * 0.4, decays[p], 0, 0.018, ph + 0.7);
      addMode(r, sr, f + beats[p] * 0.5, amps[p] * 0.6, decays[p], 0, 0.018, ph + 1.4);
      addMode(r, sr, f - beats[p] * 0.5, amps[p] * 0.4, decays[p], 0, 0.018, ph + 2.1);
    }
    // Soft mallet: a low thump and a little felt noise.
    const thump = glide(sr, 0.25, (t) => 48 + 30 * Math.exp(-t / 0.03), ad(0.003, 0.07));
    const felt = burst(sr, rnd, 0.08, 400, 0.8, 0.02);
    mix(l, thump, 0.5);
    mix(r, thump, 0.5);
    mix(l, felt, 0.25);
    mix(r, felt, 0.25);
    filter(l, sr, 'lowpass', 3500);
    filter(r, sr, 'lowpass', 3500);
    return finish([l, r], sr, 0.6);
  }

  /** Kendang: a pitched membrane (sine with a fast pitch drop) plus a short noise slap. dang = low, tak = high. */
  function kendang(sr: number, rnd: () => number, high: boolean): Channels {
    const len = high ? 0.25 : 0.6;
    const out = high
      ? glide(sr, len, (t) => 380 + 160 * Math.exp(-t / 0.012), ad(0.001, 0.045))
      : glide(sr, len, (t) => 92 + 85 * Math.exp(-t / 0.035), ad(0.002, 0.16));
    if (!high) mix(out, glide(sr, 0.3, (t) => 150 + 60 * Math.exp(-t / 0.02), ad(0.002, 0.05)), 0.3);
    const slap = burst(sr, rnd, 0.06, high ? 2400 : 900, high ? 1.1 : 0.7, high ? 0.018 : 0.012);
    mix(out, slap, high ? 0.55 : 0.3);
    return finish([out], sr, 0.03);
  }

  /** Kecapi pluck: Karplus–Strong (a noise burst circulating in a tuned delay line with an averaging loss). */
  function kecapi(sr: number, hz: number, rnd: () => number): Channels {
    const len = 2.4;
    const out = samples(sr, len);
    const period = sr / hz;
    const n = Math.max(2, Math.floor(period));
    const frac = period - n - 0.5; // the two-point average adds half a sample of delay
    const fracDelay = frac < 0 ? frac + 1 : frac;
    const ap = (1 - fracDelay) / (1 + fracDelay);
    const line = new Float32Array(n);
    let lp = 0;
    for (let i = 0; i < n; i += 1) {
      lp += 0.5 * (rnd() * 2 - 1 - lp);
      line[i] = lp;
    }
    const loss = Math.pow(10, -3 / (1.9 * hz));
    let idx = 0;
    let apX = 0;
    let apY = 0;
    for (let i = 0; i < out.length; i += 1) {
      const cur = line[idx];
      const avg = 0.5 * (cur + line[(idx + 1) % n]) * loss;
      const y = ap * avg + apX - ap * apY;
      apX = avg;
      apY = y;
      out[i] = cur;
      line[idx] = y;
      idx = (idx + 1) % n;
    }
    // Pluck position and body: a gentle lowpass and a little attack softening.
    filter(out, sr, 'lowpass', 4200);
    shape(out, sr, (t) => Math.min(1, t / 0.002));
    return finish([out], sr, 0.15);
  }

  /** Warm pad: detuned soft triangles per note through a breathing lowpass, slow swell in and out. */
  function pad(sr: number, notes: readonly number[], len: number, rnd: () => number): Channels {
    const out: Channels = [samples(sr, len), samples(sr, len)];
    const detunes = [-7, 0, 7];
    for (let c = 0; c < 2; c += 1) {
      const ch = out[c];
      for (let k = 0; k < notes.length; k += 1) {
        for (let d = 0; d < detunes.length; d += 1) {
          const f = notes[k] * Math.pow(2, (detunes[d] + (c === 0 ? -2 : 2)) / 1200);
          const inc = f / sr;
          let p = rnd();
          const amp = 1 / (notes.length * detunes.length);
          for (let i = 0; i < ch.length; i += 1) {
            ch[i] += (4 * Math.abs(p - 0.5) - 1) * amp;
            p += inc;
            if (p >= 1) p -= 1;
          }
        }
      }
      filter(ch, sr, 'lowpass', (t) => 950 + 300 * Math.sin(2 * Math.PI * 0.11 * t + c), 0.8);
      shape(ch, sr, swell(len, Math.min(1.4, len / 3), Math.min(1.8, len / 3)));
    }
    return finish(out, sr, 0.05);
  }

  /** Low drone: a sine, two soft harmonics and a breath of filtered noise, slowly wavering. */
  function drone(sr: number, hz: number, len: number, rnd: () => number): Channels {
    const out = samples(sr, len);
    addMode(out, sr, hz, 1, 1e6, 0, 0.6);
    addMode(out, sr, hz * 2, 0.3, 1e6, 0, 0.6, 1);
    addMode(out, sr, hz * 3.01, 0.1, 1e6, 0, 0.6, 2);
    const breath = filter(noise(out.length, rnd), sr, 'lowpass', 380);
    mix(out, breath, 0.12);
    const env = swell(len, 1.0, 1.6);
    shape(out, sr, (t) => (0.85 + 0.15 * Math.sin(2 * Math.PI * 0.21 * t)) * env(t));
    return finish([out], sr, 0.05);
  }

  /** Whoosh: bandpassed noise sweeping up (rise) or down (dive), wide stereo. */
  function whoosh(sr: number, len: number, up: boolean, rnd: () => number): Channels {
    const from = up ? 260 : 2800;
    const to = up ? 2600 : 180;
    const sweep = (t: number) => from * Math.pow(to / from, Math.min(1, t / len));
    const edges = swell(len, 0.05, 0.08);
    const env = up ? (t: number) => Math.pow(Math.min(1, t / len), 2.2) * edges(t) : swell(len, len * 0.22, len * 0.6);
    return finish(
      stereoNoise(sr, len, rnd, (ch) => {
        filter(ch, sr, 'bandpass', sweep, 1.1);
        shape(ch, sr, env);
      }),
      sr,
    );
  }

  /** Wind bed: lowpassed noise whose cutoff and level drift slowly. */
  function wind(sr: number, len: number, rnd: () => number): Channels {
    return finish(
      stereoNoise(sr, len, rnd, (ch) => {
        filter(ch, sr, 'lowpass', (t) => 420 + 260 * Math.sin(2 * Math.PI * 0.13 * t) + 120 * Math.sin(2 * Math.PI * 0.37 * t + 1), 0.9);
        filter(ch, sr, 'highpass', 90);
        const env = swell(len, 1.2, 1.4);
        shape(ch, sr, (t) => (0.7 + 0.3 * Math.sin(2 * Math.PI * 0.09 * t + 2)) * env(t));
      }),
      sr,
    );
  }

  /** A single gust: a band of noise rising and falling. */
  function gust(sr: number, len: number, rnd: () => number): Channels {
    return finish(
      stereoNoise(sr, len, rnd, (ch) => {
        filter(ch, sr, 'bandpass', (t) => 450 + 900 * Math.sin(Math.PI * Math.min(1, t / len)), 0.8);
        shape(ch, sr, swell(len, len * 0.35, len * 0.6));
      }),
      sr,
    );
  }

  /** Dust: fine crackle (sparse tiny impulses) over a soft high hiss, swelling and thinning out. */
  function dust(sr: number, len: number, rnd: () => number): Channels {
    const out: Channels = [samples(sr, len), samples(sr, len)];
    for (let c = 0; c < 2; c += 1) {
      const ch = out[c];
      const hiss = filter(noise(ch.length, rnd), sr, 'highpass', 2500);
      mix(ch, hiss, 0.08);
      const grains = Math.round(len * 55);
      for (let g = 0; g < grains; g += 1) {
        const at = Math.floor(rnd() * ch.length);
        const amp = 0.2 + rnd() * 0.5;
        for (let i = 0; i < 60 && at + i < ch.length; i += 1) ch[at + i] += (rnd() * 2 - 1) * amp * Math.exp(-i / 9);
      }
      filter(ch, sr, 'lowpass', 6000);
      shape(ch, sr, swell(len, len * 0.25, len * 0.6));
    }
    return finish(out, sr);
  }

  /** Paper swish: a short band of noise sweeping down. */
  function paper(sr: number, rnd: () => number): Channels {
    const len = 0.26;
    const out = noise(Math.ceil(len * sr), rnd);
    filter(out, sr, 'bandpass', (t) => 3600 - 6000 * t, 0.9);
    shape(out, sr, (t) => (t < 0.05 ? t / 0.05 : Math.exp(-(t - 0.05) / 0.06)));
    return finish([out], sr);
  }

  /** Soft tap: a card settling on a table. */
  function tap(sr: number, rnd: () => number): Channels {
    const out = burst(sr, rnd, 0.1, 900, 0.6, 0.012);
    addMode(out, sr, 190, 0.5, 0.03);
    return finish([out], sr);
  }

  /** Stamp: a low thump plus a paper slap. */
  function stamp(sr: number, rnd: () => number): Channels {
    const out = glide(sr, 0.5, (t) => 46 + 50 * Math.exp(-t / 0.025), ad(0.002, 0.11));
    mix(out, burst(sr, rnd, 0.12, 1700, 0.7, 0.03), 0.55);
    mix(out, burst(sr, rnd, 0.06, 350, 0.7, 0.015), 0.5);
    return finish([out], sr);
  }

  /** Congklak seed: a short wooden click (two resonances and a bandpassed tick); variants differ in pitch. */
  function seed(sr: number, rnd: () => number): Channels {
    const f = 2000 + rnd() * 500;
    const out = samples(sr, 0.09);
    addMode(out, sr, f, 1, 0.011, 0, 0.0004);
    addMode(out, sr, f * 1.58, 0.45, 0.007, 0, 0.0004);
    addMode(out, sr, 850 + rnd() * 120, 0.35, 0.02, 0, 0.0006);
    mix(out, burst(sr, rnd, 0.02, f, 5, 0.003), 0.5);
    return finish([out], sr, 0.01);
  }

  /** Gasing whirr: a bandpassed saw with a falling pitch and a fast tremolo, plus air hiss. */
  function gasing(sr: number, len: number, rnd: () => number): Channels {
    const out = samples(sr, len);
    let p = 0;
    for (let i = 0; i < out.length; i += 1) {
      const t = i / sr;
      const k = t / len;
      const f = 190 * (1 - 0.32 * k * k);
      p += f / sr;
      if (p >= 1) p -= 1;
      const trem = 0.65 + 0.35 * Math.sin(2 * Math.PI * (9 - 3 * k) * t);
      out[i] = (2 * p - 1) * trem;
    }
    filter(out, sr, 'bandpass', 950, 1.4);
    const hiss = filter(noise(out.length, rnd), sr, 'bandpass', 2600, 0.8);
    mix(out, hiss, 0.12);
    shape(out, sr, swell(len, 0.5, len * 0.3));
    return finish([out], sr);
  }

  /** Cricket: two groups of three short FM chirps around 4 kHz. */
  function cricket(sr: number, rnd: () => number): Channels {
    const len = 0.5;
    const carrier = 3900 + rnd() * 600;
    const out = samples(sr, len);
    for (let g = 0; g < 2; g += 1) {
      for (let k = 0; k < 3; k += 1) {
        const start = g * 0.24 + k * 0.034;
        const s0 = Math.round(start * sr);
        const n = Math.round(0.018 * sr);
        for (let i = 0; i < n && s0 + i < out.length; i += 1) {
          const t = i / sr;
          const fm = Math.sin(2 * Math.PI * 70 * t) * 2.2;
          out[s0 + i] += Math.sin(2 * Math.PI * carrier * t + fm) * Math.sin((Math.PI * i) / n);
        }
      }
    }
    filter(out, sr, 'lowpass', 6000);
    return finish([out], sr, 0.01);
  }

  /** Bird: two or three gliding FM syllables with vibrato. */
  function bird(sr: number, rnd: () => number): Channels {
    const syllables = 2 + Math.floor(rnd() * 2);
    const base = 2100 + rnd() * 700;
    const out = samples(sr, 0.7);
    let at = 0.02;
    for (let s = 0; s < syllables; s += 1) {
      const dur = 0.08 + rnd() * 0.07;
      const rise = 900 + rnd() * 600;
      const syl = glide(
        sr,
        dur,
        (t) => base + rise * Math.sin(Math.PI * (t / dur)) + 110 * Math.sin(2 * Math.PI * 32 * t),
        (t) => Math.pow(Math.sin(Math.PI * Math.min(1, t / dur)), 2),
      );
      mix(out, syl, 1 - s * 0.15, at, sr);
      at += dur + 0.04 + rnd() * 0.05;
    }
    filter(out, sr, 'lowpass', 5200);
    return finish([out], sr, 0.02);
  }

  /** Soft bell: bell-like partials with long decays and a slight beating pair. */
  function chime(sr: number, hz: number, rnd: () => number): Channels {
    const len = 2.6;
    const l = samples(sr, len);
    const r = samples(sr, len);
    const ratios = [1, 2.0, 3.01, 4.17, 5.43];
    const amps = [1, 0.45, 0.25, 0.12, 0.06];
    const decays = [2.0, 1.3, 0.9, 0.6, 0.4];
    for (let p = 0; p < ratios.length; p += 1) {
      const ph = rnd() * 6.28;
      addMode(l, sr, hz * ratios[p], amps[p], decays[p], 0, 0.004, ph);
      addMode(r, sr, (hz + 1.4) * ratios[p], amps[p], decays[p], 0, 0.004, ph + 1);
    }
    filter(l, sr, 'lowpass', 7000);
    filter(r, sr, 'lowpass', 7000);
    return finish([l, r], sr, 0.2);
  }

  /** "+10 XP" sparkle: a quick bright pelog arpeggio (the notes come from the cue) of short bells. */
  function sparkle(sr: number, notes: readonly number[], rnd: () => number): Channels {
    const len = 1.4;
    const l = samples(sr, len);
    const r = samples(sr, len);
    for (let k = 0; k < notes.length; k += 1) {
      const at = k * 0.055;
      const ph = rnd() * 6.28;
      const pan = notes.length > 1 ? k / (notes.length - 1) : 0.5;
      const ratios = [1, 2.0, 3.01];
      const amps = [1, 0.3, 0.12];
      for (let p = 0; p < ratios.length; p += 1) {
        addMode(l, sr, notes[k] * ratios[p], amps[p] * (1 - pan * 0.5), 0.55 / (p + 1), at, 0.002, ph);
        addMode(r, sr, (notes[k] + 2) * ratios[p], amps[p] * (0.5 + pan * 0.5), 0.55 / (p + 1), at, 0.002, ph + 1);
      }
    }
    filter(l, sr, 'lowpass', 7500);
    filter(r, sr, 'lowpass', 7500);
    return finish([l, r], sr, 0.1);
  }

  /** Shimmer: a cloud of soft high bell partials on the given notes, entering one after another. */
  function shimmer(sr: number, notes: readonly number[], len: number, rnd: () => number): Channels {
    const l = samples(sr, len);
    const r = samples(sr, len);
    for (let k = 0; k < 16; k += 1) {
      const f = notes[k % notes.length] * (1 + (rnd() - 0.5) * 0.004) * (k >= notes.length ? 2 : 1);
      const at = rnd() * Math.min(0.8, len / 3);
      const ch = rnd() < 0.5 ? l : r;
      addMode(ch, sr, f, 0.5 + rnd() * 0.5, 0.6 + rnd() * 1.2, at, 0.03, rnd() * 6.28);
    }
    filter(l, sr, 'lowpass', 7000);
    filter(r, sr, 'lowpass', 7000);
    return finish([l, r], sr, 0.3);
  }

  /** Rising swell: noise sweeping up plus the chord, both growing towards the end (where a hit lands). */
  function swellUp(sr: number, notes: readonly number[], len: number, rnd: () => number): Channels {
    const air = whoosh(sr, len, true, rnd);
    const tone = pad(sr, notes, len, rnd);
    const rise = (t: number) => Math.pow(Math.min(1, t / len), 1.6);
    for (let c = 0; c < 2; c += 1) {
      shape(tone[c], sr, rise);
      mix(tone[c], air[c], 0.35);
      shape(tone[c], sr, swell(len, 0.02, 0.06));
    }
    return finish(tone, sr, 0.03);
  }

  /**
   * Bamboo knock (Phase 23, egrang bambu steps): a hollow tube struck at its foot. A short tuned resonance
   * with a near-octave partial (an open tube), a woody third partial and a bright attack; variants (`v`)
   * are two different poles (left / right foot), a few semitones apart.
   */
  function bamboo(sr: number, v: number, rnd: () => number): Channels {
    const f = v === 1 ? 560 : 470;
    const out = samples(sr, 0.32);
    addMode(out, sr, f, 1, 0.075, 0, 0.0008);
    addMode(out, sr, f * 2.03, 0.42, 0.045, 0, 0.0008, 1.1);
    addMode(out, sr, f * 3.92, 0.14, 0.022, 0, 0.0008, 2.3);
    addMode(out, sr, 180, 0.35, 0.05, 0, 0.002);
    mix(out, burst(sr, rnd, 0.03, 1900, 1.4, 0.004), 0.45);
    filter(out, sr, 'lowpass', 5200);
    return finish([out], sr, 0.03);
  }

  /**
   * Coconut-shell "tok" (Phase 23, egrang batok steps): a small, hard, hollow shell on packed earth. A high
   * short resonance (the shell's cavity), a low body thump and a click; variants (`v`) = left / right shell.
   */
  function batokTok(sr: number, v: number, rnd: () => number): Channels {
    const f = v === 1 ? 1080 : 930;
    const out = samples(sr, 0.2);
    addMode(out, sr, f, 1, 0.032, 0, 0.0004);
    addMode(out, sr, f * 1.71, 0.3, 0.018, 0, 0.0004, 0.8);
    addMode(out, sr, 240, 0.55, 0.04, 0, 0.0015);
    mix(out, burst(sr, rnd, 0.02, 2600, 2, 0.003), 0.5);
    filter(out, sr, 'lowpass', 6500);
    return finish([out], sr, 0.02);
  }

  /**
   * Thud (Phase 23): a body landing on earth (a fall from the stilts, `v` 0) or a lighter stumble (a shell
   * slipping off, `v` 1): a falling low sine, a dull noise thump and a little scattered grit.
   */
  function thud(sr: number, v: number, rnd: () => number): Channels {
    const light = v === 1;
    const len = light ? 0.35 : 0.7;
    const out = glide(sr, len, (t) => (light ? 90 : 62) + (light ? 70 : 60) * Math.exp(-t / 0.03), ad(0.002, light ? 0.06 : 0.13));
    mix(out, filter(burst(sr, rnd, 0.2, 260, 0.6, light ? 0.03 : 0.06), sr, 'lowpass', 600), 0.7);
    const grit = filter(noise(Math.ceil(len * sr), rnd), sr, 'bandpass', 2200, 0.7);
    shape(grit, sr, (t) => (t < 0.02 ? 0 : Math.exp(-(t - 0.02) / 0.08)) * 0.25);
    mix(out, grit, light ? 0.3 : 0.45);
    return finish([out], sr, 0.05);
  }

  /**
   * Phase 39 (Dapur Rasa) kitchen sounds. Sizzle (goreng): bright hiss with a slow flutter and many tiny oil pops,
   * `len` s, faded in and out (it plays while an item cooks and is faded out when it leaves the stove).
   */
  function sizzle(sr: number, len: number, rnd: () => number): Channels {
    const ph = rnd() * 6;
    const chs = stereoNoise(sr, len, rnd, (ch) => {
      filter(ch, sr, 'highpass', 2600, 0.7);
      filter(ch, sr, 'lowpass', 9500, 0.7);
      shape(ch, sr, (t) => Math.min(1, t / 0.12) * Math.min(1, Math.max(0, len - t) / 0.3) * (0.5 + 0.25 * Math.sin(t * 7.3 + ph) + 0.15 * Math.sin(t * 13.1 + ph * 2)));
    });
    const pops = Math.floor(len * 16);
    for (let i = 0; i < pops; i += 1) {
      const at = rnd() * Math.max(0.01, len - 0.4) + 0.1;
      mix(chs[i % 2], burst(sr, rnd, 0.02, 2600 + rnd() * 3200, 2.2, 0.003), 0.6 + rnd() * 0.8, at, sr);
    }
    return finish(chs, sr, 0.2);
  }

  /** Bubbling pot (rebus / kukus): a low rumble and many little rising blips. */
  function bubble(sr: number, len: number, rnd: () => number): Channels {
    const out = samples(sr, len);
    mix(out, filter(noise(out.length, rnd), sr, 'lowpass', 320, 0.7), 0.35);
    const n = Math.floor(len * 10);
    for (let i = 0; i < n; i += 1) {
      const at = rnd() * Math.max(0.01, len - 0.15);
      const f0 = 280 + rnd() * 520;
      mix(out, glide(sr, 0.07, (t) => f0 * (1 + t * 16), ad(0.004, 0.025)), 0.35 + rnd() * 0.45, at, sr);
    }
    shape(out, sr, (t) => Math.min(1, t / 0.2) * Math.min(1, Math.max(0, len - t) / 0.3));
    return finish([out], sr, 0.2);
  }

  /** Crackle (bakar): a soft charcoal roar with random sharp crackles. */
  function crackle(sr: number, len: number, rnd: () => number): Channels {
    const ph = rnd() * 5;
    const chs = stereoNoise(sr, len, rnd, (ch) => {
      filter(ch, sr, 'lowpass', 700, 0.6);
      shape(ch, sr, (t) => 0.45 * Math.min(1, t / 0.2) * Math.min(1, Math.max(0, len - t) / 0.3) * (0.75 + 0.25 * Math.sin(t * 3.1 + ph)));
    });
    const n = Math.floor(len * 11);
    for (let i = 0; i < n; i += 1) {
      const at = rnd() * Math.max(0.01, len - 0.4) + 0.1;
      mix(chs[i % 2], burst(sr, rnd, 0.012, 1500 + rnd() * 2800, 3, 0.0018), 0.9 + rnd() * 0.9, at, sr);
    }
    return finish(chs, sr, 0.2);
  }

  /** Plate clink: an item landing on an enamel plate (bright, short, two metallic modes). */
  function clink(sr: number, v: number, rnd: () => number): Channels {
    const f = 2300 + v * 260 + rnd() * 80;
    const out = samples(sr, 0.25);
    addMode(out, sr, f, 1, 0.05, 0, 0.0004);
    addMode(out, sr, f * 1.73, 0.45, 0.03, 0, 0.0004);
    addMode(out, sr, 1180 + v * 60, 0.3, 0.04, 0, 0.0008);
    mix(out, burst(sr, rnd, 0.015, 4000, 2, 0.002), 0.35);
    return finish([out], sr, 0.03);
  }

  /** Coins: three quick bright metallic taps, a little higher each time. */
  function coin(sr: number, rnd: () => number): Channels {
    const out = samples(sr, 0.5);
    for (let k = 0; k < 3; k += 1) {
      const f = 3150 + k * 260 + rnd() * 60;
      addMode(out, sr, f, 0.9, 0.06, k * 0.065, 0.0004);
      addMode(out, sr, f * 1.5, 0.35, 0.04, k * 0.065, 0.0004);
    }
    return finish([out], sr, 0.05);
  }

  /** A soft "wrong" buzz: two detuned low tones through a lowpass, short and gentle. */
  function buzz(sr: number): Channels {
    const len = 0.42;
    const out = samples(sr, len);
    for (const f of [146, 152]) {
      let ph = 0;
      for (let i = 0; i < out.length; i += 1) {
        ph += f / sr;
        out[i] += 0.5 * (2 * (ph - Math.floor(ph)) - 1);
      }
    }
    filter(out, sr, 'lowpass', 900, 0.7);
    shape(out, sr, (t) => Math.min(1, t / 0.02) * Math.max(0, 1 - t / len));
    return finish([out], sr, 0.05);
  }

  /** Puff: a burnt item smoking out (a soft noise breath sweeping down). */
  function puff(sr: number, rnd: () => number): Channels {
    const len = 0.6;
    const out = noise(Math.ceil(len * sr), rnd);
    filter(out, sr, 'lowpass', (t) => 1400 * Math.exp(-t / 0.25) + 180, 0.8);
    shape(out, sr, ad(0.03, 0.17));
    return finish([out], sr, 0.05);
  }

  /**
   * Warung murmur (ambience): several low "voices", noise through moving formant bands with a syllable-like
   * amplitude (3 to 6 Hz), no words; `len` s, faded at both ends so copies can overlap.
   */
  function murmur(sr: number, len: number, rnd: () => number): Channels {
    const chs: Channels = [samples(sr, len), samples(sr, len)];
    for (let v = 0; v < 6; v += 1) {
      const f0 = 320 + rnd() * 420;
      const rate = 3 + rnd() * 3;
      const ph = rnd() * 6;
      const voice = noise(chs[0].length, rnd);
      filter(voice, sr, 'bandpass', (t) => f0 * (1 + 0.25 * Math.sin(t * 1.7 + ph)), 4);
      shape(voice, sr, (t) => Math.max(0, Math.sin(t * rate * Math.PI + ph)) * (0.5 + 0.5 * Math.sin(t * 0.37 + ph)));
      mix(chs[v % 2], voice, 0.6);
      mix(chs[(v + 1) % 2], voice, 0.25);
    }
    for (const ch of chs) shape(ch, sr, swell(len, 1, 1));
    return finish(chs, sr, 0.3);
  }

  /** UI tick: a tiny bright click. */
  function tick(sr: number): Channels {
    const out = samples(sr, 0.06);
    addMode(out, sr, 1750, 1, 0.009, 0, 0.0003);
    addMode(out, sr, 3500, 0.2, 0.004, 0, 0.0003);
    return finish([out], sr, 0.005);
  }

  /**
   * Sample rate a sound is rendered at, from the engine's base rate (24 kHz): dark sounds (pads, drone,
   * gong, wind, gust, swell, gasing; nothing above ~5 kHz) at half of it, which halves their cost. The
   * browser resamples every buffer to the output rate when it plays.
   */
  /** Phase 40: a bare foot landing on hard earth (galasin hop): a soft low thump and a little grit. `v` = 0 / 1. */
  function step(sr: number, v: number, rnd: () => number): Channels {
    const len = 0.22;
    const out = glide(sr, len, (t) => (v ? 120 : 105) + 60 * Math.exp(-t / 0.02), ad(0.002, 0.035));
    mix(out, filter(burst(sr, rnd, 0.12, v ? 900 : 700, 0.8, 0.025), sr, 'lowpass', 2400), 0.55);
    return finish([out], sr, 0.03);
  }
  /** Phase 40: a referee's pea whistle: a bright tone with a fast trill (the pea), a breathy edge. `len` seconds. */
  function whistle(sr: number, len: number, rnd: () => number): Channels {
    const out = glide(sr, len, (t) => 2650 * (1 + 0.035 * Math.sign(Math.sin(t * 2 * Math.PI * 38))), swell(len, 0.015, Math.min(0.08, len / 3)));
    const air = filter(noise(out.length, rnd), sr, 'bandpass', 2700, 3);
    shape(air, sr, swell(len, 0.01, Math.min(0.08, len / 3)));
    mix(out, air, 0.35);
    return finish([out], sr, 0.02);
  }
  /** Phase 40: a small group cheering ("yeay!"): voiced vowels rising, with clapping, in stereo. */
  function cheer(sr: number, rnd: () => number): Channels {
    const len = 1.3;
    const chs: Channels = [samples(sr, len), samples(sr, len)];
    for (let v = 0; v < 5; v += 1) {
      const f0 = 220 + rnd() * 160;
      const start = rnd() * 0.08;
      const dur = 0.7 + rnd() * 0.4;
      const voice = glide(sr, start + dur, (t) => f0 * (1 + 0.25 * Math.min(1, Math.max(0, t - start) / 0.25)), (t) => (t < start ? 0 : Math.min(1, (t - start) / 0.04) * Math.max(0, 1 - (t - start) / dur)));
      const formant = filter(Float32Array.from(voice), sr, 'bandpass', 900 + rnd() * 500, 1.5);
      mix(chs[v % 2], formant, 0.7);
      mix(chs[(v + 1) % 2], formant, 0.3);
    }
    for (let k = 0; k < 9; k += 1) {
      const at = 0.15 + k * 0.11 + rnd() * 0.03;
      const clap = burst(sr, rnd, 0.06, 1500 + rnd() * 600, 1.2, 0.012);
      mix(chs[k % 2], clap, 0.55, at, sr);
      mix(chs[(k + 1) % 2], clap, 0.2, at, sr);
    }
    return finish(chs, sr, 0.15);
  }
  /**
   * Phase 41: the gacuk (a flat stone or a tile shard) clicking down on hard ground: a short bright knock with two
   * stony modes and a gritty edge. `v` 1 = picked up (softer, a little lower).
   */
  function gacuk(sr: number, v: number, rnd: () => number): Channels {
    const soft = v === 1;
    const out = samples(sr, 0.18);
    const f = (soft ? 1900 : 2450) + rnd() * 120;
    addMode(out, sr, f, 1, soft ? 0.012 : 0.018, 0, 0.0004);
    addMode(out, sr, f * 1.62, 0.55, 0.01, 0, 0.0004);
    addMode(out, sr, 820 + rnd() * 60, soft ? 0.25 : 0.45, 0.02, 0, 0.0008);
    mix(out, burst(sr, rnd, 0.05, soft ? 2400 : 3600, 1.6, 0.006), soft ? 0.35 : 0.6);
    return finish([out], sr, 0.02);
  }
  /** Phase 41: the gacuk sliding over earth or sand: a short gritty scrape that slows down (`len` seconds). */
  function slide(sr: number, len: number, rnd: () => number): Channels {
    const out = noise(Math.ceil(len * sr), rnd);
    filter(out, sr, 'bandpass', (t) => 2200 - 1000 * Math.min(1, t / len), 1.1);
    const ph = rnd() * 6;
    shape(out, sr, (t) => Math.min(1, t / 0.01) * Math.max(0, 1 - t / len) * (0.7 + 0.3 * Math.sin(t * 90 + ph)));
    return finish([out], sr, 0.03);
  }
  /**
   * Phase 41: a soft "plok": a bare foot landing on packed earth, rounder and softer than the galasin step. `v` 1 =
   * both feet (two thumps 22 ms apart).
   */
  function plok(sr: number, v: number, rnd: () => number): Channels {
    const out = samples(sr, 0.3);
    const thump = () => {
      const t = glide(sr, 0.22, (x) => 95 + 85 * Math.exp(-x / 0.018), ad(0.003, 0.04));
      mix(t, filter(burst(sr, rnd, 0.08, 600, 0.9, 0.018), sr, 'lowpass', 1600), 0.4);
      return t;
    };
    mix(out, thump(), 1);
    if (v === 1) mix(out, thump(), 0.8, 0.022, sr);
    return finish([out], sr, 0.03);
  }
  /**
   * Phase 41: a gentle "aduh" (a miss): two soft falling notes, a hummed sine with a little second harmonic, never
   * harsh. No voice, no words.
   */
  function aduh(sr: number): Channels {
    const len = 0.75;
    const out = samples(sr, len);
    const note = (f0: number, f1: number, at: number, dur: number, gain: number) => {
      const n = glide(sr, dur, (t) => f0 + (f1 - f0) * Math.min(1, t / dur), swell(dur, 0.03, dur * 0.6));
      const h = glide(sr, dur, (t) => 2 * (f0 + (f1 - f0) * Math.min(1, t / dur)), swell(dur, 0.03, dur * 0.6));
      mix(n, h, 0.18);
      mix(out, n, gain, at, sr);
    };
    note(523, 470, 0, 0.3, 0.8);
    note(440, 349, 0.26, 0.45, 0.9);
    filter(out, sr, 'lowpass', 2200, 0.7);
    return finish([out], sr, 0.05);
  }
  /**
   * Phase 42: gambang, a wooden-bar xylophone: a warm fundamental and two short wooden partials (about 3.9 and 9.2 times
   * the pitch, as a tuned wooden bar has), a soft padded-mallet knock, no ringing metal. Short (under a second).
   */
  function gambang(sr: number, hz: number, rnd: () => number): Channels {
    const len = 0.95;
    const out = samples(sr, len);
    const ph = rnd() * 6.28;
    addMode(out, sr, hz, 1, 0.42, 0, 0.0015, ph);
    addMode(out, sr, hz * 3.93, 0.28, 0.09, 0, 0.0008, ph + 1);
    addMode(out, sr, hz * 9.2, 0.07, 0.035, 0, 0.0006, ph + 2);
    const knock = burst(sr, rnd, 0.025, 900, 0.9, 0.005);
    mix(out, knock, 0.22);
    filter(out, sr, 'lowpass', 5200);
    return finish([out], sr, 0.08);
  }

  /**
   * Phase 42: suling, a bamboo flute (the guide voice that carries the melody softly): a sine with a little 2nd and 3rd
   * harmonic, a breathy noise band around the pitch, a soft "chiff" at the start and a gentle vibrato that sets in after
   * a quarter of a second. `len` seconds (the cue cuts it to the note with `dur`).
   */
  function suling(sr: number, hz: number, len: number, rnd: () => number): Channels {
    const env = swell(len, 0.05, Math.min(0.18, len * 0.3));
    const vib = (t: number) => 1 + 0.006 * Math.min(1, Math.max(0, (t - 0.25) / 0.3)) * Math.sin(2 * Math.PI * 5.2 * t);
    const out = glide(sr, len, (t) => hz * vib(t), env);
    mix(out, glide(sr, len, (t) => 2 * hz * vib(t), env), 0.16);
    mix(out, glide(sr, len, (t) => 3 * hz * vib(t), env), 0.06);
    const breath = noise(out.length, rnd);
    filter(breath, sr, 'bandpass', hz * 2, 2.2);
    shape(breath, sr, env);
    mix(out, breath, 0.09);
    const chiff = burst(sr, rnd, 0.06, hz * 3, 1.4, 0.015);
    mix(out, chiff, 0.12);
    filter(out, sr, 'lowpass', 4800);
    return finish([out], sr, 0.05);
  }

  /** Phase 42: the audience's clap on the beat: a few hands, slightly apart in time and colour. */
  function clap(sr: number, rnd: () => number): Channels {
    const len = 0.2;
    const chs: Channels = [samples(sr, len), samples(sr, len)];
    for (let k = 0; k < 4; k += 1) {
      const at = rnd() * 0.018;
      const hand = burst(sr, rnd, 0.07, 1100 + rnd() * 900, 1.1, 0.011);
      mix(chs[k % 2], hand, 0.6, at, sr);
      mix(chs[(k + 1) % 2], hand, 0.3, at, sr);
    }
    return finish(chs, sr, 0.04);
  }
  // ---- Phase 45: congklak and gasing ---------------------------------------------------------------------------------

  /** Scales to a 0.9 peak WITHOUT the end fade of `finish` (seamless loops). */
  function normalizeLoop(chs: Channels): Channels {
    const peak = peakOf(chs);
    if (peak > 0) {
      const k = 0.9 / peak;
      for (let c = 0; c < chs.length; c += 1) {
        const ch = chs[c];
        for (let i = 0; i < ch.length; i += 1) ch[i] *= k;
      }
    }
    return chs;
  }

  /**
   * A seamless loop of `len` s from a buffer rendered a little LONGER: the extra tail is crossfaded into the start, so
   * the loop's last sample runs straight on into its first (out[0] = the sample after out[len − 1]).
   */
  function foldLoop(ch: Float32Array, sr: number, len: number): Float32Array {
    const n = Math.round(len * sr);
    const x = ch.length - n;
    const out = ch.slice(0, n);
    for (let i = 0; i < x; i += 1) {
      const k = i / x;
      out[i] = ch[i] * k + ch[n + i] * (1 - k);
    }
    return out;
  }

  /**
   * Congklak seed "tok": a small wooden knock tuned to `hz` (the slendro pitch walk): the fundamental, one woody
   * partial whose ratio and level depend on the variant `v` (0..2, picked per seed, so a long sowing never sounds
   * machine-gun), a faint high partial and a short dry tick. About 0.3 s.
   */
  function biji(sr: number, hz: number, v: number, rnd: () => number): Channels {
    const k = ((v % 3) + 3) % 3;
    const ratio = [2.62, 2.84, 3.12][k];
    const bright = [1, 0.8, 1.2][k];
    const out = samples(sr, 0.3);
    addMode(out, sr, hz, 1, 0.055, 0, 0.0008, rnd() * 6.28);
    addMode(out, sr, hz * ratio, 0.38 * bright, 0.022, 0, 0.0005, rnd() * 6.28);
    addMode(out, sr, hz * 5.1, 0.08 * bright, 0.009, 0, 0.0004, rnd() * 6.28);
    mix(out, burst(sr, rnd, 0.02, 2400 + k * 300, 1.4, 0.0025), 0.35);
    filter(out, sr, 'lowpass', 5000);
    return finish([out], sr, 0.03);
  }

  /** A seed dropping into a store (lumbung): a deeper, rounder hollow wooden "dug" with a soft low thump. */
  function dug(sr: number, rnd: () => number): Channels {
    const out = samples(sr, 0.5);
    addMode(out, sr, 168, 1, 0.11, 0, 0.002);
    addMode(out, sr, 168 * 2.32, 0.35, 0.05, 0, 0.0015, 1);
    addMode(out, sr, 96, 0.5, 0.09, 0, 0.003, 2);
    mix(out, glide(sr, 0.15, (t) => 120 + 80 * Math.exp(-t / 0.015), ad(0.002, 0.03)), 0.4);
    mix(out, filter(burst(sr, rnd, 0.04, 900, 0.8, 0.008), sr, 'lowpass', 2200), 0.3);
    return finish([out], sr, 0.05);
  }

  /**
   * Seeds rattling in a hand: tiny bright seed-on-seed clicks over a soft swish. `v` 1..5 = how many seeds (density and
   * length 0.17 to 0.45 s); `v` 6 = the capture sweep (0.6 s, the clicks running across, the swish sweeping down).
   */
  function rattle(sr: number, v: number, rnd: () => number): Channels {
    const sweep = v >= 6;
    const d = Math.max(1, Math.min(5, v));
    const len = sweep ? 0.6 : 0.1 + 0.07 * d;
    const chs: Channels = [samples(sr, len), samples(sr, len)];
    const grains = sweep ? 34 : 2 + d * 4;
    for (let g = 0; g < grains; g += 1) {
      const at = sweep ? (g / grains) * len * 0.85 + rnd() * 0.02 : Math.pow(rnd(), 1.3) * (len - 0.05);
      const f = 2600 + rnd() * 2000;
      const amp = 0.4 + rnd() * 0.6;
      const grain = samples(sr, 0.03);
      addMode(grain, sr, f, amp, 0.004, 0, 0.0003, rnd() * 6.28);
      addMode(grain, sr, f * 1.47, amp * 0.4, 0.003, 0, 0.0003, rnd() * 6.28);
      addMode(grain, sr, 900 + rnd() * 400, amp * 0.25, 0.006, 0, 0.0005);
      const c = g % 2;
      mix(chs[c], grain, 1, at, sr);
      mix(chs[1 - c], grain, 0.45, at, sr);
    }
    for (let c = 0; c < 2; c += 1) {
      const sw = filter(noise(chs[c].length, rnd), sr, 'bandpass', sweep ? (t: number) => 1800 - 1200 * Math.min(1, t / len) : 1500, 0.9);
      shape(sw, sr, swell(len, len * 0.2, len * 0.6));
      mix(chs[c], sw, sweep ? 0.22 : 0.1);
    }
    return finish(chs, sr, 0.04);
  }

  /**
   * Gasing hum ("dengung"), a SEAMLESS 2 s loop (played with `loop`; its rate follows the spin, so the pitch drops as
   * the top slows): a 150 Hz tone and its harmonics, each paired with a partial 1 to 2.5 Hz away (a slow beat), a
   * gentle 7 Hz tremolo and an airy whirr band made of many partials near 1.1 to 1.7 kHz. Every frequency is a multiple
   * of 0.5 Hz, so 2 s hold a whole number of periods: no click at the loop point.
   */
  function dengung(sr: number, rnd: () => number): Channels {
    const len = 2;
    const n = Math.round(len * sr);
    const out = new Float32Array(n);
    const freqs: number[] = [150, 151, 300, 302.5, 450, 600, 900];
    const amps: number[] = [1, 0.6, 0.45, 0.25, 0.18, 0.1, 0.06];
    for (let k = 0; k < 36; k += 1) {
      freqs.push(1100 + 16 * k + 0.5 * Math.round(rnd() * 20));
      amps.push(0.012 + rnd() * 0.02);
    }
    const phases = freqs.map(() => rnd() * 6.28);
    for (let p = 0; p < freqs.length; p += 1) {
      const w = (2 * Math.PI * freqs[p]) / sr;
      const a = amps[p];
      const ph = phases[p];
      for (let i = 0; i < n; i += 1) out[i] += a * Math.sin(w * i + ph);
    }
    for (let i = 0; i < n; i += 1) {
      const t = i / sr;
      out[i] *= 0.82 + 0.18 * Math.sin(2 * Math.PI * 7 * t);
    }
    return normalizeLoop([out]);
  }

  /**
   * Rope creak (the gasing string wound under tension), a seamless 1 s loop: stick-slip pulses (about 34 a second, each
   * a tiny woody resonance) over a fibrous noise band. Its rate and level follow the throw's power.
   */
  function tali(sr: number, rnd: () => number): Channels {
    const len = 1;
    const out = samples(sr, len + 0.08);
    let at = 0;
    while (at < len + 0.06) {
      const amp = 0.5 + 0.5 * rnd();
      addMode(out, sr, 720 + rnd() * 160, amp, 0.006, at, 0.0005, rnd() * 6.28);
      addMode(out, sr, 1900 + rnd() * 300, amp * 0.3, 0.003, at, 0.0004);
      at += (1 / 34) * (0.8 + 0.4 * rnd());
    }
    const fibre = filter(noise(out.length, rnd), sr, 'bandpass', 1400, 1.2);
    shape(fibre, sr, (t) => 0.7 + 0.3 * Math.sin(2 * Math.PI * 3 * t));
    mix(out, fibre, 0.15);
    filter(out, sr, 'lowpass', 4500);
    return normalizeLoop([foldLoop(out, sr, len)]);
  }

  /**
   * Two wooden tops striking ("tak"): hard short wooden modes, a small body knock and a click; `v` 0..2 = a soft, a
   * medium or a hard hit (brighter partials and click, a higher lowpass).
   */
  function kayu(sr: number, v: number, rnd: () => number): Channels {
    const k = Math.max(0, Math.min(2, v));
    const out = samples(sr, 0.22);
    const f = 1250 + k * 180;
    addMode(out, sr, f, 1, 0.03, 0, 0.0003, rnd() * 6.28);
    addMode(out, sr, f * 1.58, 0.6, 0.018, 0, 0.0003, rnd() * 6.28);
    addMode(out, sr, f * 2.71, 0.3 * (0.5 + k * 0.4), 0.01, 0, 0.0003, rnd() * 6.28);
    addMode(out, sr, 330, 0.45, 0.035, 0, 0.001);
    mix(out, burst(sr, rnd, 0.02, 3000 + k * 1200, 1.5, 0.002), 0.5 + k * 0.2);
    filter(out, sr, 'lowpass', [2600, 4200, 7000][k]);
    return finish([out], sr, 0.02);
  }

  /** A small crowd's "ooh" after a strong hit: a few voices on an "oo" vowel, gliding up a little and down, no words. */
  function ooh(sr: number, rnd: () => number): Channels {
    const len = 1.1;
    const chs: Channels = [samples(sr, len), samples(sr, len)];
    for (let v = 0; v < 6; v += 1) {
      const f0 = 170 + rnd() * 110;
      const start = rnd() * 0.08;
      const dur = 0.7 + rnd() * 0.3;
      const env = swell(dur, 0.12, dur * 0.5);
      const voice = samples(sr, len);
      let p = rnd();
      for (let i = 0; i < voice.length; i += 1) {
        const t = i / sr - start;
        if (t < 0 || t > dur) continue;
        const f = f0 * (1 + 0.12 * Math.sin(Math.PI * (t / dur)) - 0.08 * t);
        p += f / sr;
        if (p >= 1) p -= 1;
        voice[i] = (2 * p - 1) * env(t);
      }
      const low = filter(Float32Array.from(voice), sr, 'bandpass', 330, 2);
      const high = filter(voice, sr, 'bandpass', 780, 3);
      mix(low, high, 0.45);
      mix(chs[v % 2], low, 0.7);
      mix(chs[(v + 1) % 2], low, 0.3);
    }
    return finish(chs, sr, 0.1);
  }

  /**
   * A top tipping over: it rattles on its side, the knocks coming faster and softer (like a coin settling), with a
   * short scrape under them, then silence.
   */
  function clatter(sr: number, rnd: () => number): Channels {
    const len = 0.9;
    const out = samples(sr, len);
    let at = 0;
    let gap = 0.1;
    let amp = 1;
    for (let k = 0; k < 10; k += 1) {
      addMode(out, sr, 900 + rnd() * 500, amp, 0.012, at, 0.0004, rnd() * 6.28);
      addMode(out, sr, 2100 + rnd() * 600, amp * 0.4, 0.006, at, 0.0004);
      addMode(out, sr, 240, amp * 0.5, 0.02, at, 0.001);
      at += gap;
      gap *= 0.78;
      amp *= 0.82;
    }
    const scrape = filter(noise(Math.ceil(0.35 * sr), rnd), sr, 'bandpass', 2000, 1.2);
    shape(scrape, sr, swell(0.35, 0.03, 0.25));
    mix(out, scrape, 0.12, 0.05, sr);
    filter(out, sr, 'lowpass', 6000);
    return finish([out], sr, 0.05);
  }

  function rateFor(id: SoundId, base: number): number {
    return id === 'dengung' || id === 'ooh' || id === 'pad' || id === 'drone' || id === 'gong' || id === 'wind' || id === 'gust' || id === 'swell' || id === 'gasing' || id === 'murmur' || id === 'bubble' ? base / 2 : base;
  }

  /** Renders a sound at sample rate `sr`. Deterministic: the random numbers are seeded from its key. */
  function renderSound(ref: SoundRef, sr: number): Channels {
    const rnd = seededRng(seedFrom(soundKey(ref)));
    const hz = ref.hz || 440;
    const notes = ref.notes || [hz];
    const len = ref.len || 2;
    switch (ref.id) {
      case 'saron':
        return metallophone(sr, hz, rnd, 'saron');
      case 'bonang':
        return metallophone(sr, hz, rnd, 'bonang');
      case 'gong':
        return gong(sr, hz, rnd);
      case 'dang':
        return kendang(sr, rnd, false);
      case 'tak':
        return kendang(sr, rnd, true);
      case 'kecapi':
        return kecapi(sr, hz, rnd);
      case 'pad':
        return pad(sr, notes, len, rnd);
      case 'drone':
        return drone(sr, hz, len, rnd);
      case 'whoosh':
        return whoosh(sr, len, !!ref.up, rnd);
      case 'wind':
        return wind(sr, len, rnd);
      case 'gust':
        return gust(sr, len, rnd);
      case 'dust':
        return dust(sr, len, rnd);
      case 'paper':
        return paper(sr, rnd);
      case 'tap':
        return tap(sr, rnd);
      case 'stamp':
        return stamp(sr, rnd);
      case 'seed':
        return seed(sr, rnd);
      case 'gasing':
        return gasing(sr, len, rnd);
      case 'cricket':
        return cricket(sr, rnd);
      case 'bird':
        return bird(sr, rnd);
      case 'chime':
        return chime(sr, hz, rnd);
      case 'sparkle':
        return sparkle(sr, notes, rnd);
      case 'shimmer':
        return shimmer(sr, notes, len, rnd);
      case 'swell':
        return swellUp(sr, notes, len, rnd);
      case 'bamboo':
        return bamboo(sr, ref.v || 0, rnd);
      case 'batok':
        return batokTok(sr, ref.v || 0, rnd);
      case 'thud':
        return thud(sr, ref.v || 0, rnd);
      case 'sizzle':
        return sizzle(sr, len, rnd);
      case 'bubble':
        return bubble(sr, len, rnd);
      case 'crackle':
        return crackle(sr, len, rnd);
      case 'clink':
        return clink(sr, ref.v || 0, rnd);
      case 'coin':
        return coin(sr, rnd);
      case 'buzz':
        return buzz(sr);
      case 'puff':
        return puff(sr, rnd);
      case 'murmur':
        return murmur(sr, len, rnd);
      case 'step':
        return step(sr, ref.v || 0, rnd);
      case 'whistle':
        return whistle(sr, ref.len || 0.35, rnd);
      case 'cheer':
        return cheer(sr, rnd);
      case 'gacuk':
        return gacuk(sr, ref.v || 0, rnd);
      case 'slide':
        return slide(sr, ref.len || 0.35, rnd);
      case 'plok':
        return plok(sr, ref.v || 0, rnd);
      case 'aduh':
        return aduh(sr);
      case 'gambang':
        return gambang(sr, hz, rnd);
      case 'suling':
        return suling(sr, hz, ref.len || 1.2, rnd);
      case 'clap':
        return clap(sr, rnd);
      case 'biji':
        return biji(sr, hz, ref.v || 0, rnd);
      case 'dug':
        return dug(sr, rnd);
      case 'rattle':
        return rattle(sr, ref.v || 1, rnd);
      case 'dengung':
        return dengung(sr, rnd);
      case 'tali':
        return tali(sr, rnd);
      case 'kayu':
        return kayu(sr, ref.v || 0, rnd);
      case 'ooh':
        return ooh(sr, rnd);
      case 'clatter':
        return clatter(sr, rnd);
      default:
        return tick(sr);
    }
  }

  /**
   * Impulse response of the shared room reverb (a ConvolverNode, `engine.ts`): decorrelated stereo noise
   * with an exponential decay, darker as it decays. Seeded, so every render is the same.
   */
  function renderImpulse(sr: number, seconds: number, decay: number): Channels {
    const rnd = seededRng(seedFrom('impulse'));
    return stereoNoise(sr, seconds, rnd, (ch) => {
      filter(ch, sr, 'lowpass', (t) => 6000 * Math.exp(-t / 0.6) + 900, 0.6);
      shape(ch, sr, (t) => Math.exp(-t / decay) * Math.min(1, t / 0.004));
    });
  }

  return { seededRng, seedFrom, soundKey, rateFor, renderSound, renderImpulse, peakOf };
}

export type SoundCore = ReturnType<typeof soundCore>;
