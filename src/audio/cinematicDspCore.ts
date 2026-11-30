/**
 * cinematicDspCore.ts — 48 kHz Procedural WebAudio DSP Core & Lean Cinema Soundbank
 *
 * Implements the full time-sliced 48 kHz synthesis architecture (Chamberlin SVF,
 * coupled-rotation modal resonators, Karplus-Strong waveguide strings, micro-grain
 * paper bursts, conjugated stereo PADsynth IFFT beds, convolution hall/room IRs,
 * and mastering Compressor + soft tanh WaveShaper bus).
 *
 * Raw Float32Array synthesis runs lazily in 3 ms idle slices without ever creating
 * an AudioContext prematurely before a real user gesture.
 */

export const TAU = Math.PI * 2;
export const F0_D1 = 36.708;

export const harmonic = (n: number): number => F0_D1 * n;
export const clamp = (v: number, lo = 0, hi = 1): number => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smoothstep01 = (x: number): number => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
export const expDecay = (u: number, rate: number): number => Math.exp(-rate * u);

export function xorshift32(seed: number): () => number {
  let state = (Math.imul(seed | 0, 2654435761) >>> 0) || 1;
  return () => {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state >>>= 0;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

export const allocBuffers = (durSec: number, channels = 1, sr = 48000): Float32Array[] =>
  Array.from({ length: channels }, () => new Float32Array(Math.max(1, Math.ceil(durSec * sr))));

export class SVF {
  private a = 0;
  private b = 0;
  lp = 0;
  bp = 0;
  hp = 0;
  private k = 1 / 0.7;
  private a1 = 0;
  private a2 = 0;
  private a3 = 0;

  constructor(freq = 0, q = 0.7, readonly sr = 48000) {
    if (freq > 0) this.set(freq, q);
  }

  set(freq: number, q = 0.7): void {
    const safeFreq = Math.min(Math.max(10, freq), this.sr * 0.45);
    const g = Math.tan((Math.PI * safeFreq) / this.sr);
    this.k = 1 / Math.max(0.08, q);
    this.a1 = 1 / (1 + g * (g + this.k));
    this.a2 = g * this.a1;
    this.a3 = g * this.a2;
  }

  run(x: number): number {
    const v3 = x - this.b;
    const v1 = this.a1 * this.a + this.a2 * v3;
    const v2 = this.b + this.a2 * this.a + this.a3 * v3;
    this.a = 2 * v1 - this.a;
    this.b = 2 * v2 - this.b;
    this.lp = v2;
    this.bp = v1 * this.k;
    this.hp = x - this.k * v1 - v2;
    return v2;
  }
}

export function addModal(
  buf: Float32Array,
  freq: number,
  amp: number,
  decay60Sec: number,
  opts: { at?: number; ph?: number; phase?: number; atk?: number; attack?: number; sr?: number } = {},
): void {
  const sr = opts.sr ?? 48000;
  if (freq > sr * 0.42 || freq < 8) return;
  const initPhase = opts.ph ?? opts.phase ?? 0;
  const initAtk = opts.atk ?? opts.attack ?? 0;
  let idx = Math.floor((opts.at ?? 0) * sr);
  const len = buf.length;
  const decayPerSample = Math.exp(-6.91 / (Math.max(0.008, decay60Sec) * sr));
  const w = (TAU * freq) / sr;
  const cosR = Math.cos(w) * decayPerSample;
  const sinR = Math.sin(w) * decayPerSample;
  let s = amp * Math.sin(initPhase);
  let c = amp * Math.cos(initPhase);
  const atkSamples = Math.max(1, initAtk * sr);
  let m = 0;
  const end = Math.min(len, idx + Math.ceil(decay60Sec * sr * 1.5));

  for (; idx < end; idx++, m++) {
    if (idx >= 0) {
      buf[idx] += m < atkSamples ? s * (0.5 - 0.5 * Math.cos((Math.PI * m) / atkSamples)) : s;
    }
    const nextS = s * cosR + c * sinR;
    c = c * cosR - s * sinR;
    s = nextS;
  }
}

export function addSweep(
  buf: Float32Array,
  at: number,
  dur: number,
  freqFn: (u: number) => number,
  envFn: (u: number) => number,
  opts: { sr?: number; ph?: number; phase?: number } = {},
): void {
  const sr = opts.sr ?? 48000;
  const start = Math.floor(at * sr);
  const count = Math.max(1, Math.floor(dur * sr));
  let accPhase = opts.ph ?? opts.phase ?? 0;
  for (let i = 0; i < count && start + i < buf.length; i++) {
    const u = i / count;
    if (start + i >= 0) buf[start + i] += Math.sin(accPhase) * envFn(u);
    accPhase += (TAU * freqFn(u)) / sr;
  }
}

export function addNoise(
  buf: Float32Array,
  rng: () => number,
  at: number,
  dur: number,
  mode: 'lp' | 'bp' | 'hp',
  freqFn: (u: number) => number,
  q: number,
  envFn: (u: number) => number,
  opts: { sr?: number } = {},
): void {
  const sr = opts.sr ?? 48000;
  const svf = new SVF(0, q, sr);
  const start = Math.floor(at * sr);
  const count = Math.max(1, Math.floor(dur * sr));
  for (let i = 0; i < count && start + i < buf.length; i++) {
    const u = i / count;
    if ((i & 15) === 0) svf.set(freqFn(u), q);
    svf.run(rng() * 2 - 1);
    if (start + i >= 0) buf[start + i] += svf[mode] * envFn(u);
  }
}

export function addGrainBurst(
  buf: Float32Array,
  rng: () => number,
  at: number,
  dur: number,
  grainCount: number,
  posFn: (r: number) => number,
  gain: number,
  fMin = 1500,
  fMax = 6500,
): void {
  const tmp = new Float32Array(Math.ceil(dur * 48000) + 2000);
  for (let k = 0; k < grainCount; k++) {
    const pos = Math.floor(clamp(posFn(rng()), 0, 0.999) * dur * 48000);
    const amp = Math.pow(rng(), 3.2) * (rng() < 0.5 ? -1 : 1);
    const grainLen = 6 + Math.floor(rng() * rng() * 150);
    for (let j = 0; j < grainLen && pos + j < tmp.length; j++) {
      tmp[pos + j] += amp * (rng() * 2 - 1) * (1 - j / grainLen);
    }
  }
  const f1 = new SVF(lerp(fMin, fMax, 0.12), 1.2);
  const f2 = new SVF(lerp(fMin, fMax, 0.45), 1.4);
  const f3 = new SVF(fMax, 1.0);
  const lpOut = new SVF(8200, 0.6);
  const start = Math.floor(at * 48000);
  for (let i = 0; i < tmp.length && start + i < buf.length; i++) {
    const x = tmp[i];
    f1.run(x);
    f2.run(x);
    f3.run(x);
    if (start + i >= 0) {
      buf[start + i] += gain * lpOut.run(f1.bp * 0.9 + f2.bp * 0.8 + f3.bp * 0.45);
    }
  }
}

export function normalizeBuffer(
  channels: Float32Array[],
  peak: number,
  opts: { fade?: number; sr?: number; dc?: boolean } = {},
): Float32Array[] {
  const fade = opts.fade ?? 0.004;
  const sr = opts.sr ?? 48000;
  const dc = opts.dc ?? true;
  let maxAbs = 0;
  for (const ch of channels) {
    if (dc) {
      let xPrev = 0;
      let yPrev = 0;
      const pole = 1 - (TAU * 18) / sr;
      for (let i = 0; i < ch.length; i++) {
        const x = ch[i];
        yPrev = x - xPrev + pole * yPrev;
        xPrev = x;
        ch[i] = yPrev;
      }
    }
    const fadeSamples = Math.min(ch.length, Math.floor(fade * sr));
    for (let i = 0; i < fadeSamples; i++) {
      ch[ch.length - 1 - i] *= i / Math.max(1, fadeSamples);
    }
    for (let i = 0; i < ch.length; i++) {
      const a = Math.abs(ch[i]);
      if (a > maxAbs) maxAbs = a;
    }
  }
  const scale = maxAbs > 1e-8 ? peak / maxAbs : 0;
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i++) ch[i] *= scale;
  }
  return channels;
}

