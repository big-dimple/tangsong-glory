/**
 * tangsongMainMonsters3D.ts — 执政官（白球 / 红球）与 九喇嘛（红 Buff）高精 3D 躯体雕塑
 *
 *   1. glimwing    -> 执政官 · Archon（星际争霸白球）：深靛青星灵暗影战躯 + 炽亮电青狭瞳 + 外展双爪
 *   2. mossback    -> 暗黑执政官 · Dark Archon（星际争霸红球）：黑曜暗红魔躯 + 猩红炽瞳 + 暗金锐甲
 *   3. ember_golem -> 九喇嘛 · 九尾妖狐（火影忍者红 Buff）：复用九色玄鹿同级毛发材质（K.fur/En.fur）与 Di 多骨骼柔顺蒙皮 + 健硕四肢 + 9 条锯齿烈焰妖尾
 */

import type {
  MonsterAnimOut,
  MonsterAnimState,
  MonsterDef,
  MonsterEngineApi,
  MonsterPose,
} from './tangsongMonsters3D';

const clamp01 = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 1 : v);
const smoothStep = (e0: number, e1: number, x: number): number => {
  const t = clamp01((x - e0) / (e1 - e0 || 1e-5));
  return t * t * (3 - 2 * t);
};
const easeOutCub = (v: number): number => {
  const k = 1 - clamp01(v);
  return 1 - k * k * k;
};
const segProg = (t: number, a: number, b: number): number => clamp01((t - a) / (b - a || 1e-5));

/**
 * 星际争霸 · 执政官 / 暗黑执政官 核心暗影战躯：
 *   浮于通透高速粒子风暴中央，线条利落硬朗，与外圈白蓝/正红粒子流形成鲜明暗明对比。
 */
