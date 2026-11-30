/**
 * tangsongMonsters3D.ts — 《唐宋荣耀》全 6 种野怪 3D 雕塑重塑
 *
 *   - ember_golem   -> 九喇嘛（火影忍者·九尾妖狐：橘红狐躯 + 狐吻尖耳猩红兽瞳 + 九条独立舞动炽焰狐尾）
 *   - frost_golem   -> 蛤蟆文太（火影忍者·妙木山老大：朱褐巨蟾 + 靛蓝武士羽织 + 巨型短太刀 + 烟斗与袅袅烟雾）
 *   - mossback      -> 暗黑执政官 · Dark Archon（星际争霸红球：猩红炽能球体 + 黑曜尖角幽能肩甲 + 三重赤电光环 + 悬浮尾涡）
 *   - glimwing      -> 执政官 · Archon（星际争霸白球：冰白青辉幽能球核 + 鎏金星灵肩甲 + 苍白闪电灵环 + 悬浮尾涡）
 *   - abyss_drake   -> 千里江山青金应龙（石青/石绿龙鳞 + 织金云翼 + 双环龙珠）
 *   - star_colossus -> 镇岳青铜浑天麒麟尊（商周饕餮肩甲 + 三戟玉冠 + 浑天星环）
 */

export interface MonsterPose {
  s: Float32Array;
  t: Float32Array;
  rot: (j: number, x: number, y: number, z: number) => MonsterPose;
  add: (j: number, x: number, y: number, z: number) => MonsterPose;
  pre: (j: number, x: number, y: number, z: number) => MonsterPose;
  pos: (j: number, x: number, y: number, z: number) => MonsterPose;
  move: (j: number, x: number, y: number, z: number) => MonsterPose;
  scale: (j: number, s: number) => MonsterPose;
}

export interface MonsterAnimState {
  time: number;
  seed: number;
  anim: string;
  p: number;
  t: number;
  windup: number;
  speed: number;
  stride: number;
  hitT: number;
  spawnT: number;
  mode: number;
}

export interface MonsterAnimOut {
  glow: number;
  tint: number;
  tintColor: number;
}

export interface LmLeg {
  upper: number;
  lower: number;
  foot: number;
  rx: number;
  ry: number;
  rz: number;
  side: number;
  bend: number;
  front: boolean;
}

export interface LmResult {
  rig: MonsterRig;
  pelvis: number;
  chest: number;
  neck: number[];
  head: number;
  jaw: number;
  tail: number[];
  legs: LmLeg[];
}

export interface MonsterRig {
  count: number;
  names: string[];
  bind: number[];
  add: (name: string, parent: number, x: number, y: number, z: number) => number;
  addChain: (name: string, parent: number, pts: number[][]) => number[];
  chain: (opts: Record<string, unknown>) => void;
  id: (name: string) => number;
  bx: (id: number) => number;
  by: (id: number) => number;
  bz: (id: number) => number;
}

export interface MonsterMeshBuilder {
  crease: number;
  rough: number;
  boneId: number;
  bone: (id: number) => MonsterMeshBuilder;
  bind: (fn: unknown) => MonsterMeshBuilder;
  paint: (hex: number, opts?: Record<string, unknown>) => MonsterMeshBuilder;
  g: (mat: unknown, fn: () => void) => void;
  lathe: (pts: number[][], opts?: Record<string, unknown>) => void;
  tube: (pts: number[][], opts?: Record<string, unknown>) => void;
  ball: (x: number, y: number, z: number, rx: number, ry: number, rz: number, flat?: number, deg?: number) => void;
  box: (x: number, y: number, z: number, w: number, h: number, d: number, bevel?: number) => void;
  extrude: (poly: number[][], depth: number, bevel?: number) => void;
  sheet: (nu: number, nv: number, point: (u: number, v: number) => number[], doubleSided?: boolean, crease?: number) => MonsterMeshBuilder;
  torus: (r: number, r1: number, r2?: number, seg?: number, tseg?: number, opts?: Record<string, unknown>) => void;
  crystal: (r: number, h: number, seg: number, taper?: number, sharp?: number) => void;
  bakeGrounding: (h?: number, minAo?: number, groundDark?: number) => void;
  build: () => unknown;
  triangleCount: number;
}

export type MonsterKind =
  | 'mossback'
  | 'glimwing'
  | 'frost_golem'
  | 'ember_golem'
  | 'abyss_drake'
  | 'star_colossus';

export interface MonsterDef {
  key: string;
  geometry: unknown;
  rig: MonsterRig;
  height: number;
  radius: number;
  scale: number;
  stride: number;
  triangles: number;
  deathDur: number;
  spawnDur: number;
  outline: number;
  attach: Record<string, { joint: number; x: number; y: number; z: number }>;
  blend: ((prev: unknown, next: string) => number) | ((...args: unknown[]) => number);
  animate: ((v: MonsterPose, st: MonsterAnimState, out: MonsterAnimOut) => void) | ((...args: unknown[]) => void);
}

export interface MonsterEngineApi {
  Wa: new () => MonsterRig;
  Lm: (spec: Record<string, unknown>) => LmResult;
  Ls: {
    prototype: MonsterMeshBuilder;
  } & (new () => MonsterMeshBuilder);
  K: Record<string, number>;
  En: Record<string, unknown>;
  pt: (
    x?: number,
    y?: number,
    z?: number,
    rx?: number,
    ry?: number,
    rz?: number,
    sx?: number,
    sy?: number,
    sz?: number,
  ) => unknown;
  bt?: (a: number, b: number, t: number) => number;
  Di?: (rig: MonsterRig, joints: number[], radius: number, endPt?: number[]) => unknown;
  Ds?: (
    lm: LmResult,
    pose: MonsterPose,
    idx: number,
    x: number,
    y: number,
    z: number,
    toeDeg?: number,
  ) => void;
  _a?: (lm: LmResult, pose: MonsterPose, dx?: number, dz?: number, mask?: number) => void;
  Im?: (lm: LmResult, pose: MonsterPose, stride: number, opts: Record<string, unknown>) => void;
  V1?: (lm: LmResult, pose: MonsterPose, k: number, tilt?: number, back?: number) => void;
  XU?: (
    lm: LmResult,
    pose: MonsterPose,
    idx: number,
    s: number,
    l: number,
    f?: number,
    o?: number,
  ) => void;
  Qn?: (e0: number, e1: number, x: number) => number;
  Gn?: (x: number) => number;
  Ct?: (x: number, a: number, b: number) => number;
  Xe?: (t: number, center: number, width: number) => number;
  Jo?: (hitT: number, dur?: number) => number;
  origMonsters: Record<MonsterKind, () => MonsterDef>;
}