const twiddleCache: Record<number, { c: Float32Array; s: Float32Array }> = {};

export function fftTwiddle(N: number): { c: Float32Array; s: Float32Array } {
  if (twiddleCache[N]) return twiddleCache[N];
  const half = N / 2;
  const c = new Float32Array(half);
  const s = new Float32Array(half);
  for (let i = 0; i < half; i++) {
    c[i] = Math.cos((TAU * i) / N);
    s[i] = Math.sin((TAU * i) / N);
  }
  twiddleCache[N] = { c, s };
  return twiddleCache[N];
}

export function* ifftGenerator(re: Float32Array, im: Float32Array): Generator<void, void, unknown> {
  const N = re.length;
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let tmp = re[i];
      re[i] = re[j];
      re[j] = tmp;
      tmp = im[i];
      im[i] = im[j];
      im[j] = tmp;
    }
    if ((i & 65535) === 0) yield;
  }
  yield;

  const { c, s } = fftTwiddle(N);
  for (let size = 2; size <= N; size <<= 1) {
    const half = size >> 1;
    const step = N / size;
    for (let start = 0, ops = 0; start < N; start += size) {
      for (let k = 0, tw = 0; k < half; k++, tw += step) {
        const i0 = start + k;
        const i1 = i0 + half;
        const wr = c[tw];
        const wi = s[tw];
        const tr = re[i1] * wr - im[i1] * wi;
        const ti = re[i1] * wi + im[i1] * wr;
        re[i1] = re[i0] - tr;
        im[i1] = im[i0] - ti;
        re[i0] += tr;
        im[i0] += ti;
      }
      if ((ops += half) >= 40000) {
        ops = 0;
        yield;
      }
    }
    yield;
  }
}

export interface RawAudioData {
  ch: Float32Array[];
  sr: number;
}

export function* synthSpectrumStereo(
  magSpectrum: Float32Array,
  opts: { seed?: number; sr?: number; rms?: number; mono?: number } = {},
): Generator<void, RawAudioData, unknown> {
  const seed = opts.seed ?? 1;
  const sr = opts.sr ?? 32000;
  const rms = opts.rms ?? 0.1;
  const mono = opts.mono ?? 170;
  const halfN = magSpectrum.length;
  const N = halfN * 2;
  const re = new Float32Array(N);
  const im = new Float32Array(N);
  const rng = xorshift32(seed);
  const monoBin = Math.floor((mono / sr) * N);

  for (let k = 1; k < halfN; k++) {
    const mag = magSpectrum[k];
    if (mag > 1e-9) {
      const phL = rng() * TAU;
      const phR = k < monoBin ? phL : rng() * TAU;
      const lr = mag * Math.cos(phL);
      const li = mag * Math.sin(phL);
      const rr = mag * Math.cos(phR);
      const ri = mag * Math.sin(phR);
      re[k] = lr - ri;
      im[k] = li + rr;
      re[N - k] = lr + ri;
      im[N - k] = -li + rr;
    }
    if ((k & 32767) === 0) yield;
  }
  yield;
  yield* ifftGenerator(re, im);

  for (const buf of [re, im]) {
    let sumSq = 0;
    for (let i = 0; i < N; i++) sumSq += buf[i] * buf[i];
    const gain = rms / Math.sqrt(sumSq / N || 1);
    for (let i = 0; i < N; i++) buf[i] *= gain;
    yield;
  }
  return { ch: [re, im], sr };
}

export function* synthPad(opts: {
  f: number;
  parts: readonly (readonly [number, number, number?])[];
  bw?: number;
  seed?: number;
  N?: number;
  sr?: number;
  mono?: number;
  noise?: ((freqHz: number) => number) | null;
  rms?: number;
}): Generator<void, RawAudioData, unknown> {
  const N = opts.N ?? 1 << 17;
  const sr = opts.sr ?? 32000;
  const bw = opts.bw ?? 30;
  const halfN = N >> 1;
  const mag = new Float32Array(halfN);
  const binHz = sr / N;
  let partialCount = 0;

  for (const [mult, amp, partBw] of opts.parts) {
    const freq = opts.f * mult;
    if (freq > sr * 0.46) continue;
    const sigmaBins =
      Math.max(binHz * 0.8, ((Math.pow(2, (partBw ?? bw) / 1200) - 1) * freq) / 2) / binHz;
    const centerBin = freq / binHz;
    const lo = Math.max(1, Math.floor(centerBin - 4 * sigmaBins));
    const hi = Math.min(halfN - 1, Math.ceil(centerBin + 4 * sigmaBins));
    const normAmp = amp / Math.sqrt(sigmaBins);
    for (let bin = lo; bin <= hi; bin++) {
      const z = (bin - centerBin) / sigmaBins;
      mag[bin] += normAmp * Math.exp(-z * z);
    }
    if (++partialCount % 24 === 0) yield;
  }

  if (opts.noise) {
    for (let bin = 1; bin < halfN; bin++) {
      mag[bin] += opts.noise(bin * binHz);
    }
  }
  yield;
  return yield* synthSpectrumStereo(mag, {
    seed: opts.seed ?? 1,
    sr,
    mono: opts.mono ?? 170,
    rms: opts.rms ?? 0.1,
  });
}

export function* synthNoisePad(
  shapeFn: (freqHz: number) => number,
  opts: { N?: number; seed?: number; sr?: number; mono?: number; rms?: number } = {},
): Generator<void, RawAudioData, unknown> {
  const N = opts.N ?? 1 << 17;
  const sr = opts.sr ?? 32000;
  const halfN = N >> 1;
  const mag = new Float32Array(halfN);
  const binHz = sr / N;
  for (let bin = 1; bin < halfN; bin++) {
    mag[bin] = shapeFn(bin * binHz);
  }
  yield;
  return yield* synthSpectrumStereo(mag, {
    seed: opts.seed ?? 1,
    sr,
    mono: opts.mono ?? 60,
    rms: opts.rms ?? 0.1,
  });
}

export function createReverbIR(
  durSec: number,
  opts: { seed?: number; pre?: number; damp?: number; bright?: number; sr?: number; early?: number } = {},
): () => Generator<void, RawAudioData, unknown> {
  const seed = opts.seed ?? 1;
  const pre = opts.pre ?? 0;
  const damp = opts.damp ?? 3;
  const bright = opts.bright ?? 1;
  const sr = opts.sr ?? 44100;
  const early = opts.early ?? 0;
  return function* () {
    const len = Math.ceil(durSec * sr);
    const channels = [new Float32Array(len), new Float32Array(len)];
    for (let chIdx = 0; chIdx < 2; chIdx++) {
      const rng = xorshift32(seed + chIdx * 7);
      const buf = channels[chIdx];
      let lp1 = 0;
      let lp2 = 0;
      const preSamples = Math.floor(pre * sr);
      for (let i = preSamples; i < len; i++) {
        const u = (i - preSamples) / Math.max(1, len - preSamples);
        const coeff = clamp(0.62 * bright * Math.exp(-damp * u) + 0.03, 0.01, 1);
        lp1 += (rng() * 2 - 1 - lp1) * coeff;
        lp2 += (lp1 - lp2) * clamp(coeff * 1.6, 0, 1);
        buf[i] =
          (lp2 * Math.exp(-6.2 * u) * Math.min(1, (i - preSamples) / (0.012 * sr))) / Math.sqrt(coeff);
        if ((i & 16383) === 0) yield;
      }
      for (let tap = 0; tap < early; tap++) {
        const pos = Math.floor((0.004 + 0.05 * Math.pow(rng(), 1.3)) * sr);
        if (pos < len) {
          buf[pos] += (rng() < 0.5 ? -1 : 1) * 0.5 * Math.exp(-tap * 0.12);
        }
      }
      let xPrev = 0;
      let yPrev = 0;
      for (let i = 0; i < len; i++) {
        const x = buf[i];
        yPrev = x - xPrev + 0.985 * yPrev;
        xPrev = x;
        buf[i] = yPrev;
      }
    }
    let maxAbs = 0;
    for (const ch of channels) {
      for (let i = 0; i < ch.length; i++) {
        const a = Math.abs(ch[i]);
        if (a > maxAbs) maxAbs = a;
      }
    }
    if (maxAbs > 0.92) {
      const s = 0.92 / maxAbs;
      for (const ch of channels) {
        for (let i = 0; i < ch.length; i++) ch[i] *= s;
      }
    }
    return { ch: channels, sr };
  };
}

