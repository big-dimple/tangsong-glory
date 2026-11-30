/**
 * tangsongMonsterAuras.ts — 4 大主力野怪实时 WebGL2 GPU 粒子风暴与灵气引擎
 *
 *   1. glimwing    （执政官 · 白球）：通透白蓝与星灵紫交织的高速粒子漩涡 + 暗青衬底衬托内部暗影战躯 + 细锐电弧
 *   2. mossback    （暗黑执政官 · 红球）：低绿通道高饱和纯正猩红（防止 AgX 偏黄偏粉）深渊粒子风暴 + 暗影红瞳星灵剪影 + 赤电弧
 *   3. frost_golem （九色玄鹿 · 蓝 Buff）：环绕敦煌天青玉轮与鹿角灵珠升腾的雪白冰蓝灵气微粒
 *   4. ember_golem （九喇嘛 · 红 Buff）：脊背与九尾上涌的赤橙尾兽查克拉烈焰星火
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

const NORMAL_BLENDING = 1;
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

function createRadialGlowTexture(
  Z7: MonsterAuraApi['Z7'],
  stops: Array<[number, string]>,
): AuraDisposable & { needsUpdate: boolean; dispose(): void } {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  if (g) {
    const grd = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    for (const [offset, color] of stops) grd.addColorStop(offset, color);
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
  }
  const tex = new Z7(c);
  tex.needsUpdate = true;
  return tex;
}

const PLASMA_SHELL_VERT = /* glsl */ `
varying vec3 vObjPos;
varying vec3 vWorldNormal;
varying vec3 vViewPos;

void main() {
  vObjPos = position;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vViewPos = -mvPos.xyz;
  vWorldNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mvPos;
}
`;

const PLASMA_SHELL_FRAG = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uSpeed;
uniform float uRimPow;
uniform float uCenterAlpha;
uniform float uIntensity;
uniform vec3 uCoreColor;
uniform vec3 uMidColor;
uniform vec3 uHotColor;

varying vec3 vObjPos;
varying vec3 vWorldNormal;
varying vec3 vViewPos;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);
  float nxy0 = mix(nx00, nx10, f.y);
  float nxy1 = mix(nx01, nx11, f.y);
  return mix(nxy0, nxy1, f.z);
}

float fbm3(vec3 p) {
  float s = 0.0;
  float a = 0.52;
  for (int i = 0; i < 3; i++) {
    s += a * noise3(p);
    p = p * 2.07 + vec3(13.1, 7.7, 19.3);
    a *= 0.5;
  }
  return s;
}

vec3 rotY(vec3 p, float ang) {
  float c = cos(ang);
  float s = sin(ang);
  return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
}

vec3 rotX(vec3 p, float ang) {
  float c = cos(ang);
  float s = sin(ang);
  return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
}

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(vViewPos);
  float ndv = abs(dot(N, V));
  float rim = pow(clamp(1.0 - ndv, 0.0, 1.0), uRimPow);

  float t = uTime * uSpeed;
  vec3 pA = rotY(vObjPos, t * 1.15);
  vec3 pB = rotX(rotY(vObjPos, -t * 1.45), t * 0.82);

  float n1 = fbm3(pA * 3.4 + vec3(0.0, -t * 0.9, t * 0.5));
  float n2 = fbm3(pB * 4.8 + vec3(t * 0.7, t * 0.4, -t * 0.8));
  float swirl = clamp(n1 * 0.56 + n2 * 0.44, 0.0, 1.0);

  // 高频锐利电弧丝纹（边缘清晰可读，中心保持高度透明露出身躯）
  float arcA = pow(clamp(1.0 - abs(n1 * 2.0 - 1.0), 0.0, 1.0), 7.5);
  float arcB = pow(clamp(1.0 - abs(n2 * 2.0 - 1.0), 0.0, 1.0), 8.5);
  float lightning = clamp(arcA * 0.85 + arcB * 0.95, 0.0, 1.0);

  float shellMask = mix(uCenterAlpha, 1.0, smoothstep(0.28, 0.95, rim));
  float energy = shellMask * (0.28 + 0.72 * swirl + 1.15 * lightning);

  vec3 col = mix(uCoreColor, uMidColor, smoothstep(0.32, 0.78, n2));
  col = mix(col, uHotColor, clamp(lightning * 0.9 + rim * 0.25, 0.0, 1.0));
  col *= uIntensity * (0.42 + 0.85 * rim + 0.75 * lightning);

  float alpha = clamp(energy * 0.68, 0.0, 0.76);
  gl_FragColor = vec4(col, alpha);
}
`;

const ARCHON_PARTICLES_VERT = /* glsl */ `
attribute vec4 aOrbit; // (radius, theta0, inclPhi, speed)
attribute vec4 aMeta;  // (mode, size, seed, colorMix)

