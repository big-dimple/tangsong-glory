/**
 * tangsongPrologue.ts — 《唐宋荣耀》30 秒故事背景与时代风云开场序幕电影
 *
 * 参考《唐宋牌》山河序幕的电影级架构，为《唐宋荣耀》5v5 汴京演武量身打造 30.0 秒五幕连续诗画影像：
 *   第一幕 (0.0–6.2s)   宣纸初墨 · 六百年风云（大唐铁骑未冷，两宋风雅犹存，汴京重逢）
 *   第二幕 (6.2–13.8s)  万里山河 · 汴河三路（618–1162 历代年表流动，盛唐青玉与赤壁朱红隔河列阵）
 *   第三幕 (13.8–21.8s) 六将聚义 · 锋芒入阵（水墨剑气破雾，秦琼/文成公主/花蕊夫人/刘娥/苏轼/辛弃疾依次点亮）
 *   第四幕 (21.8–24.4s) 敛息收卷 · 蓄势（无字静息留白，画轴收拢为一线金辉）
 *   第五幕 (24.4–30.0s) 霁光开卷 · 演武落印（朱砂「演武」御印镇落，请点将出征）
 */
import { HEROES, type HeroId } from '../config/heroes';
import { setGlobalPrologueIsolated } from '../audio/tangsongAudio';
import { TangSongPrologueAudio } from '../audio/tangsongPrologueAudio';
import { TangSongPrologueRenderer } from '../visuals/tangsongPrologueRenderer';
import { prefersReducedMotion } from './tangsongMotion';
import '../styles/tangsong-prologue.css';

export const STORY_PROLOGUE_DURATION_SEC = 30.0;
export const MAX_PROLOGUE_FRAME_DT_SEC = 0.08;
const SESSION_SEEN_KEY = 'tsry-prologue-session-v1';

/** Clamp per-frame timeline advance so slow frames or screenshot stalls never teleport across Act I. */
export function clampPrologueStepDt(wallDtSec: number): number {
  if (!Number.isFinite(wallDtSec)) return 1 / 60;
  return Math.min(MAX_PROLOGUE_FRAME_DT_SEC, Math.max(0.001, wallDtSec));
}

export interface PrologueSlotSpec {
  enter: number;
  leave: number;
  text: string;
  kind?: 'primary' | 'secondary' | 'question' | 'dawn';
}

export interface PrologueActSpec {
  index: 1 | 2 | 3 | 4 | 5;
  id: 'paper' | 'landscape' | 'heroes' | 'silence' | 'dawn';
  start: number;
  end: number;
  layout: 'center' | 'lower' | 'silent' | 'dawn';
  eyebrow: string;
  whisper?: string;
  slotA: PrologueSlotSpec | null;
  slotB: PrologueSlotSpec | null;
}

/** 六位唐宋名士按历史年代先后依次登场（数据源自 heroes.ts 唯一真相源） */
const CHRONO_HERO_IDS: readonly HeroId[] = [
  'qinqiong',
  'wencheng',
  'huarui',
  'liue',
  'sushi',
  'xinqiji',
];

export const PROLOGUE_HERO_ROSTER = CHRONO_HERO_IDS.map((id, idx) => {
  const hero = HEROES[id];
  return {
    id,
    name: hero.name,
    title: hero.title,
    era: hero.era,
    avatar: hero.assets.avatar,
    enterAt: +(14.6 + idx * 1.05).toFixed(2),
  };
});

