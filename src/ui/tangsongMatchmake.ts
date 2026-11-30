/**
 * tangsongMatchmake.ts — 大厅 → 30 秒山河序幕 → 点将台的干净衔接
 *
 * 彻底移除旧版「假装 1/10 -> 10/10 在线开房匹配」弹窗：
 *   - 每次会话首次点选出征（真实用户点击手势内，保证 48 kHz WebAudio 无拦截起播）自动放映 30 秒故事与时代序幕电影；
 *   - 序幕播毕或跳过后，直接平滑展开水墨点将台，无虚假等待与假人机就绪动画；
 *   - 自动化验收（navigator.webdriver 且未显式传 `?prologue=1`）零延迟直通点将台。
 */
import { createMatchSession } from '../config/playerHandles';
import { type HeroId } from '../config/heroes';
import {
  hasSeenPrologueInSession,
  playStoryPrologue,
  shouldAutoPlayStoryPrologue,
  stopActivePrologue,
} from './tangsongPrologue';

export interface MatchmakeOptions {
  root: HTMLElement;
  heroId: string;
  onAudioUi?: (snd: string) => void;
  onComplete: (seed: number, fromPrologue?: boolean) => void;
  onCancel: () => void;
}

export function shouldSimulateMatchmaking(): boolean {
  return false;
}

export function openMatchmakeOverlay(opts: MatchmakeOptions): () => void {
  const seed = ((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0) || 2026;
  createMatchSession(seed, (opts.heroId as HeroId) || 'sushi');

  if (hasSeenPrologueInSession() || !shouldAutoPlayStoryPrologue()) {
    opts.onComplete(seed, false);
    return () => {};
  }

  let cancelled = false;
  let completed = false;
  const completeOnce = () => {
    if (cancelled || completed) return;
    completed = true;
    opts.onComplete(seed, true);
  };

  void playStoryPrologue({
    requireInteraction: false,
    onBeforeClose: () => completeOnce(),
  }).then(() => completeOnce());

  return () => {
    cancelled = true;
    stopActivePrologue();
  };
}
