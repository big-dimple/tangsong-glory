/**
 * Zero-asset 48 kHz procedural Chinese Wuxia & Ink-Wash WebAudio DSP soundstage
 * for the 30-second 《唐宋荣耀》 Story & Era Prologue.
 *
 * Distilled from `cinematic-webgl-craft`:
 * - Deterministic xorshift32 PRNG
 * - Chamberlin State Variable Filter (SVF)
 * - Coupled damped modal resonators (guqin silk string, sword chime, Jian-drum & bronze Bianzhong)
 * - Integer-cycle seamless D-Gong pentatonic PADsynth harmonic stereo bed
 * - 1.55s procedural Silk-Hall stereo convolution reverb IR + gentle mastering compressor
 * - Zero external audio requests; gracefully unlocks inside user gesture or resumes on first tap.
 */

const TAU = Math.PI * 2;
const clamp = (v: number, lo = 0, hi = 1): number => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = clamp((x - e0) / Math.max(1e-5, e1 - e0));
  return t * t * (3 - 2 * t);
};

// Chinese D-Gong Pentatonic (宫 D, 商 E, 角 F#, 徵 A, 羽 B)
const D_PENTATONIC_HZ = [
  146.83, // D3
  164.81, // E3
  185.0,  // F#3
  220.0,  // A3
  246.94, // B3
  293.66, // D4
  329.63, // E4
  369.99, // F#4
  440.0,  // A4
  493.88, // B4
  587.33, // D5
] as const;

