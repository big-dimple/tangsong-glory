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

export interface EraBannerState {
  visible: boolean;
  prominent: boolean;
  yearText: string;
  chop: string;
  dynasty: string;
  sub: string;
  stopIndex: number;
}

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
  eraBanner: EraBannerState;
  counterText: string;
  showCounter: boolean;
  showSkip: boolean;
}

const ERA_STOPS = [
  { year: 618, chop: '唐', dynasty: '大唐初启', label: '武德建唐 · 长安风雪' },
  { year: 641, chop: '唐', dynasty: '贞观长风', label: '文成和亲 · 丝路入藏' },
  { year: 713, chop: '唐', dynasty: '开元盛世', label: '玄甲铁骑 · 万邦来朝' },
  { year: 907, chop: '五代', dynasty: '五代烽烟', label: '乱世争锋 · 群雄逐鹿' },
  { year: 934, chop: '五代', dynasty: '锦官花蕊', label: '蜀川惊鸿 · 剑气凌云' },
  { year: 960, chop: '宋', dynasty: '大宋定鼎', label: '陈桥建宋 · 汴京初开' },
  { year: 1022, chop: '宋', dynasty: '天圣垂帘', label: '凤诏安澜 · 社稷如磐' },
  { year: 1082, chop: '宋', dynasty: '元丰赤壁', label: '大江东去 · 诗剑风流' },
  { year: 1162, chop: '宋', dynasty: '绍兴破营', label: '铁马冰河 · 沙场点兵' },
] as const;

