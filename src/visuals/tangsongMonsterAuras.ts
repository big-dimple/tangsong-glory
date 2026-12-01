/**
 * tangsongMonsterAuras.ts — 4 大野怪实时 WebGL2 GPU 体积粒子球风暴与灵气引擎
 *
 *   1. frost_golem （执政官 · 白球 · 蓝 Buff）：无外框圆线、纯 3D 体积沸腾等离子云团 + 560 颗无序高频粒子群与溢出火星 + 裂空径向电弧
 *   2. ember_golem （暗黑执政官 · 红球 · 红 Buff）：低绿通道防 AgX 偏黄偏粉的深红体积等离子云 + 560 颗猩红混乱粒子流 + 溢出赤星火
 *   3. glimwing    （蓝焰独角兽 · 双人小野怪）：四蹄蓝焰火柱 + 额角苍蓝光辉
 *   4. mossback    （九喇嘛 · 小野怪）：四爪赤红烈焰火柱 + 尾兽查克拉火灵星火
 */

export interface MonsterAuraApi {
  Ji: new () => AuraObject3D;
  Sn: new (geo: unknown, mat: unknown) => AuraMeshLike;
  K7: new (geo: unknown, mat: unknown) => AuraPointsLike;
  Bn: new () => AuraBufferGeometryLike;
  On: new (array: Float32Array | Uint16Array, itemSize: number, normalized?: boolean) => unknown;
  xm: new (r?: number, ws?: number, hs?: number) => AuraDisposable & { dispose(): void };
  Gl: new (w?: number, h?: number, ws?: number, hs?: number) => AuraDisposable & { dispose(): void };
  uf?: unknown;
  An: new (opts: Record<string, unknown>) => AuraShaderMaterialLike;
  yM: new (opts: Record<string, unknown>) => AuraBasicMaterialLike;
  Z7: new (canvas: HTMLCanvasElement) => AuraDisposable & { needsUpdate: boolean; dispose(): void };
  fi: number;
}

interface AuraDisposable {
  dispose?: () => void;
}

interface AuraObject3D {
  name: string;
  visible: boolean;
  frustumCulled: boolean;
  renderOrder: number;
  position: { x: number; y: number; z: number; set(x: number, y: number, z: number): void };
  rotation: { x: number; y: number; z: number; set(x: number, y: number, z: number): void };
  scale: { x: number; y: number; z: number; set(x: number, y: number, z: number): void; setScalar(s: number): void };
  add(child: AuraObject3D): void;
}

interface AuraMeshLike extends AuraObject3D {
  geometry?: AuraDisposable;
  material?: AuraDisposable;
}

interface AuraPointsLike extends AuraObject3D {
  geometry?: AuraDisposable;
  material?: AuraDisposable;
}

interface AuraBufferAttributeLike {
  array: Float32Array;
  needsUpdate: boolean;
}

interface AuraBufferGeometryLike extends AuraDisposable {
  setAttribute(name: string, attr: unknown): AuraBufferGeometryLike;
  getAttribute(name: string): AuraBufferAttributeLike;
  setIndex(index: unknown): AuraBufferGeometryLike;
}

interface AuraShaderMaterialLike extends AuraDisposable {
  uniforms: Record<string, { value: unknown }>;
}

interface AuraBasicMaterialLike extends AuraDisposable {
  opacity: number;
}

export interface AuraUnitLike {
  id: number;
  kind: string;
  monsterType?: string;
  alive: boolean;
  team: number;
  facing?: number;
  anim?: string;
  pos: { x: number; y: number };
  visible?: Record<number, boolean>;
}

export interface AuraStateLike {
  over?: boolean;
  units?: AuraUnitLike[];
}

export interface AuraUnitQueryLike {
  getPosition(id: number, out: { x: number; y: number; z: number }): boolean;
}

const ADDITIVE_BLENDING = 2;
const TAU = Math.PI * 2;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── 第 1 层：3D 体积沸腾等离子云团（无外框球壳、无平坦圆片边界，在立体球内部翻涌叠光） ──
const ARCHON_CLOUD_VERT = /* glsl */ `
attribute vec4 aCloud; // (r, theta, phi, speed)
attribute vec4 aMeta;  // (size, seed, mixVal, phase)

uniform float uTime;
uniform float uPixelScale;
uniform float uLowQ;

varying float vAlpha;
varying float vMix;
varying float vSeed;
varying float vSpin;

void main() {
  float r = aCloud.x;
  float th0 = aCloud.y;
  float ph0 = aCloud.z;
  float spd = aCloud.w;
  float seed = aMeta.y;
  float phase = aMeta.w;

  float t = uTime;
  float th = th0 + t * spd + sin(t * (1.7 + seed * 1.4) + phase) * 0.42;
  float ph = ph0 + cos(t * (1.35 + seed * 1.1) + th0 * 2.0) * 0.34;
  float cp = cos(ph);
  vec3 dir = vec3(cos(th) * cp, sin(ph), sin(th) * cp);

  // 三频耦合混沌涡旋偏移：云团随时间在球体内部剧烈翻滚波动
  vec3 drift = vec3(
    sin(t * 2.7 + seed * 19.3 + dir.y * 2.6),
    cos(t * 3.1 + seed * 27.1 + dir.x * 2.4),
    sin(t * 2.3 + seed * 33.7 + dir.z * 2.8)
  ) * (r * 0.22);

  float breathe = 1.0 + 0.12 * sin(t * 4.8 + seed * 41.0 + dir.y * 2.5);
  vec3 pos = dir * (r * breathe) + drift;

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  float dist = max(1.4, -mvPosition.z);
  float qScale = mix(1.0, 0.85, uLowQ);
  float sizeJitter = 0.84 + 0.28 * sin(t * 5.2 + seed * 29.0);
  gl_PointSize = clamp((aMeta.x * sizeJitter * qScale) * uPixelScale / dist, 6.0, 44.0);
  gl_Position = projectionMatrix * mvPosition;

  vAlpha = 0.62 + 0.38 * sin(t * 4.1 + seed * 53.0);
  vMix = aMeta.z;
  vSeed = seed;
  vSpin = t * (spd * 0.75 + 0.45) + phase;
}
`;

