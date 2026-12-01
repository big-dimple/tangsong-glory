/**
 * tangsongMainMonsters3D.ts — 4 大野怪高精 3D 躯体雕塑
 *
 *   1. frost_golem -> 执政官 · Archon（星际争霸白球 · 蓝 Buff）：大体型深靛星灵战躯 + 幽能背翼 + 外展双爪
 *   2. ember_golem -> 暗黑执政官 · Dark Archon（星际争霸红球 · 红 Buff）：大体型黑曜暗红魔躯 + 腥红炽瞳 + 暗金锐甲
 *   3. mossback    -> 九喇嘛 · 九尾妖狐（小野怪）：紧致丝质皮毛 + 躯干一体化无缝四肢 + 四爪脚踏赤焰 + 9 条锯齿烈焰妖尾
 *   4. glimwing    -> 蓝焰独角兽（双人小野怪）：宝蓝苍焰骏马 + 螺旋晶角 + 蓝焰鬃尾 + 躯干一体化无缝四蹄脚踏蓝焰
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
  kind: 'frost_golem' | 'ember_golem',
  isDark: boolean,
): MonsterDef {
  const { Wa, Ls, K, pt, Jo } = api;
  const rig = new Wa();
  const root = rig.add('root', -1, 0, 0, 0);
  const s = isDark ? 1.52 : 1.46;
  const bodyY = isDark ? 1.94 : 1.88;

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
        radius: 1.42,
        height: 3.38,
      }
    : {
        bodyDark: 0x101c34,
        bodyEdge: 0x2a4880,
        armorDark: 0x182b4e,
        armorTrim: 0x70deff,
        coreGlow: 0x9ef0ff,
        eyeGlow: 0xf4fdff,
        hitTint: 0x8ceaff,
        radius: 1.38,
        height: 3.25,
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
    // 后掠星灵灵能背翼（增强红蓝 Buff 巨型执政官的剪影识别度）
    m.paint(pal.armorTrim, { c2: pal.coreGlow, glow: 0.82, gloss: 0.95, mat: K.crystal, line: 0 });
    m.g(pt(side * 0.16 * s, bodyY + 0.24 * s, -0.14 * s, -36, side * 26, side * -32), () => {
      m.crystal(0.056 * s, 0.58 * s, 4, 0.34, 0.18);
    });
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
    stride: 2.0,
    triangles: m.triangleCount,
    deathDur: 1.55,
    spawnDur: 1.05,
    outline: isDark ? 1.5 : 1.45,
    attach: {
      chest: { joint: chest, x: 0, y: 0, z: 0 },
      head: { joint: head, x: 0, y: 0.16 * s, z: 0.16 * s },
      muzzle: { joint: foreR, x: 0, y: 0, z: 0.32 * s },
      weapon: { joint: foreR, x: 0, y: 0, z: 0.32 * s },
      tail: { joint: wisp1, x: 0, y: -0.2 * s, z: -0.05 * s },
    },
    blend,
    animate,
  };
}

/**
 * 火影忍者 · 九喇嘛 (mossback · 小野怪):
 *   丝质皮毛纹理（K.fur / En.fur / patternScale: 7）与 Di 多骨骼柔顺蒙皮，
 *   四肢根部深嵌躯干并绑定脊柱根骨 + cap0 封口实现无缝一体衔接 + 9 条锯齿烈焰妖狐大尾。
 */