function rgbToHsl(hex: number): [number, number, number] {
  const r = ((hex >>> 16) & 255) / 255;
  const g = ((hex >>> 8) & 255) / 255;
  const b = (hex & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) * 0.5;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

function mixHex(a: number, b: number, t: number): number {
  const k = t <= 0 ? 0 : t >= 1 ? 1 : t;
  const ar = (a >>> 16) & 255;
  const ag = (a >>> 8) & 255;
  const ab = a & 255;
  const br = (b >>> 16) & 255;
  const bg = (b >>> 8) & 255;
  const bb = b & 255;
  const r = Math.round(ar + (br - ar) * k);
  const g = Math.round(ag + (bg - ag) * k);
  const bl = Math.round(ab + (bb - ab) * k);
  return (r << 16) | (g << 8) | bl;
}

function toneRamp(hex: number, dark: number, mid: number, light: number, satShift = 0): number {
  const [, s, l] = rgbToHsl(hex);
  const base = l < 0.45 ? mixHex(dark, mid, l / 0.45) : mixHex(mid, light, (l - 0.45) / 0.55);
  return satShift > 0 ? mixHex(base, light, Math.min(0.45, s * satShift)) : base;
}

const glowOf = (opts?: Record<string, unknown>): number => Number(opts?.glow ?? 0);

interface PaletteSpec {
  exact?: Record<number, number>;
  remap: (hex: number, opts?: Record<string, unknown>) => number;
  ornament?: (
    rig: MonsterRig,
    m: MonsterMeshBuilder,
    rawPaint: (hex: number, opts?: Record<string, unknown>) => MonsterMeshBuilder,
    api: MonsterEngineApi,
  ) => void;
}

const PALETTES: Partial<Record<MonsterKind, PaletteSpec>> = {
  // 5. 千里江山青金应龙：石青/石绿龙鳞 + 织金云翼 + 龙角背鳍翼甲 + 双环护持炽金龙珠
  abyss_drake: {
    remap: (hex, opts) => {
      const [h, s, l] = rgbToHsl(hex);
      if (l > 0.88 && s < 0.25) return 0xf7ecd2;
      if (glowOf(opts) > 0.28) {
        return toneRamp(hex, 0xd49a35, 0xffd873, 0x9cf7e2);
      }
      if (s > 0.28 && (h >= 275 || h <= 45)) {
        return toneRamp(hex, 0x7d5721, 0xc9963f, 0xfae196, 0.2);
      }
      return toneRamp(hex, 0x16424a, 0x2c827e, 0x76decb, 0.25);
    },
    ornament: (rig, m, rawPaint, { K, pt }) => {
      try {
        const headId = rig.id('head');
        const chestId = rig.id('chest');
        const hx = rig.bx(headId);
        const hy = rig.by(headId);
        const hz = rig.bz(headId);

        // 龙首：吻前炽金双环龙珠 + 鎏金分叉唐龙双角
        m.bone(headId);
        const px = hx;
        const py = hy + 0.08;
        const pz = hz + 1.28;
        rawPaint.call(m, 0xffd269, { c2: 0xfff8db, glow: 0.9, gloss: 1, mat: K.crystal, line: 0 });
        m.ball(px, py, pz, 0.185, 0.185, 0.185, 0, 18);
        rawPaint.call(m, 0x78f0dc, { c2: 0xfff5d1, glow: 0.52, gloss: 0.9, mat: K.metal });
        m.g(pt(px, py, pz, 64, 24, 0), () => m.torus(0.28, 0.02, 0.018, 20, 5, { crease: 24 }));
        m.g(pt(px, py, pz, -36, -54, 18), () => m.torus(0.24, 0.015, 0.014, 18, 4, { crease: 24 }));

        for (const side of [1, -1]) {
          rawPaint.call(m, 0xe8bf5f, { c2: 0xfff2c2, gloss: 0.9, mat: K.metal });
          m.g(pt(hx + side * 0.22, hy + 0.34, hz - 0.12, -32, side * 18, side * -18), () => {
            m.crystal(0.055, 0.54, 5, 0.68, 0.18);
            m.g(pt(side * 0.04, 0.24, -0.02, 18, 0, side * -28), () => m.crystal(0.032, 0.26, 4, 0.72, 0.18));
          });
        }

        // 龙脊与翼肩：鎏金青玉脊鳍 + 翼根云纹青铜甲
        m.bone(chestId);
        for (let k = 0; k < 3; k++) {
          rawPaint.call(m, 0xdfa742, { c2: 0xfff0b8, gloss: 0.85, mat: K.metal });
          m.g(pt(0, 2.48 - k * 0.18, 0.9 - k * 0.65, -28, 0, 0), () => {
            m.extrude([[0, 0], [0.05, 0.34], [0, 0.48], [-0.05, 0.24]], 0.06, 0.015);
            rawPaint.call(m, 0x6ef2d6, { glow: 0.55, mat: K.crystal, line: 0 });
            m.ball(0, 0.26, 0, 0.04, 0.08, 0.04, 0, 8);
          });
        }
        for (const side of [1, -1]) {
          const wId = rig.id(`wingA${side}`);
          const wx = rig.bx(wId);
          const wy = rig.by(wId);
          const wz = rig.bz(wId);
          m.bone(wId);
          rawPaint.call(m, 0xc9963e, { c2: 0xfae08e, gloss: 0.88, mat: K.metal });
          m.g(pt(wx + side * 0.12, wy + 0.08, wz + 0.04, 8, side * 18, side * -16), () => {
            m.box(0, 0, 0, 0.44, 0.14, 0.36, 0.04);
          });
        }
      } catch {
        // 安全忽略
      }
    },
  },

  // 6. 镇岳青铜浑天麒麟尊：商周饕餮重肩甲 + 三戟帝玉冠 + 浑天朱金符石环 + 镇岳双拳甲
  star_colossus: {
    exact: {
      16764768: 0xd9a544,
      16773304: 0xffe99c,
      16774348: 0xfff5d4,
      16756800: 0xf7b240,
      16776160: 0xfff7db,
      4475512: 0x2b4a42,
      7897272: 0x528272,
      2566988: 0x1d332e,
      9071178: 0x709986,
    },
    remap: (hex, opts) => {
      const [h, , l] = rgbToHsl(hex);
      if (glowOf(opts) > 0.25 || l > 0.72 || (h >= 25 && h <= 75)) {
        return toneRamp(hex, 0xc7892c, 0xf2c25a, 0xfff5cc, 0.25);
      }
      return toneRamp(hex, 0x1c302b, 0x355c50, 0x6ea18e);
    },
    ornament: (rig, m, rawPaint, { K, pt }) => {
      try {
        const headId = rig.id('head');
        const hx = rig.bx(headId);
        const hy = rig.by(headId);
        const hz = rig.bz(headId);

        // 顶冠鎏金三戟帝玉冠徽
        m.bone(headId);
        const crownY = hy + 0.94;
        rawPaint.call(m, 0xdba544, { c2: 0xfff0b8, gloss: 0.9, mat: K.metal });
        m.g(pt(hx, crownY, hz, 0, 0, 0), () => {
          m.torus(0.28, 0.036, 0.03, 16, 5, { crease: 26 });
          rawPaint.call(m, 0xffda73, { c2: 0xfff9e2, glow: 0.62, mat: K.crystal });
          m.g(pt(0, 0.08, 0.02, 0, 0, 0), () => m.crystal(0.095, 0.42, 4, 0.45, 0.2));
          m.g(pt(0.18, 0.02, 0.01, 0, 0, -24), () => m.crystal(0.062, 0.26, 4, 0.45, 0.2));
          m.g(pt(-0.18, 0.02, 0.01, 0, 0, 24), () => m.crystal(0.062, 0.26, 4, 0.45, 0.2));
        });

        // 商周饕餮青铜飞檐重肩甲
        for (const side of [1, -1]) {
          const shId = rig.id(`shoulder${side}`);
          const sx = rig.bx(shId);
          const sy = rig.by(shId);
          const sz = rig.bz(shId);
          m.bone(shId);
          rawPaint.call(m, 0x2b4a42, { c2: 0x6ea18e, gloss: 0.62, mat: K.metal });
          m.g(pt(sx, sy + 0.34, sz, 0, 0, side * -14), () => {
            m.box(0, 0, 0, 0.86, 0.16, 0.72, 0.04);
            rawPaint.call(m, 0xdba544, { c2: 0xfff0b8, gloss: 0.9, mat: K.metal });
            m.box(0, 0.09, 0, 0.9, 0.05, 0.76, 0.02);
            rawPaint.call(m, 0xe8482e, { c2: 0xffd27a, glow: 0.65, mat: K.crystal, line: 0 });
            m.ball(side * 0.24, 0.14, 0.2, 0.09, 0.09, 0.09, 0, 12);
          });

          // 镇岳巨拳鎏金护指腕轮
          const fId = rig.id(`fist${side}`);
          const fx = rig.bx(fId);
          const fy = rig.by(fId);
          const fz = rig.bz(fId);
          m.bone(fId);
          rawPaint.call(m, 0xd9a544, { c2: 0xfff2c2, gloss: 0.9, mat: K.metal });
          m.g(pt(fx, fy + 0.32, fz, 0, 0, 0), () => m.torus(0.68, 0.055, 0.045, 16, 5, { crease: 26 }));
        }

        // 浑天环镶嵌四枚炽金朱玉符简
        for (const rIdx of [0, 1]) {
          const rId = rig.id(`ring${rIdx}`);
          const rx = rig.bx(rId);
          const ry = rig.by(rId);
          const rz = rig.bz(rId);
          m.bone(rId);
          rawPaint.call(m, 0xffe288, { c2: 0xfff9e2, glow: 0.65, mat: K.crystal, line: 0 });
          const rad = rIdx === 0 ? 1.55 : 1.25;
          for (let q = 0; q < 2; q++) {
            const ang = rIdx * 0.9 + q * Math.PI;
            m.g(pt(rx + Math.cos(ang) * rad, ry + Math.sin(ang) * rad, rz, 0, 0, (ang * 180) / Math.PI), () =>
              m.box(0, 0, 0, 0.16, 0.34, 0.12, 0.02),
            );
          }
        }
      } catch {
        // 安全忽略
      }
    },
  },
};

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

/** 火影忍者 · 九喇嘛 (ember_golem): 橘红妖狐兽躯 + 九条独立舞动炽焰狐尾 + 尖耳獠牙猩红眼 */
function buildKuramaMonster(api: MonsterEngineApi): MonsterDef {
  const { Wa, Lm, Ls, K, En, pt, Di, Ds, _a, Im, V1, XU, Jo, origMonsters } = api;
  if (!Lm || !Di || !Ds || !_a || !Im || !V1 || !XU) {
    return origMonsters.ember_golem();
  }

  const lm = Lm({
    pelvis: [1.34, -0.78],
    chest: [1.5, 0.56],
    neck: [[1.68, 1.06]],
    head: [1.82, 1.48],
    jaw: [1.66, 1.56],
    tail: [[1.44, -1.24]],
    front: [[0.56, 1.42, 0.64], [0.64, 0.78, 0.52], [0.68, 0.14, 0.78]],
    hind: [[0.54, 1.32, -0.82], [0.62, 0.72, -0.58], [0.6, 0.14, -0.94]],
    bendFront: -1,
    bendHind: 1,
  });

  const rig = lm.rig;
  const rootId = rig.id('root');
  const earL = rig.add('earL', lm.head, 0.24, 2.08, 1.24);
  const earR = rig.add('earR', lm.head, -0.24, 2.08, 1.24);
  const chakraCore = rig.add('chakraCore', lm.chest, 0, 1.62, 0.36);

  // 九条独立分叉狐尾（扇形错落 S 弯曲线，前后两层弧度与高度各异）
  const tailRoots: number[] = [];
  const tailMids: number[] = [];
  const tailTips: number[] = [];
  const tailFanAngles: number[] = [];
  const tailBaseY = 1.44;
  const tailBaseZ = -1.0;
  for (let i = 0; i < 9; i++) {
    const u = i / 8 - 0.5; // -0.5 .. +0.5
    const spreadRad = u * 2.38; // 扇形张开 -68deg .. +68deg
    tailFanAngles.push(spreadRad);
    const archElev = 1 - Math.abs(u) * 0.72;
    const wave = (i % 2 === 0 ? 1 : -1) * 0.14;
    const sx = Math.sin(spreadRad) * 0.34;
    const sy = tailBaseY + archElev * 0.24;
    const sz = tailBaseZ - Math.cos(spreadRad) * 0.12;
    const j0 = rig.add(`kTailA${i}`, lm.pelvis, sx, sy, sz);
    const j1 = rig.add(
      `kTailB${i}`,
      j0,
      sx + Math.sin(spreadRad) * 0.62 + wave * 0.45,
      sy + 0.52 * archElev,
      sz - Math.cos(spreadRad) * 0.68,
    );
    const j2 = rig.add(
      `kTailC${i}`,
      j1,
      sx + Math.sin(spreadRad) * 1.12 - wave * 0.25,
      sy + 1.15 * archElev + 0.18,
      sz - Math.cos(spreadRad) * 1.15,
    );
    tailRoots.push(j0);
    tailMids.push(j1);
    tailTips.push(j2);
  }

  const m = new Ls();
  m.crease = 58;
  const furOpts = { mat: K.fur, pattern: En.fur, patternScale: 6, patternAmt: 0.45, grain: 0.06 };
  const orangeBody = 0xe35416;
  const orangeBright = 0xff892b;
  const orangeDeep = 0x691808;
  const bellyCream = 0xf2ba6b;
  const furBlack = 0x1e1312;

  // 四肢（修长有力狐爪，爪尖黑毛 + 白骨爪锋）
  for (const leg of lm.legs) {
    const s = leg.side;
    const w = Di(rig, [leg.upper, leg.lower, leg.foot], 0.45);
    m.bind(w).paint(orangeBody, { c2: furBlack, by: (_x: number, y: number) => clamp01((0.75 - y) * 1.5), ...furOpts });
    if (leg.front) {
      m.tube(
        [
          [s * 0.52, 1.52, 0.62, 0.24, 0.32],
          [s * 0.62, 1.12, 0.56, 0.2, 0.26],
          [s * 0.65, 0.76, 0.52, 0.16, 0.19],
          [s * 0.67, 0.42, 0.66, 0.15, 0.17],
          [s * 0.68, 0.16, 0.78, 0.18, 0.22],
        ],
        { seg: 8, cap0: false },
      );
    } else {
      m.tube(
        [
          [s * 0.48, 1.44, -0.84, 0.27, 0.36],
          [s * 0.58, 1.04, -0.7, 0.22, 0.28],
          [s * 0.62, 0.72, -0.6, 0.16, 0.2],
          [s * 0.61, 0.42, -0.82, 0.14, 0.17],
          [s * 0.6, 0.16, -0.94, 0.17, 0.2],
        ],
        { seg: 8, cap0: false },
      );
    }
    m.bone(leg.foot).paint(furBlack, { c2: orangeDeep, ...furOpts });
    m.ball(leg.rx, 0.11, leg.rz + 0.08, leg.front ? 0.23 : 0.2, 0.12, 0.28, 1, 10);
    m.paint(0xf5e8d0, { gloss: 0.7, mat: K.leather });
    for (let c = 0; c < 4; c++) {
      const off = (c - 1.5) * 0.095;
      m.g(pt(leg.rx + off, 0.1, leg.rz + 0.31 - Math.abs(c - 1.5) * 0.03, 76, (c - 1.5) * 8 * s, 0), () =>
        m.crystal(0.034, 0.24, 4, 0.82, 0.12),
      );
    }
  }

  // 狐躯干 + 胸腹炽金毛发 + 背部烈焰棘刺毛簇
  const spineBind = Di(rig, [lm.pelvis, lm.chest], 1.15);
  m.bind(spineBind).paint(orangeBody, {
    c2: bellyCream,
    by: (_x: number, y: number, _z: number, _nx: number, ny: number) => clamp01((-ny - 0.15) * 1.4),
    ...furOpts,
  });
  m.tube(
    [
      [0, 1.36, -0.98, 0.38, 0.36],
      [0, 1.42, -0.45, 0.5, 0.46],
      [0, 1.48, 0.15, 0.6, 0.56],
      [0, 1.54, 0.68, 0.56, 0.52],
      [0, 1.64, 1.06, 0.34, 0.34],
    ],
    { seg: 10, cap0: true },
  );
  // 胸前九尾炽金鬃毛领（厚实狐毛领圈）
  m.bone(lm.chest).paint(orangeBright, { c2: bellyCream, glow: 0.22, ...furOpts });
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.34;
    m.g(pt(Math.sin(a) * 0.46, 1.62 + Math.cos(a) * 0.12, 0.92 + Math.cos(a) * 0.16, 48, i * 16, i * -8), () =>
      m.crystal(0.11, 0.44, 5, 0.72, 0.2),
    );
  }
  // 查克拉炽焰心徽（九喇嘛阳查克拉外溢）
  m.bone(chakraCore).paint(0xff9c2b, { c2: 0xffe48c, glow: 0.78, mat: K.crystal, line: 0 });
  m.ball(0, 1.58, 0.42, 0.28, 0.24, 0.34, 0, 12);

  // 颈与狐首（尖吻 + 獠牙 + 怒眉黑眼纹 + 炽红写轮兽瞳 + 扫背大狐耳）
  const headBind = Di(rig, [lm.neck[0], lm.head], 0.55);
  m.bind(headBind).paint(orangeBody, { c2: orangeBright, ...furOpts });
  m.tube(
    [
      [0, 1.62, 0.96, 0.33, 0.32],
      [0, 1.76, 1.24, 0.31, 0.29],
      [0, 1.82, 1.48, 0.32, 0.28],
    ],
    { seg: 8 },
  );
  m.bone(lm.head);
  m.paint(orangeBody, { c2: orangeBright, ...furOpts });
  m.ball(0, 1.86, 1.48, 0.34, 0.28, 0.36, 0, 12);
  // 长狐吻
  m.g(pt(0, 1.77, 1.78, 88, 0, 0), () => m.lathe([[0, 0.22], [0.22, 0.15], [0.36, 0.08]], { seg: 8 }));
  // 黑眼纹 + 鼻尖
  m.paint(furBlack, { mat: K.skin, gloss: 0.4 });
  m.ball(0, 1.81, 2.08, 0.075, 0.055, 0.07, 0, 8);
  for (const s of [1, -1]) {
    m.g(pt(s * 0.2, 1.93, 1.68, 18, s * 22, s * -16), () => m.box(0, 0, 0, 0.18, 0.05, 0.22, 0.01));
    // 猩红发光兽瞳 + 竖瞳黑纹
    m.paint(0xff2210, { c2: 0xffd260, glow: 1.45, mat: K.crystal, line: 0 });
    m.ball(s * 0.175, 1.89, 1.72, 0.068, 0.052, 0.045, 0, 10);
  }
  // 颊侧三对长狐须棘毛
  m.paint(orangeBright, { c2: furBlack, ...furOpts });
  for (const s of [1, -1]) {
    for (let w = 0; w < 2; w++) {
      m.g(pt(s * 0.32, 1.78 - w * 0.08, 1.46 - w * 0.06, -12, s * 42, s * -58), () =>
        m.crystal(0.065, 0.34, 4, 0.78, 0.15),
      );
    }
  }

  // 下颌与锋利白牙
  m.bone(lm.jaw).paint(orangeDeep, { c2: orangeBody, ...furOpts });
  m.g(pt(0, 1.65, 1.72, 86, 0, 0), () => m.box(0, 0, 0, 0.24, 0.34, 0.1, 0.03));
  m.paint(0xf7efe0, { gloss: 0.85, mat: K.leather });
  for (const s of [1, -1]) {
    m.g(pt(s * 0.11, 1.7, 1.86, 12, 0, 0), () => m.crystal(0.032, 0.13, 4, 0.85, 0.15));
  }

  // 双只狭长黑尖大狐耳（向后斜掠，标志性剪影！）
  for (let idx = 0; idx < 2; idx++) {
    const s = idx === 0 ? 1 : -1;
    const eId = idx === 0 ? earL : earR;
    const ex = rig.bx(eId);
    const ey = rig.by(eId);
    const ez = rig.bz(eId);
    m.bone(eId);
    m.paint(orangeBody, { c2: furBlack, by: (_x: number, y: number) => clamp01((y - ey) * 1.4), ...furOpts });
    m.g(pt(ex, ey, ez, -44, s * 18, s * -22), () => {
      m.crystal(0.135, 0.76, 5, 0.86, 0.18);
      m.paint(0x2a1414, { mat: K.skin });
      m.g(pt(0, 0.22, 0.065, 0, 0, 0), () => m.crystal(0.075, 0.42, 4, 0.86, 0.1));
    });
  }

  // 九条独立炽焰狐尾（5 点 S 形弧弯长尾，高饱和朱红→火橙毛色，避免 AgX 发白偏粉）
  for (let i = 0; i < 9; i++) {
    const u = i / 8 - 0.5;
    const archElev = 1 - Math.abs(u) * 0.55;
    const j0 = tailRoots[i];
    const j1 = tailMids[i];
    const j2 = tailTips[i];
    const p0 = [rig.bx(j0), rig.by(j0), rig.bz(j0)];
    const p1 = [rig.bx(j1), rig.by(j1), rig.bz(j1)];
    const p2 = [rig.bx(j2), rig.by(j2), rig.bz(j2)];
    const ang = tailFanAngles[i];
    const pMidA = [
      (p0[0] + p1[0]) * 0.5 + Math.sin(ang) * 0.08,
      (p0[1] + p1[1]) * 0.5 - 0.08,
      (p0[2] + p1[2]) * 0.5 - 0.06,
    ];
    const pCurl = [
      p2[0] + Math.sin(ang) * 0.28,
      p2[1] + 0.36 * archElev,
      p2[2] - Math.cos(ang) * 0.22 + 0.14,
    ];
    const pTip = [
      pCurl[0] + Math.sin(ang) * 0.18,
      pCurl[1] + 0.26 * archElev,
      pCurl[2] + 0.16,
    ];
    const tBind = Di(rig, [j0, j1, j2], 0.62, pTip);
    m.bind(tBind).paint(0xd63a08, {
      c2: 0xff7c1a,
      glow: 0.08,
      glow2: 0.34,
      by: (_x: number, y: number) => clamp01((y - p0[1]) / 1.95),
      ...furOpts,
    });
    m.tube(
      [
        [p0[0], p0[1], p0[2], 0.145, 0.145],
        [pMidA[0], pMidA[1], pMidA[2], 0.185, 0.185],
        [p1[0], p1[1], p1[2], 0.225, 0.225],
        [p2[0], p2[1], p2[2], 0.165, 0.165],
        [pCurl[0], pCurl[1], pCurl[2], 0.095, 0.095],
        [pTip[0], pTip[1], pTip[2], 0.032, 0.032],
      ],
      { seg: 8, cap0: true },
    );
  }

  const animate = (v: MonsterPose, st: MonsterAnimState, out: MonsterAnimOut) => {
    const tm = st.time + st.seed * 7.1;
    const breath = Math.sin(tm * 2.1);
    const enraged = (st.mode & 2) !== 0;

    v.pos(lm.pelvis, 0, breath * 0.028 - 0.02, 0);
    v.rot(lm.chest, breath * 1.6, 0, 0);
    v.rot(lm.neck[0], 10 - breath * 1.8, 0, 0);
    v.rot(lm.head, 4 + Math.sin(tm * 1.4) * 2.5, Math.sin(tm * 0.9) * 3, 0);
    v.rot(lm.jaw, 8 + Math.max(0, breath) * 10 + (enraged ? 12 : 0), 0, 0);
    v.rot(earL, Math.sin(tm * 3.1) * 4, 0, -Math.sin(tm * 2.7) * 5);
    v.rot(earR, Math.sin(tm * 3.1 + 0.5) * 4, 0, Math.sin(tm * 2.7 + 0.5) * 5);

    // 九条尾巴独立的 S 形九尾魔神摆动波浪！
    for (let i = 0; i < 9; i++) {
      const ph = tm * 2.8 + i * 0.72;
      const sway = Math.sin(ph) * (10 + (enraged ? 6 : 0));
      const lift = Math.cos(ph * 0.85) * 9;
      v.rot(tailRoots[i], lift * 0.65, sway * 0.6, sway * 0.25);
      v.rot(tailMids[i], lift, sway * 0.8, 0);
      v.rot(tailTips[i], lift * 1.25, sway * 1.1, sway * 0.35);
    }

    let groundLock = true;
    switch (st.anim) {
      case 'dead': {
        const c = st.t;
        const drop = easeOutCub(segProg(c, 0, 0.45));
        const settle = smoothStep(0.4, 1.1, c);
        groundLock = false;
        v.move(lm.pelvis, 0, -0.92 * settle - 0.1 * drop, 0);
        v.add(lm.pelvis, 14 * settle, 0, 82 * settle);
        v.rot(lm.head, -20 * drop + 18 * settle, 0, 18 * settle);
        v.rot(lm.jaw, 28 * (1 - settle), 0, 0);
        for (let i = 0; i < 4; i++) XU(lm, v, i, 24 * settle, -32 * settle, 18 * settle, 14 * settle);
        for (let i = 0; i < 9; i++) {
          v.rot(tailRoots[i], -34 * settle, (i - 4) * 5, 0);
          v.rot(tailMids[i], -22 * settle, 0, 0);
          v.rot(tailTips[i], -14 * settle, 0, 0);
        }
        out.glow = Math.max(0.05, 1 - segProg(c, 0.3, 1.0));
        break;
      }
      case 'attack': {
        const raw = st.p;
        const wind = clamp01(raw / Math.max(0.08, st.windup));
        const snap = smoothStep(st.windup, Math.min(1, st.windup + 0.14), raw);
        const recov = smoothStep(Math.min(1, st.windup + 0.18), 1, raw);
        const lunge = snap * (1 - recov);
        const coil = wind * (1 - snap);
        v.move(lm.pelvis, 0, -0.14 * coil + 0.16 * lunge, -0.26 * coil + 0.42 * lunge);
        v.add(lm.pelvis, -16 * coil + 18 * lunge, 0, 0);
        v.add(lm.chest, -10 * coil + 20 * lunge, -14 * lunge, 0);
        v.rot(lm.jaw, 34 * Math.max(coil, lunge), 0, 0);
        // 前爪蓄力高举挥击
        const legR = lm.legs[1];
        Ds(lm, v, 1, legR.rx - 0.18 * coil + 0.16 * lunge, legR.ry + 0.56 * coil + 0.32 * lunge, legR.rz - 0.25 * coil + 0.58 * lunge, -24 * coil + 32 * lunge);
        for (let i = 0; i < 9; i++) {
          v.add(tailRoots[i], 22 * lunge - 10 * coil, 0, 0);
          v.add(tailMids[i], 18 * lunge, 0, 0);
        }
        out.glow = 1.0 + 0.9 * lunge;
        groundLock = false;
        _a(lm, v, 0, 0, 13);
        break;
      }
      case 'move': {
        Im(lm, v, st.stride, { style: 'bound', amount: Math.min(1.2, st.speed / 3.8), bob: 0.12, pitch: 8 });
        for (let i = 0; i < 9; i++) {
          v.add(tailRoots[i], -12, Math.sin(st.stride + i * 0.7) * 8, 0);
        }
        out.glow = 1.05 + 0.15 * Math.sin(tm * 3);
        break;
      }
      case 'stunned': {
        v.move(lm.pelvis, 0, -0.26, 0);
        v.add(lm.head, -22, Math.sin(tm * 9) * 18, Math.cos(tm * 7) * 14);
        out.glow = 0.45;
        break;
      }
      case 'airborne': {
        const arc = Math.sin(st.p * Math.PI);
        v.move(lm.pelvis, 0, 0.25 * arc, 0);
        v.add(lm.pelvis, -22 * arc, 0, 0);
        groundLock = false;
        for (let i = 0; i < 4; i++) XU(lm, v, i, -18 * arc, 28 * arc, 20 * arc, 12 * arc);
        out.glow = 1.1;
        break;
      }
      default: {
        if (st.spawnT >= 0) {
          const sp = smoothStep(0, 1, st.spawnT);
          v.scale(rootId, 0.45 + 0.55 * easeOutCub(sp));
          out.glow = 0.6 + 0.9 * (1 - sp);
        } else {
          out.glow = 1.0 + 0.25 * Math.sin(tm * 2.8) + (enraged ? 0.35 : 0);
        }
        break;
      }
    }

    const hit = Jo ? Jo(st.hitT) : 0;
    if (hit > 0 && st.anim !== 'dead') {
      v.add(lm.head, 14 * hit, (st.seed > 0.5 ? 1 : -1) * 12 * hit, 0);
      v.move(lm.pelvis, 0, -0.06 * hit, -0.06 * hit);
    }
    if (groundLock) _a(lm, v);
  };

  return {
    key: 'monster:ember_golem',
    geometry: m.build(),
    rig,
    height: 3.2,
    radius: 1.55,
    scale: 1,
    stride: 2.5,
    triangles: m.triangleCount,
    deathDur: 2.0,
    spawnDur: 1.1,
    outline: 1.6,
    attach: {
      chest: { joint: lm.chest, x: 0, y: 0.15, z: 0.2 },
      head: { joint: lm.head, x: 0, y: 0.18, z: 0.3 },
      muzzle: { joint: lm.head, x: 0, y: -0.04, z: 0.72 },
      weapon: { joint: lm.legs[1].foot, x: 0, y: 0, z: 0.28 },
      tail: { joint: tailMids[4], x: 0, y: 0.2, z: -0.25 },
    },
    blend: (_prev: unknown, next: string) => (next === 'attack' ? 0.08 : 0.18),
    animate,
  };
}

