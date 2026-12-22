/**
 * teamRead.ts — 团战敌我读图规则（纯表现层，不参与任何判定）
 *
 * 十人局只有六位名士，敌我同名是常态，招式本色只能说明「谁的招」，说明不了「哪边的招」。
 * 统一约定：绿 = 我，蓝 = 友，朱红 = 敌。人物与弹体保留名士本色；
 * 范围边界类贴花（预警、区域、射程、锁定）永远不动，其余装饰贴花按敌我退后，让边界先被看见。
 */
interface Rgb { r: number; g: number; b: number }
interface Point { x: number; y: number }

/** 0 = 中立或不处理，1 = 我，2 = 友，3 = 敌 */
export type FxSide = 0 | 1 | 2 | 3;

interface FxEventLike { type?: string; key?: string; team?: number; unitId?: number }
interface ProjectileLike { visual: string; team: number; ownerId: number; radius?: number }
interface HeroLike { id: number; team: number; alive: boolean; pos: Point; visible: boolean[] }

const FOE = { ornamentMix: 0.35, ornamentAlpha: 0.45 } as const;
const ALLY_ORNAMENT_ALPHA = 0.5;
const TEAMFIGHT = { radius: 14, foes: 2 } as const;

/** 内核贴花图集里表达「范围边界」的类型：telegraph / rect / range / lock / pointer / zone / coneWarn */
const BOUNDARY_DECALS = new Set([5, 6, 7, 8, 13, 14, 16]);
/** 增益、位移与复活类反馈与威胁无关，不改色 */
const NEUTRAL_FX = /heal|recall|level|spawn|dew|flash|soar/;

const scratch = { r: 1, g: 1, b: 1, a: 1 };

function side(team: number | undefined, isMine: boolean, playerTeam: number): FxSide {
  if (team === undefined || team > 1) return 0;
  return isMine ? 1 : team === playerTeam ? 2 : 3;
}

function eventSide(ev: FxEventLike, playerId: number, playerTeam: number): FxSide {
  if (ev.type !== 'fx' || !ev.key || NEUTRAL_FX.test(ev.key)) return 0;
  return side(ev.team, ev.unitId === playerId, playerTeam);
}

function ornament(fxSide: FxSide, decalType: number, color: Rgb, alpha: number, red: Rgb) {
  if (fxSide < 2 || BOUNDARY_DECALS.has(decalType)) return null;
  const k = fxSide === 3 ? FOE.ornamentMix : 0;
  scratch.r = color.r + (red.r - color.r) * k;
  scratch.g = color.g + (red.g - color.g) * k;
  scratch.b = color.b + (red.b - color.b) * k;
  scratch.a = alpha * (fxSide === 3 ? FOE.ornamentAlpha : ALLY_ORNAMENT_ALPHA);
  return scratch;
}

/** 敌方弹道：弹体保留本色，拖尾、光晕与地面投影统一朱红；技能弹道的投影贴合真实命中半径。 */
function projectileColors<T extends { glow: Rgb }>(
  proj: ProjectileLike,
  colors: T,
  playerTeam: number,
  red: Rgb,
  redDeep: Rgb,
) {
  if (side(proj.team, false, playerTeam) !== 3) return colors;
  const isSkill = /_s\d$/.test(proj.visual);
  return { ...colors, tail: red, tail2: redDeep, halo: red, threat: isSkill ? (proj.radius ?? 0) : 0 };
}

/** 身边聚起两名以上可见敌将即视为团战：常规目标提示让出敌方来向，警示类提示照常显示。 */
function inTeamfight(state: { heroes: HeroLike[] }, me: HeroLike): boolean {
  let foes = 0;
  for (const h of state.heroes) {
    if (h.team === me.team || !h.alive || !h.visible[me.team]) continue;
    if (Math.hypot(h.pos.x - me.pos.x, h.pos.y - me.pos.y) <= TEAMFIGHT.radius && ++foes >= TEAMFIGHT.foes) return true;
  }
  return false;
}

export const TEAM_READ_API = { side, eventSide, ornament, projectileColors, inTeamfight } as const;