uniform float uTime;
uniform float uPixelScale;
uniform float uLowQ;

varying float vAlpha;
varying float vMix;
varying float vHot;

void main() {
  float r = aOrbit.x;
  float theta0 = aOrbit.y;
  float incl = aOrbit.z;
  float spd = aOrbit.w;
  float mode = aMeta.x;
  float seed = aMeta.z;

  float t = uTime;
  vec3 pos = vec3(0.0);
  float alpha = 1.0;
  float hot = 0.22;

  if (mode < 2.5) {
    float ang = theta0 + t * spd;
    float wobble = sin(t * (2.6 + seed * 2.2) + theta0 * 3.0) * 0.28;
    float ph = incl + wobble;

    vec3 ring = vec3(cos(ang), sin(ang) * sin(ph), sin(ang) * cos(ph));
    float az = seed * 6.283185 + t * spd * 0.18;
    float ca = cos(az);
    float sa = sin(az);
    vec3 tilted = vec3(ring.x * ca - ring.z * sa, ring.y, ring.x * sa + ring.z * ca);

    float radPulse = r * (1.0 + 0.07 * sin(t * 7.5 + seed * 31.0));
    if (mode > 1.5) {
      radPulse += 0.11 * sin(t * 14.0 + seed * 57.0);
      hot = 0.55 + 0.3 * sin(t * 17.0 + seed * 43.0);
      alpha = 0.68 + 0.28 * sin(t * 11.0 + seed * 19.0);
    } else if (mode < 0.5) {
      hot = 0.45;
      alpha = 0.72;
    } else {
      hot = 0.3 + 0.22 * sin(t * 9.0 + seed * 23.0);
      alpha = 0.85;
    }
    pos = tilted * radPulse;
  } else {
    float cycle = fract(seed + t * 0.52);
    float dropY = -0.32 - cycle * 1.1;
    float ang = theta0 + t * spd * 0.65 + cycle * 1.4;
    float trailR = r * (0.85 - 0.45 * cycle);
    pos = vec3(cos(ang) * trailR, dropY, sin(ang) * trailR);
    alpha = sin(cycle * 3.1415926) * 0.75;
    hot = (1.0 - cycle) * 0.4;
  }

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  float dist = max(1.2, -mvPosition.z);
  float qScale = mix(1.0, 0.86, uLowQ);
  gl_PointSize = clamp((aMeta.y * qScale) * uPixelScale / dist, 2.0, 26.0);
  gl_Position = projectionMatrix * mvPosition;

  vAlpha = clamp(alpha, 0.0, 1.0);
  vMix = aMeta.w;
  vHot = clamp(hot, 0.0, 1.0);
}
`;

const ARCHON_PARTICLES_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorHot;
uniform float uIntensity;

varying float vAlpha;
varying float vMix;
varying float vHot;

void main() {
  vec2 uv = gl_PointCoord - vec2(0.5);
  float r2 = dot(uv, uv) * 4.0;
  if (r2 > 1.0) discard;

  float halo = exp(-r2 * 4.2);
  float core = exp(-r2 * 15.0);
  vec3 base = mix(uColorA, uColorB, vMix);
  vec3 col = mix(base, uColorHot, clamp(core * 0.78 + vHot * 0.28, 0.0, 1.0));
  col *= uIntensity * (0.78 + core * 0.65);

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

const MOTE_VERT = /* glsl */ `
attribute vec4 aParams; // (phase0, radius, angle0, speed)
attribute vec4 aStyle;  // (size, height, sway, tint)

