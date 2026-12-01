/**
 * tangsongAudio.ts — 《唐宋荣耀》v5.1 实录随机轮播配乐 + 程序化唐宋 SFX 音频引擎
 *
 * 1. 背景配乐（BGM）：精选 4 首完整实录乐曲（public/assets/audio/bgm/*.ogg|mp3），
 *    经 MediaElementAudioSourceNode 接入引擎混音总线（musicIn），兼容静音/音量、
 *    阵亡低通、公告闪避与切后台自动暂停，采用防连续重复的 Fisher-Yates 洗牌队列随机轮播。
 * 2. 局内音效（SFX）：保留纯程序化 WebAudio 五声古琴、古筝、琵琶、洞箫、竹笛、二胡、
 *    编钟、堂鼓与建鼓物理/节点合成声效，全量覆写引擎内建 r1 音效表。
 */
import { installTangSongSpace } from './tangsongSpace';
import { tangsongHeroVoice } from './tangsongVoice';

export interface SynthOscOpts {
  w?: string;
  f: number;
  f1?: number;
  ft?: number;
  det?: number;
  t?: number;
  a?: number;
  h?: number;
  d: number;
  g?: number;
  lin?: boolean;
  vib?: number;
  vr?: number;
  vd?: number;
  to?: AudioNode;
}

export interface SynthFmOpts extends SynthOscOpts {
  ratio: number;
  idx: number;
  idx1?: number;
  idt?: number;
}

export interface SynthNoiseOpts {
  k?: 'white' | 'pink' | 'brown';
  flt?: BiquadFilterType;
  fc?: number;
  fc1?: number;
  fct?: number;
  q?: number;
  rate?: number;
  t?: number;
  a?: number;
  h?: number;
  d: number;
  g?: number;
  lin?: boolean;
  to?: AudioNode;
}

export interface SynthPatchLike {
  ctx: AudioContext;
  out: AudioNode;
  t0: number;
  end: number;
  pm: number;
  dur: number;
  osc(o: SynthOscOpts): OscillatorNode;
  fm(o: SynthFmOpts): OscillatorNode;
  noise(o: SynthNoiseOpts): AudioBufferSourceNode;
  ring(f: number, ratios: number[], o: Partial<SynthOscOpts> & { d: number }): void;
  scatter(n: number, t0: number, span: number, fn: (t: number, i: number) => void): void;
  filt(type: BiquadFilterType, freq: number, q?: number, to?: AudioNode): BiquadFilterNode;
  gain(v: number, to?: AudioNode): GainNode;
  drive(amt: number, to?: AudioNode): WaveShaperNode;
  pan(v: number, to?: AudioNode): AudioNode;
  ramp(param: AudioParam, pts: [number, number][], exp?: boolean): void;
  lfo(param: AudioParam, f: number, amp: number, t: number, d: number, f1?: number): void;
  echo(delay: number, fb: number, wet: number, tail: number, to?: AudioNode): GainNode;
  sub(gainVal: number, cb: (subPatch: SynthPatchLike) => void): void;
  rr(a: number, b: number): number;
  rnd(): number;
}

export interface SfxEntryLike {
  fn: (patch: SynthPatchLike, v?: number) => void;
  label?: string;
  cat?: string;
  bus?: string;
  loud?: number;
  rev?: number;
  gap?: number;
  poly?: number;
  prio?: number;
  jitter?: number;
  len?: number;
  range?: number;
  group?: string;
}

export interface AudioMixerLike {
  ctx: AudioContext;
  musicIn: GainNode;
  musicRev: GainNode;
  sfxBus: GainNode;
  uiBus: GainNode;
  sfxRev: GainNode;
  now: () => number;
  kit: {
    canPan?: boolean;
    rnd: () => number;
  };
  note: (dest: AudioNode, time: number) => SynthPatchLike;
  play: (key: string, opts?: Record<string, unknown>) => unknown;
  noteCount?: number;
  voiceCount?: number;
  graph?: AudioNode[];
  duck?: (level: number, hold: number) => void;
  __tsSfxAttached?: boolean;
  __tsAudioDebug?: () => Record<string, unknown>;
}

export interface MusicController {
  readonly track: string;
  readonly channels: string[];
  readonly scheduledNotes: number;
  readonly currentSong: string | null;
  readonly playlist: readonly string[];
  readonly playing: boolean;
  setTrack(track: string): void;
  setMood(intensity: number, tension: number): void;
  setBattleBgmEnabled?(enabled: boolean): void;
  setPrologueIsolated?(isolated: boolean): void;
  tick(lookahead?: number): void;
  nextSong(): string | null;
  fork(mixer: AudioMixerLike): MusicController;
  dispose(): void;
}

export const BGM_TRACK_IDS = ['tianhu-begin', 'moon-shop', 'go-cake', 'vsboss'] as const;
export type BgmTrackId = (typeof BGM_TRACK_IDS)[number];

const MENU_BGM_GAIN = 0.40;
const BATTLE_BGM_GAIN = 0.165;
const BATTLE_BGM_DUCKED = 0.075;
const BGM_GAP_MS = 5000;

const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const safeHz = (f: number) => Math.max(24, Math.min(18000, f));

// ─────────────────────────────────────────────────────────────────────────────
// 1. 纯程序化唐宋民族乐器合奏库 (基于引擎 L1 节点微合成器)
// ─────────────────────────────────────────────────────────────────────────────

/** 山水空灵铺底（纯五度 / 九度开放声部，干净正弦与微弱泛音，给主旋律留足呼吸空间） */
function playInkPad(
  p: SynthPatchLike,
  freqs: number[],
  t: number,
  dur: number,
  vel: number,
  bright = 1.0,
): void {
  const f = p.filt('lowpass', 380 * bright, 0.55);
  p.ramp(f.frequency, [
    [t, 380 * bright],
    [t + dur * 0.45, 1150 * bright],
    [t + dur + 0.9, 460 * bright],
  ]);
  const l = p.pan(-0.45, f);
  const r = p.pan(0.45, f);
  const a = Math.min(0.8, dur * 0.34);
  const h = Math.max(0, dur - a);
  for (let i = 0; i < freqs.length; i++) {
    const hz = safeHz(freqs[i]);
    const g = (0.048 * vel) / (1 + i * 0.16);
    const ti = t + i * 0.01;
    const dest = i % 2 === 0 ? l : r;
    p.osc({ w: 'sine', f: hz, det: i % 2 === 0 ? -3 : 3, t: ti, a, h, d: 1.05, g, to: dest });
    if (i >= freqs.length - 2) {
      p.osc({ w: 'triangle', f: safeHz(hz * 2), t: ti + 0.04, a: a * 1.15, h: Math.max(0, h * 0.7), d: 0.7, g: 0.012 * vel, to: dest });
    }
  }
  p.osc({ w: 'sine', f: safeHz(freqs[0] * 0.5), t, a, h, d: 0.95, g: 0.032 * vel, to: f });
}

/** 洞箫：温润竹腔 + 柔气声 + 婉转吟揉 */
function playXiao(
  p: SynthPatchLike,
  f: number,
  t: number,
  dur: number,
  vel: number,
  slideFrom?: number,
): void {
  const hz = safeHz(f);
  const fStart = slideFrom ? safeHz(slideFrom) : hz * 0.993;
  const lpf = p.filt('lowpass', Math.min(4000, hz * 3.2), 0.65);
  const h = Math.max(0, dur - 0.09);
  p.osc({
    w: 'sine',
    f: fStart,
    f1: hz,
    ft: Math.min(0.1, dur * 0.3),
    t,
    a: 0.068,
    h,
    d: 0.26,
    g: 0.21 * vel,
    vib: 6.5,
    vr: 4.6,
    vd: 0.22,
    to: lpf,
  });
  p.osc({ w: 'triangle', f: safeHz(hz * 2), t: t + 0.02, a: 0.09, h: Math.max(0, h - 0.05), d: 0.16, g: 0.02 * vel, to: lpf });
  p.noise({ k: 'pink', flt: 'bandpass', fc: Math.min(2800, hz * 1.9), q: 1.0, t, a: 0.035, h: Math.max(0, h * 0.32), d: 0.13, g: 0.02 * vel });
}

/** 二胡：双琴筒共振峰 + 柔润起弓 + 深情揉弦 */
function playErhu(
  p: SynthPatchLike,
  f: number,
  t: number,
  dur: number,
  vel: number,
  slideFrom?: number,
): void {
  const hz = safeHz(f);
  const fStart = slideFrom ? safeHz(slideFrom) : hz * 0.992;
  const out = p.gain(0.95);
  const f1 = p.filt('bandpass', 780, 1.9, out);
  const f2 = p.filt('bandpass', 2150, 2.2, p.gain(0.42, out));
  const h = Math.max(0, dur - 0.08);
  const ft = Math.min(0.14, dur * 0.36);
  p.osc({ w: 'softsaw', f: fStart, f1: hz, ft, det: -3, t, a: 0.068, h, d: 0.24, g: 0.18 * vel, vib: 12, vr: 5.2, vd: 0.18, to: f1 });
  p.osc({ w: 'reed', f: fStart, f1: hz, ft, det: 4, t, a: 0.072, h, d: 0.22, g: 0.12 * vel, vib: 12, vr: 5.2, vd: 0.18, to: f2 });
  p.noise({ k: 'pink', flt: 'bandpass', fc: 1850, q: 1.5, t, a: 0.024, d: 0.065, g: 0.024 * vel });
}

/** 盛唐礼乐号角（温暖厚实铜管/唢呐合奏质感，控制高频不刺耳） */
function playTangHorn(
  p: SynthPatchLike,
  f: number,
  t: number,
  dur: number,
  vel: number,
): void {
  const hz = safeHz(f);
  const lpf = p.filt('lowpass', 580, 0.85);
  p.ramp(lpf.frequency, [
    [t, 580],
    [t + 0.08, 1850 + 1350 * vel],
    [t + dur * 0.65, 1300 + 850 * vel],
    [t + dur + 0.18, 620],
  ]);
  const h = Math.max(0, dur - 0.09);
  p.osc({ w: 'brass', f: hz, det: -3, t, a: 0.05, h, d: 0.22, g: 0.17 * vel, vib: 6, vr: 4.8, vd: 0.24, to: lpf });
  p.osc({ w: 'reed', f: hz, det: 4, t, a: 0.06, h, d: 0.2, g: 0.095 * vel, to: lpf });
}