export function xorshift32(seed: number): () => number {
  let s = (Math.imul(seed | 0, 2654435761) >>> 0) || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s >>>= 0;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

export class ChamberlinSVF {
  private a = 0;
  private b = 0;
  lp = 0;
  bp = 0;
  hp = 0;
  private k = 1;
  private a1 = 0;
  private a2 = 0;
  private a3 = 0;

  constructor(freq = 0, q = 0.7, private readonly sr = 48000) {
    if (freq > 0) this.set(freq, q);
  }

  set(freq: number, q = 0.7): void {
    const g = Math.tan((Math.PI * Math.min(Math.max(10, freq), this.sr * 0.44)) / this.sr);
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

function addModal(
  buf: Float32Array,
  freq: number,
  amp: number,
  decay60Sec: number,
  { at = 0, ph = 0, atk = 0.0025, sr = 48000 } = {},
): void {
  if (freq > sr * 0.42 || freq < 12) return;
  let idx = Math.floor(at * sr);
  const len = buf.length;
  const decay = Math.exp(-6.91 / (Math.max(0.015, decay60Sec) * sr));
  const w = (TAU * freq) / sr;
  const cosR = Math.cos(w) * decay;
  const sinR = Math.sin(w) * decay;
  let s = amp * Math.sin(ph);
  let c = amp * Math.cos(ph);
  const atkSamples = Math.max(1, atk * sr);
  const end = Math.min(len, idx + Math.ceil(decay60Sec * sr * 1.4));
  for (let m = 0; idx < end; idx++, m++) {
    if (idx >= 0) {
      buf[idx] += m < atkSamples ? s * (0.5 - 0.5 * Math.cos((Math.PI * m) / atkSamples)) : s;
    }
    const ns = s * cosR + c * sinR;
    c = c * cosR - s * sinR;
    s = ns;
  }
}

function addSweep(
  buf: Float32Array,
  at: number,
  dur: number,
  freqFn: (u: number) => number,
  envFn: (u: number) => number,
  sr = 48000,
): void {
  const start = Math.floor(at * sr);
  const count = Math.floor(dur * sr);
  let phase = 0;
  for (let i = 0; i < count && start + i < buf.length; i++) {
    const u = i / Math.max(1, count);
    if (start + i >= 0) buf[start + i] += Math.sin(phase) * envFn(u);
    phase += (TAU * freqFn(u)) / sr;
  }
}

function addFilteredNoise(
  buf: Float32Array,
  rng: () => number,
  at: number,
  dur: number,
  mode: 'lp' | 'bp' | 'hp',
  freqFn: (u: number) => number,
  q: number,
  envFn: (u: number) => number,
  sr = 48000,
): void {
  const svf = new ChamberlinSVF(0, q, sr);
  const start = Math.floor(at * sr);
  const count = Math.floor(dur * sr);
  for (let i = 0; i < count && start + i < buf.length; i++) {
    const u = i / Math.max(1, count);
    if ((i & 15) === 0) svf.set(freqFn(u), q);
    svf.run(rng() * 2 - 1);
    if (start + i >= 0) buf[start + i] += svf[mode] * envFn(u);
  }
}

function normalizeStereo(
  channels: [Float32Array, Float32Array],
  peak = 0.85,
  sr = 48000,
  fadeSec = 0.008,
  periodic = false,
): [Float32Array, Float32Array] {
  let maxAbs = 0;
  for (const ch of channels) {
    if (periodic) {
      // Exact mean-subtraction keeps integer-cycle loops C-infinity seamless (zero loop-seam click).
      let mean = 0;
      for (let i = 0; i < ch.length; i++) mean += ch[i];
      mean /= Math.max(1, ch.length);
      for (let i = 0; i < ch.length; i++) ch[i] -= mean;
    } else {
      let xPrev = 0;
      let yPrev = 0;
      const pole = 1 - (TAU * 18) / sr;
      for (let i = 0; i < ch.length; i++) {
        const x = ch[i];
        yPrev = x - xPrev + pole * yPrev;
        xPrev = x;
        ch[i] = yPrev;
      }
      const fadeSamples = Math.min(ch.length, Math.floor(fadeSec * sr));
      for (let i = 0; i < fadeSamples; i++) {
        ch[ch.length - 1 - i] *= i / Math.max(1, fadeSamples);
      }
    }
    for (let i = 0; i < ch.length; i++) {
      const a = Math.abs(ch[i]);
      if (a > maxAbs) maxAbs = a;
    }
  }
  const scale = maxAbs > 1e-6 ? peak / maxAbs : 0;
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i++) ch[i] *= scale;
  }
  return channels;
}

function toAudioBuffer(ctx: AudioContext, channels: [Float32Array, Float32Array], sr: number): AudioBuffer {
  const buf = ctx.createBuffer(2, channels[0].length, sr);
  buf.getChannelData(0).set(channels[0]);
  buf.getChannelData(1).set(channels[1]);
  return buf;
}

function buildSilkHallIR(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate || 48000;
  const dur = 1.55;
  const len = Math.ceil(dur * sr);
  const L = new Float32Array(len);
  const R = new Float32Array(len);
  const rngL = xorshift32(618);
  const rngR = xorshift32(1127);
  const svfL = new ChamberlinSVF(2200, 0.72, sr);
  const svfR = new ChamberlinSVF(2050, 0.72, sr);
  const taps = [0.013, 0.023, 0.037, 0.053, 0.079, 0.107];
  for (let k = 0; k < taps.length; k++) {
    const idx = Math.floor(taps[k] * sr);
    const amp = 0.32 * Math.pow(0.75, k);
    if (idx < len) {
      L[idx] += amp * (k % 2 === 0 ? 1 : 0.72);
      R[idx] += amp * (k % 2 === 1 ? 1 : 0.72);
    }
  }
  for (let i = 0; i < len; i++) {
    const u = i / len;
    const env = Math.exp(-u * 5.2) * smoothstep(0, 0.012, u);
    L[i] += svfL.run(rngL() * 2 - 1) * env * 0.42;
    R[i] += svfR.run(rngR() * 2 - 1) * env * 0.42;
  }
  return toAudioBuffer(ctx, normalizeStereo([L, R], 0.52, sr, 0.06), sr);
}

function buildPentatonicPadLoop(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate || 48000;
  const dur = 4.0;
  const len = Math.floor(dur * sr);
  const L = new Float32Array(len);
  const R = new Float32Array(len);
  const rng = xorshift32(960);

  const notes = [
    { hz: 73.42, gain: 0.42 },
    { hz: 110.0, gain: 0.34 },
    { hz: 146.83, gain: 0.30 },
    { hz: 164.81, gain: 0.16 },
    { hz: 220.0, gain: 0.22 },
    { hz: 293.66, gain: 0.15 },
    { hz: 369.99, gain: 0.09 },
    { hz: 440.0, gain: 0.07 },
  ];

  for (const note of notes) {
    const baseCycles = Math.round(note.hz * dur);
    for (let k = -2; k <= 2; k++) {
      const cycles = Math.max(1, baseCycles + k);
      const weight = Math.exp(-(k * k) / 3.2) * note.gain * 0.28;
      const phL = rng() * TAU;
      const phR = phL + (rng() - 0.5) * 1.4;
      const w = (TAU * cycles) / len;
      const cosW = Math.cos(w);
      const sinW = Math.sin(w);
      let sL = Math.sin(phL) * weight;
      let cL = Math.cos(phL) * weight;
      let sR = Math.sin(phR) * weight;
      let cR = Math.cos(phR) * weight;
      for (let i = 0; i < len; i++) {
        L[i] += sL;
        R[i] += sR;
        const nSL = sL * cosW + cL * sinW;
        cL = cL * cosW - sL * sinW;
        sL = nSL;
        const nSR = sR * cosW + cR * sinW;
        cR = cR * cosW - sR * sinW;
        sR = nSR;
      }
    }
  }
  return toAudioBuffer(ctx, normalizeStereo([L, R], 0.55, sr, 0, true), sr);
}

function buildInkDropBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate || 48000;
  const len = Math.ceil(1.2 * sr);
  const L = new Float32Array(len);
  const R = new Float32Array(len);
  const rng = xorshift32(713);
  addSweep(
    L,
    0.01,
    0.26,
    (u) => lerp(490, 195, Math.pow(u, 0.55)),
    (u) => Math.sin(Math.min(1, u * 6) * Math.PI * 0.5) * Math.exp(-u * 6.5) * 0.55,
    sr,
  );
  addSweep(
    R,
    0.012,
    0.26,
    (u) => lerp(485, 198, Math.pow(u, 0.55)),
    (u) => Math.sin(Math.min(1, u * 6) * Math.PI * 0.5) * Math.exp(-u * 6.5) * 0.55,
    sr,
  );
  addModal(L, 293.66, 0.22, 0.95, { at: 0.015, sr });
  addModal(R, 294.4, 0.22, 0.95, { at: 0.018, ph: 0.4, sr });
  addFilteredNoise(
    L,
    rng,
    0.0,
    0.35,
    'bp',
    (u) => lerp(1400, 620, u),
    2.4,
    (u) => Math.sin(u * Math.PI) * Math.exp(-u * 3.5) * 0.18,
    sr,
  );
  addFilteredNoise(
    R,
    rng,
    0.0,
    0.35,
    'bp',
    (u) => lerp(1320, 580, u),
    2.4,
    (u) => Math.sin(u * Math.PI) * Math.exp(-u * 3.5) * 0.18,
    sr,
  );
  return toAudioBuffer(ctx, normalizeStereo([L, R], 0.78, sr), sr);
}