/** 火影忍者 · 蛤蟆文太 (frost_golem): 朱褐大蟾 + 靛蓝武士羽织 + 巨型背负短刀 + 铜嘴烟斗袅袅青烟 */
function buildGamabuntaMonster(api: MonsterEngineApi): MonsterDef {
  const { Wa, Ls, K, En, pt, Di, Jo } = api;
  const rig = new Wa();
  const root = rig.add('root', -1, 0, 0, 0);
  const pelvis = rig.add('pelvis', root, 0, 0.92, -0.08);
  const belly = rig.add('belly', pelvis, 0, 0.88, 0.42);
  const chest = rig.add('chest', pelvis, 0, 1.46, 0.06);
  const head = rig.add('head', chest, 0, 1.98, 0.48);
  const jaw = rig.add('jaw', head, 0, 1.72, 0.72);
  const armL = rig.add('armL', chest, 0.88, 1.42, 0.28);
  const foreL = rig.add('foreL', armL, 1.02, 0.82, 0.48);
  const armR = rig.add('armR', chest, -0.88, 1.42, 0.28);
  const foreR = rig.add('foreR', armR, -1.02, 0.82, 0.48);
  const legL = rig.add('legL', pelvis, 0.72, 0.76, -0.28);
  const footL = rig.add('footL', legL, 0.84, 0.14, 0.06);
  const legR = rig.add('legR', pelvis, -0.72, 0.76, -0.28);
  const footR = rig.add('footR', legR, -0.84, 0.14, 0.06);
  const blade = rig.add('blade', chest, -0.78, 2.02, -0.34);
  const pipe = rig.add('pipe', jaw, 0.36, 1.8, 0.88);
  const smoke0 = rig.add('smoke0', pipe, 0.74, 2.02, 1.26);
  const smoke1 = rig.add('smoke1', smoke0, 0.8, 2.34, 1.24);
  const smoke2 = rig.add('smoke2', smoke1, 0.76, 2.66, 1.2);

  const m = new Ls();
  m.crease = 62;
  const toadSkin = 0xb03a28;
  const toadDark = 0x5c1914;
  const bellyCream = 0xe8d0a2;
  const haoriNavy = 0x1d3458;
  const haoriLight = 0x32588c;
  const skinOpts = { mat: K.skin, pattern: En.scale, patternScale: 8, patternAmt: 0.35, grain: 0.05 };

  // 厚重圆润蟾蜍躯干 + 乳黄褶皱肚腩 + 靛蓝无袖武士羽织（大背褂）
  const bodyBind = Di ? Di(rig, [pelvis, chest], 1.15) : null;
  if (bodyBind) {
    m.bind(bodyBind).paint(toadSkin, { c2: toadDark, by: (_x: number, y: number) => clamp01((y - 1.2) * 0.75), ...skinOpts });
  } else {
    m.bone(pelvis).paint(toadSkin, { c2: toadDark, ...skinOpts });
  }
  m.ball(0, 1.18, -0.02, 0.94, 0.88, 0.96, 0, 16);
  // 背部蟾蜍墨红斑疣
  m.paint(toadDark, { ...skinOpts });
  for (const [wx, wy, wz, wr] of [
    [0.34, 1.72, -0.52, 0.14],
    [-0.36, 1.66, -0.58, 0.13],
    [0.48, 1.38, -0.68, 0.12],
    [-0.44, 1.34, -0.72, 0.12],
    [0, 1.84, -0.44, 0.15],
  ]) {
    m.ball(wx, wy, wz, wr, wr * 0.6, wr, 0, 10);
  }

  // 鼓胀乳白蟾肚
  m.bone(belly).paint(bellyCream, { c2: 0xc29e68, mat: K.skin, grain: 0.04 });
  m.ball(0, 1.06, 0.42, 0.78, 0.64, 0.64, 0, 16);

  // 靛蓝无袖武士羽织坎肩 + 金色襟边 + 背后朱圈武家纹
  m.bone(chest).paint(haoriNavy, { c2: haoriLight, mat: K.cloth, pattern: En.weave, patternScale: 14, patternAmt: 0.35 });
  m.g(pt(0, 1.44, -0.06, 8, 0, 0), () => {
    m.box(0, 0.04, -0.22, 1.54, 0.92, 0.92, 0.16);
  });
  for (const s of [1, -1]) {
    m.paint(haoriNavy, { c2: haoriLight, mat: K.cloth });
    m.g(pt(s * 0.52, 1.42, 0.56, 14, s * -16, 0), () => m.box(0, 0, 0, 0.38, 0.88, 0.24, 0.06));
    m.paint(0xe6be62, { gloss: 0.78, mat: K.metal });
    m.g(pt(s * 0.35, 1.44, 0.68, 14, s * -16, 0), () => m.box(0, 0, 0, 0.06, 0.86, 0.05, 0.01));
  }

  // 宽阔蟾头 + 怒张横眉眼窝 + 左眼疤痕 + 琥珀横瞳大眼
  m.bone(head).paint(toadSkin, { c2: toadDark, ...skinOpts });
  m.ball(0, 1.94, 0.52, 0.82, 0.44, 0.66, 0, 16);
  for (const s of [1, -1]) {
    m.paint(toadSkin, { c2: toadDark, ...skinOpts });
    m.ball(s * 0.44, 2.26, 0.54, 0.24, 0.2, 0.24, 0, 12);
    m.paint(0xffcb3a, { c2: 0xfff5c0, glow: 0.72, mat: K.crystal, line: 0 });
    m.ball(s * 0.44, 2.26, 0.72, 0.15, 0.12, 0.08, 0, 12);
    // 瞳孔横条
    m.paint(0x161210, { mat: K.skin });
    m.box(s * 0.44, 2.26, 0.79, 0.16, 0.036, 0.03, 0.01);
  }
  // 左眼刀疤
  m.paint(0x4a1414, { mat: K.skin });
  m.g(pt(0.45, 2.26, 0.74, 0, 0, 26), () => m.box(0, 0, 0, 0.045, 0.36, 0.04, 0.01));

  // 圆润乳黄下颌（告别方块下巴）+ 巨大铜嘴长烟斗（嘴角斜衔，带亮红火星）
  m.bone(jaw).paint(bellyCream, { c2: 0xc8a46c, mat: K.skin });
  m.ball(0, 1.71, 0.6, 0.72, 0.22, 0.56, 0, 14);

  m.bone(pipe);
  m.paint(0xd8a84e, { c2: 0xf6de90, gloss: 0.9, mat: K.metal });
  m.tube([[0.28, 1.78, 0.82, 0.032], [0.56, 1.86, 1.12, 0.032], [0.74, 1.94, 1.26, 0.042]], { seg: 8 });
  m.paint(0x281e1a, { mat: K.leather });
  m.tube([[0.42, 1.82, 0.97, 0.038], [0.6, 1.88, 1.15, 0.038]], { seg: 8 });
  m.paint(0xd8a84e, { gloss: 0.9, mat: K.metal });
  m.g(pt(0.74, 1.97, 1.26, 0, 0, 0), () => m.lathe([[-0.04, 0.05], [0.06, 0.085], [0.09, 0.065]], { seg: 8 }));
  m.paint(0xff6b1c, { c2: 0xffd060, glow: 1.35, mat: K.crystal, line: 0 });
  m.ball(0.74, 2.04, 1.26, 0.056, 0.035, 0.056, 0, 8);

  // 袅袅飘散的烟斗青白烟球（3 枚渐大升浮烟团）
  const smokePaint = { c2: 0xf4f8fa, glow: 0.24, mat: K.cloth, line: 0 };
  m.bone(smoke0).paint(0xd6e0e6, smokePaint);
  m.ball(0.74, 2.15, 1.26, 0.1, 0.09, 0.1, 0, 8);
  m.bone(smoke1).paint(0xdce6ec, smokePaint);
  m.ball(0.8, 2.4, 1.24, 0.15, 0.13, 0.14, 0, 8);
  m.bone(smoke2).paint(0xe4edf2, smokePaint);
  m.ball(0.76, 2.72, 1.2, 0.21, 0.16, 0.2, 0, 8);

  // 四肢粗壮蛙臂蛙腿 + 蹼掌
  for (const [isLeft, armId, foreId, legId, footId] of [
    [true, armL, foreL, legL, footL],
    [false, armR, foreR, legR, footR],
  ] as const) {
    const s = isLeft ? 1 : -1;
    const armBind = Di ? Di(rig, [armId, foreId], 0.4) : null;
    if (armBind) m.bind(armBind).paint(toadSkin, { c2: toadDark, ...skinOpts });
    else m.bone(armId).paint(toadSkin, { c2: toadDark, ...skinOpts });
    m.tube(
      [
        [s * 0.8, 1.44, 0.24, 0.24, 0.24],
        [s * 0.98, 0.92, 0.44, 0.2, 0.2],
        [s * 0.96, 0.22, 0.64, 0.18, 0.2],
      ],
      { seg: 8 },
    );
    m.bone(foreId).paint(toadDark, { ...skinOpts });
    m.ball(s * 0.96, 0.11, 0.72, 0.28, 0.1, 0.34, 1, 8);

    const legBind = Di ? Di(rig, [legId, footId], 0.45) : null;
    if (legBind) m.bind(legBind).paint(toadSkin, { c2: toadDark, ...skinOpts });
    else m.bone(legId).paint(toadSkin, { c2: toadDark, ...skinOpts });
    m.tube(
      [
        [s * 0.66, 0.96, -0.32, 0.32, 0.34],
        [s * 0.92, 0.48, -0.02, 0.25, 0.26],
        [s * 0.84, 0.16, 0.08, 0.2, 0.22],
      ],
      { seg: 8 },
    );
    m.bone(footId).paint(toadDark, { ...skinOpts });
    m.ball(s * 0.86, 0.1, 0.22, 0.3, 0.1, 0.4, 1, 8);
  }

  // 背后与右肩高耸的文太标志性巨型武士短太刀（俯视角清晰可见红绳刀柄 + 金镡 + 阔亮钢刃）
  m.bone(blade);
  m.g(pt(-0.76, 2.02, -0.32, -16, 22, -46), () => {
    // 缠绳刀柄（耸立右肩之上）
    m.paint(0x9a2420, { mat: K.cloth });
    m.tube([[0, 0.14, 0, 0.095], [0, 0.88, 0, 0.105]], { seg: 8 });
    // 鎏金护手刀镡
    m.paint(0xf2c860, { gloss: 0.9, mat: K.metal });
    m.box(0, 0.1, 0, 0.42, 0.075, 0.26, 0.025);
    // 宽厚亮钢刀刃
    m.paint(0xdcebf5, { c2: 0x7690a8, gloss: 0.96, mat: K.metal });
    m.extrude(
      [
        [-0.1, 0.06],
        [0.11, 0.06],
        [0.14, -1.52],
        [0.02, -1.96],
        [-0.11, -1.6],
      ],
      0.07,
      0.018,
    );
  });

  const animate = (v: MonsterPose, st: MonsterAnimState, out: MonsterAnimOut) => {
    const tm = st.time + st.seed * 6.4;
    const breath = Math.sin(tm * 1.85);
    const croak = Math.max(0, Math.sin(tm * 0.95));

    v.pos(pelvis, 0, breath * 0.03, 0);
    v.scale(belly, 1 + 0.07 * breath + 0.1 * croak);
    v.rot(chest, breath * 1.5, 0, 0);
    v.rot(head, -4 + breath * 1.8, Math.sin(tm * 0.7) * 5, 0);
    v.rot(jaw, 4 + croak * 7, 0, 0);
    // 烟斗青烟缓慢上升摇曳
    v.pos(smoke0, Math.sin(tm * 2.4) * 0.04, Math.sin(tm * 2.1) * 0.05, 0);
    v.pos(smoke1, Math.sin(tm * 2.1 + 1.1) * 0.08, 0.04 + Math.cos(tm * 2.0) * 0.06, 0);
    v.pos(smoke2, Math.sin(tm * 1.8 + 2.2) * 0.12, 0.06 + Math.sin(tm * 1.7) * 0.08, 0);
    v.scale(smoke2, 0.85 + 0.25 * Math.sin(tm * 1.9));

    switch (st.anim) {
      case 'dead': {
        const c = st.t;
        const f = easeOutCub(segProg(c, 0, 0.6));
        v.move(pelvis, 0, -0.78 * f, 0);
        v.rot(pelvis, -16 * f, 0, 86 * f);
        v.rot(head, 12 * f, 0, 14 * f);
        v.scale(smoke0, Math.max(0, 1 - f * 1.4));
        v.scale(smoke1, Math.max(0, 1 - f * 1.4));
        v.scale(smoke2, Math.max(0, 1 - f * 1.4));
        out.glow = Math.max(0.05, 1 - f);
        break;
      }
      case 'attack': {
        const raw = st.p;
        const w = clamp01(raw / Math.max(0.08, st.windup));
        const s = smoothStep(st.windup, Math.min(1, st.windup + 0.15), raw);
        const r = smoothStep(Math.min(1, st.windup + 0.2), 1, raw);
        const slash = s * (1 - r);
        const coil = w * (1 - s);
        v.move(pelvis, 0, -0.15 * coil + 0.22 * slash, -0.16 * coil + 0.34 * slash);
        v.rot(chest, -16 * coil + 24 * slash, 22 * coil - 38 * slash, 0);
        v.rot(armR, -55 * coil + 72 * slash, -20 * slash, 26 * coil);
        v.rot(foreR, -28 * coil + 44 * slash, 0, 0);
        v.rot(blade, 24 * coil - 64 * slash, 20 * slash, -32 * slash);
        v.rot(jaw, 22 * slash, 0, 0);
        out.glow = 1.0 + 0.85 * slash;
        break;
      }
      case 'move': {
        // 巨蟾沉稳跳跃跨步
        const hop = Math.abs(Math.sin(st.stride));
        const swing = Math.sin(st.stride);
        v.move(pelvis, 0, hop * 0.26, 0);
        v.rot(chest, -6 + hop * 10, swing * 4, 0);
        v.rot(legL, -22 * Math.max(0, swing), 0, 0);
        v.rot(legR, -22 * Math.max(0, -swing), 0, 0);
        v.rot(armL, 14 * swing, 0, 0);
        v.rot(armR, -14 * swing, 0, 0);
        out.glow = 1.05;
        break;
      }
      case 'stunned': {
        v.move(pelvis, 0, -0.18, 0);
        v.rot(head, -14, Math.sin(tm * 8) * 16, Math.cos(tm * 6) * 10);
        out.glow = 0.5;
        break;
      }
      case 'airborne': {
        const arc = Math.sin(st.p * Math.PI);
        v.move(pelvis, 0, 0.28 * arc, 0);
        v.rot(pelvis, -22 * arc, 0, 0);
        out.glow = 1.1;
        break;
      }
      default: {
        if (st.spawnT >= 0) {
          const sp = smoothStep(0, 1, st.spawnT);
          v.scale(root, 0.45 + 0.55 * easeOutCub(sp));
          out.glow = 0.7 + 0.6 * (1 - sp);
        } else {
          out.glow = 1.0;
        }
        break;
      }
    }

    const hit = Jo ? Jo(st.hitT) : 0;
    if (hit > 0 && st.anim !== 'dead') {
      v.add(head, -14 * hit, (st.seed > 0.5 ? 1 : -1) * 12 * hit, 0);
      v.move(pelvis, 0, -0.06 * hit, -0.06 * hit);
    }
  };

  return {
    key: 'monster:frost_golem',
    geometry: m.build(),
    rig,
    height: 3.1,
    radius: 1.55,
    scale: 1,
    stride: 2.2,
    triangles: m.triangleCount,
    deathDur: 2.0,
    spawnDur: 1.1,
    outline: 1.6,
    attach: {
      chest: { joint: chest, x: 0, y: 0.1, z: 0.2 },
      head: { joint: head, x: 0, y: 0.2, z: 0.35 },
      muzzle: { joint: head, x: 0, y: -0.05, z: 0.75 },
      weapon: { joint: blade, x: 0, y: -0.5, z: -0.2 },
      crest: { joint: pipe, x: 0.2, y: 0.2, z: 0.2 },
      tail: { joint: pelvis, x: 0, y: 0, z: -0.65 },
    },
    blend: (_prev: unknown, next: string) => (next === 'attack' ? 0.08 : 0.18),
    animate,
  };
}