/** 印身（木）：硬木印章磕在案上的一声短促闷响 */
function playSealWood(p: SynthPatchLike, t: number, vel: number, pitch = 1): void {
  p.osc({ w: 'triangle', f: 520 * pitch, f1: 430 * pitch, ft: 0.04, t, a: 0.001, d: 0.07, g: 0.34 * vel });
  p.osc({ f: 860 * pitch, t, a: 0.001, d: 0.03, g: 0.13 * vel });
  p.noise({ k: 'pink', flt: 'bandpass', fc: 1800 * pitch, q: 1.2, t, a: 0.001, d: 0.014, g: 0.2 * vel });
}

/** 案面（革）：印落下去时案面与垫皮的一记低频 */
function playSealThump(p: SynthPatchLike, t: number, vel: number, pitch = 1): void {
  p.osc({ f: safeHz(96 * pitch), f1: safeHz(48 * pitch), ft: 0.09, t, a: 0.003, d: 0.34, g: 0.5 * vel });
  p.noise({ k: 'brown', flt: 'lowpass', fc: 420, fc1: 160, t, a: 0.002, d: 0.06, g: 0.14 * vel });
}

/** 唐代大建鼓（激战重鼓与大招低频冲击） */
function playWarDrum(p: SynthPatchLike, t: number, vel: number, pitchScale = 1.0): void {
  const base = 98 * pitchScale;
  p.osc({ f: safeHz(base), f1: safeHz(52 * pitchScale), ft: 0.11, t, a: 0.004, d: 0.42, g: 0.48 * vel });
  p.osc({ w: 'triangle', f: safeHz(base * 1.55), f1: safeHz(base), ft: 0.09, t, a: 0.003, d: 0.16, g: 0.18 * vel });
  p.noise({ k: 'brown', flt: 'lowpass', fc: 820, fc1: 240, t, a: 0.002, d: 0.06, g: 0.16 * vel });
}

/** 宋代堂鼓（对线巡阵与号令轻鼓，清脆不浑浊） */
function playTanggu(p: SynthPatchLike, t: number, vel: number, pitchScale = 1.0): void {
  const base = 156 * pitchScale;
  p.osc({ f: safeHz(base), f1: safeHz(106 * pitchScale), ft: 0.07, t, a: 0.002, d: 0.22, g: 0.36 * vel });
  p.osc({ w: 'triangle', f: safeHz(base * 1.5), f1: safeHz(base * 1.2), ft: 0.05, t, a: 0.002, d: 0.1, g: 0.14 * vel });
  p.noise({ k: 'pink', flt: 'bandpass', fc: 1100, q: 0.9, t, a: 0.001, d: 0.025, g: 0.12 * vel });
}

function playWoodblock(p: SynthPatchLike, t: number, vel: number, hi = true): void {
  const f = hi ? 720 : 520;
  p.osc({ w: 'triangle', f, f1: f * 0.88, ft: 0.03, t, a: 0.001, d: 0.048, g: 0.24 * vel });
  p.osc({ f: f * 1.48, t, a: 0.001, d: 0.022, g: 0.1 * vel });
}