export interface BankRecipe {
  prio?: number;
  make: () => RawAudioData | Generator<void, RawAudioData, unknown>;
}

export interface CinemaBank {
  keys: readonly string[];
  getRaw: (key: string) => RawAudioData | null;
  has: (key: string) => boolean;
  need: (key: string) => void;
  syncRaw: (key: string) => RawAudioData | null;
  all: () => void;
  run: (intervalMs?: number, budgetMs?: number) => void;
  stop: () => void;
  stats: () => { done: number; left: number };
}

export function createCinematicAudioBank(
  recipes: Record<string, BankRecipe>,
  opts: { now?: () => number } = {},
): CinemaBank {
  const now = opts.now ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
  const cache = new Map<string, RawAudioData | null>();
  const urgentQueue: string[] = [];
  let active: { key: string; it: Generator<void, RawAudioData, unknown> } | null = null;
  let timerId: ReturnType<typeof setTimeout> | 0 = 0;
  const sortedKeys = Object.keys(recipes).sort((a, b) => (recipes[a].prio ?? 5) - (recipes[b].prio ?? 5));
  const allKeys = [...sortedKeys];

  const isGen = (res: unknown): res is Generator<void, RawAudioData, unknown> =>
    Boolean(res && typeof (res as { next?: unknown }).next === 'function');

  const startKey = (key: string) => {
    try {
      const res = recipes[key].make();
      if (isGen(res)) {
        active = { key, it: res };
      } else {
        cache.set(key, res ?? null);
        active = null;
      }
    } catch {
      cache.set(key, null);
      active = null;
    }
  };

  const stepActive = () => {
    const cur = active;
    if (!cur) return;
    try {
      const step = cur.it.next();
      if (step.done) {
        cache.set(cur.key, step.value ?? null);
        active = null;
      }
    } catch {
      cache.set(cur.key, null);
      active = null;
    }
  };

  const nextKey = (): string | null => {
    while (urgentQueue.length) {
      const k = urgentQueue.pop()!;
      if (!cache.has(k) && recipes[k]) return k;
    }
    while (sortedKeys.length) {
      const k = sortedKeys.shift()!;
      if (!cache.has(k)) return k;
    }
    return null;
  };

  const runBudget = (budgetMs: number): boolean => {
    const t0 = now();
    do {
      if (active) {
        stepActive();
      } else {
        const k = nextKey();
        if (!k) return false;
        startKey(k);
      }
    } while (now() - t0 < budgetMs);
    return true;
  };

  return {
    keys: allKeys,
    getRaw: (key) => cache.get(key) ?? null,
    has: (key) => Boolean(cache.get(key)),
    need(key) {
      if (!cache.has(key) && recipes[key] && !(active && active.key === key) && !urgentQueue.includes(key)) {
        urgentQueue.push(key);
      }
    },
    syncRaw(key) {
      if (cache.has(key) || !recipes[key]) return cache.get(key) ?? null;
      const prev = active;
      if (prev && prev.key === key) {
        while (active) stepActive();
        return cache.get(key) ?? null;
      }
      active = null;
      startKey(key);
      while (active) stepActive();
      active = prev;
      return cache.get(key) ?? null;
    },
    all() {
      while (runBudget(1e9));
    },
    run(intervalMs = 16, budgetMs = 3) {
      if (timerId) return;
      const tick = () => {
        timerId = runBudget(urgentQueue.length ? budgetMs * 2 : budgetMs) ? setTimeout(tick, intervalMs) : 0;
      };
      timerId = setTimeout(tick, 120);
    },
    stop() {
      if (timerId) {
        clearTimeout(timerId);
        timerId = 0;
      }
    },
    stats: () => ({ done: cache.size, left: sortedKeys.length }),
  };
}

// ── Lean Tang-Song Cinema Soundbank Recipes ────────────────────────────────────

export const FOLEY_VARIANT_COUNTS: Record<string, { variants: number; gain: number }> = {
  paper: { variants: 3, gain: 0.17 },
  _crease: { variants: 3, gain: 0.17 },
  _page: { variants: 3, gain: 0.11 },
  whoosh: { variants: 2, gain: 0.17 },
  thud: { variants: 2, gain: 0.25 },
  wave: { variants: 1, gain: 0.15 },
  sub: { variants: 1, gain: 0.30 },
  boom: { variants: 2, gain: 0.36 },
  slam: { variants: 2, gain: 0.40 },
  snap: { variants: 2, gain: 0.16 },
  riser: { variants: 1, gain: 0.17 },
};

export const PAD_BASE_FREQS: Record<string, number> = {
  room: 1,
  low: harmonic(2),
  warm: harmonic(4),
  strings: harmonic(6),
  brown: 1,
  pink: 1,
  choir: harmonic(6),
  oo: harmonic(8),
  air: harmonic(12),
  hiss: 1,
  sine: harmonic(8),
  rip: 1,
};

const harmonicPartials = (count: number, ampFn: (n: number) => number): [number, number][] =>
  Array.from({ length: count }, (_, idx) => [idx + 1, ampFn(idx + 1)] as [number, number]).filter(
    (pair) => pair[1] > 1e-4,
  );

const formantEnvelope =
  (baseFreq: number, formants: readonly (readonly [number, number, number])[]) => (mult: number) => {
    const freq = baseFreq * mult;
    let amp = 0;
    for (const [center, width, weight] of formants) {
      amp += weight * Math.exp(-(((freq - center) / width) ** 2));
    }
    return amp / Math.pow(mult, 0.55) + 0.012 / mult;
  };

const FORMANT_CHOIR = [
  [700, 190, 1],
  [1150, 210, 0.55],
  [2700, 420, 0.16],
  [3500, 500, 0.06],
] as const;

const FORMANT_OO = [
  [330, 120, 1],
  [720, 170, 0.34],
  [2350, 380, 0.035],
] as const;

type FoleyGen = (rng: () => number, variant: number) => Float32Array[] | Generator<void, Float32Array[], unknown>;

