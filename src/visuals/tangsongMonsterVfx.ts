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
    kind === 'ember_golem'
      ? 0xff5a1f
      : kind === 'star_colossus'
        ? 0xf0b848
        : kind === 'glimwing'
          ? 0x9ceeff
          : kind === 'abyss_drake'
            ? 0x2fa89c
            : kind === 'frost_golem'
              ? 0x4cc4ff
              : 0xff2838;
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
        // 暗黑执政官 · Dark Archon (红球)：「猩红幽能震爆」——赤红灵能冲环 + 血色星火迸散
        const crimsonHot = Lt(0xffa6ad);
        const crimson = Lt(0xff2838);
        const crimsonDeep = Lt(0x4a0c14);
        const sx = ux + dirX * (rad * 0.6);
        const sy = uy + h * 0.56;
        const sz = uz + dirZ * (rad * 0.6);
        const arc = qo(kit, sx, sy, sz, facing, rad * 1.3 + 0.7, 0.2, crimson, 2.2, 0.38, true, 0.9);
        arc.k = 0.8;
        bn(kit, tx, tz, 2.4, 0.36, crimson, 1.55, 0.24, 0.3);
        kit.decals.add(Xt.sigil, tx, tz, 2.1, 0.72).params(3, 0.25).color(crimson, 1.45, 0.92).under(crimsonDeep, 0.42);
        vs(kit, tx, ty, tz, 1.35, crimsonHot, crimson, dirX, dirZ, 5, 0.16, 5);
        spawnBurst(kit, Mt.glint, crimsonHot, crimson, 8, tx, ty, tz, 0.65, 3.2, [0.8, 2.2], [0.35, 0.62], [0.16, 0.28]);
        kit.light(tx, tz, ty, crimson, 1.85, 5.0, 0.22);
        break;
      }

      case 'glimwing': {
        // 执政官 · Archon (白球)：「苍白幽能冲击」——冰白青电弧 + 苍蓝电花四射
        const psiWhite = Lt(0xf2fcff);
        const psiCyan = Lt(0x88e6ff);
        const psiDeep = Lt(0x286898);
        const mx = ux + dirX * 0.72;
        const my = uy + h * 0.64;
        const mz = uz + dirZ * 0.72;
        const arc = qo(kit, mx, my, mz, facing, 1.35, 0.18, psiCyan, 2.0, 0.28, true, 0.88);
        arc.k = 0.78;
        bn(kit, tx, tz, 1.9, 0.32, psiCyan, 1.45, 0.2, 0.34);
        vs(kit, mx, my, mz, 1.1, psiWhite, psiCyan, dirX, dirZ, 4, 0.14, 4);
        spawnBurst(kit, Mt.glint, psiWhite, psiCyan, 8, mx, my, mz, 0.45, 3.6, [0.5, 1.8], [0.3, 0.52], [0.15, 0.24]);
        kit.light(tx, tz, ty, psiDeep, 1.65, 4.4, 0.2);
        break;
      }

      case 'frost_golem': {
        // 蛤蟆文太（蓝buff）：「妙木水铁炮 · 巨刃劈」——宽刃寒光斜斩 + 碧波水浪炸裂
        const bladeWhite = Lt(0xf2fbff);
        const waterBlue = Lt(0x4cc4ff);
        const deepWater = Lt(0x183c5e);
        const sx = ux + dirX * (rad * 0.72);
        const sy = uy + h * 0.56;
        const sz = uz + dirZ * (rad * 0.72);
        const slash1 = qo(kit, sx, sy, sz, facing, rad * 1.28 + 0.95, 0.26, bladeWhite, 2.25, 0.52, true, 0.95);
        slash1.k = 0.82;
        bn(kit, tx, tz, 2.35, 0.36, waterBlue, 1.55, 0.24, 0.28);
        kit.decals.add(Xt.sigil, tx, tz, 2.0, 0.7).params(3, 0.22).color(waterBlue, 1.4, 0.9).under(deepWater, 0.36);
        vs(kit, tx, ty, tz, 1.45, bladeWhite, waterBlue, dirX, dirZ, 5, 0.18, 5);
        spawnBurst(kit, Mt.frost, bladeWhite, waterBlue, 10, tx, ty, tz, 0.65, 3.2, [0.8, 2.5], [0.4, 0.7], [0.18, 0.3]);
        kit.light(tx, tz, ty, waterBlue, 1.9, 5.4, 0.24);
        break;
      }

      case 'ember_golem': {
        // 九喇嘛（红buff）：「九尾炽焰爪 · 尾兽赤波」——炽橙双道狐爪弧 + 焚地裂纹 + 查克拉赤焰迸裂
        const fireHot = Lt(0xffd66e);
        const fireOrange = Lt(0xff5a1f);
        const fireDeep = Lt(0x5e1408);
        const sx = ux + dirX * (rad * 0.72);
        const sy = uy + h * 0.56;
        const sz = uz + dirZ * (rad * 0.72);
        const clawL = qo(kit, sx, sy + 0.16, sz, facing, rad * 1.28 + 0.9, 0.26, fireOrange, 2.3, 0.5, true, 0.94);
        clawL.k = 0.84;
        const clawR = qo(kit, sx, sy - 0.1, sz, facing, rad * 1.18 + 0.85, 0.24, fireHot, 2.15, -0.48, true, 0.92);
        clawR.k = 0.78;
        bn(kit, tx, tz, 2.45, 0.36, fireOrange, 1.65, 0.26, 0.26);
        kit.decals.add(Xt.cracks, tx, tz, 2.1, 0.88).params(0, 0.55).color(fireOrange, 1.5).under(fireDeep, 0.48);
        H0(kit, tx, ty, tz, 7, 6, fireHot, fireOrange, 0, 0, 0, 0.36, 0.16);
        spawnBurst(kit, Mt.flame, fireHot, fireOrange, 10, tx, ty, tz, 0.6, 3.2, [1.4, 3.4], [0.35, 0.62], [0.22, 0.36]);
        kit.light(tx, tz, ty, fireOrange, 2.2, 6.0, 0.26);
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