function buildGuqinPluckBuffer(ctx: AudioContext, freq: number): AudioBuffer {
  const sr = ctx.sampleRate || 48000;
  const dur = 2.6;
  const len = Math.ceil(dur * sr);
  const L = new Float32Array(len);
  const R = new Float32Array(len);
  const rng = xorshift32(Math.round(freq * 100));

  const partials: readonly [number, number, number][] = [
    [1.0, 0.58, 2.2],
    [2.003, 0.34, 1.55],
    [3.009, 0.18, 1.05],
    [4.018, 0.09, 0.65],
    [5.03, 0.045, 0.42],
    [6.04, 0.02, 0.25],
  ];
  for (const [ratio, amp, decay] of partials) {
    addModal(L, freq * ratio, amp, decay, { at: 0.004, atk: 0.004, ph: 0.1, sr });
    addModal(R, freq * ratio * 1.0008, amp * 0.96, decay * 0.98, { at: 0.005, atk: 0.004, ph: 0.55, sr });
  }
  addFilteredNoise(
    L,
    rng,
    0,
    0.055,
    'bp',
    (u) => lerp(freq * 3.6, freq * 1.8, u),
    2.8,
    (u) => Math.exp(-u * 8) * 0.22,
    sr,
  );
  addFilteredNoise(
    R,
    rng,
    0,
    0.055,
    'bp',
    (u) => lerp(freq * 3.4, freq * 1.7, u),
    2.8,
    (u) => Math.exp(-u * 8) * 0.22,
    sr,
  );
  return toAudioBuffer(ctx, normalizeStereo([L, R], 0.82, sr), sr);
}

function buildXiaoBreathBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate || 48000;
  const dur = 4.6;
  const len = Math.ceil(dur * sr);
  const L = new Float32Array(len);
  const R = new Float32Array(len);
  const rngL = xorshift32(1070);
  const rngR = xorshift32(1082);

  const freqAt = (u: number) => {
    const vib = Math.sin(u * 26) * 2.1 * smoothstep(0.18, 0.5, u);
    const pitch =
      u < 0.48
        ? 587.33
        : lerp(587.33, 659.25, smoothstep(0.48, 0.56, u)) - lerp(0, 71.92, smoothstep(0.76, 0.86, u));
    return pitch + vib;
  };
  const envAt = (u: number) => smoothstep(0, 0.18, u) * (1 - smoothstep(0.78, 1, u));

  addSweep(L, 0.05, dur - 0.1, freqAt, (u) => envAt(u) * 0.38, sr);
  addSweep(R, 0.055, dur - 0.1, (u) => freqAt(u) * 1.001, (u) => envAt(u) * 0.36, sr);
  addSweep(L, 0.05, dur - 0.1, (u) => freqAt(u) * 2.0, (u) => envAt(u) * 0.06, sr);
  addSweep(R, 0.055, dur - 0.1, (u) => freqAt(u) * 2.0, (u) => envAt(u) * 0.06, sr);
  addFilteredNoise(L, rngL, 0.05, dur - 0.1, 'bp', freqAt, 7.5, (u) => envAt(u) * 0.34, sr);
  addFilteredNoise(R, rngR, 0.05, dur - 0.1, 'bp', freqAt, 7.5, (u) => envAt(u) * 0.34, sr);
  return toAudioBuffer(ctx, normalizeStereo([L, R], 0.58, sr), sr);
}

function buildSwordSlashBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate || 48000;
  const dur = 1.7;
  const len = Math.ceil(dur * sr);
  const L = new Float32Array(len);
  const R = new Float32Array(len);
  const rngL = xorshift32(1162);
  const rngR = xorshift32(1207);

  addFilteredNoise(
    L,
    rngL,
    0.0,
    0.72,
    'bp',
    (u) => (u < 0.32 ? lerp(260, 2650, u / 0.32) : lerp(2650, 480, (u - 0.32) / 0.68)),
    2.6,
    (u) => Math.pow(Math.sin(clamp(u) * Math.PI), 0.7) * (1 - u * 0.45) * 0.72,
    sr,
  );
  addFilteredNoise(
    R,
    rngR,
    0.06,
    0.76,
    'bp',
    (u) => (u < 0.3 ? lerp(280, 2850, u / 0.3) : lerp(2850, 440, (u - 0.3) / 0.7)),
    2.6,
    (u) => Math.pow(Math.sin(clamp(u) * Math.PI), 0.7) * (0.45 + u * 0.55) * 0.72,
    sr,
  );
  addModal(L, 1174.66, 0.24, 1.35, { at: 0.14, atk: 0.008, sr });
  addModal(R, 1178.0, 0.26, 1.4, { at: 0.16, atk: 0.008, ph: 0.6, sr });
  addModal(L, 2352.0, 0.11, 0.85, { at: 0.15, atk: 0.006, sr });
  addModal(R, 3520.0, 0.06, 0.55, { at: 0.17, atk: 0.005, sr });
  return toAudioBuffer(ctx, normalizeStereo([L, R], 0.84, sr), sr);
}

function buildSealDrumBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate || 48000;
  const dur = 3.0;
  const len = Math.ceil(dur * sr);
  const L = new Float32Array(len);
  const R = new Float32Array(len);
  const rng = xorshift32(1022);

  const drumEnv = (u: number) => Math.sin(Math.min(1, u * 18) * Math.PI * 0.5) * Math.exp(-u * 4.2);
  addSweep(L, 0.0, 0.72, (u) => 38 + 86 * Math.exp(-u * 7.5), (u) => drumEnv(u) * 0.86, sr);
  addSweep(R, 0.0, 0.72, (u) => 38 + 86 * Math.exp(-u * 7.5), (u) => drumEnv(u) * 0.86, sr);
  addModal(L, 196, 0.32, 0.28, { at: 0, atk: 0.002, sr });
  addModal(R, 202, 0.32, 0.28, { at: 0, atk: 0.002, ph: 0.3, sr });
  addFilteredNoise(L, rng, 0, 0.11, 'lp', () => 950, 0.9, (u) => Math.exp(-u * 10) * 0.35, sr);
  addFilteredNoise(R, rng, 0, 0.11, 'lp', () => 950, 0.9, (u) => Math.exp(-u * 10) * 0.35, sr);

  // Warm D-Gong bronze Bianzhong resonance
  addModal(L, 293.66, 0.28, 2.6, { at: 0.015, atk: 0.006, sr });
  addModal(R, 294.2, 0.28, 2.6, { at: 0.017, atk: 0.006, ph: 0.5, sr });
  addModal(L, 440.0, 0.16, 2.2, { at: 0.02, atk: 0.008, sr });
  addModal(R, 587.33, 0.13, 1.9, { at: 0.022, atk: 0.008, ph: 0.8, sr });
  return toAudioBuffer(ctx, normalizeStereo([L, R], 0.9, sr), sr);
}

export class TangSongPrologueAudio {
  private ctx?: AudioContext;
  private master?: GainNode;
  private padGain?: GainNode;
  private padFilter?: BiquadFilterNode;
  private padSrc?: AudioBufferSourceNode;
  private dry?: GainNode;
  private wet?: GainNode;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly firedCues = new Set<string>();
  private readonly prebuildTimers: ReturnType<typeof setTimeout>[] = [];
  private disposed = false;
  private baseGain = 0;

