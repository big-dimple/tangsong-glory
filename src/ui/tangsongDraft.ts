/**
 * tangsongDraft.ts — 水墨点将台详情分栏与干净落印衔接
 *
 * 职责：
 *   1. 彻底去除旧版假队友定时打勾与「等待队友就绪 3/5…」的虚假选将等待；
 *   2. 在右侧详情区顶部挂载极简「招式 / 谱录」宣纸分栏，首屏仅聚焦英雄招式与核心手要，
 *      为水墨点将台留出充裕呼吸留白；点击「谱录」可随时查阅六维雷达、基础数值、出装与史传；
 *   3. 保持 `DraftBarHandle` 对接接口 100% 兼容，锁定出战即刻落印并平稳进入对战加载。
 */
import { HEROES, HERO_ORDER, type HeroId } from '../config/heroes';
import { ensureMatchSession, type MatchSessionState } from '../config/playerHandles';
import { playTangSongCue } from '../audio/tangsongAudio';
import { cinematicFlowEnabled } from './tangsongMotion';

const preloadedStandees: HTMLImageElement[] = [];

function warmHeroStandees(): void {
  if (typeof Image === 'undefined' || preloadedStandees.length > 0) return;
  for (const id of HERO_ORDER) {
    const img = new Image();
    img.decoding = 'async';
    img.src = HEROES[id].assets.pc;
    preloadedStandees.push(img);
  }
}

export interface DraftBarHandle {
  updateHero: (heroId: string) => void;
  lockPlayerAndFinish: (onAllLocked: (seed: number) => void, onUiAudio?: (snd: string) => void) => void;
  dispose: () => void;
}

type DetailTab = 'skills' | 'codex';

export function mountTangSongDraftBar(
  selectScreen: HTMLElement,
  initialHeroId: string,
  _getPortraitUrl: (heroId: string) => string,
): DraftBarHandle {
  let session: MatchSessionState = ensureMatchSession((initialHeroId as HeroId) || 'sushi');
  let playerHero = session.playerHeroId;
  let playerLocked = false;
  let disposed = false;
  let activeTab: DetailTab = 'skills';

  warmHeroStandees();

  // 清理历史可能残留的旧席位带或打勾角标
  selectScreen.querySelector('.ts-draft-bar')?.remove();
  for (const oldStatus of Array.from(selectScreen.querySelectorAll('.ts-hcard-status'))) {
    oldStatus.remove();
  }

  const detailAside = selectScreen.querySelector<HTMLElement>('.sf-select__detail');
  const detailBody = selectScreen.querySelector<HTMLElement>('.sf-select__detail-body');

  let tabsBar: HTMLDivElement | null = null;
  let tabSkillsBtn: HTMLButtonElement | null = null;
  let tabCodexBtn: HTMLButtonElement | null = null;
  let observer: MutationObserver | null = null;

  function classifyDetailChildren(): void {
    if (!detailBody) return;
    let section: DetailTab = 'skills';
    for (const child of Array.from(detailBody.children)) {
      if (!(child instanceof HTMLElement)) continue;
      if (child.tagName === 'H4' && child.classList.contains('sf-heading')) {
        const txt = child.textContent?.trim() ?? '';
        if (txt === '技能') {
          section = 'skills';
          child.dataset.tsTab = 'skills';
          continue;
        }
        if (txt === '能力' || txt === '推荐出装' || txt === '人物') {
          section = 'codex';
          child.dataset.tsTab = 'codex';
          continue;
        }
      }
      if (child.classList.contains('sf-select__tags')) {
        child.dataset.tsTab = 'both';
      } else if (child.classList.contains('sf-select__tips')) {
        child.dataset.tsTab = 'skills';
      } else {
        child.dataset.tsTab = section;
      }
    }
  }

  function applyTab(tab: DetailTab): void {
    activeTab = tab;
    if (detailAside) {
      detailAside.dataset.tsTab = tab;
    }
    if (tabSkillsBtn && tabCodexBtn) {
      tabSkillsBtn.classList.toggle('is-active', tab === 'skills');
      tabSkillsBtn.setAttribute('aria-selected', String(tab === 'skills'));
      tabCodexBtn.classList.toggle('is-active', tab === 'codex');
      tabCodexBtn.setAttribute('aria-selected', String(tab === 'codex'));
    }
    classifyDetailChildren();
    if (detailBody) detailBody.scrollTop = 0;
  }

  if (detailAside && detailBody) {
    detailAside.querySelector('.ts-detail-tabs')?.remove();
    tabsBar = document.createElement('div');
    tabsBar.className = 'ts-detail-tabs';
    tabsBar.setAttribute('role', 'tablist');
    tabsBar.setAttribute('aria-label', '英雄资料切换');

    const makeTab = (id: DetailTab, label: string) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ts-detail-tab';
      btn.setAttribute('role', 'tab');
      btn.dataset.sfSnd = 'click';
      btn.textContent = label;
      btn.addEventListener('click', () => applyTab(id));
      return btn;
    };

    tabSkillsBtn = makeTab('skills', '招式');
    tabCodexBtn = makeTab('codex', '谱录');
    tabsBar.append(tabSkillsBtn, tabCodexBtn);
    detailAside.insertBefore(tabsBar, detailBody);

    observer = new MutationObserver(() => {
      if (!disposed) classifyDetailChildren();
    });
    observer.observe(detailBody, { childList: true });
    applyTab('skills');
  }

  return {
    updateHero(heroId: string) {
      if (disposed || playerLocked) return;
      const safe = (heroId in HEROES ? heroId : 'sushi') as HeroId;
      playerHero = safe;
      session = ensureMatchSession(playerHero, session.seed);
      classifyDetailChildren();
    },
    lockPlayerAndFinish(onAllLocked: (seed: number) => void, _onUiAudio?: (snd: string) => void) {
      if (disposed || playerLocked) return;
      playerLocked = true;
      session = ensureMatchSession(playerHero, session.seed);
      if (!cinematicFlowEnabled()) {
        playTangSongCue('seal-small');
      }
      onAllLocked(session.seed);
    },
    dispose() {
      disposed = true;
      observer?.disconnect();
      observer = null;
      tabsBar?.remove();
      tabsBar = null;
    },
  };
}