export const STORY_PROLOGUE_ACTS: readonly PrologueActSpec[] = [
  {
    index: 1,
    id: 'paper',
    start: 0.0,
    end: 6.2,
    layout: 'center',
    eyebrow: '唐宋六百年 · 汴京卷首',
    whisper: '轻点画卷可抚琴起墨 · 长按屏幕可凝神慢赏',
    slotA: {
      enter: 0.7,
      leave: 5.65,
      text: '大唐铁骑未冷，两宋风雅犹存。',
      kind: 'primary',
    },
    slotB: {
      enter: 2.95,
      leave: 5.8,
      text: '六百年英雄气，\n终在汴京演武场跨代重逢。',
      kind: 'secondary',
    },
  },
  {
    index: 2,
    id: 'landscape',
    start: 6.2,
    end: 13.8,
    layout: 'lower',
    eyebrow: '万里山河 · 汴河三路',
    whisper: '轻移目光牵引山岚 · 轻点河面抚琴起涟',
    slotA: {
      enter: 6.85,
      leave: 10.1,
      text: '长安风雪照玄甲，\n汴河烟雨映重檐箭楼。',
      kind: 'primary',
    },
    slotB: {
      enter: 10.45,
      leave: 13.45,
      text: '三路御道，一水相隔，\n盛唐青玉与赤壁朱红隔河列阵。',
      kind: 'question',
    },
  },
  {
    index: 3,
    id: 'heroes',
    start: 13.8,
    end: 21.8,
    layout: 'lower',
    eyebrow: '六位名士 · 锋芒入阵',
    slotA: {
      enter: 14.35,
      leave: 17.65,
      text: '玄甲冲阵，凤矢穿云，惊鸿剑舞；\n凤诏定局，赤壁惊涛，单骑破营。',
      kind: 'primary',
    },
    slotB: {
      enter: 18.0,
      leave: 21.4,
      text: '六代名士齐聚汴梁，\n五对五演武，唯破社稷玉玺定胜负。',
      kind: 'secondary',
    },
  },
  {
    index: 4,
    id: 'silence',
    start: 21.8,
    end: 24.4,
    layout: 'silent',
    eyebrow: '',
    slotA: null,
    slotB: null,
  },
  {
    index: 5,
    id: 'dawn',
    start: 24.4,
    end: STORY_PROLOGUE_DURATION_SEC,
    layout: 'dawn',
    eyebrow: '唐宋荣耀 · 汴京开卷',
    slotA: {
      enter: 24.85,
      leave: 29.4,
      text: '千年风云，尽入一局。',
      kind: 'dawn',
    },
    slotB: {
      enter: 26.15,
      leave: 29.5,
      text: '少侠，请点将出征。',
      kind: 'question',
    },
  },
];

export interface StoryPrologueFrame {
  t: number;
  progress: number;
  act: PrologueActSpec;
  inkMode: 'dark' | 'light';
  showEyebrow: boolean;
  slotAState: 'hidden' | 'shown' | 'leaving';
  slotBState: 'hidden' | 'shown' | 'leaving';
  showHeroes: boolean;
  litHeroCount: number;
  sealStamped: boolean;
  counterText: string;
  showCounter: boolean;
  showSkip: boolean;
}

const ERA_STOPS = [
  { year: 618, label: '长安 · 建唐' },
  { year: 641, label: '吐蕃 · 和亲' },
  { year: 713, label: '长安 · 盛唐' },
  { year: 907, label: '五代 · 烽烟' },
  { year: 934, label: '蜀川 · 花蕊' },
  { year: 960, label: '汴梁 · 建宋' },
  { year: 1022, label: '垂帘 · 定鼎' },
  { year: 1082, label: '黄州 · 赤壁' },
  { year: 1162, label: '江南 · 破营' },
] as const;

function eraLabelForYear(year: number): string {
  let label: string = ERA_STOPS[0].label;
  for (const stop of ERA_STOPS) {
    if (year >= stop.year) label = stop.label;
    else break;
  }
  return label;
}

function slotState(slot: PrologueSlotSpec | null, t: number): 'hidden' | 'shown' | 'leaving' {
  if (!slot) return 'hidden';
  if (t < slot.enter) return 'hidden';
  if (t < slot.leave) return 'shown';
  return 'leaving';
}