  /** Create and start inside a real user gesture so browser autoplay policy is satisfied immediately. */
  start(gain: number): void {
    this.baseGain = clamp(gain, 0, 1);
    if (this.disposed || this.baseGain <= 0.001 || typeof window === 'undefined') return;
    const AC =
      window.AudioContext ??
      (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    try {
      const ctx = new AC();
      this.ctx = ctx;
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {});

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 16;
      comp.ratio.value = 3;
      comp.attack.value = 0.006;
      comp.release.value = 0.18;

      const master = ctx.createGain();
      const now = ctx.currentTime;
      master.gain.setValueAtTime(0, now);
      master.gain.linearRampToValueAtTime(this.baseGain * 0.72, now + 0.9);
      master.connect(comp);
      comp.connect(ctx.destination);
      this.master = master;

      const dry = ctx.createGain();
      dry.gain.value = 0.78;
      dry.connect(master);
      this.dry = dry;

      const wet = ctx.createGain();
      let conv: ConvolverNode | null = null;
      if (typeof ctx.createConvolver === 'function') {
        wet.gain.setValueAtTime(0, now);
        conv = ctx.createConvolver();
        wet.connect(conv);
        conv.connect(master);
      } else {
        wet.gain.value = 0.36;
        wet.connect(master);
      }
      this.wet = wet;

      const padFilter = ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.setValueAtTime(420, now);
      padFilter.Q.value = 0.75;

      const padGain = ctx.createGain();
      padGain.gain.setValueAtTime(0.0, now);

      padFilter.connect(padGain);
      padGain.connect(dry);
      padGain.connect(wet);

      this.padFilter = padFilter;
      this.padGain = padGain;

      // Time-slice all heavy DSP buffer builds off the synchronous click tick so the
      // opening click & first WebGL frame paint with near-zero main-thread stall while
      // AudioContext creation/resume stays synchronously inside the user gesture.
      const scheduleBuild = (delayMs: number, task: () => void) => {
        const timer = setTimeout(() => {
          if (this.disposed || this.ctx !== ctx) return;
          try {
            task();
          } catch {
            /* Optional prebuild error on teardown. */
          }
        }, delayMs);
        this.prebuildTimers.push(timer);
      };

      scheduleBuild(16, () => {
        const padBuf = buildPentatonicPadLoop(ctx);
        if (this.disposed || this.ctx !== ctx) return;
        const padSrc = ctx.createBufferSource();
        padSrc.buffer = padBuf;
        padSrc.loop = true;
        padSrc.connect(padFilter);
        const t = ctx.currentTime;
        padGain.gain.cancelScheduledValues(t);
        padGain.gain.setValueAtTime(0.0, t);
        padGain.gain.setTargetAtTime(0.18, t, 0.45);
        padSrc.start(t);
        this.padSrc = padSrc;
      });

      if (conv) {
        const convolver = conv;
        scheduleBuild(90, () => {
          const ir = buildSilkHallIR(ctx);
          if (this.disposed || this.ctx !== ctx) return;
          convolver.buffer = ir;
          const t = ctx.currentTime;
          wet.gain.setValueAtTime(0, t);
          wet.gain.linearRampToValueAtTime(0.36, t + 0.25);
        });
      }

      const prebuildQueue: readonly [number, string, () => AudioBuffer][] = [
        [180, 'ink', () => buildInkDropBuffer(ctx)],
        [290, `guqin-${D_PENTATONIC_HZ[5]}`, () => buildGuqinPluckBuffer(ctx, D_PENTATONIC_HZ[5])],
        [520, `guqin-${D_PENTATONIC_HZ[3]}`, () => buildGuqinPluckBuffer(ctx, D_PENTATONIC_HZ[3])],
        [820, 'xiao', () => buildXiaoBreathBuffer(ctx)],
        [1180, `guqin-${D_PENTATONIC_HZ[7]}`, () => buildGuqinPluckBuffer(ctx, D_PENTATONIC_HZ[7])],
        [1520, 'sword', () => buildSwordSlashBuffer(ctx)],
        [1860, `guqin-${D_PENTATONIC_HZ[6]}`, () => buildGuqinPluckBuffer(ctx, D_PENTATONIC_HZ[6])],
        [2200, `guqin-${D_PENTATONIC_HZ[8]}`, () => buildGuqinPluckBuffer(ctx, D_PENTATONIC_HZ[8])],
        [2550, `guqin-${D_PENTATONIC_HZ[10]}`, () => buildGuqinPluckBuffer(ctx, D_PENTATONIC_HZ[10])],
        [2950, 'seal', () => buildSealDrumBuffer(ctx)],
      ];
      for (const [delayMs, key, build] of prebuildQueue) {
        scheduleBuild(delayMs, () => {
          if (this.buffers.has(key)) return;
          this.buffers.set(key, build());
        });
      }
    } catch {
      this.disposeImmediate();
    }
  }

