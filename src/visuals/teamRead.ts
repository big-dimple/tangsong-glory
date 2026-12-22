/**
 * teamRead.ts — 团战敌我读图规则（纯表现层，不参与任何判定）
 *
 * 十人局只有六位名士，敌我同名是常态，招式本色只能说明「谁的招」，说明不了「哪边的招」。
 * 统一约定：绿 = 我，蓝 = 友，朱红 = 敌。人物与弹体保留名士本色；
 * 范围边界类贴花（预警、区域、射程、锁定）永远不动，其余装饰贴花按敌我退后，让边界先被看见。
 *
 * 颜色之外再用线形分敌我：实线、棱角 = 会伤到你；虚线、正圆 = 不会。
 * 敌方技能弹道的锋印外缘等于真实碰撞半径，弹道逼近时玩家脚下显出白色受击圈，
 * 等于真实受击半径，两圈相碰即命中。脚下的绿环只用来找自己，比受击半径大。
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
const BOUNDARY_DECALS = new Set([5, 6, 7, 8, 13, 14, 16, 22]);
/** 锋印贴花（着色器见 tangsongVfx.ts 的 type 22）：四边形比碰撞圆大一圈，只用来放外发光 */
const THREAT_DECAL = 22;
const THREAT_QUAD = 1.6;
/** 友方与自己的范围边线断成的段数；敌方一律实线 */
const FRIEND_DASHES = 28;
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

/** 敌方弹道：弹体保留本色，拖尾、光晕与地面投影统一朱红；技能弹道的锋印外缘等于真实碰撞半径。 */
function projectileColors<T extends { glow: Rgb }>(
  proj: ProjectileLike,
  colors: T,
  playerTeam: number,
  red: Rgb,
  redDeep: Rgb,
) {
  if (side(proj.team, false, playerTeam) !== 3) return colors;
  const radius = /_s\d$/.test(proj.visual) ? (proj.radius ?? 0) : 0;
  const threat = radius > 0 ? { type: THREAT_DECAL, quad: radius * THREAT_QUAD, edge: 1 / THREAT_QUAD } : null;
  return { ...colors, tail: red, tail2: redDeep, halo: red, threat };
}

/** 范围边线的分段数：dashes 为招式自带的线形，负值是音波起伏，敌方保留；敌方的断线改回实线。 */
function boundaryDashes(hostile: boolean, dashes = 0): number {
  return hostile ? Math.min(0, dashes) : FRIEND_DASHES;
}

const HURT_LINE = 0.08;
const HURT_RANGE = 7;

/** 敌方技能弹道正朝玩家逼近时，返回受击圈的贴花半径（线外缘 = 真实受击半径）；否则为 0，不画。 */
function hurtRing(projectiles: readonly (ProjectileLike & { pos: Point; dir: Point })[], me: { team: number; pos: Point; radius: number }): number {
  const near = projectiles.some((p) => {
    if (side(p.team, false, me.team) !== 3 || !/_s\d$/.test(p.visual)) return false;
    const dx = me.pos.x - p.pos.x, dy = me.pos.y - p.pos.y;
    return Math.hypot(dx, dy) <= HURT_RANGE && dx * p.dir.x + dy * p.dir.y > -me.radius;
  });
  return near ? me.radius / (1 - HURT_LINE * 0.5) : 0;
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

interface Rect { left: number; top: number; right: number; bottom: number }
interface BarMemo { barFrame?: number; barY?: number; barShift?: number; barHeld?: boolean; barEasing?: boolean }
interface BarSlot { x: number; y: number; rawY: number; anchorY: number; fade: number; self: boolean; u: { id: number }; bs: BarMemo }

const BAR = { halfW: 60, up: 32, down: 2, gap: 4, colW: 104, rowH: 31, hold: 10, topZone: 150, ease: 14 } as const;
let barFrame = 0;

/**
 * 顶部血条让位：被比分牌、右上角按钮或提示条压住的名士血条移到遮挡物下沿，同列依次向下排。
 * 让位时钉在遮挡物下沿，归位时跟着头顶锚点缓动；进出遮挡区用一圈余量做迟滞，避免在边界上来回跳；越出画面上沿时按位置淡出。
 */
function settleBars(slots: BarSlot[], rects: readonly Rect[], scale: number, dt: number): void {
  barFrame++;
  const halfW = BAR.halfW * scale, up = BAR.up * scale, down = BAR.down * scale;
  const colW = BAR.colW * scale, rowH = BAR.rowH * scale;
  const held: BarSlot[] = [];
  const blocker = (x: number, y: number, pad: number) =>
    rects.find((r) => x + halfW + pad > r.left && x - halfW - pad < r.right && y + down + pad > r.top && y - up - pad < r.bottom);

  for (const s of slots) {
    const memo = s.bs;
    s.fade *= Math.max(0, Math.min(1, (s.anchorY + 30) / 24));
    if (memo.barFrame !== barFrame - 1) memo.barHeld = memo.barEasing = false;
    const pad = memo.barHeld ? BAR.hold * scale : 0;
    memo.barHeld = !s.self && s.y < BAR.topZone * scale && !!blocker(s.x, s.y, pad);
    if (memo.barHeld) held.push(s);
  }
  held.sort((a, b) => a.u.id - b.u.id);
  const placed = slots.filter((s) => !s.bs.barHeld);
  for (const s of held) {
    let y = s.y;
    for (let i = 0; i < 12; i++) {
      const pad = i === 0 && s.bs.barEasing ? BAR.hold * scale : 0;
      const block = blocker(s.x, y, pad);
      const other = placed.find((o) => Math.abs(o.x - s.x) < colW && Math.abs(o.y - y) < rowH);
      if (block) y = block.bottom + up + BAR.gap * scale;
      else if (other) y = other.y + rowH;
      else break;
    }
    s.y = y;
    placed.push(s);
  }
  for (const s of slots) {
    const memo = s.bs;
    if (memo.barY !== undefined && memo.barFrame === barFrame - 1 && (memo.barHeld || memo.barEasing)) {
      const from = memo.barHeld ? memo.barY : s.rawY + memo.barShift!;
      const y = from + (s.y - from) * (1 - Math.exp(-dt * BAR.ease));
      memo.barEasing = memo.barHeld || Math.abs(s.y - y) >= 0.5;
      if (memo.barEasing) s.y = y;
    } else memo.barEasing = memo.barHeld;
    memo.barY = s.y;
    memo.barShift = s.y - s.rawY;
    memo.barFrame = barFrame;
  }
}

export const TEAM_READ_API = {
  side,
  eventSide,
  ornament,
  projectileColors,
  boundaryDashes,
  hurtRing,
  HURT_LINE,
  inTeamfight,
  settleBars,
} as const;