/** Pure deterministic evaluator for any timestamp `tSec` in [0..30]. */
export function evaluateStoryPrologueFrame(tSec: number): StoryPrologueFrame {
  const t = Math.max(0, Math.min(STORY_PROLOGUE_DURATION_SEC, Number.isFinite(tSec) ? tSec : 0));
  let act = STORY_PROLOGUE_ACTS[STORY_PROLOGUE_ACTS.length - 1];
  for (const candidate of STORY_PROLOGUE_ACTS) {
    if (t < candidate.end) {
      act = candidate;
      break;
    }
  }

  // Flip typography atomically right as the pine-soot wash spans the full central line (2.24s)
  const inkMode: 'dark' | 'light' = t < 2.24 ? 'dark' : 'light';
  const showEyebrow =
    act.id !== 'silence' &&
    !!act.eyebrow &&
    (act.id === 'dawn' ? t >= 24.65 && t < 29.5 : t >= act.start + 0.25 && t < act.end - 0.35);

  const showHeroes = act.id === 'heroes' && t >= 14.45 && t < 21.55;
  let litHeroCount = 0;
  if (showHeroes) {
    for (const hero of PROLOGUE_HERO_ROSTER) {
      if (t >= hero.enterAt) litHeroCount++;
    }
  }

  const sealStamped = act.id === 'dawn' && t >= 25.15 && t < 29.65;

  let counterText = '';
  let showCounter = act.id !== 'silence';
  if (act.id === 'paper') {
    counterText = '公元 618 · 长安启唐';
    showCounter = t >= 0.45 && t < 5.95;
  } else if (act.id === 'landscape') {
    const p = Math.max(0, Math.min(1, (t - 6.2) / 7.2));
    const yr = Math.round(618 + (1162 - 618) * p);
    counterText = `公元 ${yr} · ${eraLabelForYear(yr)}`;
    showCounter = t < 13.55;
  } else if (act.id === 'heroes') {
    counterText = '六将齐鸣 · 5v5 汴京对弈';
    showCounter = t >= 14.1 && t < 21.55;
  } else if (act.id === 'dawn') {
    counterText = '公元 618—1162 · 演武启阵';
    showCounter = t >= 24.75 && t < 29.55;
  }

  return {
    t,
    progress: t / STORY_PROLOGUE_DURATION_SEC,
    act,
    inkMode,
    showEyebrow,
    slotAState: slotState(act.slotA, t),
    slotBState: slotState(act.slotB, t),
    showHeroes,
    litHeroCount,
    sealStamped,
    counterText,
    showCounter,
    showSkip: t >= 0.85,
  };
}

let activePrologueDispose: (() => void) | undefined;
let activePrologueVisible = false;

export function isStoryPrologueActive(): boolean {
  return activePrologueVisible;
}