const ARCHON_CLOUD_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorHot;
uniform float uIntensity;

varying float vAlpha;
varying float vMix;
varying float vSeed;
varying float vSpin;

void main() {
  vec2 uv = gl_PointCoord - vec2(0.5);
  float cs = cos(vSpin);
  float sn = sin(vSpin);
  vec2 ruv = vec2(cs * uv.x - sn * uv.y, sn * uv.x + cs * uv.y);

  float r2 = dot(ruv, ruv) * 4.0;
  if (r2 > 1.0) discard;

  float ang = atan(ruv.y, ruv.x);
  float wisp = 0.72 + 0.28 * sin(ang * 3.0 + vSeed * 25.0) * cos(ang * 2.0 - vSeed * 17.0);
  float falloff = pow(clamp(1.0 - r2, 0.0, 1.0), 1.65) * wisp;

  vec3 base = mix(uColorA, uColorB, vMix);
  float hotMask = pow(clamp(1.0 - r2, 0.0, 1.0), 3.2);
  vec3 col = mix(base, uColorHot, hotMask * 0.42) * uIntensity;

  float a = falloff * vAlpha * 0.34;
  gl_FragColor = vec4(col, a);
}
`;

// ── 第 2 层：560 颗高密度随机活跃粒子流（体积填满 + 表面波动浪涌 + 边界溢出熄灭火星） ──
const ARCHON_SWARM_VERT = /* glsl */ `
attribute vec4 aOrbit; // (radius, theta0, phi0, speed)
attribute vec4 aMeta;  // (mode, size, seed, colorMix)

uniform float uTime;
uniform float uPixelScale;
uniform float uLowQ;

varying float vAlpha;
varying float vMix;
varying float vHot;
varying float vRot;
varying float vSeed;
varying float vStretch;

