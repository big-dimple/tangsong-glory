export const DEW_FIRST_SPAWN = 45;
export const DEW_RESPAWN = 50;
export const DEW_OFFSET_BEHIND_T1 = 4.2;
export const DEW_PICKUP_RADIUS = 1.45;
export const DEW_INSTANT_HP_RATIO = 0.06;
export const DEW_INSTANT_MANA_RATIO = 0.08;
export const DEW_HOT_DURATION = 3.0;
export const DEW_HOT_TICK = 0.5;
export const DEW_HOT_HP_RATIO = 0.12;
export const DEW_HOT_MANA_RATIO = 0.18;

export type DewLane = 'top' | 'mid' | 'bot';

export interface TowerDewSpot {
  id: number;
  team: 0 | 1;
  lane: DewLane;
  x: number;
  y: number;
  alive: boolean;
  respawnIn: number;
  maxCd: number;
  towerAlive: boolean;
}

interface DewHeroLike {
  id: number;
  team: number;
  alive: boolean;
  hp: number;
  mana: number;
  radius: number;
  pos: { x: number; y: number };
  stats: { maxHp: number; maxMana: number };
}

interface DewWorldLike {
  heroes?: DewHeroLike[];
  towers?: Record<number, Record<string, { alive?: boolean; pos: { x: number; y: number } }[]>>;
  map?: {
    bases?: { fountain?: { x: number; y: number } }[];
  };
  state?: {
    over?: boolean;
    tsDews?: TowerDewSpot[];
  };
  fx?: (key: string, pos: { x: number; y: number }, team: number, extra?: Record<string, unknown>) => void;
}

export interface DewStepHelpers {
  heal: (world: unknown, source: unknown, target: unknown, amount: number, silent?: boolean) => number;
  addBuff: (
    world: unknown,
    target: unknown,
    id: string,
    opts: Record<string, unknown>,
  ) => unknown;
}

export interface DewVisionLike {
  visible(pos: { x: number; y: number }): boolean;
}

const LANES: readonly DewLane[] = ['top', 'mid', 'bot'];

export function initTowerDews(world: DewWorldLike): void {
  if (!world?.state || !world.towers) return;
  const dews: TowerDewSpot[] = [];
  let nextId = 0;

  for (const team of [0, 1] as const) {
    const fountain = world.map?.bases?.[team]?.fountain;
    for (const lane of LANES) {
      const laneTowers = world.towers[team]?.[lane];
      const t1 = laneTowers?.[0];
      if (!t1?.pos) continue;
      const t2 = laneTowers?.[1] ?? (fountain ? { pos: fountain } : null);
      let dx = (t2?.pos.x ?? 0) - t1.pos.x;
      let dy = (t2?.pos.y ?? 0) - t1.pos.y;
      const len = Math.hypot(dx, dy);
      if (len > 1e-4) {
        dx /= len;
        dy /= len;
      } else {
        dx = team === 0 ? -Math.SQRT1_2 : Math.SQRT1_2;
        dy = team === 0 ? Math.SQRT1_2 : -Math.SQRT1_2;
      }

      dews.push({
        id: nextId++,
        team,
        lane,
        x: Math.round((t1.pos.x + dx * DEW_OFFSET_BEHIND_T1) * 100) / 100,
        y: Math.round((t1.pos.y + dy * DEW_OFFSET_BEHIND_T1) * 100) / 100,
        alive: false,
        respawnIn: DEW_FIRST_SPAWN,
        maxCd: DEW_FIRST_SPAWN,
        towerAlive: !!t1.alive,
      });
    }
  }

  world.state.tsDews = dews;
}