export function hasSeenPrologueInSession(storage?: Pick<Storage, 'getItem'>): boolean {
  try {
    const store = storage ?? globalThis.sessionStorage;
    return store?.getItem(SESSION_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function markPrologueSeenInSession(storage?: Pick<Storage, 'setItem'>): void {
  try {
    const store = storage ?? globalThis.sessionStorage;
    store?.setItem(SESSION_SEEN_KEY, '1');
  } catch {
    /* Private browsing storage restriction is harmless. */
  }
}

export function resetPrologueSessionForTests(storage?: Pick<Storage, 'removeItem'>): void {
  try {
    const store = storage ?? globalThis.sessionStorage;
    store?.removeItem(SESSION_SEEN_KEY);
  } catch {
    /* Ignore. */
  }
}

export function shouldAutoPlayStoryPrologue(
  reducedMotion = prefersReducedMotion(),
  search = typeof location !== 'undefined' ? location.search : '',
  isWebdriver = typeof navigator !== 'undefined' && Boolean(navigator.webdriver),
  storage?: Pick<Storage, 'getItem'>,
): boolean {
  const params = new URLSearchParams(search);
  if (params.get('prologue') === '0' || params.has('quick') || params.get('skipmenu') === '1') return false;
  if (params.get('prologue') === '1') return true;
  if (reducedMotion) return false;
  if (isWebdriver) return false;
  return !hasSeenPrologueInSession(storage);
}

export interface PlayStoryPrologueOptions {
  reducedMotion?: boolean;
  /** Explicit replay from lobby button shows a serene static calligraphy scroll even under reducedMotion. */
  explicitReplay?: boolean;
  /** Optional custom duration override for fast tests. */
  durationSec?: number;
  /** Optional frozen timestamp preview (seconds) for visual QA. */
  holdTimeSec?: number;
  /** Optional BGM isolation hook so recorded BGM ducks cleanly during the 30s movie. */
  setBgmIsolated?: (isolated: boolean) => void;
  /** Effective audio gain [0..1] derived from user master/music/sfx settings. */
  audioGain?: number;
  /** Fired right as close begins while the prologue veil is still opaque, preventing Lobby flash. */
  onBeforeClose?: (outcome: StoryPrologueOutcome) => void;
}

export type StoryPrologueOutcome = 'completed' | 'skipped';

function createClosedCanvasHost(): { host: HTMLDivElement; canvas: HTMLCanvasElement } {
  const host = document.createElement('div');
  host.className = 'ts-prologue-canvas-host';
  host.setAttribute('aria-hidden', 'true');
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'width:100%;height:100%;display:block;pointer-events:none;';
  if (typeof host.attachShadow === 'function') {
    const shadow = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent =
      ':host{pointer-events:none!important}canvas{width:100%;height:100%;display:block;pointer-events:none!important}';
    shadow.append(style, canvas);
  } else {
    host.append(canvas);
  }
  return { host, canvas };
}

function resolveDefaultPrologueGain(): number {
  try {
    const moba = (window as { __moba?: { settings?: { masterVolume?: number; musicVolume?: number; sfxVolume?: number } } }).__moba;
    const s = moba?.settings;
    if (!s) return 0.72;
    const master = typeof s.masterVolume === 'number' ? s.masterVolume : 0.85;
    const body = Math.max(
      typeof s.musicVolume === 'number' ? s.musicVolume : 0.6,
      typeof s.sfxVolume === 'number' ? s.sfxVolume : 0.8,
    );
    return Math.max(0, Math.min(1, master * body));
  } catch {
    return 0.72;
  }
}

function defaultSetBgmIsolated(isolated: boolean): void {
  try {
    setGlobalPrologueIsolated(isolated);
    const music = (
      window as { __moba?: { audio?: { music?: { setPrologueIsolated?: (on: boolean) => void } } } }
    ).__moba?.audio?.music;
    music?.setPrologueIsolated?.(isolated);
  } catch {
    /* Optional hook. */
  }
}

export function stopActivePrologue(): void {
  activePrologueDispose?.();
  activePrologueDispose = undefined;
  activePrologueVisible = false;
}

/**
 * Play the 30-second 《唐宋荣耀》 Ink-Wash Wuxia Story & Era Prologue cinema.
 */
export function playStoryPrologue(options: PlayStoryPrologueOptions = {}): Promise<StoryPrologueOutcome> {
  if (typeof document === 'undefined' || !document.body) {
    return Promise.resolve('skipped');
  }

  activePrologueDispose?.();
  activePrologueDispose = undefined;

  if (typeof options.holdTimeSec !== 'number') {
    markPrologueSeenInSession();
  }

  const reduced = Boolean(options.reducedMotion ?? prefersReducedMotion());
  if (reduced && !options.explicitReplay && typeof options.holdTimeSec !== 'number') {
    options.onBeforeClose?.('skipped');
    return Promise.resolve('skipped');
  }

  // Serene static calligraphy scroll when explicitly replayed with motion disabled
  if (reduced && options.explicitReplay && typeof options.holdTimeSec !== 'number') {
    return new Promise<StoryPrologueOutcome>((resolve) => {
      const root = document.createElement('div');
      root.className = 'ts-prologue is-visible is-static';
      root.setAttribute('role', 'dialog');
      root.setAttribute('aria-modal', 'true');
      root.setAttribute('aria-label', '唐宋荣耀 · 山河序幕');
      const card = document.createElement('article');
      card.className = 'ts-prologue-static';
      const title = document.createElement('h2');
      title.textContent = '山河演武 · 唐宋荣耀';
      const p1 = document.createElement('p');
      p1.textContent = '大唐铁骑未冷，两宋风雅犹存。长安风雪照玄甲，汴河烟雨映重檐箭楼。';
      const p2 = document.createElement('p');
      p2.textContent =
        '秦琼、文成公主、花蕊夫人、刘娥、苏轼、辛弃疾——六代名士齐聚汴梁，三路御道，五对五演武，唯破社稷玉玺定胜负。';
      const p3 = document.createElement('p');
      p3.textContent = '千年风云，尽入一局。少侠，请点将出征。';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.ui = 'prologue/skip';
      btn.textContent = '落印出征';
      card.append(title, p1, p2, p3, btn);
      root.append(card);
      document.body.append(root);
      activePrologueVisible = true;
      btn.focus({ preventScroll: true });

      let done = false;
      const finish = (outcome: StoryPrologueOutcome) => {
        if (done) return;
        done = true;
        window.removeEventListener('keydown', onKey, true);
        if (activePrologueDispose === cancel) activePrologueDispose = undefined;
        activePrologueVisible = false;
        options.onBeforeClose?.(outcome);
        root.remove();
        resolve(outcome);
      };
      const onKey = (e: KeyboardEvent) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
          finish('completed');
        } else if (e.key === 'Tab') {
          btn.focus({ preventScroll: true });
        }
      };
      const cancel = () => finish('skipped');
      activePrologueDispose = cancel;
      btn.onclick = () => finish('completed');
      window.addEventListener('keydown', onKey, true);
    });
  }

  return new Promise<StoryPrologueOutcome>((resolve) => {
    const durationSec = Math.max(2.0, options.durationSec ?? STORY_PROLOGUE_DURATION_SEC);
    const timeRatio = STORY_PROLOGUE_DURATION_SEC / durationSec;
    const isHoldPreview = typeof options.holdTimeSec === 'number';
    const setBgmIsolated = options.setBgmIsolated ?? defaultSetBgmIsolated;

    const soundstage = new TangSongPrologueAudio();
    if (!isHoldPreview) {
      setBgmIsolated(true);
      soundstage.start(options.audioGain ?? resolveDefaultPrologueGain());
    }

    const root = document.createElement('div');
    root.className = 'ts-prologue';
    root.dataset.inkMode = 'dark';
    root.setAttribute('role', 'region');
    root.setAttribute('aria-label', '唐宋荣耀开场序幕');

    const { host: canvasHost, canvas } = createClosedCanvasHost();
    const renderer = new TangSongPrologueRenderer(canvas);

    const overlay = document.createElement('div');
    overlay.className = 'ts-prologue-overlay';

    const topBar = document.createElement('div');
    topBar.className = 'ts-prologue-top';
    const eyebrowEl = document.createElement('span');
    eyebrowEl.className = 'ts-prologue-eyebrow';
    const skipBtn = document.createElement('button');
    skipBtn.type = 'button';
    skipBtn.className = 'ts-prologue-skip';
    skipBtn.dataset.ui = 'prologue/skip';
    skipBtn.textContent = '跳过序幕';
    skipBtn.setAttribute('aria-label', '跳过开场序幕，直接进入选将');
    topBar.append(eyebrowEl, skipBtn);

    const stageEl = document.createElement('div');
    stageEl.className = 'ts-prologue-stage';

    const sealEl = document.createElement('span');
    sealEl.className = 'ts-prologue-seal';
    sealEl.setAttribute('aria-hidden', 'true');
    sealEl.textContent = '演武';

    const slotAEl = document.createElement('div');
    slotAEl.className = 'ts-prologue-slot';
    const lineAEl = document.createElement('p');
    lineAEl.className = 'ts-prologue-line';
    slotAEl.append(lineAEl);

    const slotBEl = document.createElement('div');
    slotBEl.className = 'ts-prologue-slot';
    const lineBEl = document.createElement('p');
    lineBEl.className = 'ts-prologue-line';
    slotBEl.append(lineBEl);

    const heroesEl = document.createElement('div');
    heroesEl.className = 'ts-prologue-heroes';
    const heroChips = PROLOGUE_HERO_ROSTER.map((hero) => {
      const chip = document.createElement('div');
      chip.className = 'ts-prologue-hero-chip';
      const ava = document.createElement('img');
      ava.className = 'ts-prologue-hero-ava';
      ava.src = hero.avatar;
      ava.alt = '';
      ava.draggable = false;
      const meta = document.createElement('div');
      meta.className = 'ts-prologue-hero-meta';
      const strong = document.createElement('strong');
      strong.textContent = hero.name;
      const span = document.createElement('span');
      span.textContent = hero.title;
      meta.append(strong, span);
      chip.append(ava, meta);
      heroesEl.append(chip);
      return chip;
    });

    stageEl.append(sealEl, slotAEl, slotBEl, heroesEl);

    const bottomBar = document.createElement('div');
    bottomBar.className = 'ts-prologue-bottom';
    const whisperEl = document.createElement('span');
    whisperEl.className = 'ts-prologue-whisper';
    const counterEl = document.createElement('span');
    counterEl.className = 'ts-prologue-counter';
    bottomBar.append(whisperEl, counterEl);

    const progressTrack = document.createElement('div');
    progressTrack.className = 'ts-prologue-progress';
    const progressFill = document.createElement('div');
    progressFill.className = 'ts-prologue-progress-fill';
    progressTrack.append(progressFill);

    overlay.append(topBar, stageEl, bottomBar);
    root.append(canvasHost, overlay, progressTrack);
    document.body.append(root);
    activePrologueVisible = true;
    if (isHoldPreview) {
      root.classList.add('is-visible', 'is-instant');
    } else {
      requestAnimationFrame(() => root.classList.add('is-visible'));
    }

    let finished = false;
    let removed = false;
    let settled = false;
    let closeTimer: ReturnType<typeof setTimeout> | undefined;
    let rafId = 0;
    const settle = (outcome: StoryPrologueOutcome) => {
      if (settled) return;
      settled = true;
      resolve(outcome);
    };
    let lastNow = performance.now();
    let elapsedWall = 0;
    let canonicalT = isHoldPreview ? Math.max(0, Math.min(STORY_PROLOGUE_DURATION_SEC, options.holdTimeSec!)) : 0;

    let ptrX = 0.5;
    let ptrY = 0.5;
    let targetPtrX = 0.5;
    let targetPtrY = 0.5;
    let clickU = 0.5;
    let clickV = 0.5;
    let clickPulse = 0;
    let pointerDown = false;
    let pointerDownAt = 0;
    let holding = false;
    let holdWeight = 0;
    let whisperDismissed = false;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;

    let lastLineA = '';
    let lastLineB = '';
    let lastEyebrow = '';
    let lastCounter = '';
    let lastWhisper = '';

    const resetIdle = () => {
      root.classList.remove('is-idle');
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        if (!finished && !isHoldPreview) root.classList.add('is-idle');
      }, 2400);
    };
    resetIdle();

    const detachListeners = (keepKeyShield = false) => {
      cancelAnimationFrame(rafId);
      clearTimeout(idleTimer);
      window.removeEventListener('resize', onResize);
      if (!keepKeyShield) window.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('visibilitychange', onVisibility);
      root.removeEventListener('pointermove', onPointerMove);
      root.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };

    const finish = (outcome: StoryPrologueOutcome) => {
      if (finished) return;
      finished = true;
      // Keep capture-phase keydown shield attached during the 240–340ms closing fade so stray
      // Enter/Space/Escape presses cannot accidentally lock a hero or leave Hero Select.
      detachListeners(true);

      // Swap underlying screen (e.g. Lobby -> Hero Select) while prologue veil is still 100% opaque.
      options.onBeforeClose?.(outcome);

      if (!isHoldPreview) {
        soundstage.handoff(outcome === 'skipped' ? 0.35 : 0.85);
        if (options.explicitReplay) setBgmIsolated(false);
      }

      if (outcome === 'skipped') root.classList.add('is-fast-close');
      root.classList.add('is-closing');
      closeTimer = setTimeout(() => {
        closeTimer = undefined;
        if (removed) return;
        removed = true;
        window.removeEventListener('keydown', onKeyDown, true);
        if (activePrologueDispose === cancelImmediate) activePrologueDispose = undefined;
        activePrologueVisible = false;
        renderer.dispose();
        root.remove();
        if (!isHoldPreview && !options.explicitReplay) setBgmIsolated(false);
        settle(outcome);
      }, outcome === 'skipped' ? 260 : 360);
    };

    const cancelImmediate = () => {
      if (removed) return;
      finished = true;
      removed = true;
      clearTimeout(closeTimer);
      closeTimer = undefined;
      detachListeners(false);
      if (activePrologueDispose === cancelImmediate) activePrologueDispose = undefined;
      activePrologueVisible = false;
      soundstage.disposeImmediate();
      if (!isHoldPreview) setBgmIsolated(false);
      renderer.dispose();
      root.remove();
      settle('skipped');
    };
    activePrologueDispose = cancelImmediate;

    const onResize = () => renderer.resize();
    const onVisibility = () => {
      soundstage.setSuspended(document.hidden);
      if (!document.hidden) lastNow = performance.now();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (finished) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      soundstage.resumeIfNeeded();
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        finish('skipped');
        return;
      }
      if (event.key === 'Tab') {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!skipBtn.disabled) skipBtn.focus({ preventScroll: true });
        return;
      }
      if ((event.key === 'Enter' || event.key === ' ') && document.activeElement === skipBtn && !skipBtn.disabled) {
        event.preventDefault();
        event.stopImmediatePropagation();
        finish('skipped');
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const onPointerMove = (event: PointerEvent) => {
      resetIdle();
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      targetPtrX = Math.max(0, Math.min(1, event.clientX / vw));
      targetPtrY = Math.max(0, Math.min(1, event.clientY / vh));
    };
    const onPointerDown = (event: PointerEvent) => {
      resetIdle();
      soundstage.resumeIfNeeded();
      if (event.target instanceof Element && event.target.closest('button')) return;
      pointerDown = true;
      pointerDownAt = performance.now();
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      clickU = Math.max(0, Math.min(1, event.clientX / vw));
      clickV = Math.max(0, Math.min(1, event.clientY / vh));
      targetPtrX = clickU;
      targetPtrY = clickV;
      clickPulse = 1.0;
      whisperDismissed = true;
      soundstage.playInteractivePluck(clickU);
    };
    const onPointerUp = () => {
      pointerDown = false;
      holding = false;
    };

    skipBtn.onclick = (event) => {
      event.stopPropagation();
      finish('skipped');
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('visibilitychange', onVisibility);
    root.addEventListener('pointermove', onPointerMove, { passive: true });
    root.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    const applyDom = (frame: StoryPrologueFrame) => {
      if (root.dataset.inkMode !== frame.inkMode) root.dataset.inkMode = frame.inkMode;
      stageEl.dataset.layout = frame.act.layout;
      stageEl.classList.toggle('is-silent', frame.act.layout === 'silent');

      if (frame.act.eyebrow && frame.act.eyebrow !== lastEyebrow) {
        lastEyebrow = frame.act.eyebrow;
        eyebrowEl.textContent = frame.act.eyebrow;
      }
      eyebrowEl.classList.toggle('is-on', frame.showEyebrow);
      skipBtn.classList.toggle('is-on', frame.showSkip);
      skipBtn.disabled = !frame.showSkip;
      skipBtn.tabIndex = frame.showSkip ? 0 : -1;

      const syncSlot = (
        slotEl: HTMLElement,
        lineEl: HTMLElement,
        spec: PrologueSlotSpec | null,
        state: 'hidden' | 'shown' | 'leaving',
        isA: boolean,
      ) => {
        if (!spec) {
          slotEl.classList.remove('is-shown', 'is-leaving', 'is-secondary', 'is-question', 'is-dawn');
          return;
        }
        const prev = isA ? lastLineA : lastLineB;
        if (prev !== spec.text) {
          if (isA) lastLineA = spec.text;
          else lastLineB = spec.text;
          lineEl.textContent = spec.text;
        }
        slotEl.classList.toggle('is-secondary', spec.kind === 'secondary');
        slotEl.classList.toggle('is-question', spec.kind === 'question');
        slotEl.classList.toggle('is-dawn', spec.kind === 'dawn');
        slotEl.classList.toggle('is-shown', state === 'shown');
        slotEl.classList.toggle('is-leaving', state === 'leaving');
      };

      syncSlot(slotAEl, lineAEl, frame.act.slotA, frame.slotAState, true);
      syncSlot(slotBEl, lineBEl, frame.act.slotB, frame.slotBState, false);

      heroesEl.classList.toggle('is-on', frame.showHeroes);
      for (let i = 0; i < heroChips.length; i++) {
        heroChips[i].classList.toggle('is-lit', i < frame.litHeroCount);
      }

      sealEl.classList.toggle('is-stamped', frame.sealStamped);

      if (frame.counterText && frame.counterText !== lastCounter) {
        lastCounter = frame.counterText;
        counterEl.textContent = frame.counterText;
      }
      counterEl.classList.toggle('is-on', frame.showCounter);

      const whisper = holding
        ? '凝神慢赏中 · 松手恢复流速'
        : !whisperDismissed && frame.act.whisper && frame.t >= frame.act.start + 0.45 && frame.t < frame.act.end - 0.8
          ? frame.act.whisper
          : '';
      if (whisper && whisper !== lastWhisper) {
        lastWhisper = whisper;
        whisperEl.textContent = whisper;
      }
      whisperEl.classList.toggle('is-on', Boolean(whisper));

      progressFill.style.width = `${(frame.progress * 100).toFixed(2)}%`;
    };

    const tick = (now: number) => {
      if (finished) return;
      const wallDt = Math.min(1.0, Math.max(0.001, (now - lastNow) / 1000));
      const stepDt = clampPrologueStepDt(wallDt);
      const dampDt = Math.min(0.05, stepDt);
      lastNow = now;

      if (!document.hidden) {
        holding = pointerDown && now - pointerDownAt > 220;
        const holdTarget = holding ? 1 : 0;
        holdWeight += (holdTarget - holdWeight) * (1 - Math.exp(-7 * dampDt));
        const timeScale = 1 - 0.65 * holdWeight;

        elapsedWall += stepDt;
        canonicalT = Math.min(STORY_PROLOGUE_DURATION_SEC, canonicalT + stepDt * timeScale * timeRatio);

        const mr = 1 - Math.exp(-5 * dampDt);
        ptrX += (targetPtrX - ptrX) * mr;
        ptrY += (targetPtrY - ptrY) * mr;
        if (clickPulse > 0.001) {
          clickPulse = Math.max(0, clickPulse - stepDt * 0.95);
        }

        const frame = evaluateStoryPrologueFrame(canonicalT);
        applyDom(frame);
        soundstage.update(canonicalT, holdWeight);
        renderer.render(
          {
            t: canonicalT,
            realTime: elapsedWall,
            ptrX,
            ptrY,
            clickU,
            clickV,
            clickPulse,
            holdWeight,
          },
          now,
        );

        if (canonicalT >= STORY_PROLOGUE_DURATION_SEC) {
          finish('completed');
          return;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    const initialFrame = evaluateStoryPrologueFrame(canonicalT);
    applyDom(initialFrame);
    renderer.render(
      { t: canonicalT, realTime: canonicalT, ptrX: 0.5, ptrY: 0.5, clickU: 0.5, clickV: 0.5, clickPulse: 0, holdWeight: 0 },
      lastNow,
    );

    if (isHoldPreview) {
      settle('completed');
      return;
    }
    rafId = requestAnimationFrame(tick);
  });
}

export function installPrologueDebugHandle(): void {
  if (typeof window === 'undefined') return;
  (window as { __tsPrologue?: unknown }).__tsPrologue = {
    durationSec: STORY_PROLOGUE_DURATION_SEC,
    evaluate: evaluateStoryPrologueFrame,
    play: (opts?: PlayStoryPrologueOptions) => playStoryPrologue({ explicitReplay: true, ...opts }),
    preview: (tSec: number) => playStoryPrologue({ holdTimeSec: tSec }),
    stop: stopActivePrologue,
  };
}