const FOLEY_MAKERS: Record<string, FoleyGen> = {
  paper: (rng, variant) => {
    const [buf] = allocBuffers(0.46);
    addGrainBurst(buf, rng, 0, 0.32 + 0.08 * rng(), 240, (r) => Math.pow(r, 1.5), 1);
    addNoise(
      buf,
      rng,
      0,
      0.24,
      'bp',
      (u) => 1900 + 700 * Math.sin(u * 9 + variant),
      0.7,
      (u) => 0.07 * Math.sin(Math.PI * Math.pow(u, 0.6)) * (0.6 + 0.4 * Math.sin(u * 47 + variant)),
    );
    return normalizeBuffer([buf], 1, { fade: 0.06 });
  },
  _crease: (rng, variant) => {
    const [buf] = allocBuffers(0.46);
    addGrainBurst(buf, rng, 0, 0.2, 380, (r) => 1 - Math.pow(1 - r, 0.6), 0.9, 1600, 5400);
    addNoise(buf, rng, 0, 0.19, 'bp', (u) => 1400 + 2600 * u, 0.9, (u) => 0.32 * Math.pow(u, 1.3));
    addNoise(buf, rng, 0.188, 0.012, 'bp', () => 2200 + variant * 100, 0.7, (u) => 1.2 * expDecay(u, 3));
    addModal(buf, 580 + variant * 35, 0.38, 0.04, { at: 0.188, atk: 0.001 });
    addNoise(buf, rng, 0.2, 0.12, 'bp', () => 1400, 0.8, (u) => 0.16 * expDecay(u, 4));
    return normalizeBuffer([buf], 1, { fade: 0.06 });
  },
  _page: (rng, variant) => {
    const [buf] = allocBuffers(0.11);
    addNoise(
      buf,
      rng,
      0,
      0.05,
      'bp',
      (u) => 1300 + 2100 * (1 - u),
      0.8,
      (u) => 0.7 * expDecay(u, 3.4) * Math.min(1, u * 8),
    );
    addGrainBurst(buf, rng, 0, 0.05, 40, (r) => r * r, 0.5, 1400, 4800);
    addModal(buf, 390 + variant * 25, 0.16, 0.03, { atk: 0.001 });
    return normalizeBuffer([buf], 1, { fade: 0.03 });
  },
  whoosh: (rng) => {
    const [chL, chR] = allocBuffers(0.95, 2);
    const peak = 0.46 + rng() * 0.1;
    const env = (u: number) => {
      const s = u < peak ? smoothstep01(u / peak) : smoothstep01((1 - u) / (1 - peak));
      return s * s;
    };
    const cutoff = (u: number) =>
      240 +
      1350 * Math.pow(u < peak ? smoothstep01(u / peak) : smoothstep01((1 - u) / (1 - peak)), 1.6) * (u < peak ? 1 : 0.8) +
      180 * u;
    addNoise(chL, rng, 0, 0.9, 'bp', cutoff, 0.8, (u) => env(u) * (1.25 - u * 0.9));
    addNoise(chR, rng, 0.015, 0.9, 'bp', (u) => cutoff(u) * 1.05, 0.8, (u) => env(u) * (0.45 + u * 0.9));
    for (const ch of [chL, chR]) {
      addNoise(ch, rng, 0, 0.9, 'lp', (u) => 150 + 150 * env(u), 0.7, (u) => env(u) * 0.7);
    }
    return normalizeBuffer([chL, chR], 1);
  },
  thud: (rng) => {
    const [buf] = allocBuffers(0.6);
    addSweep(buf, 0, 0.5, (u) => 42 + 38 * expDecay(u, 14), (u) => expDecay(u, 6) * Math.min(1, u * 90));
    addModal(buf, 112 + rng() * 10, 0.38, 0.16, { atk: 0.003 });
    addModal(buf, 194 + rng() * 16, 0.18, 0.09, { atk: 0.002 });
    addNoise(buf, rng, 0, 0.07, 'lp', (u) => lerp(1200, 180, u), 0.7, (u) => 0.48 * expDecay(u, 4));
    return normalizeBuffer([buf], 1);
  },
  wave: function* (rng) {
    const [chL, chR] = allocBuffers(3.2, 2);
    const env = (u: number) =>
      u < 0.38 ? Math.pow(smoothstep01(u / 0.38), 1.6) : Math.pow(1 - (u - 0.38) / (1 - 0.38), 2.1);
    for (const [ch, delay] of [
      [chL, 0],
      [chR, 0.04],
    ] as const) {
      addNoise(ch, rng, delay, 3.1, 'lp', (u) => 170 + 1350 * env(u), 0.6, (u) => env(u));
      yield;
      addNoise(
        ch,
        rng,
        delay + 0.22,
        2.8,
        'bp',
        (u) => 3100 - 1200 * u,
        0.7,
        (u) => 0.14 * Math.pow(env(u), 1.4) * (0.7 + 0.3 * Math.sin(u * 55 + delay * 40)),
      );
      yield;
      addNoise(ch, rng, 0, 2.9, 'lp', () => 125, 0.7, (u) => 0.9 * env(u));
    }
    return normalizeBuffer([chL, chR], 1, { fade: 0.2 });
  },
  sub: () => {
    const [buf] = allocBuffers(1.9);
    addSweep(
      buf,
      0,
      1.85,
      (u) => harmonic(1) * (1 + 0.15 * Math.sin(Math.PI * u) ** 2),
      (u) => Math.sin(Math.PI * Math.pow(u, 0.55)) ** 2,
    );
    addSweep(buf, 0, 1.85, () => harmonic(2), (u) => 0.38 * Math.sin(Math.PI * Math.pow(u, 0.6)) ** 2);
    addSweep(buf, 0, 1.85, () => harmonic(3), (u) => 0.1 * Math.sin(Math.PI * Math.pow(u, 0.65)) ** 2);
    return normalizeBuffer([buf], 1, { fade: 0.2 });
  },
  boom: function* (rng) {
    const [chL, chR] = allocBuffers(2.3, 2);
    for (const [ch, detune] of [
      [chL, 1],
      [chR, 1.003],
    ] as const) {
      addSweep(
        ch,
        0,
        2.2,
        (u) => (36.7 + 44 * expDecay(u, 40)) * detune,
        (u) => expDecay(u, 3.1) * Math.min(1, u * 240),
      );
      addSweep(
        ch,
        0,
        1.1,
        (u) => (73.4 + 28 * expDecay(u, 22)) * detune,
        (u) => 0.6 * expDecay(u, 4.2) * Math.min(1, u * 160),
      );
      addModal(ch, harmonic(3) * detune, 0.32, 0.7, { atk: 0.012 });
      addModal(ch, harmonic(4.5) * detune, 0.14, 0.45, { atk: 0.01 });
      yield;
      addNoise(ch, rng, 0, 1.8, 'lp', (u) => 85 + 520 * expDecay(u, 6), 0.6, (u) => 0.78 * expDecay(u, 3.4));
      yield;
      addNoise(ch, rng, 0, 0.1, 'lp', (u) => lerp(1500, 280, u), 0.7, (u) => 0.3 * expDecay(u, 3));
    }
    for (const ch of [chL, chR]) {
      for (let i = 0; i < ch.length; i++) ch[i] = Math.tanh(ch[i] * 1.65);
    }
    return normalizeBuffer([chL, chR], 1, { fade: 0.2 });
  },
  slam: function* (rng) {
    const [chL, chR] = allocBuffers(2.5, 2);
    for (const [ch, detune] of [
      [chL, 1],
      [chR, 1.004],
    ] as const) {
      addSweep(
        ch,
        0,
        1.8,
        (u) => (38 + 68 * expDecay(u, 34)) * detune,
        (u) => 1.1 * expDecay(u, 4) * Math.min(1, u * 400),
      );
      addModal(ch, 96 * detune, 0.68, 0.6, { atk: 0.002 });
      addModal(ch, 158 * detune, 0.46, 0.42, { atk: 0.002 });
      addModal(ch, 240 * detune, 0.28, 0.28, { atk: 0.0015 });
      yield;
      addNoise(
        ch,
        rng,
        0,
        0.16,
        'lp',
        (u) => 460 + 2600 * expDecay(u, 5),
        0.6,
        (u) => 0.85 * expDecay(u, 4.5) * Math.min(1, u * 120),
      );
      yield;
      addNoise(ch, rng, 0.02, 2.2, 'lp', (u) => 105 + 820 * expDecay(u, 7), 0.6, (u) => 0.5 * expDecay(u, 3.6));
      yield;
      addGrainBurst(ch, rng, 0.05, 0.75, 110, (r) => Math.pow(r, 1.2), 0.11, 1100, 3600);
    }
    for (const ch of [chL, chR]) {
      for (let i = 0; i < ch.length; i++) ch[i] = Math.tanh(ch[i] * 1.28);
    }
    return normalizeBuffer([chL, chR], 1, { fade: 0.3 });
  },
  snap: (rng) => {
    const [buf] = allocBuffers(0.14);
    addNoise(buf, rng, 0, 0.012, 'bp', () => 1850, 0.7, (u) => expDecay(u, 4));
    addModal(buf, 760 + rng() * 90, 0.38, 0.03, { atk: 6e-4 });
    addModal(buf, 1380 + rng() * 140, 0.22, 0.02);
    addNoise(buf, rng, 0.004, 0.06, 'bp', () => 1200, 0.9, (u) => 0.2 * expDecay(u, 5));
    return normalizeBuffer([buf], 1);
  },
  riser: function* (rng) {
    const [chL, chR] = allocBuffers(2.3, 2);
    for (const [ch, detune] of [
      [chL, 1],
      [chR, 1.004],
    ] as const) {
      for (let s = 0; s < 5; s++) {
        addSweep(
          ch,
          0,
          2.2,
          (u) => harmonic(4) * detune * Math.pow(2, (s + u * 1.2) % 5) * (1 + 0.002 * s),
          (u) => {
            const r = ((s + u * 1.2) % 5) / 5;
            return (
              (0.22 *
                Math.sin(Math.PI * r) ** 2 *
                Math.pow(u, 1.7) *
                (u > 0.97 ? (1 - u) / 0.03 : 1)) /
              (1 + r * 2.4)
            );
          },
        );
        yield;
      }
      addNoise(
        ch,
        rng,
        0,
        2.2,
        'bp',
        (u) => 280 * Math.pow(7.5, u),
        1.1,
        (u) => 0.2 * Math.pow(u, 2.4) * (u > 0.97 ? (1 - u) / 0.03 : 1),
      );
    }
    return normalizeBuffer([chL, chR], 1);
  },
};

