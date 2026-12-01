/**
 * tangsongMonsterVfx.ts — 全 6 种野怪唐宋专属攻击技能动效 + 青金应龙吐息视觉重塑
 *
 * 注意严格遵循内核粒子/染色接口约束：
 *   - particles.use(key).tint(c1, c2) 必须传 `Lt(0xRRGGBB)` 构造的 Color 实例，绝不传裸数字；
 *   - 仅使用内核图集实际存在的粒子键（如 `Mt.smoke`、`Mt.flame`、`Mt.frost`、`Mt.glint`、`Mt.streak`、`Mt.broadleaf`、`Mt.petal`、`Mt.ember`、`Mt.rock`）。
 */

export interface MonsterVfxHelpers {
  qo: (...args: unknown[]) => {
    k: number;
    rot: (rx: number, ry: number, rz: number) => unknown;
    vel: (vx: number, vy: number, vz: number) => unknown;
    scale: (s0: number, s1: number) => unknown;
    fade: (a0: number, a1: number) => unknown;
  };
  bn: (
    k: unknown,
    x: number,
    z: number,
    r: number,
    dur: number,
    color: unknown,
    gain: number,
    w: number,
    inner: number,
  ) => void;
  Lr: (...args: unknown[]) => void;
  Ni: (...args: unknown[]) => void;
  H0: (...args: unknown[]) => void;
  U0: (...args: unknown[]) => void;
  jo: (...args: unknown[]) => void;
  vs: (...args: unknown[]) => void;
  Lt: (hex: number) => unknown;
  Mt: Record<string, string>;
  Xt: Record<string, string>;
  Ft: Record<string, string>;
  oe: number;
}

export interface MonsterVfxKit {
  a: { x: number; y: number; z: number; height: number; radius: number; unit?: MonsterUnitLike };
  rnd: { next: () => number; signed: () => number; range: (a: number, b: number) => number; chance: (p: number) => boolean };
  particles: {
    use: (key: string) => {
      tint: (c1: unknown, c2?: unknown) => {
        spawn: (...args: number[]) => void;
        orbit?: (...args: number[]) => void;
      };
      spawn: (...args: number[]) => void;
      orbit?: (...args: number[]) => void;
    };
  };
  decals: {
    add: (kind: string, x: number, z: number, r: number, dur: number) => {
      y?: (v: number) => unknown;
      rot: (a: number, tilt?: number) => { params: (...args: number[]) => { color: (...args: unknown[]) => { under: (...args: unknown[]) => void } } };
      params: (...args: number[]) => { color: (...args: unknown[]) => { under: (...args: unknown[]) => void } };
      color: (...args: unknown[]) => { under: (...args: unknown[]) => void };
    };
  };
  anchor: (id: number) => boolean;
  anchors: { unit: (id: number) => MonsterUnitLike | undefined };
  focusDist: (x: number, z: number) => number;
  after: (sec: number, fn: () => void) => void;
  light: (x: number, z: number, y: number, color: unknown, strength: number, radius: number, dur: number) => void;
  shake: (amt: number, x: number, z: number) => void;
  n: (cnt: number) => number;
}

export interface MonsterUnitLike {
  id: number;
  kind: string;
  alive: boolean;
  anim: string;
  animDur?: number;
  facing: number;
  monsterType?: string;
  pos: { x: number; y: number };
}

const MAX_VFX_DIST = 46;

function spawnBurst(
  kit: MonsterVfxKit,
  key: string,
  c1: unknown,
  c2: unknown,
  count: number,
  x: number,
  y: number,
  z: number,
  spreadR: number,
  speedH: number,
  speedUp: [number, number],
  life: [number, number],
  size: [number, number],
) {
  const pool = kit.particles.use(key).tint(c1, c2);
  const d = kit.rnd;
  const total = kit.n(count);
  for (let i = 0; i < total; i++) {
    const a = d.next() * Math.PI * 2;
    const rad = spreadR * Math.sqrt(d.next());
    pool.spawn(
      x + Math.cos(a) * rad,
      y + d.range(0, 0.35),
      z + Math.sin(a) * rad,
      Math.cos(a) * speedH * d.range(0.5, 1.15),
      d.range(speedUp[0], speedUp[1]),
      Math.sin(a) * speedH * d.range(0.5, 1.15),
      d.range(life[0], life[1]),
      d.range(size[0], size[1]),
      size[1] * 0.45,
      d.next() * 0.05,
    );
  }
}