  resumeIfNeeded(): void {
    if (this.ctx && !this.disposed && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  setSuspended(hidden: boolean): void {
    if (!this.ctx || this.disposed) return;
    try {
      if (hidden && this.ctx.state === 'running') void this.ctx.suspend().catch(() => {});
      else if (!hidden && this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
    } catch {
      /* Optional lifecycle suspend. */
    }
  }

  /** Synchronize continuous pad tone & story cues to canonical prologue time `tSec` (0..30s). */
  update(tSec: number, holdWeight: number): void {
    const ctx = this.ctx;
    if (!ctx || this.disposed || this.baseGain <= 0.001) return;

    const audioRunning = ctx.state === 'running';
    if (audioRunning) {
      const now = ctx.currentTime;
      let targetFreq = 420;
      let targetPad = 0.24;
      if (tSec < 6.2) {
        targetFreq = lerp(380, 620, smoothstep(0.5, 5.9, tSec));
        targetPad = lerp(0.18, 0.28, smoothstep(0, 5.9, tSec));
      } else if (tSec < 13.8) {
        targetFreq = lerp(620, 1140, smoothstep(6.2, 12.8, tSec));
        targetPad = 0.34;
      } else if (tSec < 21.8) {
        targetFreq = lerp(1180, 1520, smoothstep(13.8, 19.5, tSec));
        targetPad = 0.38;
      } else if (tSec < 24.4) {
        // Act IV Breath Silence: duck pad into deep muffled hush
        targetFreq = 240;
        targetPad = 0.08;
      } else {
        // Act V Golden Dawn Unroll: radiant harmonic bloom
        targetFreq = lerp(700, 1820, smoothstep(24.4, 26.8, tSec));
        targetPad = lerp(0.38, 0.16, smoothstep(27.6, 30.0, tSec));
      }

      targetFreq *= lerp(1, 0.72, clamp(holdWeight));

      try {
        this.padFilter?.frequency.setTargetAtTime(targetFreq, now, 0.14);
        if (this.padSrc) {
          this.padGain?.gain.setTargetAtTime(targetPad, now, 0.16);
        }
      } catch {
        /* Ignore automation errors on teardown. */
      }
    }

    // Story-synchronized procedural acoustic cues across the 30.0s timeline.
    // Cues past their arrival window while AudioContext was suspended are silently retired
    // so unlocking mid-movie never blasts a cacophonous pileup of stale sounds.
    this.fireCue('ink', 0.72, tSec, audioRunning, () => this.playOneShot('ink', () => buildInkDropBuffer(ctx), 0.56, 0.45));
    this.fireCue('q1', 3.0, tSec, audioRunning, () => this.playGuqinNote(5, -0.22, 0.34));
    this.fireCue('mtn', 6.35, tSec, audioRunning, () => {
      this.playGuqinNote(3, 0.15, 0.38);
      this.playOneShot('xiao', () => buildXiaoBreathBuffer(ctx), 0.32, 0.58);
    });
    this.fireCue('q2', 10.45, tSec, audioRunning, () => this.playGuqinNote(7, 0.25, 0.36));
    this.fireCue('sword', 13.82, tSec, audioRunning, () => this.playOneShot('sword', () => buildSwordSlashBuffer(ctx), 0.62, 0.42));
    this.fireCue('h1', 14.6, tSec, audioRunning, () => this.playGuqinNote(3, -0.5, 0.28));
    this.fireCue('h2', 15.65, tSec, audioRunning, () => this.playGuqinNote(5, -0.3, 0.28));
    this.fireCue('h3', 16.7, tSec, audioRunning, () => this.playGuqinNote(6, -0.1, 0.28));
    this.fireCue('h4', 17.75, tSec, audioRunning, () => this.playGuqinNote(7, 0.1, 0.28));
    this.fireCue('h5', 18.8, tSec, audioRunning, () => this.playGuqinNote(8, 0.3, 0.30));
    this.fireCue('h6', 19.85, tSec, audioRunning, () => this.playGuqinNote(10, 0.45, 0.34));
    this.fireCue('hush', 21.85, tSec, audioRunning, () => this.playGuqinNote(5, 0, 0.22));
    this.fireCue('dawn', 24.45, tSec, audioRunning, () => this.playGuqinNote(10, 0, 0.38));
    this.fireCue('seal', 25.15, tSec, audioRunning, () => this.playOneShot('seal', () => buildSealDrumBuffer(ctx), 0.76, 0.48));
  }

  playInteractivePluck(uX: number): void {
    this.resumeIfNeeded();
    if (!this.ctx || this.disposed || this.ctx.state !== 'running' || this.baseGain <= 0.001) return;
    const idx = Math.min(D_PENTATONIC_HZ.length - 1, Math.max(0, Math.floor(clamp(uX) * D_PENTATONIC_HZ.length)));
    const pan = clamp(uX * 2 - 1, -0.8, 0.8);
    this.playGuqinNote(idx, pan, 0.36);
  }

  private fireCue(id: string, cueTimeSec: number, tSec: number, audioRunning: boolean, fn: () => void): void {
    if (tSec < cueTimeSec || this.firedCues.has(id)) return;
    if (!audioRunning) {
      if (tSec - cueTimeSec > 0.35) this.firedCues.add(id);
      return;
    }
    this.firedCues.add(id);
    if (tSec - cueTimeSec <= 0.55) {
      fn();
    }
  }

  private playGuqinNote(scaleIdx: number, pan: number, gain: number): void {
    const ctx = this.ctx;
    if (!ctx || this.disposed) return;
    const hz = D_PENTATONIC_HZ[Math.min(D_PENTATONIC_HZ.length - 1, Math.max(0, scaleIdx))];
    const key = `guqin-${hz}`;
    this.playOneShot(key, () => buildGuqinPluckBuffer(ctx, hz), gain, 0.52, pan);
  }

  private playOneShot(
    key: string,
    factory: () => AudioBuffer,
    gain: number,
    wetSend: number,
    pan = 0,
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.dry || this.disposed || ctx.state !== 'running') return;
    try {
      let buffer = this.buffers.get(key);
      if (!buffer) {
        buffer = factory();
        this.buffers.set(key, buffer);
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const g = ctx.createGain();
      g.gain.value = gain;

      let out: AudioNode = g;
      if (Math.abs(pan) > 0.02 && typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.value = clamp(pan, -1, 1);
        g.connect(panner);
        out = panner;
      }

      src.connect(g);
      out.connect(this.dry);
      if (this.wet && wetSend > 0.01) {
        const wg = ctx.createGain();
        wg.gain.value = wetSend;
        out.connect(wg);
        wg.connect(this.wet);
      }
      src.start();
    } catch {
      /* Optional foley cue must never throw. */
    }
  }

  handoff(fadeSec = 0.85): void {
    if (this.disposed) return;
    this.disposed = true;
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) {
      this.disposeImmediate();
      return;
    }
    try {
      const now = ctx.currentTime;
      const dur = Math.max(0.05, fadeSec);
      const param = master.gain;
      if (typeof param.cancelAndHoldAtTime === 'function') param.cancelAndHoldAtTime(now);
      else {
        param.cancelScheduledValues(now);
        param.setValueAtTime(param.value, now);
      }
      param.linearRampToValueAtTime(0, now + dur);
      setTimeout(() => this.disposeImmediate(), Math.round(dur * 1000) + 60);
    } catch {
      this.disposeImmediate();
    }
  }

  disposeImmediate(): void {
    this.disposed = true;
    while (this.prebuildTimers.length) {
      clearTimeout(this.prebuildTimers.pop());
    }
    try {
      this.padSrc?.stop();
    } catch {
      /* Already stopped. */
    }
    this.padSrc = undefined;
    const ctx = this.ctx;
    this.ctx = undefined;
    this.master = undefined;
    this.dry = undefined;
    this.wet = undefined;
    this.padGain = undefined;
    this.padFilter = undefined;
    this.buffers.clear();
    if (ctx && ctx.state !== 'closed') {
      void ctx.close().catch(() => {});
    }
  }
}