function* makeKarplusPluck(freq: number, seed: number): Generator<void, RawAudioData, unknown> {
  const dur = freq > 400 ? 2.0 : 2.8;
  const [buf] = allocBuffers(dur);
  const rng = xorshift32(seed);
  const delayLen = 48000 / freq - 0.5;
  const N = Math.max(8, Math.floor(delayLen));
  const frac = delayLen - N;
  const ring = new Float32Array(N + 2);
  const ringLen = N + 1;
  let lp = 0;
  for (let i = 0; i < ringLen; i++) {
    lp += (rng() * 2 - 1 - lp) * 0.4;
    ring[i] = lp;
  }
  const combOffset = Math.floor(N * 0.19);
  const orig = ring.slice();
  for (let i = 0; i < ringLen; i++) {
    ring[i] = orig[i] - 0.85 * orig[(i + combOffset) % ringLen];
  }
  let idx = 0;
  let dampState = 0;
  const decay = Math.exp(-6.91 / (freq * (freq > 400 ? 1.5 : 2.5)));
  const dampCoeff = 0.4;
  for (let i = 0; i < buf.length; i++) {
    const s0 = ring[idx];
    const s1 = ring[(idx + 1) % ringLen];
    dampState = (s0 + (s1 - s0) * (1 - frac)) * (1 - dampCoeff) + dampState * dampCoeff;
    ring[idx] = dampState * decay;
    buf[i] = s0;
    idx = (idx + 1) % ringLen;
    if ((i & 8191) === 0) yield;
  }
  const body = new SVF(205, 1.6);
  const airLp = new SVF(2800, 0.6);
  for (let i = 0; i < buf.length; i++) {
    body.run(buf[i]);
    buf[i] = airLp.run(buf[i] + body.bp * 0.78) * Math.min(1, i / 48);
  }
  normalizeBuffer([buf], 0.34, { fade: 0.5 });
  return { ch: [buf], sr: 48000 };
}

function* makeRipLoop(): Generator<void, RawAudioData, unknown> {
  const rng = xorshift32(35);
  const len = 3 * 48000;
  const [chL, chR] = [new Float32Array(len), new Float32Array(len)];
  for (const [ch, chSeed] of [
    [chL, 3],
    [chR, 4],
  ] as const) {
    const chRng = xorshift32(chSeed + 40);
    let state = 0;
    let amp = 1;
    let countdown = 0;
    for (let i = 0; i < len; i++) {
      if (--countdown < 0) {
        countdown = 48000 * (0.012 + rng() * rng() * 0.11);
        amp = 0.35 + 0.65 * rng();
      }
      if (chRng() < (3100 * amp) / 48000) {
        state = (chRng() * 2 - 1) * (0.25 + chRng() * chRng());
      } else {
        state *= 0.62;
      }
      ch[i] = state * amp;
      if ((i & 16383) === 0) yield;
    }
    const f1 = new SVF(1900, 0.9);
    const f2 = new SVF(3600, 0.9);
    const f3 = new SVF(820, 1.0);
    const lp = new SVF(5600, 0.6);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < len; i++) {
        const x = ch[i];
        if (pass === 0 && i > 4000) continue;
        f1.run(x);
        f2.run(x);
        f3.run(x);
        const y = lp.run(f1.bp + 0.5 * f2.bp + 0.5 * f3.bp);
        if (pass === 1) ch[i] = y;
        if ((i & 16383) === 0) yield;
      }
    }
  }
  const xfade = 2400;
  for (const ch of [chL, chR]) {
    for (let i = 0; i < xfade; i++) {
      const u = i / xfade;
      ch[len - xfade + i] =
        ch[len - xfade + i] * Math.cos((u * Math.PI) / 2) + ch[xfade - i] * Math.sin((u * Math.PI) / 2);
    }
  }
  normalizeBuffer([chL, chR], 0.5, { fade: 0 });
  return { ch: [chL, chR], sr: 48000 };
}

export function createTangSongCinemaBank(): CinemaBank {
  const recipes: Record<string, BankRecipe> = {};

  recipes['ir.room'] = {
    prio: 0.1,
    make: createReverbIR(0.55, { seed: 72, pre: 0.004, damp: 2.0, bright: 0.8, early: 14, sr: 44100 }),
  };
  recipes['ir.hall'] = {
    prio: 0.2,
    make: createReverbIR(4.6, { seed: 71, pre: 0.022, damp: 3.2, bright: 0.85, sr: 44100 }),
  };

  for (const [name, spec] of Object.entries(FOLEY_VARIANT_COUNTS)) {
    const makeFn = FOLEY_MAKERS[name];
    for (let v = 0; v < spec.variants; v++) {
      const basePrio =
        name === 'paper'
          ? 0.3
          : name === '_crease'
            ? 0.75
            : name === '_page'
              ? 1.05
              : name === 'whoosh'
                ? 1.15
                : name === 'thud'
                  ? 1.25
                  : name === 'wave'
                    ? 1.45
                    : name === 'sub'
                      ? 1.65
                      : name === 'boom'
                        ? 1.85
                        : name === 'slam'
                          ? 2.05
                          : name === 'snap'
                            ? 2.25
                            : 2.55;
      recipes[`hit.${name}.${v}`] = {
        prio: basePrio + v * 0.01,
        make: function* () {
          let ch = makeFn(
            xorshift32(name.length * 131 + name.charCodeAt(0) * 17 + (name.charCodeAt(1) || 1) * 5 + v * 977 + 3),
            v,
          );
          if (!Array.isArray(ch)) ch = yield* ch;
          for (const buf of ch) {
            for (let i = 0; i < buf.length; i++) buf[i] *= spec.gain;
          }
          return { ch, sr: 48000 };
        },
      };
    }
  }

  recipes['pad.room'] = {
    prio: 0.35,
    make: () =>
      synthNoisePad(
        (freq) =>
          freq < 28
            ? 0
            : (1 / Math.pow(freq, 1.05) / (1 + (freq / 900) ** 2)) *
              (1 + 0.8 * Math.exp(-(((freq - 210) / 60) ** 2))),
        { seed: 33, N: 1 << 16, sr: 32000 },
      ),
  };
  recipes['pad.low'] = {
    prio: 0.45,
    make: () =>
      synthPad({
        f: harmonic(2),
        parts: harmonicPartials(26, (n) => Math.pow(n, -1.25) / (1 + (n * harmonic(2) / 900) ** 2)),
        bw: 16,
        seed: 12,
        mono: 140,
        N: 1 << 17,
      }),
  };
  recipes['pad.warm'] = {
    prio: 0.55,
    make: () =>
      synthPad({
        f: harmonic(4),
        parts: harmonicPartials(16, (n) => Math.pow(n, -1.7) / (1 + (n * harmonic(4) / 1500) ** 2)),
        bw: 20,
        seed: 13,
        N: 1 << 17,
      }),
  };
  recipes['pad.strings'] = {
    prio: 0.7,
    make: () =>
      synthPad({
        f: harmonic(6),
        parts: harmonicPartials(
          34,
          (n) =>
            (Math.pow(n, -1.15) * (1 + 0.7 * Math.exp(-(((n * harmonic(6) - 480) / 260) ** 2)))) /
            (1 + (n * harmonic(6) / 3400) ** 2),
        ),
        bw: 26,
        seed: 11,
        N: 1 << 17,
      }),
  };
  recipes['pad.brown'] = {
    prio: 0.85,
    make: () => synthNoisePad((freq) => (freq < 24 ? 0 : 1 / freq), { seed: 32, N: 1 << 16 }),
  };
  recipes['pad.pink'] = {
    prio: 0.95,
    make: () => synthNoisePad((freq) => (freq < 20 ? 0 : 1 / Math.sqrt(freq)), { seed: 31, N: 1 << 16 }),
  };
  recipes['pad.choir'] = {
    prio: 1.3,
    make: () =>
      synthPad({
        f: harmonic(6),
        parts: harmonicPartials(24, formantEnvelope(harmonic(6), FORMANT_CHOIR)),
        bw: 32,
        seed: 14,
        N: 1 << 17,
      }),
  };
  recipes['pad.oo'] = {
    prio: 1.5,
    make: () =>
      synthPad({
        f: harmonic(8),
        parts: harmonicPartials(14, formantEnvelope(harmonic(8), FORMANT_OO)),
        bw: 34,
        seed: 15,
        N: 1 << 17,
        noise: (freq) => (freq > 300 && freq < 4800 ? 0.0014 * Math.exp(-(((freq - 2200) / 1400) ** 2)) : 0),
      }),
  };
  recipes['pad.air'] = {
    prio: 1.7,
    make: () =>
      synthPad({
        f: harmonic(12),
        parts: [
          [1, 1, 60],
          [2, 0.5, 90],
          [3, 0.22, 110],
          [4, 0.16, 130],
          [6, 0.07, 150],
        ],
        bw: 80,
        seed: 19,
        N: 1 << 16,
        noise: (freq) => 0.007 * Math.exp(-(((freq - 900) / 900) ** 2)),
      }),
  };
  recipes['pad.hiss'] = {
    prio: 1.9,
    make: () =>
      synthNoisePad((freq) => (freq < 300 ? 0 : Math.exp(-(((freq - 3200) / 2400) ** 2)) + 0.1), {
        seed: 34,
        N: 1 << 16,
      }),
  };
  recipes['pad.sine'] = {
    prio: 2.1,
    make: () =>
      synthPad({
        f: harmonic(8),
        parts: [[1, 1, 0.2]],
        bw: 0.2,
        seed: 22,
        mono: 10000,
        N: 1 << 16,
      }),
  };
  recipes['pad.rip'] = {
    prio: 2.3,
    make: makeRipLoop,
  };

  recipes['ins.pluck.4'] = { prio: 2.7, make: () => makeKarplusPluck(harmonic(4), 9) };
  recipes['ins.pluck.8'] = { prio: 2.8, make: () => makeKarplusPluck(harmonic(8), 13) };

  return createCinematicAudioBank(recipes);
}