function eraStopForYear(year: number): { index: number; stop: (typeof ERA_STOPS)[number] } {
  let idx = 0;
  for (let i = 0; i < ERA_STOPS.length; i++) {
    if (year >= ERA_STOPS[i].year) idx = i;
    else break;
  }
  return { index: idx, stop: ERA_STOPS[idx] };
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

  let eraBanner: EraBannerState = {
    visible: false,
    prominent: false,
    yearText: '',
    chop: '唐',
    dynasty: '',
    sub: '',
    stopIndex: -1,
  };
  let counterText = '';
  let showCounter = act.id !== 'silence';

  if (act.id === 'paper') {
    const visible = t >= 0.45 && t < 5.95;
    eraBanner = {
      visible,
      prominent: false,
      yearText: '公元 618',
      chop: ERA_STOPS[0].chop,
      dynasty: ERA_STOPS[0].dynasty,
      sub: ERA_STOPS[0].label,
      stopIndex: 0,
    };
    counterText = '公元 618 · 长安启唐';
    showCounter = visible;
  } else if (act.id === 'landscape') {
    const p = Math.max(0, Math.min(1, (t - 6.2) / 7.2));
    const yr = Math.round(618 + (1162 - 618) * p);
    const { index, stop } = eraStopForYear(yr);
    const visible = t >= 6.35 && t < 13.55;
    eraBanner = {
      visible,
      prominent: true,
      yearText: `公元 ${yr}`,
      chop: stop.chop,
      dynasty: stop.dynasty,
      sub: stop.label,
      stopIndex: 10 + index,
    };
    counterText = `公元 ${yr} · ${stop.dynasty}`;
    showCounter = false; // Act II centers the monumental brush dynasty centerpiece
  } else if (act.id === 'heroes') {
    const visible = t >= 14.05 && t < 21.55;
    eraBanner = {
      visible,
      prominent: false,
      yearText: '公元 618 — 1162',
      chop: '唐宋',
      dynasty: '六将齐鸣',
      sub: '跨代名士 · 汴京列阵',
      stopIndex: 99,
    };
    counterText = '六将齐鸣 · 5v5 汴京对弈';
    showCounter = visible;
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
    eraBanner,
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
  /** Require one ceremonial click before starting audio, requesting fullscreen, and rolling Act I. */
  requireInteraction?: boolean;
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

function requestFullscreenSafe(): void {
  if (typeof document === 'undefined' || document.fullscreenElement) return;
  try {
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    const res = el.requestFullscreen?.() ?? el.webkitRequestFullscreen?.();
    if (res && typeof (res as Promise<void>).catch === 'function') {
      void (res as Promise<void>).catch(() => {});
    }
  } catch {
    /* Fullscreen is optional in constrained contexts or automated browsers. */
  }
}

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
    let awaitingStart = !isHoldPreview && (options.requireInteraction ?? true);

    const soundstage = new TangSongPrologueAudio();
    if (!isHoldPreview) {
      setBgmIsolated(true);
      if (!awaitingStart) {
        soundstage.start(options.audioGain ?? resolveDefaultPrologueGain());
      }
    }

    const root = document.createElement('div');
    root.className = 'ts-prologue';
    root.dataset.inkMode = 'dark';
    root.dataset.stage = awaitingStart ? 'gate' : 'playing';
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

    const eraEl = document.createElement('div');
    eraEl.className = 'ts-prologue-era';
    eraEl.setAttribute('aria-live', 'off');
    const eraRowEl = document.createElement('div');
    eraRowEl.className = 'ts-prologue-era-row';
    const eraChopEl = document.createElement('span');
    eraChopEl.className = 'ts-prologue-era-chop';
    eraChopEl.setAttribute('aria-hidden', 'true');
    const eraYearEl = document.createElement('span');
    eraYearEl.className = 'ts-prologue-era-year';
    const eraDynastyEl = document.createElement('strong');
    eraDynastyEl.className = 'ts-prologue-era-dynasty';
    eraRowEl.append(eraChopEl, eraYearEl, eraDynastyEl);
    const eraSubEl = document.createElement('span');
    eraSubEl.className = 'ts-prologue-era-sub';
    eraEl.append(eraRowEl, eraSubEl);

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

    overlay.append(topBar, eraEl, stageEl, bottomBar);
    root.append(canvasHost, overlay, progressTrack);

    let gateEl: HTMLDivElement | undefined;
    let gateEnterBtn: HTMLButtonElement | undefined;
    let gateSkipBtn: HTMLButtonElement | undefined;
    let gateRemoveTimer: ReturnType<typeof setTimeout> | undefined;

    if (awaitingStart) {
      const gate = document.createElement('div');
      gate.className = 'ts-prologue-gate';
      const gateCard = document.createElement('div');
      gateCard.className = 'ts-prologue-gate-card';

      const gateEyebrow = document.createElement('span');
      gateEyebrow.className = 'ts-prologue-gate-eyebrow';
      gateEyebrow.textContent = '唐宋六百年 · 山河序幕';

      const gateHead = document.createElement('div');
      gateHead.className = 'ts-prologue-gate-head';
      const gateTitle = document.createElement('h1');
      gateTitle.className = 'ts-prologue-gate-title';
      gateTitle.textContent = '唐宋荣耀';
      const gateSeal = document.createElement('span');
      gateSeal.className = 'ts-prologue-gate-seal';
      gateSeal.setAttribute('aria-hidden', 'true');
      gateSeal.textContent = '演武';
      gateHead.append(gateTitle, gateSeal);

      const gateLead = document.createElement('p');
      gateLead.className = 'ts-prologue-gate-lead';
      gateLead.textContent = '大唐铁骑未冷，两宋风雅犹存';

      const enterBtn = document.createElement('button');
      enterBtn.type = 'button';
      enterBtn.className = 'ts-prologue-enter';
      enterBtn.dataset.ui = 'prologue/enter';
      enterBtn.setAttribute('aria-label', '点击启卷，自动全屏并开启山河序幕与原声');
      const enterRing = document.createElement('span');
      enterRing.className = 'ts-prologue-enter-ring';
      enterRing.setAttribute('aria-hidden', 'true');
      const enterStamp = document.createElement('span');
      enterStamp.className = 'ts-prologue-enter-stamp';
      enterStamp.setAttribute('aria-hidden', 'true');
      enterStamp.textContent = '印';
      const enterLabel = document.createElement('span');
      enterLabel.className = 'ts-prologue-enter-label';
      enterLabel.textContent = '启卷 · 踏入山河';
      enterBtn.append(enterRing, enterStamp, enterLabel);

      const gateNote = document.createElement('p');
      gateNote.className = 'ts-prologue-gate-note';
      gateNote.textContent = '轻触启卷 · 自动全屏并唤醒 48 kHz 山河原声';

      const gateSkip = document.createElement('button');
      gateSkip.type = 'button';
      gateSkip.className = 'ts-prologue-gate-skip';
      gateSkip.dataset.ui = 'prologue/skip';
      gateSkip.textContent = '暂不观卷，直接入殿';

      gateCard.append(gateEyebrow, gateHead, gateLead, enterBtn, gateNote, gateSkip);
      gate.append(gateCard);
      root.append(gate);

      gateEl = gate;
      gateEnterBtn = enterBtn;
      gateSkipBtn = gateSkip;
    }

    document.body.append(root);
    activePrologueVisible = true;
    if (gateEnterBtn && !isHoldPreview) {
      requestAnimationFrame(() => gateEnterBtn?.focus({ preventScroll: true }));
    }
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
    let lastEraYear = '';
    let lastEraChop = '';
    let lastEraDynasty = '';
    let lastEraSub = '';
    let lastEraStopIdx = -999;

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
      clearTimeout(gateRemoveTimer);
      window.removeEventListener('resize', onResize);
      if (!keepKeyShield) window.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('visibilitychange', onVisibility);
      root.removeEventListener('pointermove', onPointerMove);
      root.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };

    const beginPrologue = (clientX?: number, clientY?: number) => {
      if (!awaitingStart || finished || removed) return;
      awaitingStart = false;
      root.dataset.stage = 'playing';

      requestFullscreenSafe();
      try {
        (window as { __moba?: { audio?: { unlock?: () => void } } }).__moba?.audio?.unlock?.();
      } catch {
        /* Optional shared audio unlock. */
      }

      if (!isHoldPreview) {
        soundstage.start(options.audioGain ?? resolveDefaultPrologueGain());
        soundstage.playEnterCeremony();
      }

      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      clickU = typeof clientX === 'number' ? Math.max(0, Math.min(1, clientX / vw)) : 0.5;
      clickV = typeof clientY === 'number' ? Math.max(0, Math.min(1, clientY / vh)) : 0.54;
      clickPulse = 1.0;

      if (gateEl) {
        gateEl.classList.add('is-entering');
        const g = gateEl;
        gateRemoveTimer = setTimeout(() => {
          gateRemoveTimer = undefined;
          g.remove();
        }, 440);
      }

      canonicalT = 0;
      elapsedWall = 0;
      lastNow = performance.now();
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
      if (awaitingStart) {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopImmediatePropagation();
          finish('skipped');
          return;
        }
        if (event.key === 'Tab') {
          event.preventDefault();
          event.stopImmediatePropagation();
          if (document.activeElement === gateEnterBtn && gateSkipBtn) {
            gateSkipBtn.focus({ preventScroll: true });
          } else {
            gateEnterBtn?.focus({ preventScroll: true });
          }
          return;
        }
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.stopImmediatePropagation();
          if (document.activeElement === gateSkipBtn) {
            finish('skipped');
          } else {
            beginPrologue();
          }
          return;
        }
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
      if (awaitingStart) return;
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

    if (gateEnterBtn) {
      gateEnterBtn.onclick = (event) => {
        event.stopPropagation();
        const rect = gateEnterBtn?.getBoundingClientRect();
        const cx = event.clientX || (rect ? rect.left + rect.width * 0.5 : window.innerWidth * 0.5);
        const cy = event.clientY || (rect ? rect.top + rect.height * 0.5 : window.innerHeight * 0.5);
        beginPrologue(cx, cy);
      };
    }
    if (gateSkipBtn) {
      gateSkipBtn.onclick = (event) => {
        event.stopPropagation();
        finish('skipped');
      };
    }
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

      eraEl.classList.toggle('is-on', frame.eraBanner.visible);
      eraEl.classList.toggle('is-prominent', frame.eraBanner.prominent);
      if (frame.eraBanner.visible) {
        if (frame.eraBanner.yearText !== lastEraYear) {
          lastEraYear = frame.eraBanner.yearText;
          eraYearEl.textContent = frame.eraBanner.yearText;
        }
        if (frame.eraBanner.chop !== lastEraChop) {
          lastEraChop = frame.eraBanner.chop;
          eraChopEl.textContent = frame.eraBanner.chop;
          eraChopEl.classList.remove('is-chop-stamp');
          void eraChopEl.offsetWidth;
          eraChopEl.classList.add('is-chop-stamp');
        }
        if (frame.eraBanner.dynasty !== lastEraDynasty) {
          lastEraDynasty = frame.eraBanner.dynasty;
          eraDynastyEl.textContent = frame.eraBanner.dynasty;
        }
        if (frame.eraBanner.sub !== lastEraSub) {
          lastEraSub = frame.eraBanner.sub;
          eraSubEl.textContent = frame.eraBanner.sub;
        }
        if (frame.eraBanner.stopIndex !== lastEraStopIdx) {
          lastEraStopIdx = frame.eraBanner.stopIndex;
          eraDynastyEl.classList.remove('is-brush-shift');
          void eraDynastyEl.offsetWidth;
          eraDynastyEl.classList.add('is-brush-shift');
        }
      }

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
        if (awaitingStart) {
          elapsedWall += stepDt;
          const mr = 1 - Math.exp(-5 * dampDt);
          ptrX += (targetPtrX - ptrX) * mr;
          ptrY += (targetPtrY - ptrY) * mr;
          renderer.render(
            {
              t: 0.08,
              realTime: elapsedWall,
              ptrX,
              ptrY,
              clickU: 0.5,
              clickV: 0.5,
              clickPulse: 0,
              holdWeight: 0,
            },
            now,
          );
          rafId = requestAnimationFrame(tick);
          return;
        }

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
    play: (opts?: PlayStoryPrologueOptions) =>
      playStoryPrologue({ explicitReplay: true, requireInteraction: false, ...opts }),
    previewGate: (opts?: PlayStoryPrologueOptions) =>
      playStoryPrologue({ explicitReplay: true, requireInteraction: true, ...opts }),
    preview: (tSec: number) => playStoryPrologue({ holdTimeSec: tSec }),
    stop: stopActivePrologue,
  };
}