export function buildArchonMonster(
  api: MonsterEngineApi,
  kind: 'mossback' | 'glimwing',
  isDark: boolean,
): MonsterDef {
  const { Wa, Ls, K, pt, Jo } = api;
  const rig = new Wa();
  const root = rig.add('root', -1, 0, 0, 0);
  const s = isDark ? 1.06 : 0.98;
  const bodyY = isDark ? 1.56 : 1.48;

  const body = rig.add('body', root, 0, bodyY, 0);
  const chest = rig.add('chest', body, 0, bodyY + 0.08 * s, 0.02 * s);
  const head = rig.add('head', chest, 0, bodyY + 0.34 * s, 0.08 * s);
  const shL = rig.add('shL', chest, 0.28 * s, bodyY + 0.16 * s, 0.02 * s);
  const armL = rig.add('armL', shL, 0.32 * s, bodyY + 0.10 * s, 0.05 * s);
  const foreL = rig.add('foreL', armL, 0.56 * s, bodyY - 0.12 * s, 0.14 * s);
  const shR = rig.add('shR', chest, -0.28 * s, bodyY + 0.16 * s, 0.02 * s);
  const armR = rig.add('armR', shR, -0.32 * s, bodyY + 0.10 * s, 0.05 * s);
  const foreR = rig.add('foreR', armR, -0.56 * s, bodyY - 0.08 * s, 0.24 * s);
  const wisp0 = rig.add('wisp0', body, 0, bodyY - 0.32 * s, -0.02 * s);
  const wisp1 = rig.add('wisp1', wisp0, 0, bodyY - 0.66 * s, -0.06 * s);

  const pal = isDark
    ? {
        bodyDark: 0x16040a,
        bodyEdge: 0x380b18,
        armorDark: 0x260710,
        armorTrim: 0xd1182c,
        coreGlow: 0xff162c,
        eyeGlow: 0xff2838,
        hitTint: 0xff2c3d,
        radius: 1.05,
        height: 2.58,
      }
    : {
        bodyDark: 0x101c34,
        bodyEdge: 0x2a4880,
        armorDark: 0x182b4e,
        armorTrim: 0x70deff,
        coreGlow: 0x9ef0ff,
        eyeGlow: 0xf4fdff,
        hitTint: 0x8ceaff,
        radius: 0.92,
        height: 2.42,
      };

  const m = new Ls();
  m.crease = 58;

  // 1. 倒三角暗影星灵胸腹
  m.bone(body);
  m.paint(pal.bodyDark, {
    c2: pal.bodyEdge,
    gloss: 0.48,
    mat: K.metal,
    ao: 0.9,
    by: (_x: number, y: number, z: number) => clamp01((y - (bodyY - 0.25 * s)) * 1.4 + z * 0.9),
  });
  m.lathe(
    [
      [bodyY - 0.34 * s, 0.085 * s, 0.075 * s, 0, -0.02 * s],
      [bodyY - 0.18 * s, 0.135 * s, 0.105 * s, 0, 0],
      [bodyY + 0.04 * s, 0.24 * s, 0.165 * s, 0, 0.03 * s],
      [bodyY + 0.21 * s, 0.26 * s, 0.175 * s, 0, 0.04 * s],
      [bodyY + 0.28 * s, 0.15 * s, 0.115 * s, 0, 0.03 * s],
    ],
    {
      seg: 16,
      crease: 60,
      shape: (ang: number, idx: number) => (idx >= 2 && idx <= 3 ? 1 + 0.12 * Math.cos(ang * 2) : 1),
    },
  );

  // 胸腹灵能脉络与领缘饰带
  m.bone(chest);
  m.paint(pal.coreGlow, { c2: pal.armorTrim, glow: 1.05, gloss: 0.9, mat: K.crystal, line: 0 });
  m.tube(
    [
      [0, bodyY + 0.20 * s, 0.175 * s, 0.032 * s],
      [0, bodyY + 0.06 * s, 0.185 * s, 0.026 * s],
      [0, bodyY - 0.12 * s, 0.135 * s, 0.015 * s],
    ],
    { seg: 8, crease: 45 },
  );
  for (const side of [1, -1]) {
    m.paint(pal.armorTrim, { c2: pal.coreGlow, glow: 0.55, gloss: 0.85, mat: K.metal, line: 0 });
    m.tube(
      [
        [side * 0.04 * s, bodyY + 0.22 * s, 0.165 * s, 0.016 * s],
        [side * 0.18 * s, bodyY + 0.20 * s, 0.135 * s, 0.018 * s],
        [side * 0.28 * s, bodyY + 0.15 * s, 0.03 * s, 0.015 * s],
      ],
      { seg: 8 },
    );
  }

  // 2. 后掠神经冠星灵战盔 + 狭长炽瞳
  m.bone(head);
  m.paint(pal.bodyDark, {
    c2: pal.bodyEdge,
    gloss: 0.52,
    mat: K.metal,
    by: (_x: number, y: number, z: number) => clamp01((y - (bodyY + 0.3 * s)) * 2.2 - z * 0.8),
  });
  m.g(pt(0, bodyY + 0.36 * s, 0.07 * s, -44, 0, 0), () => {
    m.lathe(
      [
        [0.0, 0.088 * s, 0.11 * s],
        [0.10 * s, 0.122 * s, 0.15 * s],
        [0.24 * s, 0.092 * s, 0.122 * s],
        [0.42 * s, 0.044 * s, 0.058 * s],
        [0.54 * s, 0.008 * s, 0.014 * s],
      ],
      {
        seg: 16,
        crease: 56,
        shape: (ang: number, idx: number) => (idx <= 2 ? 1 + 0.14 * Math.cos(ang * 2) : 1),
      },
    );
  });
  m.paint(pal.armorDark, { c2: pal.armorTrim, gloss: 0.72, mat: K.metal });
  for (const side of [1, -1]) {
    m.g(pt(side * 0.07 * s, bodyY + 0.38 * s, 0.175 * s, 14, side * 24, side * -12), () => {
      m.box(0, 0, 0, 0.074 * s, 0.03 * s, 0.098 * s, 0.01);
    });
  }
  m.paint(pal.eyeGlow, { glow: 1.35, gloss: 1, mat: K.crystal, line: 0 });
  for (const side of [1, -1]) {
    m.g(pt(side * 0.054 * s, bodyY + 0.36 * s, 0.2 * s, -8, side * 18, side * -18), () => {
      m.ball(0, 0, 0, 0.038 * s, 0.013 * s, 0.024 * s, 0, 2);
    });
  }

  // 3. 锐利新月星灵肩甲
  for (const side of [1, -1]) {
    m.bone(side > 0 ? shL : shR);
    m.paint(pal.armorDark, { c2: pal.bodyEdge, gloss: 0.72, mat: K.metal });
    m.g(pt(side * 0.28 * s, bodyY + 0.18 * s, 0.02 * s, -8, side * 12, side * -26), () => {
      m.tube(
        [
          [-side * 0.04 * s, 0.05 * s, 0.04 * s, 0.068 * s, 0.048 * s],
          [side * 0.08 * s, 0.08 * s, 0.02 * s, 0.076 * s, 0.052 * s],
          [side * 0.21 * s, 0.03 * s, -0.02 * s, 0.048 * s, 0.03 * s],
          [side * 0.3 * s, -0.06 * s, -0.05 * s, 0.012 * s, 0.01 * s],
        ],
        { seg: 10, crease: 38 },
      );
      m.paint(pal.armorTrim, { c2: pal.coreGlow, glow: 0.68, gloss: 0.9, mat: K.crystal, line: 0 });
      m.tube(
        [
          [-side * 0.02 * s, 0.085 * s, 0.04 * s, 0.015 * s],
          [side * 0.15 * s, 0.085 * s, 0.01 * s, 0.013 * s],
          [side * 0.28 * s, -0.04 * s, -0.05 * s, 0.008 * s],
        ],
        { seg: 6 },
      );
    });
  }

  // 4. 修长暗影双臂与四指锐爪（从发光粒子环内破壳而出）
  for (const side of [1, -1]) {
    const uBone = side > 0 ? armL : armR;
    const fBone = side > 0 ? foreL : foreR;
    const uX = side * 0.32 * s;
    const uY = bodyY + 0.10 * s;
    const uZ = 0.05 * s;
    const eX = side * 0.56 * s;
    const eY = bodyY - 0.10 * s;
    const eZ = side < 0 ? 0.25 * s : 0.14 * s;
    const hX = side < 0 ? -0.68 * s : 0.76 * s;
    const hY = side < 0 ? bodyY - 0.02 * s : bodyY - 0.26 * s;
    const hZ = side < 0 ? 0.68 * s : 0.30 * s;

    m.bone(uBone);
    m.paint(pal.bodyDark, { c2: pal.bodyEdge, gloss: 0.45, mat: K.metal });
    m.tube(
      [
        [uX, uY, uZ, 0.078 * s],
        [(uX + eX) * 0.5, (uY + eY) * 0.5, (uZ + eZ) * 0.5, 0.058 * s],
        [eX, eY, eZ, 0.052 * s],
      ],
      { seg: 12, crease: 60 },
    );

    m.bone(fBone);
    m.paint(pal.bodyDark, {
      c2: pal.armorTrim,
      gloss: 0.55,
      mat: K.metal,
      by: (_x: number, _y: number, z: number) => clamp01((z - eZ) * 1.4),
    });
    m.tube(
      [
        [eX, eY, eZ, 0.054 * s],
        [(eX + hX) * 0.5, (eY + hY) * 0.5, (eZ + hZ) * 0.5, 0.044 * s],
        [hX, hY, hZ, 0.036 * s],
      ],
      { seg: 12, crease: 56 },
    );
    m.paint(pal.armorTrim, { glow: 0.72, gloss: 0.9, mat: K.crystal, line: 0 });
    m.ball((eX + hX) * 0.5, (eY + hY) * 0.5 + 0.02 * s, (eZ + hZ) * 0.5, 0.038 * s, 0.024 * s, 0.13 * s, 0, 1);

    for (let c = -1.5; c <= 1.5; c += 1) {
      const fOffX = hX + c * 0.03 * s;
      const fOffY = hY - Math.abs(c) * 0.015 * s;
      const tipX = fOffX + (side < 0 ? c * 0.034 * s : side * 0.085 * s);
      const tipY = fOffY - 0.05 * s;
      const tipZ = hZ + (side < 0 ? 0.19 * s : 0.11 * s);
      m.paint(pal.bodyEdge, { c2: pal.coreGlow, glow: 0.65, mat: K.crystal, line: 0 });
      m.tube(
        [
          [fOffX, fOffY, hZ, 0.014 * s],
          [(fOffX + tipX) * 0.5, fOffY + 0.015 * s, (hZ + tipZ) * 0.5, 0.01 * s],
          [tipX, tipY, tipZ, 0.002 * s],
        ],
        { seg: 6 },
      );
    }
  }

  // 5. 消融尾流
  m.bone(wisp0);
  m.paint(pal.bodyDark, { c2: pal.armorTrim, glow: 0.35, glow2: 0.8, mat: K.crystal, line: 0 });
  m.tube(
    [
      [0, bodyY - 0.28 * s, -0.01 * s, 0.11 * s],
      [0, bodyY - 0.52 * s, -0.04 * s, 0.072 * s],
      [0, bodyY - 0.72 * s, -0.07 * s, 0.038 * s],
    ],
    { seg: 12, crease: 65 },
  );
  m.bone(wisp1);
  m.paint(pal.coreGlow, { c2: pal.armorDark, glow: 0.65, glow2: 0.15, mat: K.crystal, line: 0 });
  m.tube(
    [
      [0, bodyY - 0.70 * s, -0.07 * s, 0.036 * s],
      [0, bodyY - 0.92 * s, -0.10 * s, 0.018 * s],
      [0, bodyY - 1.10 * s, -0.13 * s, 0.003 * s],
    ],
    { seg: 10 },
  );

  m.bakeGrounding(pal.height, 0.65, 0.35);

  const blend = (_prev: unknown, next: string) => (next === 'attack' ? 0.07 : 0.16);
  const animate = (pose: MonsterPose, st: MonsterAnimState, out: MonsterAnimOut) => {
    const T = st.time + st.seed * 11;
    const hit = Jo ? Jo(st.hitT) : 0;
    const spawnS = st.spawnT >= 0 ? easeOutCub(clamp01(st.spawnT / 0.9)) : 1;
    const hover = Math.sin(T * 2.5) * 0.08 + Math.sin(T * 5.2) * 0.025;

    pose.pos(body, 0, hover, 0);
    pose.scale(body, spawnS);
    pose.rot(body, Math.sin(T * 1.9) * 3.5 + hit * 10, Math.sin(T * 1.3) * 4, Math.cos(T * 1.5) * 3);
    pose.rot(head, 4 + Math.sin(T * 2.2) * 3, Math.sin(T * 1.6) * 5, 0);

    pose.rot(armL, 12 + Math.sin(T * 2.8) * 6, -18, 28 + Math.sin(T * 2.4) * 5);
    pose.rot(foreL, -34 + Math.sin(T * 3.4) * 6, 12, -16);
    pose.rot(armR, -18 + Math.sin(T * 2.6 + 1.2) * 5, 14, -18);
    pose.rot(foreR, -22 + Math.cos(T * 3.2) * 5, -8, 10);

    pose.rot(wisp0, 8 + Math.sin(T * 4.4) * 9, 0, Math.cos(T * 3.8) * 8);
    pose.rot(wisp1, 10 + Math.cos(T * 5.1) * 12, 0, Math.sin(T * 4.2) * 10);

    if (st.anim === 'move') {
      pose.rot(body, 14 + hover * 18, Math.sin(st.stride * Math.PI * 2) * 6, 0);
      pose.rot(armL, 26, -24, 34);
      pose.rot(armR, -28, 18, -22);
      pose.rot(wisp0, 22, 0, 0);
    } else if (st.anim === 'attack') {
      const p = st.p;
      const wind = smoothStep(0, 0.32, p);
      const strike = segProg(p, 0.32, 0.62);
      const rec = 1 - segProg(p, 0.62, 1.0);
      const surge = wind * (1 - strike) * -12 + Math.sin(strike * Math.PI) * 26;
      pose.rot(body, surge * 0.6, -surge * 0.45, 0);
      pose.rot(armR, -34 - Math.sin(strike * Math.PI) * 38, 16, -22 * rec);
      pose.rot(foreR, -16 - Math.sin(strike * Math.PI) * 28, 0, 8);
      pose.rot(armL, 18 + Math.sin(strike * Math.PI) * 16, -20, 32);
      out.glow = 1.45;
    } else if (st.anim === 'dead') {
      const d = clamp01(st.t / 1.1);
      pose.pos(body, 0, -0.55 * d, 0);
      pose.rot(body, 32 * d, d * 240, 0);
      pose.scale(body, Math.max(0.05, 1 - d));
    }

    if (hit > 0.01) {
      out.tint = hit * 0.65;
      out.tintColor = pal.hitTint;
      out.glow = Math.max(out.glow, 1.55);
    }
  };

  return {
    key: `monster:${kind}`,
    geometry: m.build(),
    rig,
    height: pal.height,
    radius: pal.radius,
    scale: 1,
    stride: isDark ? 1.8 : 1.6,
    triangles: m.triangleCount,
    deathDur: 1.25,
    spawnDur: 0.95,
    outline: isDark ? 1.25 : 1.15,
    attach: {
      chest: { joint: chest, x: 0, y: 0, z: 0 },
      head: { joint: head, x: 0, y: 0.16, z: 0.16 },
      muzzle: { joint: foreR, x: 0, y: 0, z: 0.32 },
      weapon: { joint: foreR, x: 0, y: 0, z: 0.32 },
      tail: { joint: wisp1, x: 0, y: -0.2, z: -0.05 },
    },
    blend,
    animate,
  };
}