function playGongCrash(p: SynthPatchLike, t: number, vel: number, dur = 2.4): void {
  p.ring(88, [1, 1.38, 1.91, 2.57, 3.31], { t, a: 0.015, d: dur, g: 0.17 * vel });
  p.noise({ k: 'pink', flt: 'bandpass', fc: 1100, fc1: 320, q: 0.7, t, a: 0.02, d: dur * 0.85, g: 0.26 * vel });
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. 实录背景配乐随机轮播控制器（4 首唐宋风实录乐曲，接入引擎 musicIn 总线）
// ─────────────────────────────────────────────────────────────────────────────

function shuffleTrackIds(excludeFirst?: BgmTrackId | null): BgmTrackId[] {
  const pool: BgmTrackId[] = [...BGM_TRACK_IDS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  if (excludeFirst && pool.length > 1 && pool[0] === excludeFirst) {
    const swapIdx = 1 + Math.floor(Math.random() * (pool.length - 1));
    [pool[0], pool[swapIdx]] = [pool[swapIdx], pool[0]];
  }
  return pool;
}

let globalPrologueIsolated = false;
const activeMusicControllers = new Set<MusicController>();

export function setGlobalPrologueIsolated(isolated: boolean): void {
  globalPrologueIsolated = Boolean(isolated);
  for (const ctrl of activeMusicControllers) {
    ctrl.setPrologueIsolated?.(globalPrologueIsolated);
  }
}

export function createTangSongMusic(mixer: AudioMixerLike): MusicController {
  let curTrack = 'none';
  let disposed = false;
  let currentSongId: BgmTrackId | null = null;
  let queue: BgmTrackId[] = shuffleTrackIds(null);
  let playedCount = 0;
  let needsRetry = false;
  let preferMp3 = false;
  let mp3RetriedForSong = false;
  let battleBgmEnabled = true;
  let prologueIsolated = globalPrologueIsolated;
  let curIntensity = 0;
  let fadingOutEnd = false;
  let freshEntryFade = true;
  let gapTimer: ReturnType<typeof setTimeout> | null = null;
  let stopTimer: ReturnType<typeof setTimeout> | null = null;

  const canMediaStream =
    typeof window !== 'undefined' &&
    typeof Audio !== 'undefined' &&
    typeof mixer.ctx?.createMediaElementSource === 'function';

  let audioEl: HTMLAudioElement | null = null;
  let mediaSource: MediaElementAudioSourceNode | null = null;
  let carveEq: BiquadFilterNode | null = null;
  let battleLp: BiquadFilterNode | null = null;
  let bgmGain: GainNode | null = null;

  const clearTimers = () => {
    if (gapTimer !== null) {
      clearTimeout(gapTimer);
      gapTimer = null;
    }
    if (stopTimer !== null) {
      clearTimeout(stopTimer);
      stopTimer = null;
    }
  };

  const resolveUrl = (songId: BgmTrackId): string => {
    const useOgg = !preferMp3 && !!audioEl?.canPlayType?.('audio/ogg; codecs="vorbis"');
    return `/assets/audio/bgm/${songId}.${useOgg ? 'ogg' : 'mp3'}`;
  };

  const computeTargetGain = (): number => {
    if (curTrack === 'none' || prologueIsolated) return 0;
    if (curTrack === 'battle') {
      if (!battleBgmEnabled) return 0;
      const combatT = Math.max(0, Math.min(1, (curIntensity - 0.15) / 0.7));
      return BATTLE_BGM_GAIN + (BATTLE_BGM_DUCKED - BATTLE_BGM_GAIN) * combatT;
    }
    return MENU_BGM_GAIN;
  };

  const applyMixProfile = (tau = 0.25) => {
    if (!mixer.ctx) return;
    const now = mixer.now();
    if (bgmGain) {
      bgmGain.gain.cancelScheduledValues(now);
      bgmGain.gain.setTargetAtTime(computeTargetGain(), now, tau);
    }
    const inBattle = curTrack === 'battle';
    if (carveEq) {
      const combatT = Math.max(0, Math.min(1, (curIntensity - 0.15) / 0.7));
      const eqDb = inBattle ? -4.5 - 1.2 * combatT : 0;
      carveEq.gain.setTargetAtTime(eqDb, now, tau);
    }
    if (battleLp) {
      battleLp.frequency.setTargetAtTime(inBattle ? 3600 : 18000, now, tau);
    }
  };

  const rampGain = (target: number, tau: number) => {
    if (!bgmGain || !mixer.ctx) return;
    const now = mixer.now();
    bgmGain.gain.cancelScheduledValues(now);
    bgmGain.gain.setTargetAtTime(target, now, tau);
  };

  const attemptPlay = (songId: BgmTrackId) => {
    if (!audioEl || disposed || curTrack === 'none' || prologueIsolated) return;
    const entryTau = freshEntryFade ? 0.75 : 0.25;
    freshEntryFade = false;
    try {
      const result = audioEl.play();
      if (result && typeof result.then === 'function') {
        void result
          .then(() => {
            if (disposed || prologueIsolated || curTrack === 'none') {
              try {
                audioEl?.pause();
              } catch {
                /* ignore */
              }
              return;
            }
            if (currentSongId === songId) {
              needsRetry = false;
              applyMixProfile(entryTau);
            }
          })
          .catch(() => {
            if (!disposed && !prologueIsolated && curTrack !== 'none') {
              needsRetry = true;
            }
          });
      } else {
        needsRetry = false;
        applyMixProfile(entryTau);
      }
    } catch {
      needsRetry = true;
    }
  };

  const playSong = (songId: BgmTrackId) => {
    if (disposed || !audioEl) return;
    clearTimers();
    fadingOutEnd = false;
    currentSongId = songId;
    mp3RetriedForSong = false;
    playedCount++;
    audioEl.src = resolveUrl(songId);
    audioEl.currentTime = 0;
    if (bgmGain && mixer.ctx && freshEntryFade) {
      const now = mixer.now();
      bgmGain.gain.cancelScheduledValues(now);
      bgmGain.gain.setValueAtTime(0.0001, now);
    } else {
      applyMixProfile(0.28);
    }
    attemptPlay(songId);
  };

  const takeNextSongId = (): BgmTrackId => {
    if (queue.length === 0) {
      queue = shuffleTrackIds(currentSongId);
    }
    const next = queue.shift() ?? BGM_TRACK_IDS[0];
    return next;
  };

  const startNextShuffled = (): BgmTrackId | null => {
    if (disposed) return null;
    const nextId = takeNextSongId();
    if (!audioEl) {
      currentSongId = nextId;
      playedCount++;
      return nextId;
    }
    playSong(nextId);
    return nextId;
  };

  const onEnded = () => {
    if (disposed || curTrack === 'none' || prologueIsolated) return;
    clearTimers();
    fadingOutEnd = false;
    freshEntryFade = true;
    rampGain(0, 0.06);
    gapTimer = setTimeout(() => {
      gapTimer = null;
      if (!disposed && curTrack !== 'none' && !prologueIsolated) {
        startNextShuffled();
      }
    }, BGM_GAP_MS);
  };

  const onError = () => {
    if (disposed || !currentSongId || !audioEl) return;
    if (!preferMp3 && !mp3RetriedForSong) {
      preferMp3 = true;
      mp3RetriedForSong = true;
      audioEl.src = `/assets/audio/bgm/${currentSongId}.mp3`;
      if (curTrack !== 'none' && !prologueIsolated) {
        attemptPlay(currentSongId);
      }
      return;
    }
    // Skip broken track cleanly instead of stalling playlist
    if (curTrack !== 'none' && !prologueIsolated) {
      clearTimers();
      gapTimer = setTimeout(() => {
        gapTimer = null;
        if (!disposed && curTrack !== 'none' && !prologueIsolated) startNextShuffled();
      }, 400);
    }
  };

  const onVisibility = () => {
    if (!audioEl || disposed) return;
    if (document.hidden) {
      if (!audioEl.paused) {
        audioEl.pause();
      }
      return;
    }
    if (!prologueIsolated && curTrack !== 'none' && currentSongId && audioEl.paused && !audioEl.ended) {
      attemptPlay(currentSongId);
    }
  };

  if (canMediaStream) {
    try {
      audioEl = new Audio();
      audioEl.crossOrigin = 'anonymous';
      audioEl.preload = 'auto';
      audioEl.loop = false;
      bgmGain = mixer.ctx.createGain();
      bgmGain.gain.value = 0;
      bgmGain.connect(mixer.musicIn);
      // 商业 MOBA 频段避让（1.8kHz 让出英雄/技能瞬态中频）+ 局内温柔低通
      carveEq = mixer.ctx.createBiquadFilter();
      carveEq.type = 'peaking';
      carveEq.frequency.value = 1800;
      carveEq.Q.value = 0.85;
      carveEq.gain.value = 0;
      battleLp = mixer.ctx.createBiquadFilter();
      battleLp.type = 'lowpass';
      battleLp.frequency.value = 18000;
      battleLp.Q.value = 0.55;
      carveEq.connect(battleLp);
      battleLp.connect(bgmGain);
      mediaSource = mixer.ctx.createMediaElementSource(audioEl);
      mediaSource.connect(carveEq);
      audioEl.addEventListener('ended', onEnded);
      audioEl.addEventListener('error', onError);
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', onVisibility);
      }
    } catch {
      audioEl = null;
      mediaSource = null;
      carveEq = null;
      battleLp = null;
      bgmGain = null;
    }
  }

  const controller: MusicController = {
    get track() {
      return curTrack;
    },
    get channels() {
      return currentSongId ? [`bgm:${currentSongId}`] : [];
    },
    get scheduledNotes() {
      return playedCount;
    },
    get currentSong() {
      return currentSongId;
    },
    get playlist() {
      return [...queue];
    },
    get playing() {
      return !!audioEl && !audioEl.paused && !audioEl.ended && curTrack !== 'none';
    },
    setTrack(track: string) {
      if (disposed || track === curTrack) return;
      curTrack = track;
      clearTimers();

      if (track === 'none') {
        needsRetry = false;
        rampGain(0, 0.12);
        if (audioEl && !audioEl.paused) {
          const el = audioEl;
          stopTimer = setTimeout(() => {
            stopTimer = null;
            if (!disposed && curTrack === 'none') {
              el.pause();
            }
          }, 260);
        }
        return;
      }

      if (prologueIsolated) {
        rampGain(0, 0.08);
        return;
      }

      if (!audioEl) {
        if (!currentSongId) startNextShuffled();
        return;
      }

      // Already playing a recorded song: keep it flowing smoothly across menu -> battle -> match end
      if (currentSongId && !audioEl.paused && !audioEl.ended) {
        applyMixProfile(0.28);
        return;
      }

      // Returning from 'none' with a buffered track not yet ended: resume gracefully
      if (currentSongId && audioEl.src && !audioEl.ended) {
        applyMixProfile(0.25);
        attemptPlay(currentSongId);
        return;
      }

      startNextShuffled();
    },
    setMood(intensity: number, _tension: number) {
      curIntensity = Math.max(0, Math.min(1, intensity || 0));
      if (!disposed && curTrack === 'battle') {
        applyMixProfile(0.22);
      }
    },
    setBattleBgmEnabled(enabled: boolean) {
      battleBgmEnabled = enabled !== false;
      if (!disposed && curTrack === 'battle') {
        applyMixProfile(0.2);
      }
    },
    setPrologueIsolated(isolated: boolean) {
      const next = Boolean(isolated);
      if (disposed || prologueIsolated === next) return;
      prologueIsolated = next;
      clearTimers();
      if (next) {
        rampGain(0, 0.14);
        if (audioEl && !audioEl.paused) {
          const el = audioEl;
          stopTimer = setTimeout(() => {
            stopTimer = null;
            if (!disposed && prologueIsolated) {
              el.pause();
            }
          }, 260);
        }
        return;
      }
      if (curTrack !== 'none' && audioEl) {
        freshEntryFade = true;
        if (currentSongId && audioEl.src && !audioEl.ended) {
          applyMixProfile(0.55);
          attemptPlay(currentSongId);
        } else {
          startNextShuffled();
        }
      }
    },
    tick(_lookahead = 0.9) {
      if (disposed || curTrack === 'none' || prologueIsolated || !audioEl) return;
      const hidden = typeof document !== 'undefined' && document.hidden;
      if (hidden || mixer.ctx?.state !== 'running') return;
      if (!audioEl.paused && Number.isFinite(audioEl.duration) && audioEl.duration > 8) {
        const rem = audioEl.duration - audioEl.currentTime;
        if (!fadingOutEnd && rem > 0 && rem <= 1.6) {
          fadingOutEnd = true;
          rampGain(0, 0.45);
        }
      }
      if (needsRetry) {
        needsRetry = false;
        if (currentSongId) {
          attemptPlay(currentSongId);
        } else {
          startNextShuffled();
        }
      }
    },
    nextSong() {
      freshEntryFade = false;
      return startNextShuffled();
    },
    fork(otherMixer: AudioMixerLike) {
      return createTangSongMusic(otherMixer);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      activeMusicControllers.delete(controller);
      curTrack = 'none';
      clearTimers();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
      if (audioEl) {
        audioEl.removeEventListener('ended', onEnded);
        audioEl.removeEventListener('error', onError);
        try {
          audioEl.pause();
          audioEl.removeAttribute('src');
          audioEl.load();
        } catch {
          // ignore
        }
        audioEl = null;
      }
      try {
        mediaSource?.disconnect();
        carveEq?.disconnect();
        battleLp?.disconnect();
        bgmGain?.disconnect();
      } catch {
        // ignore
      }
      mediaSource = null;
      carveEq = null;
      battleLp = null;
      bgmGain = null;
      currentSongId = null;
    },
  };
  activeMusicControllers.add(controller);
  return controller;
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. 全量重塑引擎内建 SFX 声效表 r1（彻底去除科幻合成感与叮当音阶点音）
// ─────────────────────────────────────────────────────────────────────────────
export function attachTangSongSfx(
  mixer: AudioMixerLike,
  r1?: Record<string, SfxEntryLike>,
): void {
  if (!mixer || mixer.__tsSfxAttached || !mixer.ctx) return;
  mixer.__tsSfxAttached = true;
  tangsongHeroVoice.attachMixer(mixer);

  const patchedKeys = new Set<string>();

  const patch = (key: string, fn: (p: SynthPatchLike, v?: number) => void, meta?: Partial<SfxEntryLike>) => {
    if (!r1) return;
    const entry = r1[key];
    if (!entry) return;
    entry.fn = fn;
    if (meta) Object.assign(entry, meta);
    // 商业 MOBA 信息剥离：压紧战斗短效混响发送量，避免团战音效混成一锅泥
    if (!key.startsWith('ann_') && !key.startsWith('cue_') && typeof entry.rev === 'number' && entry.rev > 0.14) {
      entry.rev = 0.14;
    }
    patchedKeys.add(key);
  };

  /** 温润红木/竹简轻叩（取代廉价叮咚 UI 点音） */
  const playWoodTap = (p: SynthPatchLike, t = 0, baseHz = 210, gain = 0.24) => {
    const hz = safeHz(baseHz);
    p.osc({ w: 'triangle', f: hz, f1: Math.max(68, hz * 0.48), ft: 0.028, t, a: 0.001, d: 0.04, g: gain });
    p.noise({ k: 'pink', flt: 'bandpass', fc: Math.min(920, hz * 3.4), q: 1.5, t, a: 0.001, d: 0.022, g: gain * 0.55 });
  };

  /** 宣纸/素帛破风掠声（暖中低频气流感，绝无高频电子丝鸣） */
  const playSilkWhoosh = (
    p: SynthPatchLike,
    t = 0,
    fc0 = 420,
    fc1 = 1050,
    dur = 0.18,
    gain = 0.3,
  ) => {
    p.noise({
      k: 'pink',
      flt: 'bandpass',
      fc: fc0,
      fc1,
      fct: dur,
      q: 1.25,
      t,
      a: Math.min(0.02, dur * 0.16),
      d: dur,
      g: gain,
    });
  };

  /** 软槌厚铜沉钟（严格压在 110..245 Hz 基频、低通 <= 620 Hz，温厚无叮当亮鸣） */
  const playDeepBronze = (
    p: SynthPatchLike,
    t = 0,
    baseHz = 147,
    dur = 0.55,
    gain = 0.24,
  ) => {
    const hz = Math.min(247, Math.max(96, safeHz(baseHz)));
    const lp = p.filt('lowpass', 620, 0.7);
    p.osc({ w: 'sine', f: hz, t, a: 0.008, d: dur, g: gain, to: lp });
    p.osc({ w: 'triangle', f: safeHz(hz * 1.5), t, a: 0.01, d: dur * 0.65, g: gain * 0.34, to: lp });
    p.osc({ w: 'sine', f: safeHz(hz * 0.5), t, a: 0.012, d: dur * 0.8, g: gain * 0.45, to: lp });
    p.noise({ k: 'brown', flt: 'lowpass', fc: 380, t, a: 0.002, d: 0.045, g: gain * 0.42 });
  };

  /** 低音区古琴按弦单音（仅作单拍厚底，绝不走高八度音阶） */
  const playLowGuqin = (
    p: SynthPatchLike,
    t = 0,
    freq = 147,
    dur = 0.36,
    gain = 0.2,
  ) => {
    const hz = Math.min(247, Math.max(92, safeHz(freq)));
    const lp = p.filt('lowpass', 820, 0.72);
    p.osc({ w: 'triangle', f: hz, t, a: 0.005, d: dur, g: gain, to: lp });
    p.osc({ w: 'sine', f: safeHz(hz * 0.5), t, a: 0.008, d: dur * 0.9, g: gain * 0.42, to: lp });
    p.noise({ k: 'pink', flt: 'bandpass', fc: 420, q: 1.2, t, a: 0.002, d: 0.028, g: gain * 0.25 });
  };

  if (r1) {
    // 刘娥与苏轼共用技能机制，但施法音色各自独立。
    for (const slot of ['s1', 's2', 'ult']) {
      const shared = r1[`cast_xingli_${slot}`];
      if (shared) r1[`cast_liue_${slot}`] = { ...shared };
    }
    // 局内集合信号音效
    const orderBase = r1.ui_confirm;
    if (orderBase && !r1.ui_order_gather) {
      r1.ui_order_gather = { ...orderBase };
    }
    // ── UI 全系：竹简微拂 / 红木按印 / 沉鼓低铜（彻底告别叮当点音） ──
    patch('ui_hover', (p) => {
      playSilkWhoosh(p, 0, 320, 620, 0.055, 0.12);
    });
    patch('ui_click', (p) => {
      playWoodTap(p, 0, 205, 0.26);
      playSilkWhoosh(p, 0, 520, 820, 0.04, 0.08);
    });
    patch('ui_select', (p) => {
      playWoodTap(p, 0, 185, 0.28);
      playSilkWhoosh(p, 0.01, 460, 1080, 0.085, 0.18);
      playLowGuqin(p, 0.01, 146.8, 0.24, 0.14);
    });
    patch('ui_confirm', (p) => {
      playSealWood(p, 0, 0.72, 1.04);
      playTanggu(p, 0.005, 0.52, 0.96);
      playDeepBronze(p, 0.015, 146.8, 0.42, 0.2);
    });
    patch('ui_back', (p) => {
      playWoodTap(p, 0, 165, 0.2);
      playSilkWhoosh(p, 0, 960, 340, 0.09, 0.14);
    });
    patch('ui_buy', (p) => {
      playWoodTap(p, 0, 320, 0.24);
      playWoodTap(p, 0.055, 420, 0.2);
      playDeepBronze(p, 0.03, 196, 0.28, 0.16);
    });
    patch('ui_ready', (p) => {
      playWarDrum(p, 0, 0.85, 0.9);
      playDeepBronze(p, 0.02, 146.8, 0.65, 0.26);
      playTangHorn(p, midi(50), 0.04, 0.42, 0.48);
    });
    patch('ui_error', (p) => {
      playWoodblock(p, 0, 0.65, false);
      playWoodblock(p, 0.06, 0.52, false);
    });
    patch('ui_countdown', (p) => {
      playTanggu(p, 0, 0.55, 1.0);
      playWoodTap(p, 0, 175, 0.24);
    });
    patch('ui_order_gather', (p) => {
      playWarDrum(p, 0, 0.65, 0.96);
      playTangHorn(p, midi(50), 0.02, 0.36, 0.65);
    });

    // ── 秦琼 (panyue)：短促干脆的沉钢挥锏 + 拳肉实感闷砸 ──
    patch('atk_panyue_swing', (p) => {
      p.noise({ k: 'pink', flt: 'bandpass', fc: 340, fc1: 760, fct: 0.07, q: 1.1, a: 0.008, d: 0.082, g: 0.36 });
      p.noise({ k: 'brown', flt: 'lowpass', fc: 280, a: 0.006, d: 0.07, g: 0.28 });
    }, { len: 0.14, rev: 0.03 });
    patch('atk_panyue_hit', (p) => {
      p.osc({ f: 132, f1: 56, ft: 0.045, a: 0.001, d: 0.095, g: 0.48 });
      p.ring(540, [1, 1.48], { a: 0.001, d: 0.085, g: 0.24 });
      p.noise({ k: 'pink', flt: 'bandpass', fc: 1500, q: 1.0, a: 0.001, d: 0.036, g: 0.38 });
    }, { len: 0.16, rev: 0.05 });
    patch('cast_panyue_s1', (p) => {
      playWarDrum(p, 0, 0.85, 0.92);
      playTangHorn(p, midi(50), 0.02, 0.32, 0.7);
      p.noise({ k: 'brown', flt: 'bandpass', fc: 320, fc1: 980, q: 1.1, a: 0.02, d: 0.22, g: 0.45 });
    });
    patch('cast_panyue_s2', (p) => {
      p.ring(420, [1, 1.48, 2.18, 3.1], { a: 0.003, d: 0.45, g: 0.28 });
      playWarDrum(p, 0.04, 0.72, 0.85);
    });
    patch('cast_panyue_ult', (p) => {
      playWarDrum(p, 0, 0.95, 0.72);
      playGongCrash(p, 0.08, 0.82, 0.95);
      playTangHorn(p, midi(50), 0.04, 0.48, 0.85);
    });
    patch('fx_panyue_passive_hit', (p) => {
      playWarDrum(p, 0, 0.58, 1.18);
      p.ring(620, [1, 1.48], { a: 0.001, d: 0.22, g: 0.24 });
    });
    patch('fx_panyue_s1_dash', (p) => {
      playWarDrum(p, 0, 0.52, 1.08);
      p.noise({ k: 'brown', flt: 'bandpass', fc: 380, fc1: 860, q: 1.0, a: 0.015, d: 0.18, g: 0.34 });
    });
    patch('fx_panyue_s1_impact', (p) => {
      playWarDrum(p, 0, 0.88, 0.86);
      p.ring(390, [1, 1.54, 2.3], { a: 0.002, d: 0.32, g: 0.26 });
    });
    patch('fx_panyue_s2_cast', (p) => {
      p.ring(520, [1, 1.49, 2.12], { a: 0.002, d: 0.34, g: 0.22 });
      playDeepBronze(p, 0, 146.8, 0.34, 0.22);
    });
    patch('fx_panyue_ult_leap', (p) => {
      p.noise({ k: 'pink', flt: 'bandpass', fc: 280, fc1: 1120, q: 0.9, a: 0.02, d: 0.26, g: 0.38 });
      playTangHorn(p, midi(57), 0, 0.28, 0.62);
    });
    patch('fx_panyue_ult_land', (p) => {
      playWarDrum(p, 0, 1.0, 0.65);
      playGongCrash(p, 0.02, 0.75, 1.0);
    });
    patch('area_panyue_aura', (p) => {
      playDeepBronze(p, 0, 146.8, 0.48, 0.24);
      p.ring(415, [1, 1.48], { t: 0.02, a: 0.02, d: 0.45, g: 0.15 });
    });
    patch('area_panyue_fissure', (p) => {
      playWarDrum(p, 0, 0.9, 0.72);
      p.noise({ k: 'brown', flt: 'lowpass', fc: 780, fc1: 180, a: 0.005, d: 0.55, g: 0.42 });
    });

    // ── 花蕊夫人 (chijin)：凌风细剑短疾破风 + 干净利刃入肉（无叮当钟响） ──
    patch('atk_chijin_swing', (p) => {
      p.noise({ k: 'white', flt: 'bandpass', fc: 1800, fc1: 3200, fct: 0.055, q: 1.6, a: 0.003, d: 0.072, g: 0.28 });
      p.noise({ k: 'pink', flt: 'bandpass', fc: 920, fc1: 1850, fct: 0.055, q: 1.2, a: 0.004, d: 0.068, g: 0.26 });
    }, { len: 0.13, rev: 0.03 });
    patch('atk_chijin_hit', (p) => {
      p.osc({ f: 172, f1: 78, ft: 0.035, a: 0.001, d: 0.072, g: 0.34 });
      p.ring(740, [1, 1.42], { a: 0.001, d: 0.068, g: 0.16 });
      p.noise({ k: 'pink', flt: 'bandpass', fc: 1900, q: 0.9, a: 0.001, d: 0.028, g: 0.28 });
    }, { len: 0.14, rev: 0.04 });
    patch('cast_chijin_s1', (p) => {
      playSilkWhoosh(p, 0, 900, 2600, 0.17, 0.36);
      p.ring(820, [1, 1.48], { a: 0.002, d: 0.18, g: 0.18 });
      playTanggu(p, 0, 0.45, 1.05);
    });
    patch('cast_chijin_s2', (p) => {
      playSilkWhoosh(p, 0, 780, 2200, 0.18, 0.34);
      playLowGuqin(p, 0, 196, 0.22, 0.2);
    });
    patch('cast_chijin_ult', (p) => {
      playWarDrum(p, 0, 0.72, 1.05);
      playGongCrash(p, 0.02, 0.56, 0.72);
      playSilkWhoosh(p, 0.02, 850, 2800, 0.38, 0.38);
      p.ring(760, [1, 1.46], { t: 0.04, a: 0.004, d: 0.34, g: 0.18 });
    });
    patch('fx_chijin_passive_hit', (p) => {
      p.ring(780, [1, 1.46], { a: 0.001, d: 0.16, g: 0.18 });
      playTanggu(p, 0, 0.42, 1.18);
    });
    patch('fx_chijin_s1_slash', (p) => {
      playSilkWhoosh(p, 0, 1100, 3200, 0.14, 0.34);
      p.ring(880, [1, 1.44], { a: 0.001, d: 0.14, g: 0.16 });
    });
    patch('fx_chijin_s2_dash', (p) => {
      playSilkWhoosh(p, 0, 900, 2400, 0.15, 0.32);
      playTanggu(p, 0, 0.38, 1.15);
    });
    patch('fx_chijin_ult_start', (p) => {
      playGongCrash(p, 0, 0.48, 0.68);
      playWarDrum(p, 0.01, 0.7, 1.05);
      playSilkWhoosh(p, 0.02, 700, 2400, 0.28, 0.34);
    });
    patch('fx_chijin_ult_tick', (p) => {
      p.noise({ flt: 'bandpass', fc: 1450, fc1: 2800, q: 1.5, a: 0.004, d: 0.085, g: 0.22 });
      p.ring(820, [1, 1.41], { a: 0.001, d: 0.09, g: 0.12 });
    });
    patch('area_chijin_spin', (p) => {
      playSilkWhoosh(p, 0, 1100, 2500, 0.34, 0.28);
      playLowGuqin(p, 0.02, 146.8, 0.34, 0.18);
    });

    // ── 苏轼 / 刘娥 (xingli)：拂袖墨浪破空 + 低音厚玉印/古琴单弦（零高频磬铃点音） ──
    patch('atk_xingli_charge', (p) => {
      playSilkWhoosh(p, 0, 480, 980, 0.06, 0.16);
    }, { len: 0.1, rev: 0.03 });
    patch('atk_xingli_launch', (p) => {
      playSilkWhoosh(p, 0, 980, 420, 0.075, 0.32);
      playLowGuqin(p, 0, p.rr(142, 168), 0.12, 0.24);
    }, { len: 0.15, rev: 0.05 });
    patch('atk_xingli_hit', (p) => {
      p.osc({ f: 210, f1: 98, ft: 0.035, a: 0.001, d: 0.065, g: 0.28 });
      p.noise({ k: 'pink', flt: 'bandpass', fc: 1100, fc1: 420, q: 1.1, a: 0.001, d: 0.042, g: 0.26 });
    }, { len: 0.14, rev: 0.05 });
    patch('cast_xingli_s1', (p) => {
      playSilkWhoosh(p, 0, 520, 1500, 0.18, 0.28);
      playLowGuqin(p, 0, 146.8, 0.28, 0.24);
      playXiao(p, midi(69), 0.03, 0.28, 0.58);
    });
    patch('xingli_s1_fly', (p) => {
      playSilkWhoosh(p, 0, 820, 1550, 0.16, 0.18);
      playXiao(p, midi(74), 0, 0.18, 0.35);
    });
    patch('xingli_s1_hit', (p) => {
      playWarDrum(p, 0, 0.45, 1.1);
      playLowGuqin(p, 0, 196, 0.24, 0.22);
      p.noise({ k: 'pink', flt: 'lowpass', fc: 1100, a: 0.002, d: 0.09, g: 0.24 });
    });
    patch('cast_xingli_s2', (p) => {
      playWarDrum(p, 0, 0.56, 0.92);
      playSilkWhoosh(p, 0.02, 320, 1180, 0.28, 0.34);
      playDeepBronze(p, 0.04, 146.8, 0.48, 0.26);
    });
    patch('cast_xingli_ult', (p) => {
      playWarDrum(p, 0, 0.88, 0.72);
      playDeepBronze(p, 0.02, 110, 0.75, 0.34);
      p.noise({ k: 'brown', flt: 'lowpass', fc: 920, fc1: 240, a: 0.02, d: 0.52, g: 0.4 });
    });
    patch('cast_liue_s1', (p) => {
      playLowGuqin(p, 0, 146.8, 0.28, 0.24);
      playDeepBronze(p, 0.03, 185, 0.36, 0.22);
    });
    patch('cast_liue_s2', (p) => {
      playSealWood(p, 0, 0.75, 0.92);
      playDeepBronze(p, 0.03, 146.8, 0.48, 0.24);
    });
    patch('cast_liue_ult', (p) => {
      playWarDrum(p, 0, 0.78, 0.76);
      playDeepBronze(p, 0.02, 123.5, 0.78, 0.32);
      playSealThump(p, 0.04, 0.9, 0.85);
    });
    patch('fx_xingli_passive_burst', (p) => {
      playWarDrum(p, 0, 0.62, 0.98);
      playDeepBronze(p, 0.01, 165, 0.36, 0.24);
    });
    patch('fx_xingli_s1_cast', (p) => {
      playLowGuqin(p, 0, 164.8, 0.22, 0.2);
    });
    patch('fx_xingli_s2_burst', (p) => {
      playWarDrum(p, 0.02, 0.65, 1.06);
      playSilkWhoosh(p, 0, 960, 260, 0.22, 0.28);
    });
    patch('fx_xingli_ult_cast', (p) => {
      playDeepBronze(p, 0, 146.8, 0.55, 0.26);
      playXiao(p, midi(69), 0.04, 0.42, 0.54);
    });
    patch('fx_xingli_meteor', (p) => {
      playWarDrum(p, 0, 0.68, 1.1);
      playDeepBronze(p, 0.01, 130.8, 0.38, 0.24);
    });
    patch('area_xingli_well', (p) => {
      playLowGuqin(p, 0, 146.8, 0.45, 0.24);
      playInkPad(p, [midi(50), midi(57), midi(62)], 0, 0.45, 0.42, 0.95);
    });
    patch('area_xingli_storm', (p) => {
      playSilkWhoosh(p, 0, 380, 1080, 0.34, 0.28);
      playDeepBronze(p, 0.02, 130.8, 0.38, 0.2);
    });

    // ── 文成公主 (fengling)：利箭破空 + 清萧长风（去掉铃响音阶） ──
    patch('atk_fengling_draw', (p) => {
      p.noise({ k: 'pink', flt: 'bandpass', fc: 720, fc1: 1250, q: 1.8, a: 0.006, d: 0.055, g: 0.18 });
    }, { len: 0.12, rev: 0.02 });
    patch('atk_fengling_launch', (p) => {
      p.noise({ k: 'brown', flt: 'lowpass', fc: 320, a: 0.001, d: 0.02, g: 0.24 });
      p.osc({ w: 'triangle', f: 145, f1: 92, ft: 0.018, a: 0.001, d: 0.024, g: 0.16 });
      p.noise({ k: 'white', flt: 'bandpass', fc: 4200, fc1: 1800, fct: 0.095, q: 2.1, a: 0.004, h: 0.012, d: 0.115, g: 0.36 });
      p.noise({ k: 'pink', flt: 'bandpass', fc: 2800, fc1: 1200, fct: 0.088, q: 1.4, a: 0.004, h: 0.01, d: 0.105, g: 0.26 });
    }, { len: 0.17, rev: 0.03 });
    patch('atk_fengling_hit', (p) => {
      p.osc({ w: 'triangle', f: 240, f1: 105, ft: 0.028, a: 0.001, d: 0.048, g: 0.34 });
      p.noise({ k: 'pink', flt: 'bandpass', fc: 1900, q: 1.2, a: 0.001, d: 0.026, g: 0.34 });
    }, { len: 0.12, rev: 0.03 });
    patch('cast_fengling_s1', (p) => {
      p.noise({ flt: 'bandpass', fc: 2600, fc1: 4200, q: 1.4, a: 0.002, d: 0.16, g: 0.34 });
      playLowGuqin(p, 0, 196, 0.22, 0.24);
    });
    patch('fengling_s1_fly', (p) => {
      p.noise({ k: 'pink', flt: 'bandpass', fc: 2200, fc1: 3800, q: 1.9, a: 0.005, d: 0.14, g: 0.22 });
    });
    patch('fengling_s1_hit', (p) => {
      playWoodblock(p, 0, 0.72, false);
      p.ring(740, [1, 1.5], { a: 0.001, d: 0.14, g: 0.16 });
    });
    patch('cast_fengling_s2', (p) => {
      playSilkWhoosh(p, 0, 900, 2400, 0.16, 0.32);
      playXiao(p, midi(74), 0, 0.22, 0.48);
    });
    patch('cast_fengling_ult', (p) => {
      playWarDrum(p, 0, 0.65, 0.96);
      playSilkWhoosh(p, 0.02, 720, 2600, 0.36, 0.38);
      playTangHorn(p, midi(57), 0.04, 0.42, 0.6);
    });
    patch('fx_fengling_s1_cast', (p) => {
      playLowGuqin(p, 0, 220, 0.16, 0.2);
    });
    patch('fx_fengling_s2_dash', (p) => {
      playSilkWhoosh(p, 0, 1100, 2600, 0.14, 0.26);
    });
    patch('fx_fengling_ult_cast', (p) => {
      playSilkWhoosh(p, 0, 900, 2200, 0.28, 0.28);
      playXiao(p, midi(74), 0.04, 0.3, 0.5);
    });
    patch('fx_fengling_ult_tick', (p) => {
      playWoodblock(p, 0, 0.38, false);
      p.noise({ k: 'pink', flt: 'bandpass', fc: 2200, fc1: 3600, q: 1.5, a: 0.001, d: 0.055, g: 0.2 });
    });
    patch('area_fengling_rain', (p) => {
      p.scatter(4, 0, 0.28, (ti) => {
        playWoodblock(p, ti, 0.26, false);
        p.noise({ k: 'pink', flt: 'bandpass', fc: 2100, q: 1.5, t: ti, a: 0.001, d: 0.05, g: 0.14 });
      });
    });

    // ── 辛弃疾 (yeque)：短快冷冽刀锋破空 + 沉重劈砍确认（压低刺耳高频金属叮响） ──
    patch('atk_yeque_swing', (p) => {
      p.noise({ k: 'white', flt: 'bandpass', fc: 2400, fc1: 4200, fct: 0.048, q: 1.7, a: 0.002, d: 0.062, g: 0.36 });
      p.noise({ k: 'pink', flt: 'bandpass', fc: 1100, fc1: 2200, fct: 0.048, q: 1.3, a: 0.002, d: 0.056, g: 0.28 });
    }, { len: 0.11, rev: 0.03 });
    patch('atk_yeque_hit', (p) => {
      p.osc({ f: 150, f1: 64, ft: 0.032, a: 0.001, d: 0.068, g: 0.38 });
      p.ring(860, [1, 1.46], { a: 0.001, d: 0.06, g: 0.16 });
      p.noise({ k: 'pink', flt: 'bandpass', fc: 2400, q: 1.1, a: 0.001, d: 0.024, g: 0.28 });
    }, { len: 0.13, rev: 0.04 });
    patch('cast_yeque_s1', (p) => {
      p.noise({ k: 'pink', flt: 'bandpass', fc: 1200, fc1: 3800, q: 1.4, a: 0.004, d: 0.16, g: 0.4 });
      p.ring(880, [1, 1.5], { a: 0.001, d: 0.18, g: 0.18 });
      playWarDrum(p, 0, 0.58, 1.25);
    });
    patch('cast_yeque_s2', (p) => {
      for (let i = 0; i < 3; i++) {
        p.noise({ k: 'pink', flt: 'bandpass', fc: 1800 + i * 320, q: 1.4, t: i * 0.032, a: 0.001, d: 0.048, g: 0.22 });
        p.ring(760 + i * 90, [1, 1.42], { t: i * 0.032, a: 0.001, d: 0.085, g: 0.11 });
      }
    });
    patch('yeque_s2_fly', (p) => {
      p.noise({ k: 'pink', flt: 'bandpass', fc: 1800, fc1: 3600, q: 1.8, a: 0.002, d: 0.09, g: 0.2 });
    });
    patch('yeque_s2_hit', (p) => {
      p.ring(840, [1, 1.46], { a: 0.001, d: 0.12, g: 0.16 });
      p.noise({ k: 'pink', flt: 'bandpass', fc: 2200, q: 1.2, a: 0.001, d: 0.035, g: 0.24 });
    });
    patch('cast_yeque_ult', (p) => {
      playWarDrum(p, 0, 0.85, 0.88);
      p.noise({ k: 'pink', flt: 'bandpass', fc: 1000, fc1: 3000, q: 1.5, a: 0.01, d: 0.24, g: 0.38 });
      playLowGuqin(p, 0.02, 146.8, 0.22, 0.24);
    });
    patch('fx_yeque_s1_dash', (p) => {
      p.noise({ k: 'pink', flt: 'bandpass', fc: 1400, fc1: 3600, q: 1.5, a: 0.003, d: 0.14, g: 0.34 });
      playWarDrum(p, 0, 0.45, 1.32);
    });
    patch('fx_yeque_s2_cast', (p) => {
      p.noise({ k: 'pink', flt: 'bandpass', fc: 1600, q: 1.4, a: 0.001, d: 0.07, g: 0.18 });
    });
    patch('fx_yeque_ult_vanish', (p) => {
      p.noise({ k: 'pink', flt: 'bandpass', fc: 2200, fc1: 480, q: 1.4, a: 0.005, d: 0.24, g: 0.32 });
      playLowGuqin(p, 0, 164.8, 0.28, 0.2);
    });
    patch('fx_yeque_ult_strike', (p) => {
      playWarDrum(p, 0, 0.95, 0.78);
      playGongCrash(p, 0, 0.62, 0.72);
      p.ring(780, [1, 1.48], { a: 0.001, d: 0.22, g: 0.18 });
    });
    patch('yeque_refresh', (p) => {
      playWarDrum(p, 0, 0.56, 1.08);
      playDeepBronze(p, 0.01, 196, 0.3, 0.2);
    });

    // ── 通用召唤师技能与地面阵法预警（去叮当钟声） ──
    patch('cast_recall', (p) => {
      playSilkWhoosh(p, 0, 380, 980, 0.38, 0.26);
      playDeepBronze(p, 0.02, 146.8, 0.5, 0.22);
    });
    patch('cast_heal', (p) => {
      p.noise({ k: 'pink', flt: 'bandpass', fc: 380, fc1: 780, fct: 0.34, q: 0.85, a: 0.04, d: 0.32, g: 0.26 });
      playLowGuqin(p, 0.01, 196, 0.38, 0.2);
    });
    patch('cast_flash', (p) => {
      playSilkWhoosh(p, 0, 880, 3200, 0.15, 0.38);
      playTanggu(p, 0, 0.42, 1.18);
    });
    patch('area_telegraph', (p) => {
      playLowGuqin(p, 0, 164.8, 0.24, 0.18);
    });
    patch('area_telegraph_enemy', (p) => {
      playWoodblock(p, 0, 0.62, false);
      p.ring(680, [1, 1.48], { t: 0.02, a: 0.002, d: 0.16, g: 0.14 });
    });

    // ── 通用命中火花 & 弹道落空 ──
    patch('fx_hit_physical', (p) => {
      p.osc({ f: 175, f1: 70, ft: 0.045, a: 0.001, d: 0.08, g: 0.28 });
      p.noise({ k: 'pink', flt: 'bandpass', fc: 1450, q: 1.3, a: 0.001, d: 0.04, g: 0.26 });
    });
    patch('fx_hit_magic', (p) => {
      p.osc({ w: 'triangle', f: 225, f1: 112, ft: 0.055, a: 0.002, d: 0.085, g: 0.24 });
      p.noise({ k: 'pink', flt: 'bandpass', fc: 980, q: 1.2, a: 0.002, d: 0.05, g: 0.18 });
    });
    patch('fx_hit_crit', (p) => {
      playWarDrum(p, 0, 0.72, 1.15);
      p.ring(740, [1, 1.48], { a: 0.002, d: 0.14, g: 0.16 });
      p.noise({ k: 'pink', flt: 'bandpass', fc: 1900, q: 1, a: 0.002, d: 0.04, g: 0.22 });
    });
    patch('fx_hit_tower', (p) => {
      playWarDrum(p, 0, 0.55, 0.92);
      playWoodblock(p, 0, 0.45, false);
    });
    patch('proj_fizzle', (p) => {
      p.noise({ k: 'pink', flt: 'lowpass', fc: 900, fc1: 300, a: 0.004, d: 0.09, g: 0.16 });
    });

    // ── 小兵与野怪攻防、天马霜弹、执政官/九喇嘛吼击与刷新 ──
    patch('minion_swing', (p) => {
      p.noise({ k: 'pink', flt: 'bandpass', fc: 900, fc1: 1800, q: 1.4, a: 0.008, d: 0.075, g: 0.2 });
    });
    patch('minion_melee_hit', (p) => {
      playWoodblock(p, 0, p.rr(0.21, 0.29), false);
      p.osc({ f: 150, f1: 78, ft: 0.03, a: 0.001, d: 0.055, g: 0.2 });
    });
    patch('minion_ranged_launch', (p) => {
      playSilkWhoosh(p, 0, 700, 1400, 0.07, 0.18);
      playLowGuqin(p, 0, 220, 0.09, 0.16);
    });
    patch('minion_ranged_hit', (p) => {
      p.noise({ k: 'pink', flt: 'bandpass', fc: p.rr(900, 1300), q: 1.2, a: 0.002, d: 0.048, g: 0.22 });
    });
    patch('minion_siege_launch', (p) => {
      playWarDrum(p, 0, 0.55, 0.9);
      p.noise({ k: 'brown', flt: 'bandpass', fc: 420, q: 1.2, a: 0.004, d: 0.12, g: 0.3 });
    });
    patch('minion_siege_hit', (p) => {
      playWarDrum(p, 0, 0.7, 0.78);
      p.noise({ k: 'brown', flt: 'lowpass', fc: 980, fc1: 240, a: 0.002, d: 0.18, g: 0.32 });
    });
    patch('super_hit', (p) => {
      playWarDrum(p, 0, 0.72, 0.88);
      p.ring(740, [1, 1.52], { a: 0.002, d: 0.16, g: 0.18 });
    });
    patch('monster_swing', (p) => {
      p.noise({ k: 'brown', flt: 'bandpass', fc: 380, fc1: 920, q: 1.1, a: 0.015, d: 0.13, g: 0.32 });
    });
    patch('monster_hit', (p) => {
      playWarDrum(p, 0, 0.62, 0.96);
      p.noise({ k: 'pink', flt: 'bandpass', fc: 1100, q: 1.1, a: 0.001, d: 0.055, g: 0.28 });
    });
    patch('monster_spit_launch', (p) => {
      // 霜鬃天马 / 野怪远程冰晶弹道发射：清冷中低频振响，无高音哨声
      p.osc({ w: 'triangle', f: 240, f1: 120, ft: 0.1, a: 0.004, d: 0.12, g: 0.26 });
      p.noise({ k: 'pink', flt: 'bandpass', fc: 620, fc1: 1380, q: 1.6, a: 0.004, d: 0.11, g: 0.24 });
    });
    patch('monster_spit_hit', (p) => {
      p.osc({ f: 185, f1: 86, ft: 0.06, a: 0.001, d: 0.09, g: 0.26 });
      p.noise({ k: 'pink', flt: 'bandpass', fc: 920, fc1: 420, q: 1.4, a: 0.002, d: 0.08, g: 0.2 });
    });
    patch('epic_hit', (p) => {
      playWarDrum(p, 0, 0.92, 0.68);
      playGongCrash(p, 0.01, 0.42, 0.55);
    });
    patch('monster_spawn', (p) => {
      playWarDrum(p, 0, 0.52, 0.85);
      playDeepBronze(p, 0.02, 146.8, 0.45, 0.22);
    });
    patch('fx_drake_breath_warn', (p) => {
      playTangHorn(p, midi(45), 0, 0.55, 0.68);
      p.noise({ k: 'brown', flt: 'bandpass', fc: 420, fc1: 1100, q: 1.5, a: 0.08, d: 0.48, g: 0.32 });
    });
    patch('fx_drake_breath', (p) => {
      playWarDrum(p, 0, 0.85, 0.65);
      p.noise({ k: 'pink', flt: 'bandpass', fc: 1600, fc1: 420, q: 0.9, a: 0.04, d: 0.65, g: 0.48 });
      playTangHorn(p, midi(50), 0.02, 0.55, 0.72);
    });
    patch('fx_monster_slain', (p) => {
      playGongCrash(p, 0, 0.52, 0.72);
      playDeepBronze(p, 0.04, 146.8, 0.45, 0.24);
    });
    patch('fx_buff_gain', (p) => {
      playWarDrum(p, 0, 0.58, 0.96);
      playDeepBronze(p, 0.02, 196, 0.52, 0.26);
      playSilkWhoosh(p, 0.02, 420, 1280, 0.26, 0.22);
    });

    // ── 防御塔、铜钱、升级、状态反馈、阵亡与复活（彻底清除 >1200 Hz 叮当铃响） ──
    patch('tower_charge', (p) => {
      p.osc({ w: 'triangle', f: 165, f1: 245, ft: 0.18, a: 0.04, d: 0.18, g: 0.18 });
      playSilkWhoosh(p, 0.02, 340, 880, 0.18, 0.14);
    });
    patch('tower_launch', (p) => {
      playWarDrum(p, 0, 0.48, 1.05);
      p.noise({ k: 'pink', flt: 'bandpass', fc: 860, fc1: 1950, q: 1.3, a: 0.01, d: 0.16, g: 0.24 });
    });
    patch('tower_hit', (p) => {
      playWarDrum(p, 0, 0.72, 0.85);
      p.ring(680, [1, 1.52, 2.3], { a: 0.002, d: 0.32, g: 0.24 });
    });
    patch('tower_hit_player', (p) => {
      playWarDrum(p, 0, 0.92, 0.75);
      playGongCrash(p, 0, 0.55, 0.75);
    });
    patch('fx_tower_destroyed', (p) => {
      playGongCrash(p, 0, 0.95, 1.6);
      playWarDrum(p, 0.04, 0.95, 0.68);
    });
    patch('fx_core_destroyed', (p) => {
      playGongCrash(p, 0, 1.0, 2.5);
      playWarDrum(p, 0, 1.0, 0.62);
      playDeepBronze(p, 0.08, 110, 1.6, 0.34);
    });
    patch('epic_roar', (p) => {
      playWarDrum(p, 0, 0.85, 0.68);
      p.osc({ w: 'brass', f: 112, f1: 72, ft: 0.45, a: 0.08, d: 0.65, g: 0.35 });
      p.noise({ k: 'brown', flt: 'bandpass', fc: 420, fc1: 190, q: 1.4, a: 0.06, d: 0.55, g: 0.45 });
    });
    patch('epic_fall', (p) => {
      playGongCrash(p, 0, 0.9, 1.6);
      playWarDrum(p, 0.05, 0.9, 0.72);
    });
    patch('coin', (p) => {
      playWoodTap(p, 0, 380, 0.16);
      playWoodTap(p, 0.036, 520, 0.13);
    });
    patch('coin_big', (p) => {
      playWoodTap(p, 0, 340, 0.2);
      playWoodTap(p, 0.04, 460, 0.18);
      playDeepBronze(p, 0.06, 196, 0.28, 0.16);
    });
    patch('fx_gold_gain', (p) => {
      playWoodTap(p, 0, 360, 0.14);
    });
    patch('buy', (p) => {
      playWoodTap(p, 0, 320, 0.24);
      playWoodTap(p, 0.05, 440, 0.2);
      playDeepBronze(p, 0.03, 196, 0.3, 0.18);
    });
    patch('fx_heal', (p) => {
      p.noise({ k: 'pink', flt: 'bandpass', fc: 360, fc1: 740, fct: 0.28, q: 0.8, a: 0.035, d: 0.26, g: 0.2 });
      playLowGuqin(p, 0.01, 196, 0.3, 0.16);
    });
    patch('fx_shield_break', (p) => {
      p.ring(860, [1, 1.56], { a: 0.001, d: 0.16, g: 0.2 });
      p.noise({ k: 'pink', flt: 'bandpass', fc: 1900, fc1: 680, q: 1.3, a: 0.002, d: 0.12, g: 0.24 });
    });
    patch('fx_level_up', (p) => {
      playWarDrum(p, 0, 0.56, 0.96);
      playDeepBronze(p, 0.02, 196, 0.45, 0.22);
    });
    patch('levelup_player', (p) => {
      playWarDrum(p, 0, 0.72, 0.94);
      playDeepBronze(p, 0.03, 146.8, 0.6, 0.28);
      playTangHorn(p, midi(57), 0.05, 0.4, 0.45);
    });
    patch('fx_respawn', (p) => {
      playDeepBronze(p, 0, 146.8, 0.45, 0.24);
    });
    patch('respawn_player', (p) => {
      playWarDrum(p, 0, 0.65, 0.9);
      playDeepBronze(p, 0.02, 146.8, 0.65, 0.28);
      playSilkWhoosh(p, 0.04, 380, 1250, 0.32, 0.22);
    });
    patch('fx_recall_start', (p) => {
      playLowGuqin(p, 0, 164.8, 0.42, 0.22);
      playSilkWhoosh(p, 0.02, 420, 880, 0.35, 0.18);
    });
    patch('recall_channel', (p) => {
      playXiao(p, midi(62), 0, 0.42, 0.42);
      playLowGuqin(p, 0.04, 146.8, 0.36, 0.16);
    });
    patch('fx_recall_done', (p) => {
      playWarDrum(p, 0, 0.55, 0.95);
      playDeepBronze(p, 0.02, 196, 0.5, 0.24);
    });
    patch('fx_flash', (p) => {
      playSilkWhoosh(p, 0, 900, 2900, 0.14, 0.32);
      playTanggu(p, 0, 0.4, 1.15);
    });
    patch('player_hurt', (p) => {
      playWarDrum(p, 0, 0.55, 1.05);
      p.noise({ k: 'pink', flt: 'lowpass', fc: 1200, a: 0.001, d: 0.08, g: 0.3 });
    });
    patch('player_hurt_heavy', (p) => {
      playWarDrum(p, 0, 0.92, 0.74);
      playGongCrash(p, 0, 0.35, 0.45);
    });
    patch('skill_hit', (p) => {
      p.osc({ f: 165, f1: 72, ft: 0.04, a: 0.001, d: 0.075, g: 0.26 });
      p.noise({ k: 'pink', flt: 'bandpass', fc: 1200, q: 1.2, a: 0.001, d: 0.04, g: 0.2 });
    });
    patch('heartbeat', (p) => {
      playWarDrum(p, 0, 0.52, 0.54);
      playWarDrum(p, 0.18, 0.38, 0.52);
    });
    patch('reject', (p) => {
      playWoodblock(p, 0, 0.62, false);
      playWoodblock(p, 0.055, 0.48, false);
    });
    patch('death_minion', (p) => {
      p.noise({ k: 'pink', flt: 'lowpass', fc: 800, fc1: 260, a: 0.002, d: 0.11, g: 0.22 });
    });
    patch('death_minion_big', (p) => {
      playWarDrum(p, 0, 0.5, 0.85);
      p.noise({ k: 'brown', flt: 'lowpass', fc: 760, fc1: 220, a: 0.004, d: 0.22, g: 0.28 });
    });
    patch('death_monster', (p) => {
      playWarDrum(p, 0, 0.62, 0.78);
      playWoodblock(p, 0.03, 0.45, false);
    });
    patch('death_hero_ally', (p) => {
      playGongCrash(p, 0, 0.42, 0.95);
      playXiao(p, midi(62), 0.04, 0.55, 0.55, midi(64));
    });
    patch('death_hero_enemy', (p) => {
      playGongCrash(p, 0, 0.52, 0.9);
      playDeepBronze(p, 0.04, 146.8, 0.5, 0.26);
    });
    patch('death_player', (p) => {
      playGongCrash(p, 0, 0.78, 1.8);
      playXiao(p, midi(62), 0.08, 0.95, 0.72, midi(64));
      playErhu(p, midi(62), 0.14, 0.9, 0.56, midi(64));
    });
    patch('kill_ally', (p) => {
      playWarDrum(p, 0, 0.55, 0.88);
      playDeepBronze(p, 0.03, 164.8, 0.48, 0.24);
    });
    patch('kill_enemy', (p) => {
      playWarDrum(p, 0, 0.62, 0.86);
      playErhu(p, midi(62), 0.03, 0.42, 0.48, midi(64));
    });
    patch('kill_player', (p) => {
      playGongCrash(p, 0, 0.68, 0.9);
      playWarDrum(p, 0.01, 0.74, 0.92);
      playDeepBronze(p, 0.04, 146.8, 0.55, 0.26);
    });

    // ── 战局礼乐播报全系 (zS)：沉稳大鼓 × 青铜沉钟 × 礼乐铜角，绝无叮当点音 ──
    patch('ann_match_start', (p) => {
      playWarDrum(p, 0.12, 0.42, 0.82);
      playGongCrash(p, 0.14, 0.24, 1.2);
    });
    patch('ann_minions_spawn', (p) => {
      playWarDrum(p, 0, 0.38, 0.85);
    });
    patch('ann_super_minions', (p) => {
      playWarDrum(p, 0, 0.65, 0.82);
      playGongCrash(p, 0.06, 0.42, 0.85);
    });
    patch('ann_epic_spawn', (p) => {
      playGongCrash(p, 0, 0.65, 1.35);
      playWarDrum(p, 0.05, 0.68, 0.66);
    });
    patch('ann_epic_slain', (p) => {
      playGongCrash(p, 0, 0.85, 1.4);
      playWarDrum(p, 0.03, 0.82, 0.78);
      playDeepBronze(p, 0.08, 146.8, 0.8, 0.32);
    });
    patch('ann_tower_destroyed', (p) => {
      playGongCrash(p, 0, 0.82, 1.35);
      playWarDrum(p, 0.04, 0.85, 0.72);
      playDeepBronze(p, 0.06, 123.5, 0.7, 0.28);
    });
    patch('ann_first_blood', (p) => {
      playGongCrash(p, 0, 0.72, 1.1);
      playWarDrum(p, 0.02, 0.85, 0.95);
      playTangHorn(p, midi(50), 0.05, 0.45, 0.62);
    });
    patch('ann_double_kill', (p) => {
      playWarDrum(p, 0, 0.75, 1.0);
      playWarDrum(p, 0.11, 0.68, 1.08);
      playDeepBronze(p, 0.05, 164.8, 0.55, 0.26);
    });
    patch('ann_triple_kill', (p) => {
      playWarDrum(p, 0, 0.82, 1.02);
      playGongCrash(p, 0.04, 0.56, 0.95);
      playTangHorn(p, midi(57), 0.06, 0.46, 0.64);
    });
    patch('ann_quadra_kill', (p) => {
      playGongCrash(p, 0, 0.68, 1.2);
      playWarDrum(p, 0.03, 0.86, 0.92);
      playTangHorn(p, midi(50), 0.05, 0.55, 0.72);
    });
    patch('ann_penta_kill', (p) => {
      playGongCrash(p, 0, 0.95, 2.0);
      playWarDrum(p, 0.04, 0.92, 0.78);
      playDeepBronze(p, 0.08, 146.8, 1.1, 0.35);
      playTangHorn(p, midi(50), 0.14, 0.75, 0.75);
    });
    patch('ann_killing_spree', (p) => {
      playWarDrum(p, 0, 0.72, 1.05);
      playDeepBronze(p, 0.03, 185, 0.5, 0.24);
    });
    patch('ann_unstoppable', (p) => {
      playGongCrash(p, 0, 0.58, 1.0);
      playWarDrum(p, 0.04, 0.78, 0.95);
    });
    patch('ann_legendary', (p) => {
      playGongCrash(p, 0, 0.88, 1.8);
      playWarDrum(p, 0.05, 0.88, 0.82);
      playTangHorn(p, midi(57), 0.08, 0.65, 0.72);
    });
    patch('ann_shutdown', (p) => {
      playGongCrash(p, 0, 0.64, 0.95);
      playDeepBronze(p, 0.04, 123.5, 0.6, 0.28);
    });
    patch('ann_ace', (p) => {
      playGongCrash(p, 0, 0.92, 1.9);
      playWarDrum(p, 0.06, 0.9, 0.74);
      playTangHorn(p, midi(50), 0.1, 0.62, 0.68);
    });
    patch('ann_victory', (p) => {
      playGongCrash(p, 0, 0.9, 2.2);
      playWarDrum(p, 0.06, 0.85, 0.85);
      playTangHorn(p, midi(50), 0.12, 0.9, 0.72);
    });
    patch('ann_defeat', (p) => {
      playGongCrash(p, 0, 0.78, 2.4);
      playXiao(p, midi(62), 0.12, 1.1, 0.68, midi(64));
    });
  }

  if (r1?.ui_confirm) {
    // ── 朱印落款与「唐宋动机」：暖木与低铜（彻底去除高频石磬点音） ──
    const cue = (key: string, meta: Partial<SfxEntryLike>, fn: (p: SynthPatchLike) => void) => {
      if (!r1[key]) r1[key] = { ...r1.ui_confirm };
      patch(key, fn, { poly: 1, prio: 3, jitter: 0, ...meta });
    };
    cue(CUE_KEYS.seal, { len: 1.9, gap: 0.3, rev: 0.44 }, (p) => {
      playSealWood(p, 0, 1);
      playSealThump(p, 0.004, 1);
      playDeepBronze(p, 0.015, 146.8, 1.1, 0.32);
    });
    cue(CUE_KEYS['seal-ink'], { len: 1.3, gap: 0.3, rev: 0.24 }, (p) => {
      playSealWood(p, 0, 0.9, 0.76);
      playSealThump(p, 0.004, 0.95, 0.86);
      playDeepBronze(p, 0.015, 123.5, 0.75, 0.24);
    });
    cue(CUE_KEYS['seal-small'], { len: 0.7, gap: 0.2, rev: 0.2 }, (p) => {
      playSealWood(p, 0, 0.62, 1.12);
      playSealThump(p, 0.003, 0.45, 1.15);
    });
    cue(CUE_KEYS['motif-qi'], { len: 2.4, gap: 1, rev: 0.4 }, (p) => {
      playSilkWhoosh(p, 0, 320, 1200, 0.42, 0.26);
      playWarDrum(p, 0.08, 0.56, 0.92);
      playDeepBronze(p, 0.14, 146.8, 1.0, 0.26);
      playLowGuqin(p, 0.16, 146.8, 0.9, 0.22);
    });
    cue(CUE_KEYS['motif-shou'], { len: 2.8, gap: 1, rev: 0.42 }, (p) => {
      playDeepBronze(p, 0.16, 164.8, 0.7, 0.22);
      playDeepBronze(p, 0.46, 146.8, 1.35, 0.3);
      playLowGuqin(p, 0.48, 146.8, 1.25, 0.24);
    });
    // 隐草（超柔弱「哈气 / 轻呼」质感）：零高频脆响、慢起柔落、低增益（经 gain: 0.24 走 sfxBus）
    cue(CUE_KEYS['stealth-in'], { bus: 'sfx', len: 0.36, gap: 0.34, rev: 0.06 }, (p) => {
      p.noise({
        k: 'pink',
        flt: 'lowpass',
        fc: 520,
        fc1: 280,
        fct: 0.26,
        t: 0,
        a: 0.06,
        h: 0.05,
        d: 0.24,
        g: 0.24,
      });
      p.noise({
        k: 'pink',
        flt: 'bandpass',
        fc: 760,
        fc1: 480,
        fct: 0.24,
        q: 0.52,
        t: 0.015,
        a: 0.07,
        h: 0.04,
        d: 0.22,
        g: 0.14,
      });
      p.noise({
        k: 'brown',
        flt: 'lowpass',
        fc: 210,
        t: 0,
        a: 0.05,
        d: 0.24,
        g: 0.15,
      });
    });
    // 硬控爆发（击飞 / 眩晕 / 击退 / 聚拢）：沉稳建鼓低频重砸 + 厚铜闷震
    cue('fx_cc_impact', { len: 0.55, gap: 0.16, poly: 2, prio: 2, rev: 0.14, range: 36, jitter: 0.06 }, (p) => {
      playWarDrum(p, 0, 0.72, 1.12);
      playDeepBronze(p, 0.012, 146.8, 0.3, 0.22);
      p.noise({ k: 'pink', flt: 'bandpass', fc: 1450, q: 1.1, t: 0, a: 0.002, d: 0.07, g: 0.24 });
    });
    // 刘娥·青石石化：低沉石印镇封 + 石块凝合沉响
    cue('fx_petrify_hit', { len: 0.52, gap: 0.14, poly: 2, prio: 3, rev: 0.14, range: 40, jitter: 0.05 }, (p) => {
      p.osc({ f: 145, f1: 58, ft: 0.12, a: 0.002, d: 0.28, g: 0.62 });
      playSealThump(p, 0.005, 0.85, 0.78);
      p.noise({ k: 'pink', flt: 'bandpass', fc: 1600, fc1: 720, fct: 0.14, q: 1.8, t: 0.012, a: 0.004, d: 0.14, g: 0.24 });
      playDeepBronze(p, 0.015, 146.8, 0.26, 0.22);
    });
    // 刘娥·石化崩解：三声错落碎岩爆裂 + 碎石洒落
    cue('fx_petrify_break', { len: 0.42, gap: 0.14, poly: 2, prio: 2, rev: 0.12, range: 40, jitter: 0.06 }, (p) => {
      [0, 0.032, 0.068].forEach((t, i) => {
        p.noise({ k: 'white', flt: 'bandpass', fc: 2000 + i * 900, q: 1.8, t, a: 0.001, d: 0.055, g: 0.3 - i * 0.06 });
      });
      p.noise({ k: 'pink', flt: 'bandpass', fc: 1100, fc1: 380, fct: 0.2, q: 1.1, t: 0.01, a: 0.004, d: 0.22, g: 0.26 });
      p.osc({ f: 195, f1: 72, ft: 0.08, t: 0, a: 0.002, d: 0.12, g: 0.28 });
    });
    // 苏轼·赤壁墨封：泼墨顿笔声 + 低弦定格
    cue('fx_ink_seal', { len: 0.46, gap: 0.14, poly: 2, prio: 3, rev: 0.18, range: 40, jitter: 0.05 }, (p) => {
      p.noise({ k: 'pink', flt: 'bandpass', fc: 1450, fc1: 420, fct: 0.18, q: 1.2, t: 0, a: 0.005, d: 0.18, g: 0.32 });
      playLowGuqin(p, 0.01, 146.8, 0.26, 0.24);
    });
    // 轻功腾空起势：衣袂御风上扬呼啸（去风铃点缀）
    cue('fx_qinggong_soar', { len: 0.48, gap: 0.2, poly: 2, prio: 3, rev: 0.16, range: 42, jitter: 0.05 }, (p) => {
      p.noise({ k: 'pink', flt: 'bandpass', fc: 420, fc1: 1850, fct: 0.24, q: 1.3, t: 0, a: 0.015, h: 0.08, d: 0.2, g: 0.28 });
      p.osc({ w: 'sine', f: 120, f1: 195, ft: 0.14, t: 0, a: 0.02, d: 0.16, g: 0.14 });
    });
    // 塔后甘露拾取：温润碧泉涌流呼吸（去石磬双音）
    cue('fx_dew_pickup', { len: 0.44, gap: 0.15, poly: 2, prio: 3, rev: 0.18, range: 36, jitter: 0.04 }, (p) => {
      p.noise({ k: 'pink', flt: 'bandpass', fc: 420, fc1: 920, fct: 0.22, q: 0.9, t: 0, a: 0.02, d: 0.22, g: 0.24 });
      playLowGuqin(p, 0.02, 196, 0.24, 0.18);
    });
  }

  // 空间：活动混音器换「收紧实战声场」冲激响应，并联「城阙」短混响（离线混音器不经过 attach，保持原样）
  if (r1) {
    const crowdGuards: [string, number, number][] = [
      ['minion_swing', 0.22, 1],
      ['minion_melee_hit', 0.24, 1],
      ['minion_ranged_launch', 0.24, 1],
      ['minion_ranged_hit', 0.24, 1],
      ['coin', 0.28, 1],
      ['fx_gold_gain', 0.35, 1],
      ['fx_hit_physical', 0.16, 2],
      ['fx_hit_magic', 0.16, 2],
    ];
    for (const [k, minGap, maxPoly] of crowdGuards) {
      const e = r1[k];
      if (!e) continue;
      if (typeof e.gap !== 'number' || e.gap < minGap) e.gap = minGap;
      e.poly = maxPoly;
    }
  }
  const space = installTangSongSpace(mixer);
  liveMixer = mixer;

  const totalSfxCount = r1 ? Object.keys(r1).length : 0;
  const unpatchedKeys = r1 ? Object.keys(r1).filter((k) => !patchedKeys.has(k)) : [];

  mixer.__tsAudioDebug = () => ({
    mode: 'recorded-bgm-procedural-sfx',
    bgmMode: 'recorded-shuffle',
    sfxMode: 'procedural-tangsong',
    totalSfxCount,
    patchedSfxCount: patchedKeys.size,
    unpatchedCount: unpatchedKeys.length,
    unpatchedKeys,
    space,
  });
}

export type TangSongCue = 'seal' | 'seal-ink' | 'seal-small' | 'motif-qi' | 'motif-shou' | 'stealth-in';

const CUE_KEYS: Record<TangSongCue, string> = {
  seal: 'cue_seal',
  'seal-ink': 'cue_seal_ink',
  'seal-small': 'cue_seal_small',
  'motif-qi': 'cue_motif_qi',
  'motif-shou': 'cue_motif_shou',
  'stealth-in': 'cue_stealth_in',
};

let liveMixer: AudioMixerLike | null = null;

/**
 * 表现层的听觉落款：朱印三声与「唐宋动机」起 / 收。动机与其余音效一样固定 D 宫。
 * 活动混音器未就绪（还没有用户手势、页面在后台）时静默返回；响的时候让 BGM 闪避约 6dB / 0.8s。
 */
export function playTangSongCue(cue: TangSongCue): void {
  const mixer = liveMixer;
  if (!mixer?.ctx || mixer.ctx.state !== 'running') return;
  if (typeof document !== 'undefined' && document.hidden) return;
  try {
    const opts = cue === 'stealth-in' ? { gain: 0.24 } : undefined;
    if (!mixer.play(CUE_KEYS[cue], opts)) return;
    if (cue !== 'seal-small' && cue !== 'stealth-in') mixer.duck?.(0.5, 0.8);
  } catch {
    // 听觉落款不是必需品：出错就不响
  }
}