let sharedCinemaBank: CinemaBank | null = null;
let sharedWarmupStarted = false;

export function getSharedCinemaBank(): CinemaBank {
  if (!sharedCinemaBank) {
    sharedCinemaBank = createTangSongCinemaBank();
  }
  return sharedCinemaBank;
}

export function warmSharedCinemaBank(): void {
  const bank = getSharedCinemaBank();
  if (!sharedWarmupStarted) {
    sharedWarmupStarted = true;
    bank.run(16, 3);
  }
}

// ── WebAudio AudioBuffer Context Cache (Lazy Wrap Only Inside Gesture) ────────

const contextBufferCache = new WeakMap<AudioContext, WeakMap<RawAudioData, Map<boolean, AudioBuffer>>>();

function resampleChannels(raw: RawAudioData, targetSr: number): Float32Array[] {
  const ratio = raw.sr / targetSr;
  const outLen = Math.max(1, Math.round((raw.ch[0].length * targetSr) / raw.sr));
  return raw.ch.map((src) => {
    const out = new Float32Array(outLen);
    const maxIdx = src.length - 1;
    for (let i = 0; i < outLen; i++) {
      const pos = i * ratio;
      const i0 = pos | 0;
      const i1 = i0 < maxIdx ? i0 + 1 : maxIdx;
      const frac = pos - i0;
      out[i] = src[i0] + (src[i1] - src[i0]) * frac;
    }
    return out;
  });
}

export function getAudioBufferForContext(
  ctx: AudioContext,
  raw: RawAudioData,
  matchCtxSampleRate = false,
): AudioBuffer {
  let perCtx = contextBufferCache.get(ctx);
  if (!perCtx) {
    perCtx = new WeakMap();
    contextBufferCache.set(ctx, perCtx);
  }
  let perRaw = perCtx.get(raw);
  if (!perRaw) {
    perRaw = new Map();
    perCtx.set(raw, perRaw);
  }
  const existing = perRaw.get(matchCtxSampleRate);
  if (existing) return existing;

  const needResample = matchCtxSampleRate && raw.sr !== ctx.sampleRate;
  const channels = needResample ? resampleChannels(raw, ctx.sampleRate) : raw.ch;
  const sr = needResample ? ctx.sampleRate : raw.sr;
  const ab = ctx.createBuffer(channels.length, channels[0].length, sr);
  for (let c = 0; c < channels.length; c++) {
    ab.getChannelData(c).set(channels[c]);
  }
  perRaw.set(matchCtxSampleRate, ab);
  return ab;
}

// ── Mastering Bus, Convolvers & PadVoice Router ───────────────────────────────

export interface GroupFader {
  dry: GainNode;
  mid: GainNode;
  wet: GainNode;
  out: GainNode;
  send: GainNode;
  fade: (target: number, at: number, dur: number) => void;
  free: () => void;
}

export interface PlayOpts {
  g?: number;
  rate?: number;
  pan?: number;
  to?: AudioNode;
  dur?: number;
  loop?: boolean;
  offset?: number;
  lp?: number;
  hp?: number;
  atk?: number;
  rel?: number;
}

export interface RawOpts {
  g?: number;
  rate?: number;
  pan?: number;
  to?: AudioNode;
  v?: number;
  dur?: number;
  offset?: number;
  lp?: number;
  hp?: number;
  bus?: 'dry' | 'mid' | 'wet';
}

export interface PadOpts {
  g?: number;
  atk?: number;
  lp?: number;
  hp?: number;
  pan?: number;
  to?: AudioNode;
  drift?: number;
  loopAt?: number;
  q?: number;
}

export interface PadVoiceHandle {
  set: (g: number, tau?: number) => PadVoiceHandle;
  freq: (f: number, tau?: number) => PadVoiceHandle;
  cut: (freq: number, tau?: number) => PadVoiceHandle;
  low: (freq: number, tau?: number) => PadVoiceHandle;
  breathe: (t: number) => void;
  kill: (at?: number, dur?: number) => void;
}

export interface CinematicEngine {
  readonly ctx: AudioContext;
  readonly bank: CinemaBank;
  readonly now: number;
  readonly master: GainNode;
  readonly bedBus: GainNode;
  readonly hitBus: GainNode;
  readonly trBus: GainNode;
  readonly hallReady: boolean;
  readonly roomReady: boolean;
  ready: (skipHall?: number) => void;
  group: (dest: AudioNode, opts?: { gain?: number; mid?: number; wet?: number; room?: number }) => GroupFader;
  curve: (param: AudioParam, t0: number, dur: number, points: readonly [number, number][], exp?: boolean) => void;
  play: (buf: AudioBuffer | null, at: number, opts?: PlayOpts) => AudioBufferSourceNode | null;
  raw: (name: string, at: number, opts?: RawOpts) => AudioBufferSourceNode | null;
  note: (instrument: 'pluck', freq: number, at: number, opts?: PlayOpts) => AudioBufferSourceNode | null;
  pad: (name: string, f: number, opts?: PadOpts) => PadVoiceHandle;
  dispose: () => void;
}