export function buildKuramaMonster(api: MonsterEngineApi): MonsterDef {
  const { Lm, Ls, K, En, pt, Di, Ds, _a, Im, V1, XU, Jo, origMonsters } = api;
  if (!Lm || !Di || !Ds || !_a || !Im || !V1 || !XU) {
    return origMonsters.mossback();
  }

  const lm = Lm({
    pelvis: [1.22, -0.78],
    chest: [1.38, 0.52],
    neck: [[1.54, 1.00]],
    head: [1.66, 1.40],
    jaw: [1.52, 1.48],
    tail: [[1.28, -1.20]],
    front: [
      [0.34, 1.26, 0.52],
      [0.46, 0.72, 0.44],
      [0.50, 0.12, 0.68],
    ],
    hind: [
      [0.32, 1.16, -0.78],
      [0.44, 0.64, -0.62],
      [0.46, 0.12, -0.88],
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
      [0, 1.22, -1.04, 0.34, 0.32],
      [0, 1.24, -0.74, 0.46, 0.42],
      [0, 1.24, -0.20, 0.35, 0.33],
      [0, 1.36, 0.36, 0.50, 0.46],
      [0, 1.44, 0.72, 0.44, 0.41],
      [0, 1.54, 1.00, 0.30, 0.28],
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

  // 3. 健硕肌肉四肢（随胸/腰脊骨一起 Di 蒙皮 + cap0 封口 + 腿根深埋躯干内部，杜绝穿帮断裂）
  for (const leg of lm.legs) {
    const legBind = Di(rig, [leg.front ? lm.chest : lm.pelvis, leg.upper, leg.lower, leg.foot], 0.56);
    m.bind(legBind).paint(FUR_CORE, {
      c2: FUR_SHADOW,
      by: (_x: number, y: number) => clamp01((1.2 - y) * 1.15),
      ...furOpts,
    });
    if (leg.front) {
      m.tube(
        [
          [leg.side * 0.18, 1.36, 0.48, 0.22, 0.25],
          [leg.side * 0.35, 1.18, 0.52, 0.19, 0.23],
          [leg.side * 0.46, 0.72, 0.44, 0.135, 0.15],
          [leg.side * 0.48, 0.42, 0.56, 0.115, 0.12],
          [leg.side * 0.50, 0.14, 0.68, 0.105, 0.105],
        ],
        { seg: 10, cap0: true, crease: 64 },
      );
    } else {
      m.tube(
        [
          [leg.side * 0.16, 1.24, -0.76, 0.24, 0.28],
          [leg.side * 0.34, 1.04, -0.76, 0.21, 0.25],
          [leg.side * 0.44, 0.64, -0.62, 0.14, 0.16],
          [leg.side * 0.45, 0.38, -0.75, 0.115, 0.12],
          [leg.side * 0.46, 0.14, -0.88, 0.105, 0.105],
        ],
        { seg: 10, cap0: true, crease: 64 },
      );
    }

    m.bone(leg.foot);
    const fx = leg.rx;
    const fz = leg.rz;
    m.paint(FUR_SHADOW, { c2: DARK_INK, gloss: 0.22, mat: K.leather });
    m.ball(fx, 0.11, fz + 0.08, 0.145, 0.09, 0.185, 0, 1);
    m.paint(0xf0e9dc, { gloss: 0.7, mat: K.crystal });
    for (let c = -1; c <= 1; c++) {
      m.g(pt(fx + c * 0.062, 0.075, fz + 0.23, 72, c * 14, 0), () => m.crystal(0.023, 0.16, 4, 0.3, 0.2));
    }
    // 四爪脚踏炽红烈焰火环与舔舐火舌（低绿蓝通道，防止 AgX 高光泛粉）
    m.paint(0xb80804, { c2: 0xef1c04, glow: 0.48, glow2: 0.78, mat: K.crystal, line: 0 });
    m.g(pt(fx, 0.045, fz + 0.04, 90, 0, 0), () => m.torus(0.185, 0.04, 0.026, 10, 4));
    for (let f = 0; f < 5; f++) {
      const ang = (f / 5) * Math.PI * 2 + 0.3;
      const ox = fx + Math.cos(ang) * 0.16;
      const oz = fz + 0.04 + Math.sin(ang) * 0.16;
      m.paint(0xb80804, { c2: 0xef1c04, glow: 0.44, glow2: 0.82, mat: K.crystal, line: 0 });
      m.g(pt(ox, 0.08, oz, -22 + Math.sin(ang) * 14, 0, -Math.cos(ang) * 20), () => {
        m.crystal(0.055, 0.40 + (f % 2) * 0.14, 4, 0.3, 0.18);
      });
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

    let groundIdle = true;
    if (st.anim === 'move') {
      groundIdle = false;
      Im(lm, pose, st.stride, { style: 'bound', stride: 1.85, lift: 0.40, bob: 0.10, pitch: 6, curl: 34 });
      pose.rot(lm.head, 4, 0, 0);
      for (let i = 0; i < 9; i++) {
        pose.add(tailRoots[i], -8 + Math.sin(st.stride * Math.PI * 2 + i) * 7, 0, 0);
      }
    } else if (st.anim === 'attack') {
      groundIdle = false;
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
      const f1 = lm.legs[1];
      Ds(lm, pose, 1, f1.rx + 0.18 * pounce, f1.ry + 0.32 * rear + 0.18 * pounce, f1.rz + 0.46 * pounce, -24 * pounce);
      _a(lm, pose, 0, 0, 12);
      for (let i = 0; i < 9; i++) {
        pose.add(tailRoots[i], 14 * pounce * rec, (i - 4) * 3 * pounce, 0);
        pose.add(tailMids[i], 18 * pounce, 0, 0);
      }
      out.glow = 1.25;
    } else if (st.anim === 'dead') {
      groundIdle = false;
      const d = clamp01(st.t / 1.5);
      pose.pos(lm.pelvis, 0, -0.58 * d * d, 0);
      pose.rot(lm.pelvis, 70 * d * d, 0, 18 * d);
      pose.rot(lm.jaw, 22 * d, 0, 0);
    }
    if (groundIdle) _a(lm, pose);

    if (hit > 0.01) {
      out.tint = hit * 0.48;
      out.tintColor = 0xff7038;
    }
  };

  return {
    key: 'monster:mossback',
    geometry: m.build(),
    rig,
    height: 2.45,
    radius: 1.25,
    scale: 0.68,
    stride: 1.85,
    triangles: m.triangleCount,
    deathDur: 1.45,
    spawnDur: 0.95,
    outline: 1.35,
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

/**
 * 蓝焰独角兽 · 双人小野怪 (glimwing):
 *   湛蓝苍焰马匹毛发 + 额顶螺旋发光晶角 + 电光蓝焰鬃尾 + 深蓝星纹鞍饰 +
 *   随胸/腰脊骨一起 Di 蒙皮并深嵌躯干的四蹄（四蹄脚踏蓝色火焰，绝无断裂穿帮）
 */
export function buildCelestialHorseMonster(api: MonsterEngineApi): MonsterDef {
  const { Lm, Ls, K, En, pt, Di, Ds, _a, V1, Im, Jo, origMonsters } = api;
  if (!Lm || !Di || !Ds || !_a || !Im || !V1) {
    return origMonsters.glimwing();
  }

  const lm = Lm({
    pelvis: [1.58, -0.90],
    chest: [1.62, 0.48],
    neck: [
      [1.92, 0.94],
      [2.28, 1.24],
    ],
    head: [2.56, 1.48],
    tail: [[1.62, -1.44]],
    front: [
      [0.32, 1.42, 0.52],
      [0.34, 0.80, 0.58],
      [0.34, 0.12, 0.54],
    ],
    hind: [
      [0.34, 1.44, -0.88],
      [0.36, 0.82, -1.16],
      [0.36, 0.12, -1.06],
    ],
    bendFront: 1,
    bendHind: -1,
  });

  const rig = lm.rig;
  const earL = rig.add('earL', lm.head, 0.14, 2.74, 1.38);
  const earR = rig.add('earR', lm.head, -0.14, 2.74, 1.38);
  const tail0 = rig.add('hTail0', lm.pelvis, 0, 1.60, -1.44);
  const tail1 = rig.add('hTail1', tail0, 0, 1.18, -1.78);
  const tail2 = rig.add('hTail2', tail1, 0, 0.68, -1.90);

  const COAT_TOP = 0x4ca8ff;
  const COAT_MID = 0x1b52b4;
  const COAT_DEEP = 0x0b1f48;
  const FLAME_BLUE = 0x1688ff;
  const FLAME_CYAN = 0x9cf8ff;
  const HORN_BASE = 0x48d0ff;
  const HORN_TIP = 0xf0feff;
  const ARMOR_DARK = 0x0e244c;
  const GOLD_TRIM = 0xd8b45c;
  const HOOF_DARK = 0x101c30;

  const furOpts = {
    mat: K.fur ?? K.leather,
    pattern: (En as { fur?: number })?.fur ?? 0,
    patternScale: 7,
    patternAmt: 0.42,
    grain: 0.06,
  };

  const m = new Ls();
  m.crease = 64;

  // 1. 健美蓝焰马躯（pelvis <-> chest 多骨骼柔顺蒙皮，深胸宽臀收腰）
  const spineBind = Di(rig, [lm.pelvis, lm.chest], 1.15);
  m.bind(spineBind).paint(COAT_TOP, {
    c2: COAT_MID,
    glow: 0.04,
    by: (_x: number, y: number, z: number) => clamp01((1.66 - y) * 1.35 - z * 0.16),
    ...furOpts,
  });
  m.tube(
    [
      [0, 1.54, -1.44, 0.14, 0.18],
      [0, 1.58, -1.20, 0.38, 0.42],
      [0, 1.56, -0.84, 0.48, 0.50],
      [0, 1.54, -0.22, 0.44, 0.46],
      [0, 1.56, 0.38, 0.49, 0.52],
      [0, 1.66, 0.72, 0.41, 0.46],
    ],
    { seg: 16, crease: 66 },
  );

  // 2. 昂扬弓颈与炽燃蓝焰长鬃
  const neckBind = Di(rig, [lm.chest, ...lm.neck, lm.head], 0.58);
  m.bind(neckBind).paint(COAT_TOP, {
    c2: COAT_MID,
    glow: 0.04,
    by: (_x: number, y: number) => clamp01((2.25 - y) * 0.9),
    ...furOpts,
  });
  m.tube(
    [
      [0, 1.68, 0.56, 0.34, 0.42],
      [0, 1.94, 0.92, 0.25, 0.33],
      [0, 2.26, 1.18, 0.20, 0.26],
      [0, 2.52, 1.38, 0.16, 0.21],
    ],
    { seg: 14, crease: 62 },
  );

  // 颈脊连排飘逸电光蓝焰长鬃（9 缕舔舐幽蓝火焰后飘）
  m.bind(neckBind).paint(FLAME_BLUE, {
    c2: FLAME_CYAN,
    glow: 0.52,
    glow2: 1.2,
    mat: K.crystal,
    line: 0,
  });
  for (let i = 0; i < 9; i++) {
    const u = i / 8;
    const mx = Math.sin(i * 1.4) * 0.025;
    const my = 2.66 - u * 0.96;
    const mz = 1.24 - u * 0.64;
    m.g(pt(mx, my, mz, -56 - u * 18, Math.sin(i) * 8, 0), () => {
      m.crystal(0.072 + Math.sin(u * Math.PI) * 0.03, 0.38 + Math.sin(u * Math.PI) * 0.18, 5, 0.32, 0.18);
    });
  }

  // 3. 隽秀独角兽头颅（湛蓝毛皮 + 螺旋晶角 + 马耳 + 炽亮冰青双瞳）
  m.bone(lm.head);
  m.paint(COAT_TOP, {
    c2: COAT_MID,
    glow: 0.04,
    by: (_x: number, y: number, z: number) => clamp01((z - 1.45) * 1.4 - (y - 2.5) * 0.5),
    ...furOpts,
  });
  // 头骨腮帮 + 修长下倾马吻
  m.ball(0, 2.56, 1.44, 0.21, 0.23, 0.28, 0, 2);
  m.tube(
    [
      [0, 2.54, 1.52, 0.16, 0.19],
      [0, 2.40, 1.80, 0.12, 0.14],
      [0, 2.29, 2.02, 0.092, 0.105],
    ],
    { seg: 12, crease: 52 },
  );
  // 唇鼻暗宝蓝绒吻与双鼻孔
  m.paint(COAT_DEEP, { gloss: 0.3, mat: K.leather });
  m.ball(0, 2.27, 2.05, 0.088, 0.078, 0.075, 0, 1);
  for (const side of [1, -1]) {
    m.paint(0x091326, { mat: K.leather, line: 0 });
    m.ball(side * 0.055, 2.30, 2.08, 0.02, 0.018, 0.016, 0, 1);
  }

  // 独角兽螺旋晶角（自额心挺拔昂起，确保俯视与侧视均清晰锐利）
  m.g(pt(0, 2.66, 1.56, 22, 0, 0), () => {
    m.paint(GOLD_TRIM, { c2: 0xfff0b2, gloss: 0.9, mat: K.metal });
    m.g(pt(0, 0.01, 0, 90, 0, 0), () => m.torus(0.08, 0.02, 0.018, 12, 4));
    m.paint(HORN_BASE, { c2: HORN_TIP, glow: 0.85, glow2: 1.6, gloss: 1, mat: K.crystal, line: 0 });
    m.lathe(
      [
        [0.0, 0.078, 0.078],
        [0.20, 0.064, 0.064],
        [0.42, 0.048, 0.048],
        [0.68, 0.030, 0.030],
        [0.94, 0.005, 0.005],
      ],
      {
        seg: 12,
        crease: 42,
        shape: (ang: number, idx: number) => 1 + 0.18 * Math.sin(ang * 3 + idx * 1.15),
      },
    );
  });
  // 额心蓝焰晶石
  m.paint(0x8cf6ff, { c2: 0xffffff, glow: 0.95, mat: K.crystal, line: 0 });
  m.ball(0, 2.58, 1.66, 0.042, 0.052, 0.036, 0, 1);

  // 冰青亮瞳 + 警觉前指尖马耳
  for (const side of [1, -1]) {
    m.paint(0x8cf8ff, { glow: 1.35, gloss: 1, mat: K.crystal, line: 0 });
    m.ball(side * 0.155, 2.58, 1.62, 0.034, 0.036, 0.034, 0, 1);
    const earBone = side > 0 ? earL : earR;
    m.bone(earBone);
    m.g(pt(side * 0.135, 2.74, 1.38, 14, side * 12, side * -12), () => {
      m.paint(COAT_TOP, { c2: COAT_MID, glow: 0.04, ...furOpts });
      m.lathe(
        [
          [0, 0.056, 0.042],
          [0.11, 0.052, 0.036],
          [0.24, 0.016, 0.014],
        ],
        { seg: 8, crease: 36 },
      );
      m.paint(FLAME_BLUE, { c2: FLAME_CYAN, glow: 0.45, mat: K.crystal, line: 0 });
      m.ball(0, 0.1, 0.025, 0.022, 0.058, 0.016, 0, 1);
    });
  }

  // 4. 深海暗蓝流焰鞍甲（沿马背 Z 轴水平包裹马腹）与胸前蓝焰晶徽
  m.bone(lm.chest);
  m.paint(ARMOR_DARK, {
    c2: 0x081632,
    gloss: 0.28,
    grain: 0.04,
    mat: K.metal,
    by: (_x: number, y: number) => clamp01((1.72 - y) * 1.4),
  });
  m.g(pt(0, 1.56, -0.18, 90, 0, 0), () => {
    m.lathe(
      [
        [-0.36, 0.45, 0.48],
        [0.0, 0.48, 0.51],
        [0.32, 0.46, 0.49],
      ],
      {
        seg: 18,
        crease: 44,
      },
    );
    m.paint(0x48d4ff, { c2: FLAME_CYAN, glow: 0.55, gloss: 0.9, mat: K.crystal, line: 0 });
    m.g(pt(0, -0.34, 0, 90, 0, 0), () => m.torus(0.47, 0.02, 0.018, 18, 4));
    m.g(pt(0, 0.30, 0, 90, 0, 0), () => m.torus(0.48, 0.02, 0.018, 18, 4));
  });
  // 蓝焰胸带与心口苍蓝火晶
  m.paint(0x48d4ff, { c2: FLAME_CYAN, glow: 0.55, gloss: 0.9, mat: K.crystal, line: 0 });
  m.g(pt(0, 1.66, 0.54, 62, 0, 0), () => m.torus(0.42, 0.026, 0.022, 18, 5, { crease: 26 }));
  m.paint(FLAME_CYAN, { c2: 0xffffff, glow: 1.05, gloss: 1, mat: K.crystal, line: 0 });
  m.ball(0, 1.64, 0.92, 0.088, 0.088, 0.056, 0, 1);

  // 5. 四条修长健硕马腿（随胸/腰脊骨一起 Di 蒙皮 + cap0 封口 + 四蹄脚踏蓝色火焰）
  for (const leg of lm.legs) {
    const legBind = Di(rig, [leg.front ? lm.chest : lm.pelvis, leg.upper, leg.lower, leg.foot], 0.56);
    m.bind(legBind).paint(COAT_MID, {
      c2: COAT_DEEP,
      by: (_x: number, y: number) => clamp01((1.35 - y) * 0.95),
      ...furOpts,
    });
    if (leg.front) {
      m.tube(
        [
          [leg.side * 0.16, 1.54, 0.48, 0.20, 0.24],
          [leg.side * 0.30, 1.36, 0.52, 0.18, 0.22],
          [leg.side * 0.34, 1.04, 0.57, 0.115, 0.13],
          [leg.side * 0.34, 0.80, 0.58, 0.095, 0.105],
          [leg.side * 0.34, 0.48, 0.56, 0.070, 0.076],
          [leg.side * 0.34, 0.22, 0.54, 0.068, 0.072],
        ],
        { seg: 10, cap0: true, crease: 60 },
      );
    } else {
      m.tube(
        [
          [leg.side * 0.16, 1.56, -0.84, 0.23, 0.28],
          [leg.side * 0.33, 1.36, -0.92, 0.21, 0.28],
          [leg.side * 0.36, 1.06, -1.08, 0.135, 0.18],
          [leg.side * 0.36, 0.82, -1.16, 0.095, 0.11],
          [leg.side * 0.36, 0.48, -1.11, 0.072, 0.078],
          [leg.side * 0.36, 0.22, -1.06, 0.068, 0.072],
        ],
        { seg: 10, cap0: true, crease: 60 },
      );
    }

    // 腕踝后挑炽燃蓝焰距毛
    m.bone(leg.lower).paint(FLAME_BLUE, { c2: FLAME_CYAN, glow: 0.55, glow2: 1.25, gloss: 0.9, mat: K.crystal, line: 0 });
    for (let k = 0; k < 2; k++) {
      m.g(pt(leg.rx, 0.32 - k * 0.05, leg.rz - 0.06, -34, 0, leg.side * 8), () => {
        m.crystal(0.048, 0.28 - k * 0.05, 4, 0.4, 0.18);
      });
    }

    // 坚硬马蹄 + 蹄底蓝焰火环 + 5 簇缠绕蹄踝升腾的 3D 蓝色火舌
    m.bone(leg.foot).paint(HOOF_DARK, { c2: 0x264878, gloss: 0.62, mat: K.metal });
    m.lathe(
      [
        [0, 0.115, 0.138, leg.rx, leg.rz + 0.032],
        [0.10, 0.105, 0.122, leg.rx, leg.rz + 0.022],
        [0.21, 0.082, 0.09, leg.rx, leg.rz + 0.005],
      ],
      { seg: 10, crease: 28 },
    );
    m.paint(FLAME_BLUE, { c2: FLAME_CYAN, glow: 0.85, glow2: 1.4, mat: K.crystal, line: 0 });
    m.g(pt(leg.rx, 0.045, leg.rz + 0.02, 90, 0, 0), () => m.torus(0.145, 0.036, 0.024, 10, 4));
    for (let f = 0; f < 5; f++) {
      const ang = (f / 5) * Math.PI * 2 + 0.25;
      const ox = leg.rx + Math.cos(ang) * 0.125;
      const oz = leg.rz + 0.02 + Math.sin(ang) * 0.125;
      m.paint(FLAME_BLUE, { c2: FLAME_CYAN, glow: 0.72, glow2: 1.4, mat: K.crystal, line: 0 });
      m.g(pt(ox, 0.07, oz, -18 + Math.sin(ang) * 14, 0, -Math.cos(ang) * 18), () => {
        m.crystal(0.044, 0.3 + (f % 2) * 0.11, 4, 0.3, 0.18);
      });
    }
  }

  // 6. 飘逸苍蓝烈焰三骨长马尾（尾根高拱如虹，末梢拂踝）
  const tailBind = Di(rig, [tail0, tail1, tail2], 0.55);
  m.bind(tailBind).paint(FLAME_BLUE, {
    c2: FLAME_CYAN,
    glow: 0.42,
    glow2: 1.05,
    by: (_x: number, y: number) => clamp01((1.6 - y) * 1.15),
    mat: K.crystal,
    line: 0,
  });
  m.tube(
    [
      [0, 1.60, -1.44, 0.085, 0.08],
      [0, 1.50, -1.72, 0.16, 0.15],
      [0, 1.18, -1.86, 0.21, 0.19],
      [0, 0.78, -1.92, 0.17, 0.16],
      [0, 0.42, -1.98, 0.06, 0.055],
    ],
    {
      seg: 10,
      crease: 56,
      shape: (ang: number, segIdx: number) => (segIdx > 0 && segIdx < 4 ? 1 + 0.22 * Math.sin(ang * 3 + segIdx) : 1),
    },
  );

  m.bakeGrounding(2.85, 0.65, 0.36);

  const blend = (_prev: unknown, next: string) => (next === 'attack' ? 0.08 : 0.16);
  const animate = (pose: MonsterPose, st: MonsterAnimState, out: MonsterAnimOut) => {
    const T = st.time + st.seed * 9;
    const hit = Jo ? Jo(st.hitT) : 0;
    const spawnS = st.spawnT >= 0 ? easeOutCub(clamp01(st.spawnT / 1.0)) : 1;
    const breath = Math.sin(T * 2.1);

    pose.scale(lm.pelvis, spawnS);
    pose.pos(lm.pelvis, 0, breath * 0.025, 0);
    pose.rot(lm.chest, breath * 1.8 - hit * 9, 0, 0);
    pose.rot(lm.head, breath * 2.2, Math.sin(T * 1.1) * 4, 0);
    pose.rot(earL, 4 + Math.sin(T * 3.1) * 5, 0, 0);
    pose.rot(earR, 4 + Math.cos(T * 2.7) * 5, 0, 0);
    pose.rot(tail0, 6 + Math.sin(T * 2.2) * 5, Math.cos(T * 1.6) * 8, 0);
    pose.rot(tail1, Math.sin(T * 2.2 - 0.8) * 10, Math.cos(T * 1.6 - 0.6) * 10, 0);
    pose.rot(tail2, Math.sin(T * 2.2 - 1.5) * 14, Math.cos(T * 1.6 - 1.2) * 12, 0);

    let groundIdle = true;
    if (st.anim === 'move') {
      groundIdle = false;
      Im(lm, pose, st.stride, { style: 'trot', stride: 1.95, lift: 0.36, bob: 0.06, pitch: 2.5, sway: 2.2, roll: 1.8, curl: 38 });
      pose.rot(lm.head, -6 + Math.sin(st.stride * Math.PI * 4) * 3, 0, 0);
      pose.add(tail0, 12, Math.sin(st.stride * Math.PI * 2) * 10, 0);
    } else if (st.anim === 'attack') {
      groundIdle = false;
      const p = st.p;
      const wind = smoothStep(0, 0.32, p);
      const stomp = segProg(p, 0.32, 0.64);
      const rear = wind * (1 - stomp);
      const smash = Math.sin(stomp * Math.PI);
      V1(lm, pose, rear * 0.72, 38, 0.22);
      const f0 = lm.legs[0];
      const f1 = lm.legs[1];
      Ds(lm, pose, 0, f0.rx, f0.ry + rear * 0.72, f0.rz + rear * 0.24 - smash * 0.18, -26 * rear);
      Ds(lm, pose, 1, f1.rx, f1.ry + rear * 0.86, f1.rz + rear * 0.32 - smash * 0.18, -32 * rear);
      pose.rot(lm.head, 16 * rear - 14 * smash, 0, 0);
      out.glow = 1.25;
    } else if (st.anim === 'dead') {
      groundIdle = false;
      const d = clamp01(st.t / 1.5);
      pose.pos(lm.pelvis, 0, -0.72 * d * d, 0);
      pose.rot(lm.pelvis, 75 * d * d, 0, 18 * d);
    }
    if (groundIdle) _a(lm, pose);

    if (hit > 0.01) {
      out.tint = hit * 0.45;
      out.tintColor = 0xa8f0ff;
    }
  };

  return {
    key: 'monster:glimwing',
    geometry: m.build(),
    rig,
    height: 2.85,
    radius: 1.25,
    scale: 0.62,
    stride: 1.95,
    triangles: m.triangleCount,
    deathDur: 1.35,
    spawnDur: 0.95,
    outline: 1.35,
    attach: {
      chest: { joint: lm.chest, x: 0, y: 0.2, z: 0.2 },
      head: { joint: lm.head, x: 0, y: 0.18, z: 0.28 },
      muzzle: { joint: lm.head, x: 0, y: -0.18, z: 0.56 },
      weapon: { joint: lm.legs[0].foot, x: 0, y: 0, z: 0.24 },
      tail: { joint: tail1, x: 0, y: -0.2, z: -0.15 },
    },
    blend,
    animate,
  };
}