void main() {
  float r = aOrbit.x;
  float th0 = aOrbit.y;
  float ph0 = aOrbit.z;
  float spd = aOrbit.w;
  float mode = aMeta.x;
  float seed = aMeta.z;

  float t = uTime;
  vec3 pos = vec3(0.0);
  float alpha = 1.0;
  float hot = 0.25;
  float stretch = 1.0;
  float size = aMeta.y;

  if (mode < 0.5) {
    // Mode 0 (56%): 3D 球体内部高密度混乱粒子群，多轴高频翻飞 + 闪烁
    float th = th0 + t * spd + sin(t * (3.6 + seed * 2.4) + ph0 * 2.5) * 0.72;
    float ph = ph0 + cos(t * (3.1 + seed * 1.9) + th0 * 2.1) * 0.58;
    float cp = cos(ph);
    vec3 dir = vec3(cos(th) * cp, sin(ph), sin(th) * cp);
    float rad = r * (0.90 + 0.16 * sin(t * 8.4 + seed * 47.0));
    vec3 jitter = vec3(
      sin(t * 15.0 + seed * 91.0),
      cos(t * 13.7 + seed * 73.0),
      sin(t * 16.2 + seed * 59.0)
    ) * (r * 0.11);
    pos = dir * rad + jitter;
    alpha = 0.62 + 0.36 * sin(t * 11.0 + seed * 61.0);
    hot = 0.32 + 0.45 * pow(max(0.0, sin(t * 9.5 + seed * 43.0)), 2.0);
    stretch = 1.45;
  } else if (mode < 1.5) {
    // Mode 1 (22%): 外层剧烈浪涌边界粒子，随方向性行波起伏使球缘不断鼓动
    float th = th0 + t * spd;
    float ph = ph0 + sin(t * 4.4 + seed * 17.0) * 0.38;
    float cp = cos(ph);
    vec3 dir = vec3(cos(th) * cp, sin(ph), sin(th) * cp);
    float wave = 0.18 * sin(dir.y * 5.2 - t * 6.8 + dir.x * 3.1 + seed * 9.0)
               + 0.12 * cos(dir.z * 6.0 + t * 5.4);
    pos = dir * (r * (1.0 + wave));
    alpha = 0.58 + 0.36 * sin(t * 12.0 + seed * 37.0);
    hot = 0.46 + 0.44 * clamp(wave * 3.2 + 0.5, 0.0, 1.0);
    stretch = 1.85;
  } else if (mode < 2.5) {
    // Mode 2 (16%): 不稳定溢出粒子——突破球边界向外飙射、升腾、消散（突出能量溢出感）
    float rate = 0.68 + seed * 0.62;
    float cycle = fract(seed * 3.17 + t * rate);
    float th = th0 + t * spd * 0.45 + cycle * 0.85 * sign(spd);
    float ph = ph0 + cycle * 0.42;
    float cp = cos(ph);
    vec3 dir = vec3(cos(th) * cp, sin(ph), sin(th) * cp);
    float burstR = mix(r * 0.68, r * (1.35 + seed * 0.48), pow(cycle, 0.72));
    pos = dir * burstR + vec3(0.0, cycle * 0.38, 0.0);
    float fadeIn = smoothstep(0.0, 0.14, cycle);
    float fadeOut = 1.0 - smoothstep(0.45, 1.0, cycle);
    alpha = fadeIn * fadeOut * 0.96;
    hot = (1.0 - cycle * 0.55) * 0.92;
    size *= 0.85 + (1.0 - cycle) * 0.55;
    stretch = 2.25;
  } else {
    // Mode 3 (6%): 执政官下方消融倾泻的能量余烬
    float cycle = fract(seed + t * 0.58);
    float dropY = -0.40 - cycle * 1.25;
    float ang = th0 + t * spd * 0.65 + cycle * 1.6;
    float trailR = r * (0.88 - 0.52 * cycle);
    pos = vec3(cos(ang) * trailR, dropY, sin(ang) * trailR);
    alpha = sin(cycle * 3.1415926) * 0.78;
    hot = (1.0 - cycle) * 0.48;
    stretch = 1.3;
  }

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  float dist = max(1.4, -mvPosition.z);
  float qScale = mix(1.0, 0.84, uLowQ);
  gl_PointSize = clamp((size * qScale) * uPixelScale / dist, 2.5, 26.0);
  gl_Position = projectionMatrix * mvPosition;

  vAlpha = clamp(alpha, 0.0, 1.0);
  vMix = aMeta.w;
  vHot = clamp(hot, 0.0, 1.0);
  vRot = th0 + t * (spd * 1.2 + 1.4) + seed * 6.2831;
  vSeed = seed;
  vStretch = stretch;
}
`;

const ARCHON_SWARM_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorHot;
uniform float uIntensity;

varying float vAlpha;
varying float vMix;
varying float vHot;
varying float vRot;
varying float vSeed;
varying float vStretch;

void main() {
  vec2 uv = gl_PointCoord - vec2(0.5);
  float cs = cos(vRot);
  float sn = sin(vRot);
  vec2 ruv = vec2(cs * uv.x - sn * uv.y, sn * uv.x + cs * uv.y);

  // 各向异性拉丝电火：绝非规整波点圆点
  ruv.x *= 1.0;
  ruv.y *= vStretch;
  float r2 = dot(ruv, ruv) * 4.0;
  if (r2 > 1.0) discard;

  float halo = exp(-r2 * 3.6);
  float core = exp(-r2 * 14.0);
  vec3 base = mix(uColorA, uColorB, vMix);
  vec3 col = mix(base, uColorHot, clamp(core * 0.72 + vHot * 0.34, 0.0, 1.0));
  col *= uIntensity * (0.85 + core * 0.72 + fract(vSeed * 13.7) * 0.18);

  float a = halo * vAlpha;
  gl_FragColor = vec4(col, a);
}
`;

const LIGHTNING_RIBBON_VERT = /* glsl */ `
attribute float aAcross;
varying float vAcross;

void main() {
  vAcross = aAcross;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const LIGHTNING_RIBBON_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uArcColor;
uniform vec3 uArcHot;
uniform float uAlpha;

varying float vAcross;

void main() {
  float core = pow(clamp(1.0 - abs(vAcross), 0.0, 1.0), 2.4);
  vec3 col = mix(uArcColor, uArcHot, pow(core, 2.0));
  gl_FragColor = vec4(col, core * uAlpha);
}
`;

const FOOT_FLAME_VERT = /* glsl */ `
attribute vec3 aFoot;   // 局部坐标下四蹄 / 四爪 / 额角锚点
attribute vec4 aParams; // (phase0, spreadR, angle0, speed)
attribute vec4 aStyle;  // (size, riseH, swayAmp, kindFlag)

uniform float uTime;
uniform float uPixelScale;
uniform float uMove;

varying float vLife;
varying float vSeed;
varying float vWobble;

void main() {
  float life = fract(aParams.x + uTime * aParams.w);
  float r = aParams.y * (1.0 - 0.35 * life);
  float ang = aParams.z + uTime * 1.6 + life * 1.4;
  float sway = sin(uTime * 11.0 + aParams.x * 23.0 + life * 6.5) * aStyle.z * life;
  vec3 p = aFoot;
  p.x += cos(ang) * r + sway;
  p.y += life * aStyle.y;
  p.z += sin(ang) * r - uMove * life * life * 0.36;

  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  float dist = max(1.2, -mvPosition.z);
  float grow = 0.85 + sin(life * 3.1415926) * 0.58;
  gl_PointSize = clamp(aStyle.x * grow * uPixelScale / dist, 4.0, 42.0);
  gl_Position = projectionMatrix * mvPosition;

  vLife = life;
  vSeed = aParams.x;
  vWobble = sin(uTime * 15.0 + aParams.z * 3.0);
}
`;