export function playMonsterAttackVfx(
  kit: MonsterVfxKit,
  unit: MonsterUnitLike,
  event: { targetId?: number },
  fx: MonsterVfxHelpers,
): void {
  if (!unit || unit.kind !== 'monster' || !kit.anchor(unit.id)) return;
  if (kit.focusDist(kit.a.x, kit.a.z) > MAX_VFX_DIST) return;

  const kind = unit.monsterType ?? 'mossback';
  const unitId = unit.id;
  const windupRatio = kind === 'star_colossus' ? 0.34 : kind === 'abyss_drake' ? 0.32 : 0.28;
  const delay = Math.max(0.05, (unit.animDur && unit.animDur > 0 ? unit.animDur : 0.7) * windupRatio);

  // 起手蓄势微光，保证从前摇第一帧就有灵气聚拢感
  const { Lt, vs } = fx;
  const tellHex =
    kind === 'frost_golem'
      ? 0x9ceeff
      : kind === 'ember_golem'
        ? 0xff2838
        : kind === 'mossback'
          ? 0xff5a1f
          : kind === 'glimwing'
            ? 0x4cc4ff
            : kind === 'star_colossus'
              ? 0xf0b848
              : 0x2fa89c;
  const tellColor = Lt(tellHex);
  const tellHot = Lt(0xfff4d0);
  vs(
    kit,
    kit.a.x + Math.cos(unit.facing) * ((kit.a.radius || 1) * 0.65),
    kit.a.y + (kit.a.height || 2) * 0.62,
    kit.a.z + Math.sin(unit.facing) * ((kit.a.radius || 1) * 0.65),
    0.75,
    tellHot,
    tellColor,
    Math.cos(unit.facing),
    Math.sin(unit.facing),
    3,
    0.14,
    2,
  );

  kit.after(delay, () => {
    if (!kit.anchor(unitId) || !kit.a.unit || !kit.a.unit.alive || kit.a.unit.anim !== 'attack') return;
    const g = globalThis as { __tsMonsterVfxFired?: Record<string, number> };
    g.__tsMonsterVfxFired ??= {};
    g.__tsMonsterVfxFired[kind] = (g.__tsMonsterVfxFired[kind] ?? 0) + 1;
    const ux = kit.a.x;
    const uy = kit.a.y;
    const uz = kit.a.z;
    const h = kit.a.height || 2;
    const rad = kit.a.radius || 1;
    let facing = kit.a.unit.facing;

    let tx = ux + Math.cos(facing) * (rad + 1.2);
    let ty = uy + 0.8;
    let tz = uz + Math.sin(facing) * (rad + 1.2);
    if (event.targetId !== undefined && kit.anchor(event.targetId)) {
      tx = kit.a.x;
      ty = kit.a.y + kit.a.height * 0.52;
      tz = kit.a.z;
      facing = Math.atan2(tz - uz, tx - ux);
    }
    const dirX = Math.cos(facing);
    const dirZ = Math.sin(facing);
    const { Lt, Mt, Xt, qo, bn, vs, H0, U0, Ni } = fx;

    switch (kind) {
      case 'mossback': {
        // 九喇嘛（小野怪）：「九尾怒爪 · 炽焰赤波」——紧凑狐爪火斩 + 焦痕 + 爆焰
        const fireHot = Lt(0xffc656);
        const fireOrange = Lt(0xe8420c);
        const fireDeep = Lt(0x521004);
        const sx = ux + dirX * (rad * 0.65);
        const sy = uy + h * 0.54;
        const sz = uz + dirZ * (rad * 0.65);
        const clawL = qo(kit, sx, sy + 0.12, sz, facing, rad * 1.2 + 0.7, 0.22, fireOrange, 2.2, 0.48, true, 0.94);
        clawL.k = 0.84;
        const clawR = qo(kit, sx, sy - 0.08, sz, facing, rad * 1.1 + 0.65, 0.2, fireHot, 2.05, -0.44, true, 0.9);
        clawR.k = 0.78;
        bn(kit, tx, tz, 2.1, 0.34, fireOrange, 1.55, 0.24, 0.26);
        kit.decals.add(Xt.cracks, tx, tz, 1.85, 0.8).params(0, 0.5).color(fireOrange, 1.4).under(fireDeep, 0.45);
        H0(kit, tx, ty, tz, 6, 5, fireHot, fireOrange, 0, 0, 0, 0.32, 0.14);
        spawnBurst(kit, Mt.flame, fireHot, fireOrange, 10, tx, ty, tz, 0.55, 3.0, [1.3, 3.1], [0.32, 0.58], [0.18, 0.32]);
        kit.light(tx, tz, ty, fireOrange, 1.9, 5.2, 0.22);
        break;
      }

      case 'glimwing': {
        // 蓝焰独角兽（双人小野怪）：「蓝焰独角突刺」——前蹄电蓝焰弧 + 苍蓝烈焰四溅
        const flameCore = Lt(0x8cf4ff);
        const flameBlue = Lt(0x1678ff);
        const deepBlue = Lt(0x0b204c);
        const sx = ux + dirX * (rad * 0.62);
        const sy = uy + h * 0.54;
        const sz = uz + dirZ * (rad * 0.62);
        const slash1 = qo(kit, sx, sy, sz, facing, rad * 1.15 + 0.65, 0.2, flameBlue, 2.1, 0.44, true, 0.92);
        slash1.k = 0.8;
        bn(kit, tx, tz, 1.9, 0.32, flameBlue, 1.5, 0.2, 0.28);
        kit.decals.add(Xt.sigil, tx, tz, 1.65, 0.62).params(3, 0.2).color(flameBlue, 1.4, 0.9).under(deepBlue, 0.38);
        vs(kit, tx, ty, tz, 1.25, flameCore, flameBlue, dirX, dirZ, 4, 0.15, 4);
        spawnBurst(kit, Mt.flame, flameCore, flameBlue, 10, tx, ty, tz, 0.52, 2.8, [0.9, 2.2], [0.34, 0.6], [0.18, 0.3]);
        kit.light(tx, tz, ty, flameBlue, 1.75, 4.8, 0.2);
        break;
      }

      case 'frost_golem': {
        // 执政官 · Archon（白球 · 蓝 Buff）：「星灵幽能闪电洪流」——大体型白炽青紫螺旋电弧洪流 + 爆裂白蓝火花
        const psiWhite = Lt(0xf5feff);
        const psiCyan = Lt(0x5ce2ff);
        const psiViolet = Lt(0xa46eff);
        const psiDeep = Lt(0x224c8a);
        const mx = ux + dirX * (rad * 0.55);
        const my = uy + h * 0.64;
        const mz = uz + dirZ * (rad * 0.55);
        const arc1 = qo(kit, mx, my, mz, facing, rad * 1.45 + 0.9, 0.26, psiCyan, 2.45, 0.36, true, 0.94);
        arc1.k = 0.88;
        const arc2 = qo(kit, mx, my + 0.16, mz, facing, rad * 1.25 + 0.78, 0.2, psiViolet, 2.05, -0.3, true, 0.88);
        arc2.k = 0.76;
        bn(kit, tx, tz, 2.8, 0.38, psiCyan, 1.75, 0.26, 0.3);
        kit.decals.add(Xt.sigil, tx, tz, 2.4, 0.74).params(3, 0.26).color(psiCyan, 1.5, 0.92).under(psiDeep, 0.44);
        vs(kit, tx, ty, tz, 1.65, psiWhite, psiCyan, dirX, dirZ, 7, 0.16, 7);
        spawnBurst(kit, Mt.glint, psiWhite, psiViolet, 16, tx, ty, tz, 0.72, 4.4, [0.8, 2.5], [0.34, 0.64], [0.18, 0.32]);
        kit.light(tx, tz, ty, psiCyan, 2.3, 6.2, 0.26);
        break;
      }

      case 'ember_golem': {
        // 暗黑执政官 · Dark Archon（红球 · 红 Buff）：「虚空血雷冲击」——大体型深猩红 + 暗紫虚空闪电双弧 + 震荡环与赤星火
        const crimsonHot = Lt(0xff2c42);
        const crimson = Lt(0xd40c1e);
        const voidMagenta = Lt(0x6e0838);
        const crimsonDeep = Lt(0x2e0610);
        const sx = ux + dirX * (rad * 0.56);
        const sy = uy + h * 0.64;
        const sz = uz + dirZ * (rad * 0.56);
        const arcA = qo(kit, sx, sy, sz, facing, rad * 1.48 + 0.95, 0.28, crimson, 2.45, 0.44, true, 0.94);
        arcA.k = 0.88;
        const arcB = qo(kit, sx, sy + 0.18, sz, facing, rad * 1.25 + 0.8, 0.22, voidMagenta, 2.0, -0.36, true, 0.9);
        arcB.k = 0.76;
        bn(kit, tx, tz, 2.9, 0.4, crimson, 1.85, 0.28, 0.28);
        kit.decals.add(Xt.sigil, tx, tz, 2.6, 0.82).params(3, 0.28).color(crimson, 1.55, 0.94).under(crimsonDeep, 0.48);
        vs(kit, tx, ty, tz, 1.7, crimsonHot, crimson, dirX, dirZ, 7, 0.17, 7);
        spawnBurst(kit, Mt.glint, crimsonHot, voidMagenta, 16, tx, ty, tz, 0.78, 4.0, [1.0, 2.6], [0.36, 0.68], [0.18, 0.34]);
        kit.light(tx, tz, ty, crimson, 2.4, 6.4, 0.26);
        break;
      }

      case 'abyss_drake': {
        // 沧溟应龙 · 「苍溟青金龙爪浪」：千里江山石青金横扫巨弧 + 青水雾浪 + 龙雷星爆（全去旧紫色）
        const dragonHot = Lt(0xa8fff0);
        const dragonTeal = Lt(0x2fa89c);
        const dragonGold = Lt(0xffd670);
        const dragonDeep = Lt(0x134a52);
        const sx = ux + dirX * (rad * 0.75);
        const sy = uy + h * 0.52;
        const sz = uz + dirZ * (rad * 0.75);
        const sweep = qo(kit, sx, sy, sz, facing, rad * 1.45 + 1.1, 0.32, dragonTeal, 2.45, 0.55, true, 0.95);
        sweep.k = 0.86;
        const goldArc = qo(kit, sx, sy + 0.18, sz, facing, rad * 1.25 + 0.9, 0.18, dragonGold, 2.1, -0.32, true, 0.9);
        goldArc.k = 0.75;
        bn(kit, tx, tz, 3.1, 0.42, dragonTeal, 1.65, 0.26, 0.26);
        vs(kit, tx, ty, tz, 1.85, dragonHot, dragonGold, dirX, dirZ, 5, 0.2, 6);
        U0(kit, tx, ty, tz, 5, 5, 5, dragonGold, dragonTeal, 0.2);
        spawnBurst(kit, Mt.smoke, dragonHot, dragonDeep, 5, tx, 0.45, tz, 0.9, 2.5, [0.6, 1.7], [0.48, 0.8], [0.42, 0.7]);
        kit.light(tx, tz, ty, dragonTeal, 2.4, 7.0, 0.28);
        break;
      }

      case 'star_colossus': {
        // 镇岳神兽 · 「浑天金印震岳击」：玄重鎏金震地印 + 浑天星纹双环 + 冲天金芒 + 轻震屏幕
        const goldHot = Lt(0xfff4c2);
        const bronzeGold = Lt(0xf0b848);
        const cinnabar = Lt(0xd4402c);
        const darkBronze = Lt(0x1e352e);
        const hx = tx;
        const hz = tz;
        bn(kit, hx, hz, 3.8, 0.48, bronzeGold, 1.8, 0.32, 0.22);
        bn(kit, hx, hz, 2.3, 0.32, cinnabar, 1.6, 0.22, 0.38);
        kit.decals.add(Xt.sigil, hx, hz, 3.2, 1.05).params(3, 0.35).color(bronzeGold, 1.6, 0.95).under(darkBronze, 0.5);
        kit.decals.add(Xt.star, hx, hz, 2.6, 0.9).params(8, 1.8).color(goldHot, 1.5, 0.9).under(cinnabar, 0.35);
        vs(kit, hx, 0.85, hz, 2.1, goldHot, bronzeGold, 0, 1, 6, 0.22, 6);
        Ni(kit, hx, 0.3, hz, 6, 0.9, 2.2, bronzeGold, darkBronze, 0.65);
        spawnBurst(kit, Mt.ember, goldHot, cinnabar, 10, hx, 0.6, hz, 1.1, 3.6, [1.5, 3.6], [0.42, 0.72], [0.22, 0.36]);
        kit.light(hx, hz, 1.4, bronzeGold, 2.8, 8.2, 0.3);
        kit.shake(0.11, hx, hz);
        break;
      }
    }
  });
}