export function createCinematicEngine(ctx: AudioContext, bank: CinemaBank): CinematicEngine {
  let disposed = false;
  const makeGain = (val = 1) => {
    const g = ctx.createGain();
    g.gain.value = val;
    return g;
  };

  const sum = makeGain(1);
  const comp = ctx.createDynamicsCompressor();
  const makeup = makeGain(0.557);
  const shaper = ctx.createWaveShaper();
  const master = makeGain(1);

  comp.threshold.value = -15;
  comp.knee.value = 10;
  comp.ratio.value = 5;
  comp.attack.value = 0.004;
  comp.release.value = 0.22;

  {
    const curve = new Float32Array(4097);
    const knee = 0.26;
    const ceil = 0.4;
    for (let i = 0; i < 4097; i++) {
      const x = (i / 4096) * 2 - 1;
      const ax = Math.abs(x);
      const shaped = ax < knee ? ax : knee + (ceil - knee) * Math.tanh((ax - knee) / (ceil - knee));
      curve[i] = Math.sign(x) * shaped;
    }
    shaper.curve = curve;
  }

  sum.connect(comp);
  comp.connect(makeup);
  makeup.connect(shaper);
  shaper.connect(master);
  master.connect(ctx.destination);

  const bedBus = makeGain(1);
  const hitBus = makeGain(1);
  const trBus = makeGain(1);
  for (const bus of [bedBus, hitBus, trBus]) bus.connect(sum);

  const hallSend = makeGain(1);
  const roomSend = makeGain(1);
  let hallReady = false;
  let roomReady = false;
  const activeSources = new Set<AudioBufferSourceNode>();
  const activeNodes = new Set<AudioNode>([sum, comp, makeup, shaper, master, bedBus, hitBus, trBus, hallSend, roomSend]);

  const hold = (param: AudioParam, at: number) => {
    try {
      const anyParam = param as AudioParam & { cancelAndHoldAtTime?: (t: number) => void };
      if (typeof anyParam.cancelAndHoldAtTime === 'function') {
        anyParam.cancelAndHoldAtTime(at);
      } else {
        const cur = param.value;
        param.cancelScheduledValues(at);
        param.setValueAtTime(cur, at);
      }
    } catch {
      /* Teardown guard. */
    }
  };

  const ready = (skipHall?: number) => {
    if (disposed || typeof ctx.createConvolver !== 'function') return;
    if (!hallReady && skipHall !== 1) {
      const rawIr = bank.getRaw('ir.hall');
      if (rawIr) {
        const conv = ctx.createConvolver();
        conv.buffer = getAudioBufferForContext(ctx, rawIr, true);
        const g = makeGain(1);
        hallSend.connect(conv);
        conv.connect(g);
        g.connect(sum);
        activeNodes.add(conv);
        activeNodes.add(g);
        hallReady = true;
      } else {
        bank.need('ir.hall');
      }
    }
    if (!roomReady) {
      const rawIr = bank.getRaw('ir.room');
      if (rawIr) {
        const conv = ctx.createConvolver();
        conv.buffer = getAudioBufferForContext(ctx, rawIr, true);
        const g = makeGain(0.8);
        roomSend.connect(conv);
        conv.connect(g);
        g.connect(sum);
        activeNodes.add(conv);
        activeNodes.add(g);
        roomReady = true;
      } else {
        bank.need('ir.room');
      }
    }
  };

  const group: CinematicEngine['group'] = (dest, opts = {}) => {
    const gain = opts.gain ?? 1;
    const mid = opts.mid ?? 0.25;
    const wet = opts.wet ?? 0.6;
    const room = opts.room ?? 0;

    const out = makeGain(gain);
    const send = makeGain(gain);
    const dry = makeGain();
    const midIn = makeGain();
    const wetIn = makeGain();
    const midSend = makeGain(mid);
    const wetSend = makeGain(wet);
    const nodes: AudioNode[] = [out, send, dry, midIn, wetIn, midSend, wetSend];

    out.connect(dest);
    send.connect(hallSend);
    dry.connect(out);
    midIn.connect(out);
    wetIn.connect(out);
    midIn.connect(midSend);
    wetIn.connect(wetSend);
    midSend.connect(send);
    wetSend.connect(send);

    if (room > 0) {
      const roomTap = makeGain(room);
      out.connect(roomTap);
      roomTap.connect(roomSend);
      nodes.push(roomTap);
    }

    return {
      dry,
      mid: midIn,
      wet: wetIn,
      out,
      send,
      fade(target, at, dur) {
        if (disposed) return;
        for (const p of [out.gain, send.gain]) {
          try {
            const nowT = ctx.currentTime;
            const cur = p.value;
            p.cancelScheduledValues(nowT);
            if (at > nowT + 0.01) p.setValueAtTime(cur, nowT);
            p.setValueAtTime(cur, Math.max(nowT, at));
            p.linearRampToValueAtTime(target, Math.max(nowT, at) + Math.max(0.01, dur));
          } catch {
            /* Safe teardown. */
          }
        }
      },
      free() {
        for (const n of nodes) {
          try {
            n.disconnect();
          } catch {
            /* Ignore. */
          }
        }
      },
    };
  };

  const curve: CinematicEngine['curve'] = (param, t0, dur, points, exp = false) => {
    if (!points.length) return;
    param.setValueAtTime(points[0][1], t0 + points[0][0] * dur);
    for (let i = 1; i < points.length; i++) {
      if (exp) {
        param.exponentialRampToValueAtTime(Math.max(1e-4, points[i][1]), t0 + points[i][0] * dur);
      } else {
        param.linearRampToValueAtTime(points[i][1], t0 + points[i][0] * dur);
      }
    }
  };

  const play: CinematicEngine['play'] = (buf, at, opts = {}) => {
    if (disposed || !buf) return null;
    const g = opts.g ?? 1;
    const rate = opts.rate ?? 1;
    const pan = opts.pan ?? 0;
    const dur = opts.dur ?? 0;
    const loop = opts.loop ?? false;
    const offset = opts.offset ?? 0;
    const lp = opts.lp ?? 0;
    const hp = opts.hp ?? 0;
    const atk = opts.atk ?? 0;
    const rel = opts.rel ?? 0;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    src.loop = loop;
    activeSources.add(src);

    let node: AudioNode = src;
    const createdNodes: AudioNode[] = [src];

    if (lp > 0) {
      const lpFilter = ctx.createBiquadFilter();
      lpFilter.type = 'lowpass';
      lpFilter.frequency.value = lp;
      lpFilter.Q.value = 0.55;
      node.connect(lpFilter);
      node = lpFilter;
      createdNodes.push(lpFilter);
    }
    if (hp > 0) {
      const hpFilter = ctx.createBiquadFilter();
      hpFilter.type = 'highpass';
      hpFilter.frequency.value = hp;
      hpFilter.Q.value = 0.5;
      node.connect(hpFilter);
      node = hpFilter;
      createdNodes.push(hpFilter);
    }

    const gainNode = makeGain(g);
    node.connect(gainNode);
    node = gainNode;
    createdNodes.push(gainNode);

    if (Math.abs(pan) > 0.01 && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = clamp(pan, -1, 1);
      node.connect(panner);
      node = panner;
      createdNodes.push(panner);
    }

    node.connect(opts.to ?? hitBus);
    const startAt = Math.max(at, ctx.currentTime);
    if (atk > 0) {
      gainNode.gain.setValueAtTime(0, startAt);
      gainNode.gain.linearRampToValueAtTime(g, startAt + atk);
    }
    src.start(startAt, offset % Math.max(0.01, buf.duration));
    if (dur > 0) {
      if (rel > 0 && dur > rel) {
        gainNode.gain.setValueAtTime(g, startAt + dur - rel);
        gainNode.gain.linearRampToValueAtTime(0, startAt + dur);
      }
      src.stop(startAt + dur + 0.02);
    }
    src.onended = () => {
      activeSources.delete(src);
      for (const n of createdNodes) {
        try {
          n.disconnect();
        } catch {
          /* Safe. */
        }
      }
    };
    return src;
  };

  const lastVariant: Record<string, number> = {};
  const raw: CinematicEngine['raw'] = (name, at, opts = {}) => {
    const spec = FOLEY_VARIANT_COUNTS[name];
    if (!spec || disposed) return null;
    let idx = opts.v ?? Math.floor(Math.random() * spec.variants);
    if (opts.v == null && spec.variants > 1 && idx === lastVariant[name]) {
      idx = (idx + 1) % spec.variants;
    }
    lastVariant[name] = idx;
    const key = `hit.${name}.${idx}`;
    let rawData = bank.getRaw(key);
    if (!rawData) {
      for (let i = 0; i < spec.variants && !rawData; i++) {
        rawData = bank.getRaw(`hit.${name}.${i}`);
      }
      if (!rawData) rawData = bank.syncRaw(key);
    }
    if (!rawData) return null;
    return play(getAudioBufferForContext(ctx, rawData, false), at, opts);
  };

  const note: CinematicEngine['note'] = (instrument, freq, at, opts = {}) => {
    if (disposed || instrument !== 'pluck') return null;
    const octaves = [4, 8];
    let bestOct = octaves[0];
    let bestDist = 99;
    for (const oct of octaves) {
      const dist = Math.abs(Math.log2(freq / harmonic(oct)));
      if (dist < bestDist) {
        bestDist = dist;
        bestOct = oct;
      }
    }
    const key = `ins.pluck.${bestOct}`;
    let rawData = bank.getRaw(key);
    if (!rawData) rawData = bank.syncRaw(key);
    if (!rawData) return null;
    return play(getAudioBufferForContext(ctx, rawData, false), at, {
      ...opts,
      rate: freq / harmonic(bestOct),
    });
  };

  class PadVoice implements PadVoiceHandle {
    private g: number;
    private f: number;
    private atk: number;
    private lp0: number;
    private hp0: number;
    private readonly pan: number;
    private readonly to: AudioNode;
    private readonly drift: number;
    private readonly at: number;
    private readonly q: number;
    private readonly ph = Math.random() * TAU;
    private readonly sp = 0.12 + Math.random() * 0.22;
    private dead = false;
    private src: AudioBufferSourceNode | null = null;
    private lpFilter?: BiquadFilterNode;
    private hpFilter?: BiquadFilterNode;
    private ampGain?: GainNode;
    private driftGain?: GainNode;
    private nodes: AudioNode[] = [];

    constructor(private readonly name: string, freq: number, opts: PadOpts = {}) {
      this.f = freq;
      this.g = opts.g ?? 0.2;
      this.atk = opts.atk ?? 2;
      this.lp0 = opts.lp ?? 0;
      this.hp0 = opts.hp ?? 0;
      this.pan = opts.pan ?? 0;
      this.to = opts.to ?? bedBus;
      this.drift = opts.drift ?? 0.22;
      this.at = opts.loopAt ?? -1;
      this.q = opts.q ?? 0.6;
      this.begin();
    }

    private begin(): void {
      if (this.dead || disposed) return;
      const key = `pad.${this.name}`;
      const rawData = bank.getRaw(key);
      if (!rawData) {
        bank.need(key);
        return;
      }
      const buf = getAudioBufferForContext(ctx, rawData, false);
      const nowT = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.value = this.f / (PAD_BASE_FREQS[this.name] ?? 1);
      activeSources.add(src);
      let node: AudioNode = src;
      this.nodes = [src];

      if (this.lp0 > 0) {
        const f = (this.lpFilter = ctx.createBiquadFilter());
        f.type = 'lowpass';
        f.frequency.value = this.lp0;
        f.Q.value = this.q;
        node.connect(f);
        node = f;
        this.nodes.push(f);
      }
      if (this.hp0 > 0) {
        const f = (this.hpFilter = ctx.createBiquadFilter());
        f.type = 'highpass';
        f.frequency.value = this.hp0;
        f.Q.value = 0.5;
        node.connect(f);
        node = f;
        this.nodes.push(f);
      }

      const amp = (this.ampGain = makeGain(0));
      node.connect(amp);
      node = amp;
      this.nodes.push(amp);

      const driftGain = (this.driftGain = makeGain(1));
      node.connect(driftGain);
      node = driftGain;
      this.nodes.push(driftGain);

      if (Math.abs(this.pan) > 0.01 && typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.value = clamp(this.pan, -1, 1);
        node.connect(panner);
        node = panner;
        this.nodes.push(panner);
      }

      node.connect(this.to);
      const startOff = ((this.at >= 0 ? this.at : Math.random()) * buf.duration) % Math.max(0.01, buf.duration);
      src.start(nowT, startOff);
      this.src = src;
      src.onended = () => {
        activeSources.delete(src);
        for (const n of this.nodes) {
          try {
            n.disconnect();
          } catch {
            /* Safe. */
          }
        }
      };

      amp.gain.setValueAtTime(0, nowT);
      if (this.g > 0) {
        amp.gain.setTargetAtTime(this.g, nowT, Math.max(0.01, this.atk / 3));
      }
    }

    set(g: number, tau = 1): PadVoiceHandle {
      if (this.dead || disposed) return this;
      if (Math.abs(this.g - g) < 1e-4 && this.src) return this;
      this.g = g;
      if (!this.src || !this.ampGain) {
        this.atk = tau * 3;
        return this;
      }
      const p = this.ampGain.gain;
      const nowT = ctx.currentTime;
      hold(p, nowT);
      p.setTargetAtTime(g, nowT, Math.max(0.005, tau));
      return this;
    }

    freq(f: number, tau = 0.05): PadVoiceHandle {
      this.f = f;
      if (this.src && !this.dead && !disposed) {
        this.src.playbackRate.setTargetAtTime(f / (PAD_BASE_FREQS[this.name] ?? 1), ctx.currentTime, tau);
      }
      return this;
    }

    cut(freq: number, tau = 0.6): PadVoiceHandle {
      this.lp0 = freq;
      if (this.lpFilter && !this.dead && !disposed) {
        this.lpFilter.frequency.setTargetAtTime(freq, ctx.currentTime, Math.max(0.01, tau));
      }
      return this;
    }

    low(freq: number, tau = 0.6): PadVoiceHandle {
      this.hp0 = freq;
      if (this.hpFilter && !this.dead && !disposed) {
        this.hpFilter.frequency.setTargetAtTime(freq, ctx.currentTime, Math.max(0.01, tau));
      }
      return this;
    }

    breathe(t: number): void {
      if (this.dead || disposed) return;
      if (!this.src) {
        this.begin();
        return;
      }
      if (this.drift > 0 && this.driftGain) {
        const mod =
          1 +
          this.drift *
            (0.65 * Math.sin(t * this.sp * TAU + this.ph) + 0.35 * Math.sin(t * this.sp * 2.71 * TAU + this.ph * 2));
        this.driftGain.gain.setTargetAtTime(mod, t, 0.25);
      }
    }

    kill(at = ctx.currentTime, dur = 0.3): void {
      if (this.dead) return;
      this.dead = true;
      if (!this.src || !this.ampGain) return;
      try {
        hold(this.ampGain.gain, at);
        this.ampGain.gain.setTargetAtTime(0, at, Math.max(0.01, dur / 4));
        this.src.stop(at + dur * 1.6 + 0.05);
      } catch {
        /* Already stopped. */
      }
    }
  }

  return {
    ctx,
    bank,
    get now() {
      return ctx.currentTime;
    },
    master,
    bedBus,
    hitBus,
    trBus,
    get hallReady() {
      return hallReady;
    },
    get roomReady() {
      return roomReady;
    },
    ready,
    group,
    curve,
    play,
    raw,
    note,
    pad: (name, f, opts = {}) => new PadVoice(name, f, { to: bedBus, ...opts }),
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const src of activeSources) {
        try {
          src.stop();
        } catch {
          /* Safe. */
        }
      }
      activeSources.clear();
      for (const n of activeNodes) {
        try {
          n.disconnect();
        } catch {
          /* Safe. */
        }
      }
      activeNodes.clear();
    },
  };
}