/**
 * 星际争霸 · 执政官共构体：
 *   - isDark === true  -> Dark Archon (暗黑执政官 · 红球): 炽烈猩红球体 + 暗黑幽能角甲 + 三重赤红闪电环 + 红色尾涡
 *   - isDark === false -> Archon (执政官 · 白球): 耀眼冰白蓝光球体 + 金银星灵护肩 + 苍白闪电灵环 + 冰蓝尾涡
 */
function buildArchonMonster(api: MonsterEngineApi, kind: 'mossback' | 'glimwing', isDark: boolean): MonsterDef {
  const { Wa, Ls, K, pt, Di, Jo } = api;
  const rig = new Wa();
  const root = rig.add('root', -1, 0, 0, 0);
  const bodyY = isDark ? 1.48 : 1.38;
  const body = rig.add('body', root, 0, bodyY, 0);
  const core = rig.add('core', body, 0, bodyY, 0.04);
  const armorL = rig.add('armorL', body, isDark ? 0.56 : 0.48, bodyY + 0.18, 0.02);
  const armorR = rig.add('armorR', body, isDark ? -0.56 : -0.48, bodyY + 0.18, 0.02);
  const armL = rig.add('armL', body, isDark ? 0.74 : 0.62, bodyY - 0.06, 0.22);
  const armR = rig.add('armR', body, isDark ? -0.74 : -0.62, bodyY - 0.06, 0.22);
  const orbitA = rig.add('orbitA', body, 0, bodyY, 0);
  const orbitB = rig.add('orbitB', body, 0, bodyY, 0);
  const orbitC = rig.add('orbitC', body, 0, bodyY, 0);
  const tail0 = rig.add('tail0', body, 0, bodyY - 0.56, -0.06);
  const tail1 = rig.add('tail1', tail0, 0, bodyY - 0.94, -0.14);

  const pal = isDark
    ? {
        coreHot: 0xdf0c18,
        coreMid: 0x78000a,
        auraRing: 0xe6101c,
        auraSpark: 0xff2c12,
        armorMain: 0x160d14,
        armorHi: 0x3b101d,
        trim: 0xc8121e,
        trimHi: 0xff3b22,
        eye: 0xff2818,
        coreGlow: 0.72,
        shellGlow: 0.54,
        ringGlow: 0.84,
        height: 2.38,
        radius: 1.05,
        scale: 1.02,
        orbR: 0.5,
      }
    : {
        coreHot: 0xf4fcff,
        coreMid: 0x8be4ff,
        auraRing: 0xdcf8ff,
        auraSpark: 0x62d2ff,
        armorMain: 0xb88c34,
        armorHi: 0xf6de8e,
        trim: 0xd9eef8,
        trimHi: 0xffffff,
        eye: 0xe6fbff,
        coreGlow: 1.38,
        shellGlow: 0.95,
        ringGlow: 1.32,
        height: 2.28,
        radius: 1.0,
        scale: 1.02,
        orbR: 0.48,
      };

  const m = new Ls();
  m.crease = 50;

  // 1. 中心高能幽能等离子球核（多层次高亮水晶材质，“红球/白球”远距一眼辨识！）
  m.bone(core);
  m.paint(pal.coreHot, { c2: pal.coreMid, glow: pal.coreGlow, mat: K.crystal, line: 0 });
  m.ball(0, bodyY, 0.02, pal.orbR, pal.orbR * 1.04, pal.orbR, 0, 14);

  // 外层半包裹锯齿能量焰壳 + 双目幽能光隙
  m.bone(body);
  m.paint(pal.coreMid, { c2: pal.coreHot, glow: pal.shellGlow, mat: K.crystal, line: 0 });
  m.ball(0, bodyY + 0.04, 0.04, pal.orbR * 1.14, pal.orbR * 1.1, pal.orbR * 1.12, 0, 12);

  // 星灵面甲 / 尖冠 + 发光双眼
  m.paint(pal.armorMain, { c2: pal.armorHi, gloss: 0.88, mat: K.metal });
  m.g(pt(0, bodyY + 0.24, 0.34, 16, 0, 0), () => {
    m.extrude(
      [
        [0, 0.44],
        [0.24, 0.16],
        [0.14, -0.22],
        [0, -0.3],
        [-0.14, -0.22],
        [-0.24, 0.16],
      ],
      0.16,
      0.025,
    );
  });
  m.paint(pal.eye, { c2: 0xffffff, glow: 1.55, mat: K.crystal, line: 0 });
  for (const s of [1, -1]) {
    m.g(pt(s * 0.12, bodyY + 0.14, 0.47, 0, s * 14, s * -18), () => m.box(0, 0, 0, 0.11, 0.04, 0.04, 0.008));
  }

  // 2. 两侧悬浮厚重弧形肩甲（Dark Archon 为黑暗圣堂尖刺甲，Archon 为圣堂鎏金甲）
  for (const [side, aId, handId] of [
    [1, armorL, armL],
    [-1, armorR, armR],
  ] as const) {
    const ax = rig.bx(aId);
    const ay = rig.by(aId);
    const az = rig.bz(aId);
    m.bone(aId);
    m.paint(pal.armorMain, { c2: pal.armorHi, gloss: 0.9, mat: K.metal });
    m.g(pt(ax, ay, az, 12, side * 22, side * -34), () => {
      m.box(0, 0, 0, 0.32, 0.46, 0.44, 0.06);
      m.paint(pal.trim, { c2: pal.trimHi, glow: isDark ? 0.55 : 0.35, gloss: 0.9, mat: K.metal });
      m.g(pt(side * 0.08, 0.32, -0.02, -16, 0, side * -18), () =>
        m.crystal(0.11, isDark ? 0.56 : 0.4, 4, 0.78, 0.18),
      );
    });

    // 浮空幽能双爪臂与闪电锋刃
    const hx = rig.bx(handId);
    const hy = rig.by(handId);
    const hz = rig.bz(handId);
    m.bone(handId);
    m.paint(pal.coreHot, { c2: pal.auraRing, glow: 1.15, mat: K.crystal, line: 0 });
    m.ball(hx, hy, hz, 0.14, 0.14, 0.16, 0, 10);
    m.g(pt(hx + side * 0.04, hy - 0.04, hz + 0.22, 82, side * 12, 0), () =>
      m.crystal(0.068, 0.42, 4, 0.8, 0.16),
    );
  }

  // 3. 三道交错旋转幽能闪电环 + 能量弧刺（营造狂暴幽能球感！）
  const ringConfigs: [number, number, number, number, number][] = [
    [orbitA, pal.orbR * 1.62, 62, 18, 0],
    [orbitB, pal.orbR * 1.48, -54, 52, 24],
    [orbitC, pal.orbR * 1.78, 18, -44, 65],
  ];
  for (const [jId, rad, rx, ry, rz] of ringConfigs) {
    m.bone(jId);
    m.paint(pal.auraRing, { c2: pal.auraSpark, glow: pal.ringGlow, mat: K.crystal, line: 0 });
    m.g(pt(0, bodyY, 0, rx, ry, rz), () => {
      m.torus(rad, 0.032, 0.028, 20, 4, { crease: 22 });
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2;
        const deg = (a * 180) / Math.PI;
        m.g(pt(Math.cos(a) * rad, 0, Math.sin(a) * rad, 14, -deg, -65), () =>
          m.crystal(0.045, 0.28, 4, 0.78, 0.18),
        );
      }
    });
  }

  // 4. 悬浮无足能量漩涡尾焰（底部不接地黑化）
  const tailBind = Di ? Di(rig, [tail0, tail1], 0.42, [0, 0.24, -0.22]) : null;
  if (tailBind) {
    m.bind(tailBind).paint(pal.coreMid, { c2: pal.coreHot, glow: 1.05, mat: K.crystal, line: 0 });
  } else {
    m.bone(tail0).paint(pal.coreMid, { c2: pal.coreHot, glow: 1.05, mat: K.crystal, line: 0 });
  }
  m.tube(
    [
      [0, bodyY - 0.34, -0.02, pal.orbR * 0.68, pal.orbR * 0.62],
      [0, bodyY - 0.68, -0.08, pal.orbR * 0.44, pal.orbR * 0.42],
      [0, bodyY - 1.02, -0.16, pal.orbR * 0.22, pal.orbR * 0.2],
      [0, 0.24, -0.22, 0.03, 0.03],
    ],
    { seg: 8, cap0: true },
  );

  const animate = (v: MonsterPose, st: MonsterAnimState, out: MonsterAnimOut) => {
    const tm = st.time + st.seed * 6.3;
    const hover = Math.sin(tm * 2.5) * 0.12;
    const spinSpeed = st.anim === 'attack' ? 4.4 : (st.mode & 2) !== 0 ? 3.1 : 2.1;

    v.pos(body, 0, hover, 0);
    v.scale(core, 1 + 0.09 * Math.sin(tm * 5.2));
    v.rot(orbitA, Math.sin(tm * 1.4) * 14, tm * spinSpeed * 58, Math.cos(tm * 1.2) * 12);
    v.rot(orbitB, tm * -spinSpeed * 46, Math.cos(tm * 1.6) * 22, tm * spinSpeed * 32);
    v.rot(orbitC, Math.sin(tm * 1.8) * 18, tm * spinSpeed * 40, tm * -spinSpeed * 48);
    v.rot(armorL, Math.sin(tm * 2.3) * 5, 0, 4 * Math.sin(tm * 2.1));
    v.rot(armorR, Math.sin(tm * 2.3) * 5, 0, -4 * Math.sin(tm * 2.1));
    v.rot(tail0, 8 + Math.sin(tm * 3.2) * 6, Math.cos(tm * 2.6) * 8, 0);
    v.rot(tail1, 10 + Math.sin(tm * 3.2 - 0.8) * 9, Math.sin(tm * 2.8) * 10, 0);

    // 保留纯粹高饱和红球/白球本色（Dark Archon 压低倍增发光以防 AgX 发粉）
    out.tint = 0;
    const baseGlow = isDark ? 0.92 : 1.18;

    switch (st.anim) {
      case 'dead': {
        const c = st.t;
        const f = easeOutCub(segProg(c, 0, 0.85));
        v.pos(body, 0, -0.85 * f, 0);
        v.scale(body, Math.max(0.05, 1 - 0.78 * f));
        v.rot(body, 18 * f, 260 * f, 12 * f);
        out.glow = Math.max(0.04, baseGlow * (1 - f));
        break;
      }
      case 'attack': {
        const raw = st.p;
        const w = clamp01(raw / Math.max(0.08, st.windup));
        const s = smoothStep(st.windup, Math.min(1, st.windup + 0.14), raw);
        const r = smoothStep(Math.min(1, st.windup + 0.18), 1, raw);
        const surge = s * (1 - r);
        const charge = w * (1 - s);
        v.pos(body, 0, hover + 0.18 * charge - 0.08 * surge, -0.18 * charge + 0.34 * surge);
        v.rot(body, -14 * charge + 22 * surge, 0, 0);
        v.rot(armL, -38 * charge + 56 * surge, -26 * surge, 22 * charge);
        v.rot(armR, -38 * charge + 56 * surge, 26 * surge, -22 * charge);
        v.scale(core, 1 - 0.14 * charge + 0.32 * surge);
        out.glow = baseGlow + 0.55 * surge;
        break;
      }
      case 'move': {
        v.rot(body, 16, Math.sin(tm * 2.4) * 5, 0);
        v.rot(tail0, 22, 0, 0);
        out.glow = baseGlow + 0.08;
        break;
      }
      case 'stunned': {
        v.rot(body, Math.sin(tm * 7) * 8, Math.sin(tm * 9) * 14, Math.cos(tm * 7) * 12);
        out.glow = 0.52;
        break;
      }
      case 'airborne': {
        const arc = Math.sin(st.p * Math.PI);
        v.rot(body, -26 * arc, 35 * arc, 16 * arc);
        out.glow = baseGlow + 0.2;
        break;
      }
      default: {
        if (st.spawnT >= 0) {
          const sp = smoothStep(0, 1, st.spawnT);
          v.scale(root, 0.35 + 0.65 * easeOutCub(sp));
          out.glow = baseGlow * 0.8 + 0.5 * (1 - sp);
        } else {
          out.glow = baseGlow + 0.15 * Math.sin(tm * 3.4);
        }
        break;
      }
    }

    const hit = Jo ? Jo(st.hitT) : 0;
    if (hit > 0 && st.anim !== 'dead') {
      v.add(body, 10 * hit, (st.seed > 0.5 ? 1 : -1) * 12 * hit, 0);
      out.glow = Math.max(out.glow, baseGlow + 0.28);
    }
  };

  return {
    key: `monster:${kind}`,
    geometry: m.build(),
    rig,
    height: pal.height,
    radius: pal.radius,
    scale: pal.scale,
    stride: isDark ? 1.8 : 1.6,
    triangles: m.triangleCount,
    deathDur: 1.35,
    spawnDur: 1.0,
    outline: isDark ? 1.45 : 1.35,
    attach: {
      chest: { joint: core, x: 0, y: 0, z: 0 },
      head: { joint: body, x: 0, y: 0.22, z: 0.22 },
      muzzle: { joint: core, x: 0, y: 0, z: 0.52 },
      weapon: { joint: armR, x: 0, y: 0, z: 0.28 },
      tail: { joint: tail1, x: 0, y: -0.1, z: -0.18 },
    },
    blend: (_prev: unknown, next: string) => (next === 'attack' ? 0.08 : 0.16),
    animate,
  };
}