uniform float uTime;
uniform float uPixelScale;

varying float vLife;
varying float vTint;

void main() {
  float life = fract(aParams.x + uTime * aParams.w);
  float r = aParams.y * (0.65 + 0.65 * life);
  float ang = aParams.z + uTime * (0.85 + aStyle.z * 0.45) + life * 1.7;
  float y = life * aStyle.y;
  float x = cos(ang) * r + sin(uTime * 1.4 + aParams.z) * aStyle.z * life;
  float z = sin(ang) * r - life * 0.14 * aStyle.z;

  vec4 mvPosition = modelViewMatrix * vec4(x, y, z, 1.0);
  float dist = max(1.2, -mvPosition.z);
  float grow = 0.72 + sin(life * 3.1415926) * 0.65;
  gl_PointSize = clamp(aStyle.x * grow * uPixelScale / dist, 2.0, 28.0);
  gl_Position = projectionMatrix * mvPosition;

  vLife = life;
  vTint = aStyle.w;
}
`;

const MOTE_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uOpacity;

varying float vLife;
varying float vTint;

void main() {
  vec2 uv = gl_PointCoord - vec2(0.5);
  float r2 = dot(uv, uv) * 4.0;
  if (r2 > 1.0) discard;

  float soft = exp(-r2 * 4.2);
  float fadeIn = smoothstep(0.0, 0.18, vLife);
  float fadeOut = 1.0 - smoothstep(0.55, 1.0, vLife);
  vec3 col = mix(uColorA, uColorB, vTint);
  gl_FragColor = vec4(col, soft * fadeIn * fadeOut * uOpacity);
}
`;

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
    let mode = 1;
    let radius = 0.8 * radiusScale;
    let speed = (3.6 + rnd() * 4.8) * (rnd() < 0.5 ? 1 : -1);
    let size = 0.16 + rnd() * 0.18;

    if (pick < 0.14) {
      mode = 0;
      radius = (0.34 + rnd() * 0.34) * radiusScale;
      speed = (5.2 + rnd() * 4.8) * (rnd() < 0.5 ? 1 : -1);
      size = 0.15 + rnd() * 0.16;
    } else if (pick < 0.72) {
      mode = 1;
      radius = (0.68 + rnd() * 0.28) * radiusScale;
      speed = (3.8 + rnd() * 4.8) * (rnd() < 0.5 ? 1 : -1);
      size = 0.16 + rnd() * 0.22;
    } else if (pick < 0.88) {
      mode = 2;
      radius = (0.9 + rnd() * 0.22) * radiusScale;
      speed = (5.4 + rnd() * 4.6) * (rnd() < 0.5 ? 1 : -1);
      size = 0.14 + rnd() * 0.18;
    } else {
      mode = 3;
      radius = (0.28 + rnd() * 0.68) * radiusScale;
      speed = (1.6 + rnd() * 2.2) * (rnd() < 0.5 ? 1 : -1);
      size = 0.14 + rnd() * 0.16;
    }

    orbit[i * 4] = radius;
    orbit[i * 4 + 1] = rnd() * TAU;
    orbit[i * 4 + 2] = (rnd() - 0.5) * Math.PI * 0.92;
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
      const th0 = rnd() * TAU;
      const ph0 = (rnd() - 0.5) * 1.8;
      const spanTh = (0.75 + rnd() * 0.95) * (rnd() < 0.5 ? 1 : -1);
      const spanPh = (rnd() - 0.5) * 1.4;
      const width = 0.022 + rnd() * 0.018;

      for (let s = 0; s <= segsPerArc; s++) {
        const u = s / segsPerArc;
        const jAmp = Math.sin(u * Math.PI) * 0.22 * radius;
        const th = th0 + spanTh * u + (rnd() - 0.5) * 0.24 * Math.sin(u * Math.PI);
        const ph = Math.max(-1.35, Math.min(1.35, ph0 + spanPh * u + (rnd() - 0.5) * 0.22 * Math.sin(u * Math.PI)));
        const r = radius * (0.94 + 0.22 * Math.sin(u * Math.PI)) + (rnd() - 0.5) * jAmp;

        const cp = Math.cos(ph);
        const px = Math.cos(th) * cp * r;
        const py = Math.sin(ph) * r;
        const pz = Math.sin(th) * cp * r;

        const tx = -Math.sin(th) * width;
        const ty = (u > 0.5 ? 1 : -1) * width * 0.68;
        const tz = Math.cos(th) * width;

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
  kind: 'glimwing' | 'mossback',
  unitId: number,
  darkBackdropTex: AuraDisposable,
  disposables: AuraDisposable[],
) {
  const { Ji, Sn, K7, xm, Gl, An, yM, fi } = api;
  const isDark = kind === 'mossback';
  const radius = isDark ? 0.98 : 0.88;
  const centerY = isDark ? 1.56 : 1.48;
  const speed = isDark ? 1.55 : 1.75;

  const root = new Ji();
  root.name = `monster-aura-${kind}-${unitId}`;
  root.frustumCulled = false;

  // 1. 柔暗对比背衬（无亮白大饼过曝，让白蓝 / 深红粒子和内部暗影星灵轮廓极其清晰可读）
  const voidGeo = new Gl(radius * 2.05, radius * 2.05, 1, 1);
  const backdropMat = new yM({
    map: darkBackdropTex,
    color: isDark ? 0x160206 : 0x08162c,
    transparent: true,
    opacity: isDark ? 0.48 : 0.34,
    depthWrite: false,
    blending: NORMAL_BLENDING,
    side: fi,
  });
  const voidMesh = new Sn(voidGeo, backdropMat);
  voidMesh.position.set(0, centerY, -0.08);
  voidMesh.rotation.set(-0.7, 0, 0);
  voidMesh.frustumCulled = false;
  voidMesh.renderOrder = 2;
  root.add(voidMesh);
  disposables.push(voidGeo, backdropMat);

  // 2. 通透菲涅尔等离子外膜（中心近透明露出内部星灵躯体，边缘呈现克制锐利电弧纹）
  //    注意 Dark Archon 绿色通道严格 <= 0.07，彻底避免 AgX 色调映射将正红漂黄！
  const shellGeo = new xm(radius, 32, 20);
  const shellUniforms = {
    uTime: { value: 0 },
    uSpeed: { value: speed },
    uRimPow: { value: 2.15 },
    uCenterAlpha: { value: 0.03 },
    uIntensity: { value: 0.42 },
    uCoreColor: { value: isDark ? [1.28, 0.02, 0.06] : [0.1, 0.52, 1.38] },
    uMidColor: { value: isDark ? [0.85, 0.01, 0.24] : [0.46, 0.82, 1.55] },
    uHotColor: { value: isDark ? [1.85, 0.07, 0.11] : [1.22, 1.48, 1.95] },
  };
  const shellMat = new An({
    name: `ArchonPlasmaShell_${kind}`,
    uniforms: shellUniforms,
    vertexShader: PLASMA_SHELL_VERT,
    fragmentShader: PLASMA_SHELL_FRAG,
    transparent: true,
    depthWrite: false,
    blending: ADDITIVE_BLENDING,
    side: fi,
  });
  const shellMesh = new Sn(shellGeo, shellMat);
  shellMesh.position.set(0, centerY, 0);
  shellMesh.frustumCulled = false;
  shellMesh.renderOrder = 5;
  root.add(shellMesh);
  disposables.push(shellGeo, shellMat);

  // 3. 高速环绕明晰粒子流（颗粒清晰分离、无过曝白斑）
  const pCount = isDark ? 260 : 240;
  const particleGeo = createArchonParticleBuffer(api, pCount, radius, unitId * 131 + (isDark ? 17 : 53));
  const particleUniforms = {
    uTime: { value: 0 },
    uPixelScale: { value: 520 },
    uLowQ: { value: 0 },
    uColorA: { value: isDark ? [1.35, 0.02, 0.08] : [0.18, 0.72, 1.65] },
    uColorB: { value: isDark ? [0.95, 0.01, 0.28] : [0.75, 0.32, 1.75] },
    uColorHot: { value: isDark ? [1.95, 0.08, 0.14] : [1.45, 1.68, 2.05] },
    uIntensity: { value: 0.48 },
  };
  const particleMat = new An({
    name: `ArchonParticleVortex_${kind}`,
    uniforms: particleUniforms,
    vertexShader: ARCHON_PARTICLES_VERT,
    fragmentShader: ARCHON_PARTICLES_FRAG,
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

  // 4. 4 条纤细裂空闪电弧
  const lightning = createLightningArcPool(api, 4, 10);
  lightning.rebuild(radius, unitId);
  const arcUniforms = {
    uArcColor: { value: isDark ? [1.6, 0.03, 0.1] : [0.22, 0.78, 1.8] },
    uArcHot: { value: isDark ? [2.1, 0.12, 0.18] : [1.55, 1.78, 2.15] },
    uAlpha: { value: 0.72 },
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
      shellUniforms.uTime.value = time;
      shellUniforms.uIntensity.value = 0.42 * atkBoost;
      particleUniforms.uTime.value = time;
      particleUniforms.uPixelScale.value = pixelScale;
      particleUniforms.uLowQ.value = lowQ ? 1 : 0;
      particleUniforms.uIntensity.value = 0.48 * atkBoost;
      backdropMat.opacity = isDark ? 0.48 : 0.34;
      arcMesh.visible = !lowQ;
      if (!lowQ) {
        arcTimer += dt;
        if (arcTimer >= 0.068) {
          arcTimer = 0;
          lightning.rebuild(radius * (anim === 'attack' ? 1.12 : 1.0), unitId);
        }
        arcUniforms.uAlpha.value = (0.58 + 0.18 * Math.sin(time * 24.0)) * atkBoost;
      }
    },
  };
}

function createSacredDeerAuraEntry(api: MonsterAuraApi, unitId: number, disposables: AuraDisposable[]) {
  const { Ji, K7, Bn, On, An } = api;
  const root = new Ji();
  root.name = `monster-aura-deer-${unitId}`;
  root.frustumCulled = false;

  const count = 48;
  const rnd = mulberry32(unitId * 523 + 41);
  const pos = new Float32Array(count * 3);
  const params = new Float32Array(count * 4);
  const style = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    params[i * 4] = rnd();
    params[i * 4 + 1] = 0.45 + rnd() * 0.72;
    params[i * 4 + 2] = rnd() * TAU;
    params[i * 4 + 3] = 0.24 + rnd() * 0.28;

    style[i * 4] = 0.16 + rnd() * 0.16;
    style[i * 4 + 1] = 1.65 + rnd() * 1.1;
    style[i * 4 + 2] = 0.18 + rnd() * 0.2;
    style[i * 4 + 3] = rnd();
  }

  const geo = new Bn();
  geo.setAttribute('position', new On(pos, 3));
  geo.setAttribute('aParams', new On(params, 4));
  geo.setAttribute('aStyle', new On(style, 4));

  const uniforms = {
    uTime: { value: 0 },
    uPixelScale: { value: 520 },
    uColorA: { value: [0.95, 1.25, 1.6] },
    uColorB: { value: [0.32, 0.96, 1.38] },
    uOpacity: { value: 0.54 },
  };
  const mat = new An({
    name: 'SacredDeerFrostMotes',
    uniforms,
    vertexShader: MOTE_VERT,
    fragmentShader: MOTE_FRAG,
    transparent: true,
    depthWrite: false,
    blending: ADDITIVE_BLENDING,
  });
  const pts = new K7(geo, mat);
  pts.position.set(0, 1.15, 0.05);
  pts.frustumCulled = false;
  pts.renderOrder = 5;
  root.add(pts);
  disposables.push(geo, mat);

  return {
    root,
    update(time: number, _dt: number, pixelScale: number, lowQ: boolean, anim?: string) {
      uniforms.uTime.value = time;
      uniforms.uPixelScale.value = pixelScale;
      uniforms.uOpacity.value = (lowQ ? 0.34 : 0.54) * (anim === 'attack' ? 1.25 : 1.0);
    },
  };
}