const FOOT_FLAME_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uColorCore;
uniform vec3 uColorMid;
uniform vec3 uColorTip;
uniform float uIntensity;

varying float vLife;
varying float vSeed;
varying float vWobble;

void main() {
  float h = clamp(1.0 - gl_PointCoord.y, 0.0, 1.0);
  float flicker = sin(h * 7.5 - vLife * 8.0 + vSeed * 19.0 + vWobble * 0.6) * (0.055 * h);
  float dx = (gl_PointCoord.x - 0.5 + flicker) * (1.15 + h * 1.95);
  float dy = (gl_PointCoord.y - 0.62) * 1.45;
  float d2 = (dx * dx + dy * dy) * 4.0;
  if (d2 > 1.0) discard;

  float shape = pow(clamp(1.0 - d2, 0.0, 1.0), 1.65);
  float coreMask = exp(-d2 * 6.5) * (1.0 - h * 0.55);
  vec3 col = mix(uColorMid, uColorTip, smoothstep(0.18, 0.92, vLife * 0.65 + h * 0.45));
  col = mix(col, uColorCore, clamp(coreMask * (1.0 - vLife * 0.6), 0.0, 1.0));
  col *= uIntensity;

  float fadeIn = smoothstep(0.0, 0.12, vLife);
  float fadeOut = 1.0 - smoothstep(0.42, 1.0, vLife);
  float alpha = shape * fadeIn * fadeOut;
  gl_FragColor = vec4(col, alpha);
}
`;

function createArchonCloudBuffer(api: MonsterAuraApi, count: number, radiusScale: number, seedBase: number) {
  const { Bn, On } = api;
  const rnd = mulberry32(seedBase);
  const pos = new Float32Array(count * 3);
  const cloud = new Float32Array(count * 4);
  const meta = new Float32Array(count * 4);

  for (let i = 0; i < count; i++) {
    // 体积采样：由内而外填满整颗 3D 球，避免边缘空心或聚焦成环线
    cloud[i * 4] = (0.12 + 0.80 * Math.pow(rnd(), 0.46)) * radiusScale;
    cloud[i * 4 + 1] = rnd() * TAU;
    cloud[i * 4 + 2] = Math.asin(rnd() * 2 - 1);
    cloud[i * 4 + 3] = (1.1 + rnd() * 2.1) * (rnd() < 0.5 ? 1 : -1);

    meta[i * 4] = (0.68 + rnd() * 0.56) * radiusScale * 0.78;
    meta[i * 4 + 1] = rnd();
    meta[i * 4 + 2] = rnd();
    meta[i * 4 + 3] = rnd() * TAU;
  }

  const geo = new Bn();
  geo.setAttribute('position', new On(pos, 3));
  geo.setAttribute('aCloud', new On(cloud, 4));
  geo.setAttribute('aMeta', new On(meta, 4));
  return geo;
}

function createArchonParticleBuffer(
  api: MonsterAuraApi,
  count: number,
  radiusScale: number,
  seedBase: number,
) {
  const { Bn, On } = api;
  const rnd = mulberry32(seedBase);
  const pos = new Float32Array(count * 3);
  const orbit = new Float32Array(count * 4);
  const meta = new Float32Array(count * 4);

  for (let i = 0; i < count; i++) {
    const pick = i / count;
    let mode = 0;
    let radius = 0.72 * radiusScale;
    let speed = (2.8 + rnd() * 4.6) * (rnd() < 0.5 ? 1 : -1);
    let size = 0.14 + rnd() * 0.18;

    if (pick < 0.52) {
      mode = 0;
      radius = (0.12 + 0.82 * Math.pow(rnd(), 0.46)) * radiusScale;
      speed = (2.8 + rnd() * 4.8) * (rnd() < 0.5 ? 1 : -1);
      size = 0.16 + rnd() * 0.22;
    } else if (pick < 0.76) {
      mode = 1;
      radius = (0.72 + rnd() * 0.44) * radiusScale;
      speed = (3.6 + rnd() * 5.0) * (rnd() < 0.5 ? 1 : -1);
      size = 0.18 + rnd() * 0.24;
    } else if (pick < 0.94) {
      mode = 2;
      radius = (0.86 + rnd() * 0.26) * radiusScale;
      speed = (2.4 + rnd() * 4.0) * (rnd() < 0.5 ? 1 : -1);
      size = 0.16 + rnd() * 0.22;
    } else {
      mode = 3;
      radius = (0.28 + rnd() * 0.65) * radiusScale;
      speed = (1.5 + rnd() * 2.4) * (rnd() < 0.5 ? 1 : -1);
      size = 0.15 + rnd() * 0.17;
    }

    orbit[i * 4] = radius;
    orbit[i * 4 + 1] = rnd() * TAU;
    orbit[i * 4 + 2] = Math.asin(rnd() * 2 - 1);
    orbit[i * 4 + 3] = speed;

    meta[i * 4] = mode;
    meta[i * 4 + 1] = size;
    meta[i * 4 + 2] = rnd();
    meta[i * 4 + 3] = rnd();
  }

  const geo = new Bn();
  geo.setAttribute('position', new On(pos, 3));
  geo.setAttribute('aOrbit', new On(orbit, 4));
  geo.setAttribute('aMeta', new On(meta, 4));
  return geo;
}

function createLightningArcPool(api: MonsterAuraApi, arcCount: number, segsPerArc: number) {
  const { Bn, On } = api;
  const vertsPerArc = (segsPerArc + 1) * 2;
  const totalVerts = arcCount * vertsPerArc;
  const positions = new Float32Array(totalVerts * 3);
  const across = new Float32Array(totalVerts);
  const indices: number[] = [];

  for (let a = 0; a < arcCount; a++) {
    const base = a * vertsPerArc;
    for (let s = 0; s < segsPerArc + 1; s++) {
      across[base + s * 2] = -1;
      across[base + s * 2 + 1] = 1;
    }
    for (let s = 0; s < segsPerArc; s++) {
      const i0 = base + s * 2;
      const i1 = i0 + 1;
      const i2 = i0 + 2;
      const i3 = i0 + 3;
      indices.push(i0, i2, i1, i1, i2, i3);
    }
  }

  const geo = new Bn();
  const posAttr = new On(positions, 3);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('aAcross', new On(across, 1));
  geo.setIndex(indices);

  let stepTick = 1;
  const rebuild = (radius: number, seed: number) => {
    stepTick++;
    const rnd = mulberry32((seed * 997 + stepTick * 7919) | 0);
    for (let a = 0; a < arcCount; a++) {
      const base = a * vertsPerArc;
      // 由球体核心斜向径向劈出直至外围溢出点（绝不贴着球面画圆圈轮廓）
      const th0 = rnd() * TAU;
      const ph0 = Math.asin(rnd() * 1.6 - 0.8);
      const r0 = radius * (0.28 + rnd() * 0.30);
      const th1 = th0 + (rnd() - 0.5) * 1.25;
      const ph1 = Math.max(-1.25, Math.min(1.25, ph0 + (rnd() - 0.5) * 1.05));
      const r1 = radius * (0.95 + rnd() * 0.37);

      const cp0 = Math.cos(ph0);
      const p0x = Math.cos(th0) * cp0 * r0;
      const p0y = Math.sin(ph0) * r0;
      const p0z = Math.sin(th0) * cp0 * r0;

      const cp1 = Math.cos(ph1);
      const p1x = Math.cos(th1) * cp1 * r1;
      const p1y = Math.sin(ph1) * r1;
      const p1z = Math.sin(th1) * cp1 * r1;

      const width = 0.024 + rnd() * 0.018;
      for (let s = 0; s <= segsPerArc; s++) {
        const u = s / segsPerArc;
        const midEnv = Math.sin(u * Math.PI);
        const jAmp = midEnv * 0.24 * radius;
        const px = p0x + (p1x - p0x) * u + (rnd() - 0.5) * jAmp;
        const py = p0y + (p1y - p0y) * u + (rnd() - 0.5) * jAmp;
        const pz = p0z + (p1z - p0z) * u + (rnd() - 0.5) * jAmp;

        const tang = th0 + (th1 - th0) * u;
        const tx = -Math.sin(tang) * width;
        const ty = (s % 2 === 0 ? 1 : -1) * width * 0.72;
        const tz = Math.cos(tang) * width;

        const v0 = (base + s * 2) * 3;
        positions[v0] = px - tx;
        positions[v0 + 1] = py - ty;
        positions[v0 + 2] = pz - tz;
        positions[v0 + 3] = px + tx;
        positions[v0 + 4] = py + ty;
        positions[v0 + 5] = pz + tz;
      }
    }
    const attr = geo.getAttribute('position');
    attr.needsUpdate = true;
  };

  return { geo, rebuild };
}

function createArchonAuraEntry(
  api: MonsterAuraApi,
  kind: 'frost_golem' | 'ember_golem',
  unitId: number,
  disposables: AuraDisposable[],
) {
  const { Ji, Sn, K7, An, fi } = api;
  const isDark = kind === 'ember_golem';
  const radius = isDark ? 1.48 : 1.42;
  const centerY = isDark ? 2.27 : 2.20;

  const root = new Ji();
  root.name = `monster-aura-${kind}-${unitId}`;
  root.frustumCulled = false;

  // 1. 3D 体积沸腾等离子云团（无球壳、无底片、零边缘线条）
  const cloudCount = 160;
  const cloudGeo = createArchonCloudBuffer(api, cloudCount, radius, unitId * 179 + (isDark ? 31 : 73));
  const cloudUniforms = {
    uTime: { value: 0 },
    uPixelScale: { value: 520 },
    uLowQ: { value: 0 },
    uColorA: { value: isDark ? [1.28, 0.015, 0.05] : [0.10, 0.56, 1.48] },
    uColorB: { value: isDark ? [0.88, 0.01, 0.24] : [0.76, 1.15, 1.65] },
    uColorHot: { value: isDark ? [1.70, 0.04, 0.09] : [0.58, 0.28, 1.45] },
    uIntensity: { value: isDark ? 0.64 : 0.58 },
  };
  const cloudMat = new An({
    name: `ArchonCloud_${kind}`,
    uniforms: cloudUniforms,
    vertexShader: ARCHON_CLOUD_VERT,
    fragmentShader: ARCHON_CLOUD_FRAG,
    transparent: true,
    depthWrite: false,
    blending: ADDITIVE_BLENDING,
  });
  const cloudPts = new K7(cloudGeo, cloudMat);
  cloudPts.position.set(0, centerY, 0);
  cloudPts.frustumCulled = false;
  cloudPts.renderOrder = 4;
  root.add(cloudPts);
  disposables.push(cloudGeo, cloudMat);

  // 2. 420 颗无序高频粒子群 + 边界波动浪涌 + 偶尔溢出熄灭粒子
  const swarmCount = 420;
  const particleGeo = createArchonParticleBuffer(api, swarmCount, radius, unitId * 131 + (isDark ? 17 : 53));
  const particleUniforms = {
    uTime: { value: 0 },
    uPixelScale: { value: 520 },
    uLowQ: { value: 0 },
    uColorA: { value: isDark ? [1.62, 0.02, 0.08] : [0.22, 0.85, 1.75] },
    uColorB: { value: isDark ? [1.12, 0.015, 0.30] : [0.68, 0.36, 1.72] },
    uColorHot: { value: isDark ? [2.10, 0.09, 0.14] : [1.42, 1.72, 2.05] },
    uIntensity: { value: isDark ? 0.95 : 0.88 },
  };
  const particleMat = new An({
    name: `ArchonParticleVortex_${kind}`,
    uniforms: particleUniforms,
    vertexShader: ARCHON_SWARM_VERT,
    fragmentShader: ARCHON_SWARM_FRAG,
    transparent: true,
    depthWrite: false,
    blending: ADDITIVE_BLENDING,
  });
  const points = new K7(particleGeo, particleMat);
  points.position.set(0, centerY, 0);
  points.frustumCulled = false;
  points.renderOrder = 6;
  root.add(points);
  disposables.push(particleGeo, particleMat);

  // 3. 6 条内部射向外部的锯齿狂雷电弧（完全打破球面圆框）
  const lightning = createLightningArcPool(api, 6, 10);
  lightning.rebuild(radius, unitId);
  const arcUniforms = {
    uArcColor: { value: isDark ? [1.70, 0.025, 0.10] : [0.35, 0.88, 1.85] },
    uArcHot: { value: isDark ? [2.20, 0.11, 0.18] : [1.65, 1.92, 2.20] },
    uAlpha: { value: 0.78 },
  };
  const arcMat = new An({
    name: `ArchonLightning_${kind}`,
    uniforms: arcUniforms,
    vertexShader: LIGHTNING_RIBBON_VERT,
    fragmentShader: LIGHTNING_RIBBON_FRAG,
    transparent: true,
    depthWrite: false,
    blending: ADDITIVE_BLENDING,
    side: fi,
  });
  const arcMesh = new Sn(lightning.geo, arcMat);
  arcMesh.position.set(0, centerY, 0);
  arcMesh.frustumCulled = false;
  arcMesh.renderOrder = 7;
  root.add(arcMesh);
  disposables.push(lightning.geo, arcMat);

  let arcTimer = 0;
  return {
    root,
    update(time: number, dt: number, pixelScale: number, lowQ: boolean, anim?: string) {
      const atkBoost = anim === 'attack' ? 1.28 : 1.0;
      cloudUniforms.uTime.value = time;
      cloudUniforms.uPixelScale.value = pixelScale;
      cloudUniforms.uLowQ.value = lowQ ? 1 : 0;
      cloudUniforms.uIntensity.value = (isDark ? 0.64 : 0.58) * atkBoost;

      particleUniforms.uTime.value = time;
      particleUniforms.uPixelScale.value = pixelScale;
      particleUniforms.uLowQ.value = lowQ ? 1 : 0;
      particleUniforms.uIntensity.value = (isDark ? 0.95 : 0.88) * atkBoost;

      arcMesh.visible = !lowQ;
      if (!lowQ) {
        arcTimer += dt;
        if (arcTimer >= 0.062) {
          arcTimer = 0;
          lightning.rebuild(radius * (anim === 'attack' ? 1.12 : 1.0), unitId);
        }
        arcUniforms.uAlpha.value = (0.64 + 0.18 * Math.sin(time * 24.0)) * atkBoost;
      }
    },
  };
}

function createFrostHorseAuraEntry(api: MonsterAuraApi, unitId: number, disposables: AuraDisposable[]) {
  const { Ji, K7, Bn, On, An } = api;
  const root = new Ji();
  root.name = `monster-aura-unicorn-${unitId}`;
  root.frustumCulled = false;

  // 蓝焰独角兽四蹄实际落脚坐标（scale 0.62 * qO.monster 1.17 = 0.7254）+ 额角星火锚点
  const hoofAnchors: Array<[number, number, number]> = [
    [0.25, 0.04, 0.39],
    [-0.25, 0.04, 0.39],
    [0.26, 0.04, -0.77],
    [-0.26, 0.04, -0.77],
  ];
  const perHoof = 26;
  const hornSparks = 8;
  const count = hoofAnchors.length * perHoof + hornSparks;
  const rnd = mulberry32(unitId * 523 + 41);
  const pos = new Float32Array(count * 3);
  const feet = new Float32Array(count * 3);
  const params = new Float32Array(count * 4);
  const style = new Float32Array(count * 4);

  let idx = 0;
  for (const [fx, fy, fz] of hoofAnchors) {
    for (let k = 0; k < perHoof; k++) {
      feet[idx * 3] = fx;
      feet[idx * 3 + 1] = fy;
      feet[idx * 3 + 2] = fz;
      params[idx * 4] = rnd();
      params[idx * 4 + 1] = 0.02 + rnd() * 0.14;
      params[idx * 4 + 2] = rnd() * TAU;
      params[idx * 4 + 3] = 0.72 + rnd() * 0.65;
      style[idx * 4] = 0.34 + rnd() * 0.24;
      style[idx * 4 + 1] = 0.42 + rnd() * 0.44;
      style[idx * 4 + 2] = 0.09 + rnd() * 0.11;
      style[idx * 4 + 3] = 0;
      idx++;
    }
  }
  for (let k = 0; k < hornSparks; k++) {
    feet[idx * 3] = 0;
    feet[idx * 3 + 1] = 2.02;
    feet[idx * 3 + 2] = 1.08;
    params[idx * 4] = rnd();
    params[idx * 4 + 1] = 0.04 + rnd() * 0.12;
    params[idx * 4 + 2] = rnd() * TAU;
    params[idx * 4 + 3] = 0.55 + rnd() * 0.5;
    style[idx * 4] = 0.20 + rnd() * 0.16;
    style[idx * 4 + 1] = 0.26 + rnd() * 0.26;
    style[idx * 4 + 2] = 0.06 + rnd() * 0.08;
    style[idx * 4 + 3] = 1;
    idx++;
  }

  const geo = new Bn();
  geo.setAttribute('position', new On(pos, 3));
  geo.setAttribute('aFoot', new On(feet, 3));
  geo.setAttribute('aParams', new On(params, 4));
  geo.setAttribute('aStyle', new On(style, 4));

  const uniforms = {
    uTime: { value: 0 },
    uPixelScale: { value: 520 },
    uMove: { value: 0 },
    uColorCore: { value: [0.35, 1.15, 2.05] },
    uColorMid: { value: [0.06, 0.46, 1.85] },
    uColorTip: { value: [0.04, 0.12, 1.25] },
    uIntensity: { value: 1.15 },
  };
  const mat = new An({
    name: 'UnicornBlueHoofFlames',
    uniforms,
    vertexShader: FOOT_FLAME_VERT,
    fragmentShader: FOOT_FLAME_FRAG,
    transparent: true,
    depthWrite: false,
    blending: ADDITIVE_BLENDING,
  });
  const pts = new K7(geo, mat);
  pts.position.set(0, 0, 0);
  pts.frustumCulled = false;
  pts.renderOrder = 5;
  root.add(pts);
  disposables.push(geo, mat);

  return {
    root,
    update(time: number, _dt: number, pixelScale: number, lowQ: boolean, anim?: string) {
      uniforms.uTime.value = time;
      uniforms.uPixelScale.value = pixelScale;
      uniforms.uMove.value = anim === 'move' ? 1.0 : 0.0;
      uniforms.uIntensity.value = (lowQ ? 0.70 : 1.15) * (anim === 'attack' ? 1.25 : 1.0);
    },
  };
}

function createKuramaChakraEntry(api: MonsterAuraApi, unitId: number, disposables: AuraDisposable[]) {
  const { Ji, K7, Bn, On, An } = api;
  const root = new Ji();
  root.name = `monster-aura-kurama-${unitId}`;
  root.frustumCulled = false;

  // 九喇嘛四爪实际落脚坐标（scale 0.68 * qO.monster 1.17 = 0.7956）+ 背脊赤焰查克拉锚点
  const pawAnchors: Array<[number, number, number]> = [
    [0.40, 0.04, 0.54],
    [-0.40, 0.04, 0.54],
    [0.37, 0.04, -0.70],
    [-0.37, 0.04, -0.70],
  ];
  const perPaw = 28;
  const chakraEmbers = 16;
  const count = pawAnchors.length * perPaw + chakraEmbers;
  const rnd = mulberry32(unitId * 811 + 29);
  const pos = new Float32Array(count * 3);
  const feet = new Float32Array(count * 3);
  const params = new Float32Array(count * 4);
  const style = new Float32Array(count * 4);

  let idx = 0;
  for (const [fx, fy, fz] of pawAnchors) {
    for (let k = 0; k < perPaw; k++) {
      feet[idx * 3] = fx;
      feet[idx * 3 + 1] = fy;
      feet[idx * 3 + 2] = fz;
      params[idx * 4] = rnd();
      params[idx * 4 + 1] = 0.03 + rnd() * 0.17;
      params[idx * 4 + 2] = rnd() * TAU;
      params[idx * 4 + 3] = 0.75 + rnd() * 0.68;
      style[idx * 4] = 0.36 + rnd() * 0.24;
      style[idx * 4 + 1] = 0.44 + rnd() * 0.46;
      style[idx * 4 + 2] = 0.09 + rnd() * 0.12;
      style[idx * 4 + 3] = 0;
      idx++;
    }
  }
  for (let k = 0; k < chakraEmbers; k++) {
    feet[idx * 3] = 0;
    feet[idx * 3 + 1] = 0.52;
    feet[idx * 3 + 2] = -0.32;
    params[idx * 4] = rnd();
    params[idx * 4 + 1] = 0.22 + rnd() * 0.42;
    params[idx * 4 + 2] = rnd() * TAU;
    params[idx * 4 + 3] = 0.55 + rnd() * 0.55;
    style[idx * 4] = 0.20 + rnd() * 0.18;
    style[idx * 4 + 1] = 0.9 + rnd() * 0.75;
    style[idx * 4 + 2] = 0.18 + rnd() * 0.18;
    style[idx * 4 + 3] = 1;
    idx++;
  }

  const geo = new Bn();
  geo.setAttribute('position', new On(pos, 3));
  geo.setAttribute('aFoot', new On(feet, 3));
  geo.setAttribute('aParams', new On(params, 4));
  geo.setAttribute('aStyle', new On(style, 4));

  const uniforms = {
    uTime: { value: 0 },
    uPixelScale: { value: 520 },
    uMove: { value: 0 },
    // 严格低绿低蓝纯正赤红烈焰，防止 AgX 色调映射泛粉泛黄
    uColorCore: { value: [1.65, 0.08, 0.02] },
    uColorMid: { value: [1.35, 0.02, 0.01] },
    uColorTip: { value: [0.85, 0.005, 0.03] },
    uIntensity: { value: 1.15 },
  };
  const mat = new An({
    name: 'KuramaRedPawFlames',
    uniforms,
    vertexShader: FOOT_FLAME_VERT,
    fragmentShader: FOOT_FLAME_FRAG,
    transparent: true,
    depthWrite: false,
    blending: ADDITIVE_BLENDING,
  });
  const pts = new K7(geo, mat);
  pts.position.set(0, 0, 0);
  pts.frustumCulled = false;
  pts.renderOrder = 5;
  root.add(pts);
  disposables.push(geo, mat);

  return {
    root,
    update(time: number, _dt: number, pixelScale: number, lowQ: boolean, anim?: string) {
      uniforms.uTime.value = time;
      uniforms.uPixelScale.value = pixelScale;
      uniforms.uMove.value = anim === 'move' ? 1.0 : 0.0;
      uniforms.uIntensity.value = (lowQ ? 0.72 : 1.15) * (anim === 'attack' ? 1.25 : 1.0);
    },
  };
}

export function createMonsterAuras(api: MonsterAuraApi) {
  const { Ji } = api;
  const group = new Ji();
  group.name = 'tangsong-monster-auras';
  group.frustumCulled = false;

  const disposables: AuraDisposable[] = [];

  type Entry = {
    root: AuraObject3D;
    seenTick: number;
    update: (time: number, dt: number, pixelScale: number, lowQ: boolean, anim?: string) => void;
  };
  const entries = new Map<number, Entry>();

  let time = 0;
  let tickSeq = 0;
  let lowQ = false;

  const getPixelScale = () => {
    const h = typeof window !== 'undefined' && window.innerHeight ? window.innerHeight : 720;
    return Math.max(260, Math.min(920, h * 0.76));
  };

  return {
    group,
    setQuality(q: { particles?: number; shadowSize?: number } | null | undefined) {
      lowQ = (q?.shadowSize ?? 1024) <= 512 || (q?.particles ?? 1) < 0.75;
    },
    update(
      dt: number,
      state: AuraStateLike,
      playerTeam: number,
      unitQuery: AuraUnitQueryLike,
      tmpPos: { x: number; y: number; z: number },
    ) {
      if (!Number.isFinite(dt) || dt < 0) return;
      time += Math.min(0.1, dt);
      tickSeq++;
      const pixelScale = getPixelScale();
      const units = state?.units;
      if (!Array.isArray(units)) return;

      for (const u of units) {
        if (u.kind !== 'monster') continue;
        const mType = u.monsterType;
        if (mType !== 'glimwing' && mType !== 'mossback' && mType !== 'frost_golem' && mType !== 'ember_golem') {
          continue;
        }
        const vis = u.alive && (u.team === playerTeam || !!u.visible?.[playerTeam]);
        let entry = entries.get(u.id);
        if (!entry) {
          if (!vis) continue;
          const built =
            mType === 'frost_golem' || mType === 'ember_golem'
              ? createArchonAuraEntry(api, mType, u.id, disposables)
              : mType === 'glimwing'
                ? createFrostHorseAuraEntry(api, u.id, disposables)
                : createKuramaChakraEntry(api, u.id, disposables);
          entry = { ...built, seenTick: tickSeq };
          entries.set(u.id, entry);
          group.add(entry.root);
        }
        entry.seenTick = tickSeq;
        entry.root.visible = vis;
        if (!vis) continue;

        if (unitQuery.getPosition(u.id, tmpPos)) {
          entry.root.position.set(tmpPos.x, tmpPos.y, tmpPos.z);
        } else {
          entry.root.position.set(u.pos.x, 0, u.pos.y);
        }
        entry.root.rotation.set(0, Math.PI * 0.5 - (u.facing ?? 0), 0);
        entry.update(time, dt, pixelScale, lowQ, u.anim);
      }

      for (const [, entry] of entries) {
        if (entry.seenTick !== tickSeq) entry.root.visible = false;
      }
    },
    dispose() {
      for (const d of disposables) d.dispose?.();
      entries.clear();
    },
  };
}