export function createTangSongMonsters(api: MonsterEngineApi) {
  const { Wa, Ls, origMonsters } = api;

  const buildTangSongVariant = (kind: 'abyss_drake' | 'star_colossus'): (() => MonsterDef) => {
    const baseBuilder = origMonsters?.[kind];
    const spec = PALETTES[kind];
    if (!baseBuilder || !spec) {
      throw new Error(`[tangsongMonsters3D] 缺少原作野怪构造器: ${kind}`);
    }

    return () => {
      const capturedRigs: MonsterRig[] = [];
      const OrigWaAdd = Wa.prototype.add;
      const OrigPaint = Ls.prototype.paint;
      const OrigBuild = Ls.prototype.build;
      const OrigSheet = Ls.prototype.sheet;
      let ornamentApplied = false;

      Wa.prototype.add = function patchedWaAdd(
        this: MonsterRig,
        name: string,
        parent: number,
        x: number,
        y: number,
        z: number,
      ) {
        if (!capturedRigs.includes(this)) capturedRigs.push(this);
        return OrigWaAdd.call(this, name, parent, x, y, z);
      };

      Ls.prototype.paint = function patchedPaint(
        this: MonsterMeshBuilder,
        hex: number,
        opts?: Record<string, unknown>,
      ) {
        const mappedHex = spec.exact?.[hex] ?? spec.remap(hex, opts);
        let mappedOpts = opts;
        if (opts && opts.c2 !== undefined) {
          const c2Num = Number(opts.c2);
          mappedOpts = {
            ...opts,
            c2: spec.exact?.[c2Num] ?? spec.remap(c2Num, opts),
          };
        }
        return OrigPaint.call(this, mappedHex, mappedOpts);
      };

      Ls.prototype.build = function patchedBuild(this: MonsterMeshBuilder) {
        if (!ornamentApplied && spec.ornament && capturedRigs.length > 0) {
          ornamentApplied = true;
          spec.ornament(capturedRigs[0], this, OrigPaint, api);
        }
        return OrigBuild.call(this);
      };

      if (kind === 'abyss_drake') {
        Ls.prototype.sheet = function patchedWingSheet(
          this: MonsterMeshBuilder,
          nu: number,
          nv: number,
          point: (u: number, v: number) => number[],
          doubleSided?: boolean,
          crease?: number,
        ) {
          const dragonWing = nu === 5 && nv === 4;
          if (!dragonWing) return OrigSheet.call(this, nu, nv, point, doubleSided, crease);

          return OrigSheet.call(
            this,
            8,
            4,
            (u, v) => {
              const trailingEdge = v;
              const p = point(u, trailingEdge);
              const left = point(Math.max(0, u - 0.001), trailingEdge);
              const right = point(Math.min(1, u + 0.001), trailingEdge);
              const near = point(u, Math.max(0, trailingEdge - 0.001));
              const far = point(u, Math.min(1, trailingEdge + 0.001));
              const along = right.map((x, i) => x - left[i]);
              const across = far.map((x, i) => x - near[i]);
              const normal = [
                along[1] * across[2] - along[2] * across[1],
                along[2] * across[0] - along[0] * across[2],
                along[0] * across[1] - along[1] * across[0],
              ];
              const length = Math.hypot(...normal) || 1;
              const fold =
                0.08 *
                Math.sin(Math.PI * u) *
                Math.sin(Math.PI * v) *
                (0.8 + 0.2 * Math.cos(2 * Math.PI * u + v));
              return p.map((x, i) => x + (normal[i] / length) * fold);
            },
            doubleSided,
            crease,
          );
        };
      }

      try {
        return baseBuilder();
      } finally {
        Wa.prototype.add = OrigWaAdd;
        Ls.prototype.paint = OrigPaint;
        Ls.prototype.build = OrigBuild;
        Ls.prototype.sheet = OrigSheet;
      }
    };
  };

  return {
    mossback: () => buildArchonMonster(api, 'mossback', true),
    glimwing: () => buildArchonMonster(api, 'glimwing', false),
    frost_golem: () => buildGamabuntaMonster(api),
    ember_golem: () => buildKuramaMonster(api),
    abyss_drake: buildTangSongVariant('abyss_drake'),
    star_colossus: buildTangSongVariant('star_colossus'),
  };
}