function createKuramaChakraEntry(api: MonsterAuraApi, unitId: number, disposables: AuraDisposable[]) {
  const { Ji, K7, Bn, On, An } = api;
  const root = new Ji();
  root.name = `monster-aura-kurama-${unitId}`;
  root.frustumCulled = false;

  const count = 96;
  const rnd = mulberry32(unitId * 811 + 29);
  const pos = new Float32Array(count * 3);
  const params = new Float32Array(count * 4);
  const style = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    params[i * 4] = rnd();
    params[i * 4 + 1] = 0.46 + rnd() * 0.85;
    params[i * 4 + 2] = rnd() * TAU;
    params[i * 4 + 3] = 0.45 + rnd() * 0.55;

    style[i * 4] = 0.16 + rnd() * 0.22;
    style[i * 4 + 1] = 1.55 + rnd() * 1.15;
    style[i * 4 + 2] = 0.28 + rnd() * 0.28;
    style[i * 4 + 3] = rnd();
  }

  const geo = new Bn();
  geo.setAttribute('position', new On(pos, 3));
  geo.setAttribute('aParams', new On(params, 4));
  geo.setAttribute('aStyle', new On(style, 4));

  const uniforms = {
    uTime: { value: 0 },
    uPixelScale: { value: 520 },
    uColorA: { value: [1.65, 0.34, 0.04] },
    uColorB: { value: [1.45, 0.08, 0.02] },
    uOpacity: { value: 0.56 },
  };
  const mat = new An({
    name: 'KuramaChakraFlames',
    uniforms,
    vertexShader: MOTE_VERT,
    fragmentShader: MOTE_FRAG,
    transparent: true,
    depthWrite: false,
    blending: ADDITIVE_BLENDING,
  });
  const pts = new K7(geo, mat);
  pts.position.set(0, 0.58, -0.3);
  pts.frustumCulled = false;
  pts.renderOrder = 5;
  root.add(pts);
  disposables.push(geo, mat);

  return {
    root,
    update(time: number, _dt: number, pixelScale: number, lowQ: boolean, anim?: string) {
      uniforms.uTime.value = time;
      uniforms.uPixelScale.value = pixelScale;
      uniforms.uOpacity.value = (lowQ ? 0.34 : 0.56) * (anim === 'attack' ? 1.25 : 1.0);
    },
  };
}

export function createMonsterAuras(api: MonsterAuraApi) {
  const { Ji, Z7 } = api;
  const group = new Ji();
  group.name = 'tangsong-monster-auras';
  group.frustumCulled = false;

  const disposables: AuraDisposable[] = [];
  const darkBackdropTex = createRadialGlowTexture(Z7, [
    [0, 'rgba(255,255,255,0.92)'],
    [0.48, 'rgba(255,255,255,0.58)'],
    [0.82, 'rgba(255,255,255,0.16)'],
    [1, 'rgba(255,255,255,0)'],
  ]);
  disposables.push(darkBackdropTex);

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
            mType === 'glimwing' || mType === 'mossback'
              ? createArchonAuraEntry(api, mType, u.id, darkBackdropTex, disposables)
              : mType === 'frost_golem'
                ? createSacredDeerAuraEntry(api, u.id, disposables)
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