/**
 * 火影忍者 · 九喇嘛 (ember_golem):
 *   复用原版九色玄鹿同级丝质皮毛纹理（K.fur / En.fur / patternScale: 7）与 Di 多骨骼柔顺蒙皮，
 *   打造健硕狐躯与筋骨四肢 + 炭黑内耳与斜掠眼纹 + 猩红竖瞳与獠牙 + 9 条怒张锯齿赤橙妖狐大尾。
 */
export function buildKuramaMonster(api: MonsterEngineApi): MonsterDef {
  const { Lm, Ls, K, En, pt, Di, Ds, _a, Im, V1, XU, Jo, origMonsters } = api;
  if (!Lm || !Di || !Ds || !_a || !Im || !V1 || !XU) {
    return origMonsters.ember_golem();
  }

  const lm = Lm({
    pelvis: [1.18, -0.80],
    chest: [1.38, 0.56],
    neck: [[1.56, 1.02]],
    head: [1.68, 1.42],
    jaw: [1.54, 1.50],
    tail: [[1.30, -1.24]],
    front: [
      [0.54, 1.32, 0.60],
      [0.64, 0.74, 0.50],
      [0.70, 0.12, 0.78],
    ],
    hind: [
      [0.54, 1.20, -0.82],
      [0.64, 0.66, -0.60],
      [0.64, 0.12, -0.94],
    ],
    bendFront: -1,
    bendHind: 1,
  });

  const rig = lm.rig;
  const earL = rig.add('earL', lm.head, 0.22, 1.94, 1.24);
  const earR = rig.add('earR', lm.head, -0.22, 1.94, 1.24);

  const tailRoots: number[] = [];
  const tailMids: number[] = [];
  const tailTips: number[] = [];
  const tailYawDegs = [-86, -64, -42, -20, 0, 20, 42, 64, 86];
  const tailPitchDegs = [22, 34, 48, 62, 72, 62, 48, 34, 22];
  const tailLengths = [2.05, 2.28, 2.48, 2.66, 2.78, 2.66, 2.48, 2.28, 2.05];

  for (let i = 0; i < 9; i++) {
    const yaw = (tailYawDegs[i] * Math.PI) / 180;
    const pitch = (tailPitchDegs[i] * Math.PI) / 180;
    const len = tailLengths[i];
    const dirX = Math.sin(yaw) * Math.cos(pitch);
    const dirY = Math.sin(pitch);
    const dirZ = -Math.cos(yaw) * Math.cos(pitch);

    const bx = dirX * 0.16;
    const by = 1.22 + dirY * 0.14;
    const bz = -1.04 + dirZ * 0.16;
    const mx = bx + dirX * len * 0.48 + Math.sin(yaw) * 0.22;
    const my = by + dirY * len * 0.56;
    const mz = bz + dirZ * len * 0.42;
    const tx = bx + dirX * len * 0.88;
    const ty = by + dirY * len * 0.94 + 0.16;
    const tz = bz + dirZ * len * 0.72 + (i >= 2 && i <= 6 ? 0.26 : 0.08);

    const t0 = rig.add(`kTail${i}_0`, lm.pelvis, bx, by, bz);
    const t1 = rig.add(`kTail${i}_1`, t0, mx, my, mz);
    const t2 = rig.add(`kTail${i}_2`, t1, tx, ty, tz);
    tailRoots.push(t0);
    tailMids.push(t1);
    tailTips.push(t2);
  }

  const FUR_CORE = 0xc8380a;
  const FUR_SHADOW = 0x761704;
  const FUR_LIGHT = 0xea5a18;
  const DARK_INK = 0x160c0a;
  const furOpts = {
    mat: K.fur ?? K.leather,
    pattern: (En as { fur?: number })?.fur ?? 0,
    patternScale: 7,
    patternAmt: 0.45,
    grain: 0.07,
  };

  const m = new Ls();
  m.crease = 68;

  // 1. 多骨骼柔顺蒙皮躯干（pelvis <-> chest 无硬接缝，肌肉线条媲美九色玄鹿）
  const spineBind = Di(rig, [lm.pelvis, lm.chest], 1.15);
  m.bind(spineBind).paint(FUR_CORE, {
    c2: FUR_SHADOW,
    by: (_x: number, y: number) => clamp01((1.28 - y) * 1.4),
    ...furOpts,
  });
  m.tube(
    [
      [0, 1.20, -1.06, 0.32, 0.30],
      [0, 1.24, -0.70, 0.40, 0.38],
      [0, 1.22, -0.20, 0.29, 0.27],
      [0, 1.36, 0.34, 0.46, 0.44],
      [0, 1.46, 0.72, 0.42, 0.40],
      [0, 1.56, 1.02, 0.30, 0.28],
    ],
    { seg: 16, crease: 68 },
  );

  // 颈背与肩颊烈焰棘毛簇
  m.bone(lm.chest);
  m.paint(FUR_LIGHT, { c2: FUR_SHADOW, ...furOpts });
  for (let k = 0; k < 5; k++) {
    m.g(pt(0, 1.66 - k * 0.08, 0.82 - k * 0.30, -34, 0, 0), () => {
      m.crystal(0.088 - k * 0.008, 0.46 - k * 0.03, 5, 0.3, 0.18);
    });
  }
  for (const side of [1, -1]) {
    for (let k = 0; k < 3; k++) {
      m.g(pt(side * 0.38, 1.54 - k * 0.11, 0.62 - k * 0.22, -24, side * 38, side * -34), () => {
        m.crystal(0.068, 0.36, 4, 0.35, 0.2);
      });
    }
  }

  // 2. 凶悍狐首、高耸尖耳、斜飞黑眼纹、猩红竖瞳与森白獠牙
  m.bone(lm.head);
  m.paint(FUR_CORE, {
    c2: FUR_LIGHT,
    by: (_x: number, y: number, z: number) => clamp01((y - 1.52) * 1.4 + (z - 1.2) * 0.5),
    ...furOpts,
  });
  m.ball(0, 1.68, 1.38, 0.40, 0.33, 0.46, 0, 2);
  m.tube(
    [
      [0, 1.66, 1.52, 0.21, 0.17],
      [0, 1.63, 1.84, 0.145, 0.115],
      [0, 1.61, 2.02, 0.088, 0.078],
    ],
    { seg: 12, crease: 52 },
  );
  m.paint(DARK_INK, { gloss: 0.5, mat: K.leather });
  m.ball(0, 1.64, 2.06, 0.055, 0.042, 0.05, 0, 1);

  for (const side of [1, -1]) {
    m.paint(FUR_LIGHT, { c2: FUR_CORE, ...furOpts });
    m.g(pt(side * 0.34, 1.58, 1.34, -12, side * 52, side * -42), () => m.crystal(0.08, 0.4, 5, 0.35, 0.2));
    m.g(pt(side * 0.30, 1.50, 1.42, -4, side * 48, side * -54), () => m.crystal(0.066, 0.34, 5, 0.35, 0.2));

    m.paint(DARK_INK, { gloss: 0.35, mat: K.leather });
    m.tube(
      [
        [side * 0.11, 1.72, 1.78, 0.036, 0.022],
        [side * 0.24, 1.77, 1.62, 0.045, 0.026],
        [side * 0.33, 1.82, 1.44, 0.028, 0.018],
      ],
      { seg: 8 },
    );
    m.paint(0xff1810, { c2: 0xff4616, glow: 1.25, gloss: 0.95, mat: K.crystal, line: 0 });
    m.g(pt(side * 0.20, 1.73, 1.71, 0, side * 26, side * 14), () => {
      m.ball(0, 0, 0, 0.058, 0.032, 0.042, 0, 1);
    });
    m.paint(0x100404, { line: 0, mat: K.crystal });
    m.g(pt(side * 0.21, 1.73, 1.75, 0, side * 26, 0), () => {
      m.ball(0, 0, 0, 0.014, 0.028, 0.014, 0, 1);
    });

    m.paint(0xf4efe4, { gloss: 0.72, mat: K.crystal });
    m.g(pt(side * 0.095, 1.55, 1.93, 165, 0, side * 8), () => m.crystal(0.028, 0.135, 5, 0.25, 0.2));
    for (let t = 0; t < 2; t++) {
      m.g(pt(side * 0.105, 1.56, 1.80 - t * 0.08, 170, 0, 0), () => m.crystal(0.02, 0.085, 4, 0.25, 0.2));
    }
  }

  m.bone(lm.jaw);
  m.paint(FUR_SHADOW, { c2: FUR_CORE, ...furOpts });
  m.tube(
    [
      [0, 1.52, 1.50, 0.145, 0.115],
      [0, 1.51, 1.80, 0.105, 0.085],
      [0, 1.51, 1.98, 0.068, 0.055],
    ],
    { seg: 10, crease: 45 },
  );
  m.paint(0xf4efe4, { gloss: 0.72, mat: K.crystal });
  for (const side of [1, -1]) {
    m.g(pt(side * 0.075, 1.54, 1.92, -16, 0, side * -6), () => m.crystal(0.024, 0.105, 4, 0.25, 0.2));
  }

  for (const earBone of [earL, earR]) {
    const side = earBone === earL ? 1 : -1;
    m.bone(earBone);
    m.g(pt(side * 0.22, 1.92, 1.24, -46, side * 22, side * -28), () => {
      m.paint(FUR_CORE, { c2: FUR_SHADOW, ...furOpts });
      m.lathe(
        [
          [0.0, 0.145, 0.095],
          [0.24, 0.135, 0.08],
          [0.54, 0.075, 0.044],
          [0.82, 0.012, 0.01],
        ],
        { seg: 10, crease: 36 },
      );
      m.paint(DARK_INK, { gloss: 0.1, mat: K.leather });
      m.g(pt(0, 0.28, 0.046, 0, 0, 0), () => m.crystal(0.08, 0.56, 4, 0.45, 0.18));
    });
  }

  // 3. 健硕肌肉四肢与 Di 多骨骼蒙皮（媲美九色玄鹿的粗细肌肉节奏，告别火柴细腿）
  for (const leg of lm.legs) {
    const legBind = Di(rig, [leg.upper, leg.lower, leg.foot], 0.45);
    m.bind(legBind).paint(FUR_CORE, {
      c2: FUR_SHADOW,
      by: (_x: number, y: number) => clamp01((1.2 - y) * 1.15),
      ...furOpts,
    });
    if (leg.front) {
      m.tube(
        [
          [leg.side * 0.50, 1.38, 0.56, 0.24, 0.28],
          [leg.side * 0.58, 1.06, 0.58, 0.19, 0.22],
          [leg.side * 0.64, 0.74, 0.50, 0.145, 0.16],
          [leg.side * 0.68, 0.44, 0.62, 0.12, 0.125],
          [leg.side * 0.70, 0.14, 0.78, 0.115, 0.11],
        ],
        { seg: 10, cap0: false, crease: 64 },
      );
    } else {
      m.tube(
        [
          [leg.side * 0.48, 1.26, -0.82, 0.28, 0.34],
          [leg.side * 0.58, 0.96, -0.78, 0.22, 0.26],
          [leg.side * 0.64, 0.66, -0.60, 0.15, 0.17],
          [leg.side * 0.64, 0.38, -0.78, 0.12, 0.125],
          [leg.side * 0.64, 0.14, -0.94, 0.115, 0.11],
        ],
        { seg: 10, cap0: false, crease: 64 },
      );
    }

    m.bone(leg.foot);
    const fx = leg.side * (leg.front ? 0.70 : 0.64);
    const fz = leg.front ? 0.78 : -0.94;
    m.paint(FUR_SHADOW, { c2: DARK_INK, gloss: 0.22, mat: K.leather });
    m.ball(fx, 0.11, fz + 0.08, 0.155, 0.095, 0.195, 0, 1);
    m.paint(0xf0e9dc, { gloss: 0.7, mat: K.crystal });
    for (let c = -1; c <= 1; c++) {
      m.g(pt(fx + c * 0.068, 0.075, fz + 0.24, 72, c * 14, 0), () => m.crystal(0.025, 0.17, 4, 0.3, 0.2));
    }
  }

  // 4. 九条带锯齿烈焰毛刺的 S 弯妖狐大尾
  for (let i = 0; i < 9; i++) {
    const yaw = (tailYawDegs[i] * Math.PI) / 180;
    const pitch = (tailPitchDegs[i] * Math.PI) / 180;
    const len = tailLengths[i];
    const dirX = Math.sin(yaw) * Math.cos(pitch);
    const dirY = Math.sin(pitch);
    const dirZ = -Math.cos(yaw) * Math.cos(pitch);

    const p0x = dirX * 0.14;
    const p0y = 1.22 + dirY * 0.14;
    const p0z = -1.04 + dirZ * 0.14;

    const pts: number[][] = [];
    const steps = 8;
    const midSwirlX = Math.sin(yaw) * 0.34;
    const curlFwd = i >= 2 && i <= 6 ? 0.42 : 0.18;
    for (let sIdx = 0; sIdx <= steps; sIdx++) {
      const u = sIdx / steps;
      const arcLift = Math.sin(u * Math.PI) * 0.46;
      const sCurve = Math.sin(u * Math.PI * 1.35) * 0.22;
      const px = p0x + dirX * len * u + midSwirlX * Math.sin(u * Math.PI);
      const py = p0y + dirY * len * u + arcLift + (u > 0.65 ? (u - 0.65) * 0.35 : 0);
      const pz = p0z + dirZ * len * u + sCurve + Math.pow(u, 2.2) * curlFwd;
      const rBase =
        u < 0.15
          ? 0.13 + u * 0.45
          : u < 0.72
            ? 0.20 + Math.sin(u * Math.PI) * 0.08
            : Math.max(0.015, 0.23 * Math.pow(1 - (u - 0.72) / 0.28, 1.35));
      pts.push([px, py, pz, rBase, rBase * 0.92]);
    }

    m.bone(tailRoots[i]);
    m.bind((_x: number, _y: number, _z: number, f: number) => {
      const d1 = f < 0.38 ? 0 : smoothStep(0.35, 0.56, f);
      const d2 = f < 0.72 ? 0 : smoothStep(0.7, 0.9, f);
      if (d2 > 0.02) return [tailMids[i], tailTips[i], d2];
      if (d1 > 0.02) return [tailRoots[i], tailMids[i], d1];
      return [tailRoots[i], tailRoots[i], 1];
    });
    m.paint(FUR_SHADOW, {
      c2: FUR_LIGHT,
      glow: 0.06,
      glow2: 0.18,
      by: (_x: number, _y: number, _z: number, f: number) => clamp01(f * 1.15),
      ...furOpts,
    });
    m.tube(pts, {
      seg: 10,
      crease: 52,
      shape: (ang: number, segIdx: number) => {
        if (segIdx <= 0 || segIdx >= steps) return 1;
        return 1 + 0.28 * Math.pow(Math.abs(Math.sin(ang * 3 + segIdx * 0.7)), 1.4);
      },
    });
  }

  m.bakeGrounding(2.45, 0.65, 0.36);

  const blend = (_prev: unknown, next: string) => (next === 'attack' ? 0.08 : 0.16);
  const animate = (pose: MonsterPose, st: MonsterAnimState, out: MonsterAnimOut) => {
    const T = st.time + st.seed * 13;
    const hit = Jo ? Jo(st.hitT) : 0;
    const spawnS = st.spawnT >= 0 ? easeOutCub(clamp01(st.spawnT / 1.0)) : 1;
    const breath = Math.sin(T * 2.4);

    pose.scale(lm.pelvis, spawnS);
    pose.pos(lm.pelvis, 0, breath * 0.025, 0);
    pose.rot(lm.chest, breath * 2.2 - hit * 10, 0, 0);
    pose.rot(lm.head, -6 + breath * 2.2, Math.sin(T * 1.1) * 4, 0);
    pose.rot(lm.jaw, 14 + Math.max(0, breath) * 9, 0, 0);

    for (let i = 0; i < 9; i++) {
      const ph = T * (2.6 + (i % 3) * 0.35) + i * 0.72;
      pose.rot(tailRoots[i], Math.sin(ph) * 8, Math.cos(ph * 0.85) * 9, Math.sin(ph * 0.7) * 5);
      pose.rot(tailMids[i], Math.sin(ph - 0.8) * 14, Math.cos(ph * 0.9 - 0.7) * 11, 0);
      pose.rot(tailTips[i], Math.sin(ph - 1.5) * 18, Math.cos(ph - 1.4) * 12, 0);
    }

    if (st.anim === 'move') {
      Im(lm, pose, st.stride, { sway: 6, bob: 0.09, swing: 0.42, lift: 0.24 });
      pose.rot(lm.head, 4, 0, 0);
      for (let i = 0; i < 9; i++) {
        pose.add(tailRoots[i], -8 + Math.sin(st.stride * Math.PI * 2 + i) * 7, 0, 0);
      }
    } else if (st.anim === 'attack') {
      const p = st.p;
      const wind = smoothStep(0, 0.3, p);
      const lunge = segProg(p, 0.3, 0.58);
      const rec = 1 - segProg(p, 0.58, 1);
      const rear = wind * (1 - lunge);
      const pounce = Math.sin(lunge * Math.PI);
      pose.pos(lm.pelvis, 0, rear * 0.14, -rear * 0.24 + pounce * 0.44);
      pose.rot(lm.chest, -22 * rear + 20 * pounce, 0, 0);
      pose.rot(lm.head, -18 * rear + 14 * pounce, 0, 0);
      pose.rot(lm.jaw, 38 * rear + 28 * pounce, 0, 0);
      Ds(lm, pose, 1, 0.18 * pounce, 0.28 * rear + 0.14 * pounce, 0.42 * pounce, -24 * pounce);
      for (let i = 0; i < 9; i++) {
        pose.add(tailRoots[i], 14 * pounce * rec, (i - 4) * 3 * pounce, 0);
        pose.add(tailMids[i], 18 * pounce, 0, 0);
      }
      out.glow = 1.25;
    } else if (st.anim === 'dead') {
      const d = clamp01(st.t / 1.5);
      pose.pos(lm.pelvis, 0, -0.58 * d * d, 0);
      pose.rot(lm.pelvis, 70 * d * d, 0, 18 * d);
      pose.rot(lm.jaw, 22 * d, 0, 0);
    }

    if (hit > 0.01) {
      out.tint = hit * 0.48;
      out.tintColor = 0xff7038;
    }
  };

  return {
    key: 'monster:ember_golem',
    geometry: m.build(),
    rig,
    height: 2.45,
    radius: 1.35,
    scale: 1,
    stride: 2.2,
    triangles: m.triangleCount,
    deathDur: 1.8,
    spawnDur: 1.05,
    outline: 1.55,
    attach: {
      chest: { joint: lm.chest, x: 0, y: 0.15, z: 0.2 },
      head: { joint: lm.head, x: 0, y: 0.18, z: 0.3 },
      muzzle: { joint: lm.head, x: 0, y: -0.04, z: 0.65 },
      weapon: { joint: lm.legs[1].foot, x: 0, y: 0, z: 0.26 },
      tail: { joint: tailMids[4], x: 0, y: 0.2, z: -0.25 },
    },
    blend,
    animate,
  };
}