export function stepTowerDews(world: DewWorldLike, dt: number, helpers: DewStepHelpers): void {
  const dews = world?.state?.tsDews;
  if (!dews || !world.heroes || world.state?.over) return;

  for (const dew of dews) {
    const t1 = world.towers?.[dew.team]?.[dew.lane]?.[0];
    dew.towerAlive = !!t1?.alive;

    if (!dew.alive) {
      if (!dew.towerAlive) {
        dew.respawnIn = -1;
        continue;
      }
      if (dew.respawnIn > 0) {
        dew.respawnIn = Math.max(0, dew.respawnIn - dt);
        if (dew.respawnIn <= 0) {
          dew.alive = true;
          dew.respawnIn = 0;
          world.fx?.('dew_spawn', { x: dew.x, y: dew.y }, dew.team, { dewId: dew.id });
        }
      }
      continue;
    }

    let pickedHero: DewHeroLike | null = null;
    let bestDistSq = Infinity;
    for (const hero of world.heroes) {
      if (!hero.alive) continue;
      // 己方满血满蓝不浪费甘露；敌方随时可越塔偷取/毁掉
      const canUse =
        hero.team !== dew.team ||
        hero.hp < hero.stats.maxHp * 0.98 ||
        hero.mana < hero.stats.maxMana * 0.95;
      if (!canUse) continue;

      const reach = DEW_PICKUP_RADIUS + (hero.radius || 0.6);
      const dx = hero.pos.x - dew.x;
      const dy = hero.pos.y - dew.y;
      const distSq = dx * dx + dy * dy;
      if (distSq <= reach * reach && distSq < bestDistSq) {
        bestDistSq = distSq;
        pickedHero = hero;
      }
    }

    if (!pickedHero) continue;

    const stolen = pickedHero.team !== dew.team;
    dew.alive = false;
    dew.respawnIn = dew.towerAlive ? DEW_RESPAWN : -1;
    dew.maxCd = DEW_RESPAWN;

    const instantHp = pickedHero.stats.maxHp * DEW_INSTANT_HP_RATIO;
    const instantMana = pickedHero.stats.maxMana * DEW_INSTANT_MANA_RATIO;
    helpers.heal(world, pickedHero, pickedHero, instantHp);
    pickedHero.mana = Math.min(pickedHero.stats.maxMana, pickedHero.mana + instantMana);

    const hotTicks = Math.round(DEW_HOT_DURATION / DEW_HOT_TICK);
    helpers.addBuff(world, pickedHero, 'ts_dew_heal', {
      duration: DEW_HOT_DURATION + 0.05,
      sourceId: pickedHero.id,
      merge: 'replace',
      tickInterval: DEW_HOT_TICK,
      onTick(sim: unknown, u: DewHeroLike) {
        if (!u?.alive) return;
        helpers.heal(sim, u, u, (u.stats.maxHp * DEW_HOT_HP_RATIO) / hotTicks);
        u.mana = Math.min(u.stats.maxMana, u.mana + (u.stats.maxMana * DEW_HOT_MANA_RATIO) / hotTicks);
      },
    });

    world.fx?.('dew_pickup', { x: dew.x, y: dew.y }, pickedHero.team, {
      unitId: pickedHero.id,
      stolen,
    });
  }
}

export function drawDewMinimap(
  ctx: CanvasRenderingContext2D,
  state: { tsDews?: TowerDewSpot[] } | undefined,
  mapX: (wx: number) => number,
  mapY: (wy: number) => number,
  scale: number,
  vision: DewVisionLike,
  playerTeam: number,
): void {
  const dews = state?.tsDews;
  if (!dews || dews.length === 0) return;

  for (const dew of dews) {
    if (!dew.alive) continue;
    if (dew.team !== playerTeam && !vision.visible({ x: dew.x, y: dew.y })) continue;

    const x = mapX(dew.x);
    const y = mapY(dew.y);
    const r = 2.4 * scale;

    ctx.beginPath();
    ctx.arc(x, y, r + 1.1 * scale, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(6, 18, 14, 0.9)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#4bffad';
    ctx.fill();

    // 中心小十字清晰辨识回血甘露
    const arm = Math.max(1.2, r * 0.56);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1, 0.85 * scale);
    ctx.beginPath();
    ctx.moveTo(x - arm, y);
    ctx.lineTo(x + arm, y);
    ctx.moveTo(x, y - arm);
    ctx.lineTo(x, y + arm);
    ctx.stroke();
  }
}

export const TANGSONG_DEW_API = {
  init: initTowerDews,
  step: stepTowerDews,
  drawMinimap: drawDewMinimap,
};
