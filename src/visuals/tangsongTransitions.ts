/**
 * tangsongTransitions.ts — 《唐宋荣耀》物理与光学 WebGL2 GLSL ES 3.00 转场引擎
 *
 * 将《The Last Boring Slide》的物理/光学转场管线（3D 卷边展卷、印鉴重压 slam、
 * 半分辨率 FBO 流体 wash + Worley 泡沫与玻璃水珠、40-tap 黄金角猫眼散景 daybreak）
 * 全数收束进「墨 · 宣 · 淡金 · 朱砂」宋画克制美学体系（空闲零消耗）：
 *   1. ink-unroll (3D 卷边展卷) — 大厅 → 点将台
 *   2. ink-wash   (印鉴重压 / 雨窗消隐) — 点将确认（slam）与战败结算（rain-on-glass wash）
 *   3. mist-part  (双 Pass FBO 水幕散开) — 加载 → 实机 3D 战场
 *   4. dawn-veil  (40-tap 猫眼光学散景) — 胜利 → 结算落印
 */
import { playTransitionAudio, stopTransitionAudio } from '../audio/tangsongTransitionAudio';
import { cinematicFlowEnabled } from '../ui/tangsongMotion';

export type TransitionKind = 'ink-unroll' | 'ink-wash' | 'mist-part' | 'dawn-veil';
export type TransitionKindOrAlias =
  | TransitionKind
  | 'flaps'
  | 'daybreak'
  | 'portal'
  | 'wash'
  | 'slam'
  | 'tear';

export interface SnapshotContext {
  scene: 'lobby' | 'matchmake' | 'select' | 'loading' | 'match' | 'result';
  heroId?: string;
  teams?: { blue: string[]; red: string[] };
  difficultyLabel?: string;
  win?: boolean;
  sourceCanvas?: HTMLCanvasElement | null;
}

const VERT_FULL = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const GLSL_SHARED = `
float hash12(vec2 p){
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 hash22(vec2 p){
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
float fbm(vec2 p){
  float a = 0.52, s = 0.0;
  mat2 m = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    s += a * vnoise(p);
    p = m * p * 2.04 + vec2(1.7, 3.1);
    a *= 0.5;
  }
  return s;
}
vec3 toLin(vec3 c){
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}
vec3 toSrgb(vec3 c){
  c = max(c, 0.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
float luma(vec3 c){
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}
float sm5(float t){
  t = clamp(t, 0.0, 1.0);
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}
vec3 ditherOut(vec3 c, float seed){
  float n1 = hash12(gl_FragCoord.xy + fract(seed * 13.7) * 191.0);
  float n2 = hash12(gl_FragCoord.xy + fract(seed * 29.1) * 313.0 + 17.0);
  float d = (n1 + n2 - 1.0) / 255.0;
  return clamp(c + d * step(c, vec3(0.9985)), 0.0, 1.0);
}
`;

const GLSL_WATER_GLASS = `
float ss(float a, float b, float x){ return smoothstep(a, b, x); }
float rivulets(vec2 q, float d, float p){
  float h = 0.0;
  for (int L = 0; L < 2; L++) {
    float n = L == 0 ? 7.0 : 13.0;
    float x = q.x * n + float(L) * 3.7;
    float id0 = floor(x);
    for (int j = -1; j <= 1; j++) {
      float id = id0 + float(j);
      vec2 r = hash22(vec2(id, 17.0 + float(L)));
      if (r.x < 0.24) continue;
      float life = ss(0.0, 0.12, d) * (1.0 - ss(0.62 + 0.2 * r.y, 0.80 + 0.17 * r.y, p));
      float me = 0.19 * sin(q.y * (5.0 + 5.0 * r.x) + id * 1.7) + 0.08 * sin(q.y * 17.0 + id) + 0.28 * (vnoise(vec2(q.y * 3.0, id)) - 0.5);
      float cx = id + 0.5 + me + (r.y - 0.5) * 0.4;
      float wd = (L == 0 ? 0.11 : 0.08) * (0.6 + 0.6 * r.y) * (0.7 + 0.5 * vnoise(vec2(q.y * 6.0 + p * 9.0, id * 3.0))) * mix(1.0, 0.45, ss(0.5, 0.9, p));
      float e = (x - cx) / wd;
      float bead = 0.65 + 0.55 * ss(0.35, 0.8, vnoise(vec2(q.y * 9.0 + p * (10.0 + 8.0 * r.x), id * 5.0)));
      h = max(h, life * bead * sqrt(max(0.0, 1.0 - e * e)) * wd * (L == 0 ? 1.0 : 0.8));
    }
  }
  return h * 1.15;
}
float beads(vec2 q, float n, float seed, float d, float big, float p){
  vec2 x = q * n;
  x.x += 0.5 * mod(floor(x.y), 2.0);
  vec2 id = floor(x), f = fract(x) - 0.5;
  vec2 r = hash22(id + seed), r2 = hash22(id + seed + 9.0);
  if (r.x < big) return 0.0;
  float dry = 0.60 + 0.36 * r.y;
  float rad = (0.13 + 0.28 * r2.y * r2.y) * (1.0 - ss(dry - 0.20, dry, p));
  rad *= ss(0.0, 0.10, d - 0.05 * r2.x);
  vec2 c = (r2 - 0.5) * 0.34;
  vec2 e = f - c;
  e.x *= 1.0 + 0.25 * (r.x - 0.5);
  e.y *= mix(1.0, 0.82, r2.x);
  float wob = 1.0 + 0.14 * (vnoise(normalize(e + 1e-4) * 1.3 + id * 7.0) - 0.5);
  float h = rad * rad * wob - dot(e, e);
  return h > 0.0 ? sqrt(h) / n * 1.45 : 0.0;
}
float sliders(vec2 q, float n, float seed, float p){
  float x = q.x * n;
  float id = floor(x);
  float h = 0.0;
  for (int j = -1; j <= 1; j++) {
    float c = id + float(j);
    vec2 r = hash22(vec2(c, seed)), r2 = hash22(vec2(c, seed + 5.0));
    float t0 = 0.42 + 0.18 * r.y;
    float t = (p - t0) * 2.6;
    if (t < 0.0 || r.x < 0.28) continue;
    float go = t * (0.42 + 0.4 * r2.y) + 0.05 * sin(t * 9.0 + c) + 0.035 * sin(t * 21.0 + c * 2.0);
    float y = 1.12 - 0.35 * r2.x - go * 1.15;
    float sx = c + 0.5 + (r2.x - 0.5) * 0.5 + 0.12 * sin(y * 9.0 + c) + 0.06 * sin(y * 23.0);
    vec2 e = vec2((x - sx) / n, q.y - y);
    float rad = (0.010 + 0.014 * r2.y) * (1.0 - ss(0.80, 0.97, p));
    e.y *= e.y > 0.0 ? 0.62 : 1.0;
    float a = rad * rad - dot(e, e);
    h = max(h, a > 0.0 ? sqrt(a) : 0.0);
    float tx = c + 0.5 + (r2.x - 0.5) * 0.5 + 0.12 * sin(q.y * 9.0 + c) + 0.06 * sin(q.y * 23.0);
    float above = q.y - y;
    if (above > 0.0 && above < 0.55) {
      float cell = q.y * 64.0;
      vec2 b = hash22(vec2(floor(cell), c + seed));
      float rr = 0.0048 * b.x * b.x * (1.0 - above / 0.55) * (1.0 - ss(0.7, 0.92, p));
      vec2 g = vec2((x - tx) / n + (b.y - 0.5) * 0.006, (fract(cell) - 0.5) / 64.0);
      float z = rr * rr * 1.6 - dot(g, g);
      h = max(h, z > 0.0 ? sqrt(z) : 0.0);
      h = max(h, 0.0016 * ss(rad * 0.62, 0.0, abs(x - tx) / n) * ss(0.28, 0.0, above));
    }
  }
  return h * 1.3;
}
`;

// ── 1. ink-unroll（3D 宣纸卷轴柱面卷曲 + 毛边纸纤维斜切面 + 2 层投影）────────
const INK_UNROLL_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform float uP, uAsp;
${GLSL_SHARED}
float deckleJag(float y){
  return 0.018 * (fbm(vec2(y * 8.0, 3.0)) - 0.5) * 2.0
       + 0.006 * (vnoise(vec2(y * 54.0, 7.0)) - 0.5)
       + 0.0025 * (vnoise(vec2(y * 170.0, 2.0)) - 0.5);
}
float fibresEdge(float e, float y, float px){
  float a = 0.0;
  for (int L = 0; L < 2; L++) {
    float n = L == 0 ? 64.0 : 140.0;
    float c = floor(y * n);
    for (int j = -1; j <= 1; j++) {
      float id = c + float(j);
      vec2 h = hash22(vec2(id, 5.0 + float(L) * 7.0));
      vec2 h2 = hash22(vec2(id + 31.0, 3.0 + float(L) * 3.0));
      float len = (L == 0 ? 0.022 : 0.011) * h.y * h.y;
      float y0 = (id + h.x) / n;
      float k = clamp(-e / max(len, 1e-4), 0.0, 1.0);
      float yy = y0 + (h2.x - 0.5) * len * 1.2 * k;
      float wd = (L == 0 ? 0.0012 : 0.0008) * (1.0 - 0.7 * k);
      a = max(a, smoothstep(px * 0.8, -px * 0.4, abs(y - yy) - wd) * smoothstep(0.0, 0.002, len + e));
    }
  }
  return a;
}
void main(){
  if (uP >= 0.995) { o = vec4(0.0); return; }
  float k = sm5(uP);
  vec2 q = vUv * vec2(uAsp, 1.0);
  float frontX = mix(-0.12, 1.28, k);
  float edge = frontX + deckleJag(vUv.y);
  float d = vUv.x - edge;
  float px = max(fwidth(vUv.x), 0.001);
  float tailFade = 1.0 - smoothstep(0.76, 0.99, uP);

  // 3D cylindrical curl geometry along unrolling front
  float R = mix(0.055, 0.145, sin(clamp(uP * 1.15, 0.0, 1.0) * 1.5707));
  float rollW = 0.09 + 0.18 * k;
  float s = rollW - max(d, 0.0);
  float phi = clamp(s / max(R, 0.02), 0.0, 2.7);
  float curlShade = 0.34 + 0.66 * cos(phi * 0.72);
  float spec = pow(max(0.0, sin(phi * 0.92 + 0.35)), 18.0) * 0.24;

  // Exposed Xuan-paper deckled edge & fibrous bevel
  float fib = d < 0.004 ? fibresEdge(d * uAsp, vUv.y, px) : 0.0;
  float bodyMask = smoothstep(-px * 0.7, px * 0.7, d);
  float cover = max(bodyMask, fib * 0.92) * tailFade;

  float fiber = fbm(q * vec2(8.0, 12.0));
  float fine = vnoise(q * vec2(75.0, 60.0));
  vec3 xuanBody = toLin(vec3(0.91, 0.875, 0.805)) * (0.90 + 0.12 * fiber + 0.05 * fine);
  vec3 deepInk = toLin(vec3(0.072, 0.090, 0.100)) * (0.88 + 0.18 * fiber);
  float inkMix = smoothstep(0.05, 0.34, max(d, 0.0));
  vec3 faceCol = mix(xuanBody, deepInk, inkMix * 0.92) * curlShade;
  faceCol += vec3(0.86, 0.74, 0.50) * spec;

  // Torn white fibrous bevel & subtle antique-gold spindle along crease
  float bevel = exp(-max(d, 0.0) / 0.016) * (1.0 - smoothstep(0.016, 0.045, max(d, 0.0))) * cover;
  faceCol = mix(faceCol, toLin(vec3(0.95, 0.92, 0.86)), bevel * 0.65);
  float goldSpindle = exp(-abs(d - 0.008) * 120.0) * (1.0 - smoothstep(0.75, 0.97, uP));
  faceCol += vec3(0.82, 0.64, 0.36) * goldSpindle * 0.42;

  // Two-tier soft cast shadow behind the unrolling edge onto incoming Hero Select
  float distBehind = max(-d, 0.0);
  float shNear = exp(-distBehind * 28.0) * 0.48;
  float shFar = exp(-distBehind * 7.5) * 0.24;
  float shadowAlpha = (shNear + shFar) * smoothstep(-0.24, 0.0, d) * tailFade * (1.0 - cover * 0.8);

  float aOut = clamp(max(cover, shadowAlpha), 0.0, 1.0);
  vec3 col = mix(vec3(0.025, 0.032, 0.038), toSrgb(faceCol), clamp(cover / max(aOut, 0.001), 0.0, 1.0));
  col = ditherOut(col, uP);
  o = vec4(col * aOut, aOut);
}`;

// ── 2. ink-wash（uMood < 0.5: 印鉴重压 slam；uMood >= 0.5: 雨窗硝墨 wash）───
const INK_WASH_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D tA;
uniform float uP, uAsp, uHasA, uMood;
${GLSL_SHARED}
${GLSL_WATER_GLASS}
float radialFibre(vec2 q, float n, float seed, float tau, float px){
  float a = atan(q.y, q.x);
  float u = (a / 6.28318 + 0.5) * n;
  float acc = 0.0;
  for (int j = -1; j <= 1; j++) {
    float id = mod(floor(u) + float(j), n);
    vec2 h = hash22(vec2(id, seed)), h2 = hash22(vec2(id + 40.0, seed * 3.0));
    float rr = 0.05 + (0.25 + 1.15 * h.x) * (1.0 - exp(-tau * (2.2 + 2.0 * h2.y)));
    float an = ((id + 0.2 + 0.6 * h.y) / n - 0.5) * 6.28318 + (h2.x - 0.5) * 0.25 * tau;
    vec2 c = rr * vec2(cos(an), sin(an));
    vec2 d = q - c;
    float ro = an + (h2.y - 0.5) * 3.0 + tau * (h.y - 0.5) * 14.0;
    d = mat2(cos(ro), sin(ro), -sin(ro), cos(ro)) * d;
    float len = 0.006 + 0.018 * h2.x * h2.x;
    d.y += d.x * d.x * (h.x - 0.5) * 44.0;
    float w = 0.0011 + 0.0007 * h2.y;
    float s = smoothstep(w + px, w - px * 0.4, abs(d.y)) * smoothstep(len, len * 0.6, abs(d.x));
    acc = max(acc, s * (0.4 + 0.6 * h.y));
  }
  return acc;
}
void main(){
  if (uP >= 0.995) { o = vec4(0.0); return; }
  vec2 asp = vec2(uAsp, 1.0);
  if (uMood < 0.5) {
    // Letterpress Imperial Seal SLAM (Hero Select Confirm -> Loading)
    const float IMPACT_P = 0.285;
    float preK = clamp(uP / IMPACT_P, 0.0, 1.0);
    float tau = (uP - IMPACT_P) * 1.45;
    vec2 cPt = vec2(0.5, 0.48);
    if (tau < 0.0) {
      // Pre-contact air-squeeze darkening from rim inward onto Xuan paper veil
      vec2 d = vUv - cPt;
      float rim = smoothstep(0.22, 0.78, length(d * vec2(1.0, 0.85)));
      float press = sm5(preK);
      vec3 darkVeil = toLin(vec3(0.068, 0.082, 0.092));
      vec3 paperTint = toLin(vec3(0.84, 0.80, 0.72));
      float sealCore = exp(-length(d * asp) * 4.5) * press;
      vec3 col = mix(paperTint * (1.0 - 0.55 * rim * press), darkVeil, 0.42 + 0.48 * press);
      col += vec3(0.58, 0.22, 0.14) * sealCore * 0.35;
      float alpha = clamp(0.18 + 0.80 * press * (0.55 + 0.45 * rim), 0.0, 0.96);
      vec3 s = ditherOut(toSrgb(col), uP);
      o = vec4(s * alpha, alpha);
      return;
    }

    // Printed impact: damped ripple, paper-tooth ink press front, dust ring & 61 radial Xuan fibres
    float decay = exp(-tau * 6.5);
    float ph = tau * 34.0;
    vec2 shake = vec2(sin(ph + 0.4) * 0.0055, cos(ph * 1.27) * 0.009) * decay;
    float zoom = 1.0 + 0.030 * exp(-tau * 9.0) * cos(tau * 26.0);
    vec2 uvS = (vUv - 0.5) / zoom + 0.5 + shake;
    vec2 q = (uvS - cPt) * asp;
    float r = length(q);
    vec2 dir = q / max(r, 1e-4);

    float ringR = 0.06 + 1.55 * (1.0 - exp(-tau * 2.3));
    float x = r - ringR;
    float env = exp(-x * x * 38.0) * exp(-tau * 2.6);
    float wob = sin(x * 34.0) * env;
    float g = (cos(x * 34.0) * 34.0 - 2.0 * 38.0 * x * sin(x * 34.0)) * env / 34.0;

    float front = 2.6 * (1.0 - exp(-tau * 2.6)) - 0.36;
    float tooth = fbm(q * 9.0) * 0.5 + vnoise(q * 90.0) * 0.24 + vnoise(q * 240.0) * 0.26;
    float age = (front - r) * 2.1 + 0.55;
    float press = smoothstep(tooth - 0.10, tooth + 0.34, age - 0.12);
    float tailOut = 1.0 - smoothstep(0.68, 0.99, uP);

    vec3 paperPt = toLin(vec3(0.84, 0.80, 0.72)) * (0.94 + 0.08 * tooth);
    vec3 inkBase = toLin(vec3(0.062, 0.078, 0.088));
    vec3 c = mix(paperPt, inkBase, press * 0.72);
    c *= 1.0 + dot(dir, normalize(vec2(-0.5, 0.85))) * g * 0.14 + wob * 0.03;

    // Expanding radial Xuan dust ring & scattered paper fibres
    float dr = 0.14 + 1.35 * (1.0 - exp(-tau * 2.4));
    float dx = (r - dr) / (0.10 + 0.32 * tau);
    float re = exp(-dx * dx * (dx > 0.0 ? 3.2 : 1.1)) * exp(-tau * 2.7);
    if (re > 0.006) {
      float dn = fbm(q * 6.0 - dir * tau * 1.4);
      c = mix(c, toLin(vec3(0.32, 0.30, 0.26)), clamp(re * smoothstep(0.30, 0.72, dn) * 0.75, 0.0, 0.72));
    }

    float fibreFade = exp(-tau * 1.5) * (1.0 - smoothstep(0.75, 1.1, tau));
    if (fibreFade > 0.01) {
      float fib = radialFibre(q, 61.0, 3.0, tau, 0.0022);
      c = mix(c, toLin(vec3(0.62, 0.58, 0.52)), fib * fibreFade * 0.85);
    }

    float alpha = clamp(mix(0.95, 0.38, press) * tailOut + wob * 0.08 * tailOut, 0.0, 1.0);
    vec3 outCol = ditherOut(toSrgb(c), uP);
    o = vec4(outCol * alpha, alpha);
    return;
  }

  // Nocturnal Rain-on-Glass WASH (Defeat -> Result)
  vec2 q = vUv * asp;
  float w = rivulets(q, 1.0, uP) * 0.10;
  w = max(w, sliders(q, 10.0, 3.0, uP));
  w = max(w, beads(q, 16.0, 1.0, 1.0, 0.44, uP));
  w = max(w, beads(q, 36.0, 4.0, 1.0, 0.48, uP));
  float e = 0.003;
  float wR = max(rivulets((vUv + vec2(e, 0.0)) * asp, 1.0, uP) * 0.10, beads((vUv + vec2(e, 0.0)) * asp, 16.0, 1.0, 1.0, 0.44, uP));
  float wU = max(rivulets((vUv + vec2(0.0, e)) * asp, 1.0, uP) * 0.10, beads((vUv + vec2(0.0, e)) * asp, 16.0, 1.0, 1.0, 0.44, uP));
  vec2 gw = clamp(vec2(wR - w, wU - w) / (e * 2.0), -2.5, 2.5);
  float isW = smoothstep(0.0, 0.0012, w);

  float tailFade = 1.0 - smoothstep(0.68, 0.99, uP);
  vec3 c = toLin(vec3(0.068, 0.082, 0.098));
  if (uHasA > 0.5 && uP < 0.72) {
    vec2 uvR = clamp(vUv - gw * 0.055 * isW / asp, 0.0, 1.0);
    vec3 src = toLin(vec3(
      texture(tA, uvR - 0.002 * gw * isW).r,
      texture(tA, uvR).g,
      texture(tA, uvR + 0.002 * gw * isW).b
    ));
    float lum = luma(src);
    vec3 coolInk = mix(src, vec3(lum) * vec3(0.78, 0.84, 0.90), sm5(min(1.0, uP * 1.6)));
    c = mix(coolInk * 0.78, c, smoothstep(0.25, 0.72, uP));
  }
  vec3 n = normalize(vec3(-gw * 0.5, 1.0));
  float rim = smoothstep(0.32, 1.35, length(gw)) * isW;
  float lensSpec = pow(max(dot(n, normalize(vec3(-0.35, 0.75, 0.55))), 0.0), 48.0) * isW;
  c = mix(c, toLin(vec3(0.36, 0.42, 0.46)), isW * 0.28);
  c *= 1.0 - 0.32 * rim * smoothstep(-0.2, 0.9, n.y);
  c += (rim * smoothstep(0.1, 0.9, -n.y) * 0.28 + lensSpec * 0.34) * vec3(0.55, 0.62, 0.68);

  float alpha = clamp((0.66 - 0.22 * isW) * tailFade + isW * 0.26 * tailFade, 0.0, 0.94);
  vec3 outCol = ditherOut(toSrgb(c), uP);
  o = vec4(outCol * alpha, alpha);
}`;

// ── 3. mist-part（2-Pass FBO 流体 wash：半分辨率高度场 + Worley 泡沫与水珠折射）──
const WASH_HEIGHT_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform float uP, uAsp;
${GLSL_SHARED}
${GLSL_WATER_GLASS}
float lipDist(vec2 q){
  float k = clamp(uP / 0.36, 0.0, 1.0);
  k = k * (0.55 + 0.45 * k);
  float s = dot(q, normalize(vec2(0.34, 1.0)));
  float F = mix(-0.24, 1.95 + 0.28 * max(0.0, uAsp - 1.6), k);
  return F - s + 0.09 * (fbm(q * 2.3 + vec2(uP * 2.0, 0.0)) - 0.5) * 2.0 + 0.025 * sin(q.x * 9.0 + uP * 18.0);
}
float drainDist(vec2 q){
  float k = clamp((uP - 0.38) / 0.48, 0.0, 1.0);
  k = k * k * (3.0 - 2.0 * k);
  float L = mix(1.30, -0.52, k);
  float col = 0.28 * (fbm(vec2(q.x * 2.1, 3.0)) - 0.5) * 2.0
            + 0.15 * (vnoise(vec2(q.x * 9.0 + 0.35 * sin(q.y * 5.0), 9.0)) - 0.5) * 2.0 * ss(0.38, 0.58, uP);
  return q.y - L - col;
}
float sheetHeight(vec2 q, float a, float d){
  float c = ss(-0.005, 0.16, a) * ss(0.02, -0.14, d);
  vec2 fl = vec2(uP * 1.5, uP > 0.4 ? (uP - 0.4) * 3.0 : -uP * 2.0);
  vec2 w = vec2(fbm(q * 2.0 + fl), fbm(q * 2.0 + fl + 5.2));
  float wv = fbm(q * vec2(3.2, 2.2) + w * 1.4 + fl * 1.3) + 0.35 * vnoise(q * vec2(17.0, 8.0) + w * 4.0);
  float lipB = ss(0.0, 0.05, a) * ss(0.22, 0.05, a) * 0.52 + ss(0.02, -0.02, d) * ss(-0.10, -0.02, d) * 0.26;
  return clamp((c * (0.35 + 0.80 * wv) + lipB * c) * 0.5, 0.0, 1.0);
}
void main(){
  vec2 q = vUv * vec2(uAsp, 1.0);
  float a = lipDist(q);
  float d = uP > 0.34 ? drainDist(q) : -1.0;
  float s = 0.0, w = 0.0;
  if (a > -0.02 && d < 0.05) s = sheetHeight(q, a, d);
  if (uP > 0.38 && d > -0.05) {
    w = rivulets(q, d, uP) * 0.10;
    w = max(w, sliders(q, 11.0, 3.0, uP));
    w = max(w, beads(q, 17.0, 1.0, d, 0.44, uP));
    w = max(w, beads(q, 38.0, 4.0, d, 0.48, uP));
  }
  o = vec4(s, clamp(w * 12.0, 0.0, 1.0), clamp(a * 0.4 + 0.5, 0.0, 1.0), clamp(d * 0.4 + 0.5, 0.0, 1.0));
}`;

const MIST_PART_WASH_COMP_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D tH;
uniform float uP, uAsp;
${GLSL_SHARED}
vec2 worley(vec2 x){
  vec2 n = floor(x), f = fract(x);
  float d1 = 9.0, d2 = 9.0;
  for (int j = -1; j <= 1; j++)
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(i, j);
      vec2 o2 = 0.15 + 0.7 * hash22(n + g);
      float d = dot(g + o2 - f, g + o2 - f);
      if (d < d1) { d2 = d1; d1 = d; }
      else if (d < d2) d2 = d;
    }
  return sqrt(vec2(d1, d2));
}
void main(){
  if (uP >= 0.995) { o = vec4(0.0); return; }
  vec2 q = vUv * vec2(uAsp, 1.0);
  vec4 h4 = texture(tH, vUv);
  float s = h4.x * 0.16;
  float w = h4.y / 12.0;
  float a = (h4.z - 0.5) / 0.4;
  float d = (h4.w - 0.5) / 0.4;

  vec2 tx = 1.0 / vec2(textureSize(tH, 0));
  vec2 hl = texture(tH, vUv - vec2(tx.x, 0.0)).xy;
  vec2 hr = texture(tH, vUv + vec2(tx.x, 0.0)).xy;
  vec2 hd = texture(tH, vUv - vec2(0.0, tx.y)).xy;
  vec2 hu = texture(tH, vUv + vec2(0.0, tx.y)).xy;
  vec2 gs = vec2(hr.x - hl.x, hu.x - hd.x) * 0.16 / (2.0 * tx.y);
  vec2 gw = vec2(hr.y - hl.y, hu.y - hd.y) / (24.0 * tx.y);
  vec3 n = normalize(vec3(-(gs + gw), 1.0));
  float isW = smoothstep(0.0, 0.0012, w);

  float thick = clamp(s / 0.08, 0.0, 2.0);
  // Muted Bian-River slate & pale celadon-ink absorption (zero bright cyan)
  vec3 waterBody = mix(vec3(0.068, 0.095, 0.102), vec3(0.24, 0.30, 0.29), smoothstep(0.15, 1.15, thick + n.y * 0.6));
  float fr = pow(1.0 - n.z, 3.2);
  vec3 skyMist = mix(vec3(0.32, 0.36, 0.36), vec3(0.84, 0.80, 0.72), smoothstep(-0.3, 0.9, n.y));
  vec3 col = mix(waterBody, skyMist, clamp(fr * 0.65, 0.0, 0.55));
  float sp = pow(max(dot(n, normalize(vec3(-0.35, 0.75, 0.55))), 0.0), 84.0);
  col += vec3(0.92, 0.88, 0.78) * sp * (isW > 0.5 ? 0.75 : 0.35);

  // Translucent silvery lens optics for evaporating beads & rivulets above the water sheet
  float dropOnly = isW * (1.0 - smoothstep(0.002, 0.015, s));
  float dropRim = smoothstep(0.25, 1.25, length(gw)) * dropOnly;
  vec3 glassBeadCol = mix(vec3(0.56, 0.60, 0.58), vec3(0.88, 0.86, 0.80), clamp(fr + sp, 0.0, 1.0));
  glassBeadCol *= 1.0 - 0.42 * dropRim * smoothstep(-0.2, 0.9, n.y);
  glassBeadCol += dropRim * smoothstep(0.1, 0.9, -n.y) * vec3(0.22, 0.24, 0.24);
  col = mix(col, glassBeadCol, dropOnly);

  // Worley lace foam along the advancing wave lip
  float foam = 0.0;
  if (d < 0.06 && a > -0.02 && uP < 0.84) {
    vec2 fq = q + vec2(-uP * 0.5, uP < 0.4 ? -uP * 1.1 : (uP - 0.4) * 1.4);
    vec2 wq = fq + 0.14 * vec2(fbm(fq * 3.1), fbm(fq * 3.1 + 9.0));
    vec2 w1 = worley(wq * 12.0), w2 = worley(wq * 28.0 + 3.0);
    float ht = smoothstep(0.28, 0.66, fbm(fq * 4.5 + 11.0));
    float lace = smoothstep(0.03 + 0.24 * ht, 0.0, w1.y - w1.x) * 0.75 + smoothstep(0.05 + 0.32 * ht, 0.0, w2.y - w2.x) * 0.65;
    float nearLip = exp(-max(a, 0.0) * 9.0) * 1.25 + exp(-abs(d + 0.05) * 15.0) * smoothstep(0.4, 0.5, uP) * 0.5;
    foam = clamp(nearLip * (0.25 + lace) - 0.16, 0.0, 0.9);
    col = mix(col, vec3(0.86, 0.83, 0.76), foam * 0.85);
  }

  float dryVeil = 1.0 - smoothstep(-0.015, 0.08, a);
  float sheetAlpha = smoothstep(0.001, 0.012, s);
  float wetAlpha = uP < 0.4 ? max(smoothstep(-0.015, 0.02, a), dryVeil * (1.0 - uP * 1.6)) : clamp(max(sheetAlpha, foam) + dropOnly * 0.46, 0.0, 1.0);
  float aOut = clamp(wetAlpha * (1.0 - smoothstep(0.76, 0.99, uP)), 0.0, 1.0);
  vec3 outCol = ditherOut(col, uP);
  o = vec4(outCol * aOut, aOut);
}`;

// ── 4. dawn-veil（40-tap 黄金角猫眼散景 daybreak + 古绢晨岚）─────────────────
const DAWN_VEIL_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D tA;
uniform float uP, uAsp, uHasA;
${GLSL_SHARED}
void main(){
  if (uP >= 0.995) { o = vec4(0.0); return; }
  float k = sm5(uP);
  vec2 q = (vUv - 0.5) * vec2(uAsp, 1.0);
  float blurEnv = smoothstep(0.02, 0.50, uP) * (1.0 - smoothstep(0.55, 0.99, uP));
  float rad = 0.072 * smoothstep(0.02, 0.54, uP);

  vec3 baseSilk = mix(vec3(0.10, 0.088, 0.080), vec3(0.76, 0.68, 0.54), clamp(fbm(q * 2.6 + uP * 0.2) * 0.5 + exp(-length(q) * 1.8) * 0.5, 0.0, 1.0));
  vec3 c = toLin(baseSilk) * (0.65 + 0.35 * blurEnv);

  if (uHasA > 0.5) {
    float j = hash12(gl_FragCoord.xy) * 6.28318;
    float sy = float(textureSize(tA, 0).y);
    float lod = max(0.0, log2(max(1e-4, rad) * sy / 4.6));
    vec2 fc = vUv - 0.5;
    float cat = clamp(length(fc * vec2(1.0, 0.8)) * 1.15, 0.0, 0.72);
    vec2 cd = normalize(fc + 1e-5);
    vec3 acc = vec3(0.0);
    float wSum = 0.0;
    for (int i = 0; i < 40; i++) {
      float f = (float(i) + 0.5) / 40.0;
      float ang = float(i) * 2.399963 + j;
      vec2 d = vec2(cos(ang), sin(ang)) * sqrt(f);
      d -= cd * dot(d, cd) * cat * 0.45;
      vec3 s = toLin(clamp(textureLod(tA, clamp(vUv + d * rad * vec2(1.0 / uAsp, 1.0), 0.0, 1.0), lod).rgb, 0.0, 1.0));
      float lum = luma(s);
      float wt = 1.0 + 12.0 * blurEnv * lum * lum * lum;
      s *= 1.0 + 1.2 * blurEnv * lum * lum;
      acc += s * wt;
      wSum += wt;
    }
    vec3 bokehSrc = acc / max(wSum, 1.0);
    float srcW = 1.0 - smoothstep(0.32, 0.86, uP);
    c = mix(c, bokehSrc, srcW * 0.88);
  }

  // Soft Golden-Angle cat's-eye optical bokeh orbs rising smoothly across the dawn veil
  for (int i = 0; i < 16; i++) {
    float fi = float(i);
    float ang = fi * 2.399963 + uP * 0.25;
    float distR = sqrt((fi + 0.5) / 16.0) * 0.72 * mix(0.35, 1.05, k);
    vec2 ctr = vec2(cos(ang), sin(ang) * 0.58) * distR;
    vec2 dv = q - ctr;
    vec2 cd = normalize(ctr + 1e-5);
    dv -= cd * dot(dv, cd) * min(0.42, length(ctr) * 0.34);
    float bRad = mix(0.024, 0.056, hash12(vec2(fi, 4.7))) * (0.85 + 0.25 * blurEnv);
    float rn = length(dv) / max(0.001, bRad);
    float soft = 0.26;
    float disc = 1.0 - smoothstep(1.0 - soft, 1.0, rn);
    float rim = 0.84 + 0.24 * smoothstep(0.62, 0.94, rn) * (1.0 - soft);
    vec3 bCol = mod(fi, 4.0) < 1.0 ? vec3(0.88, 0.34, 0.20) : vec3(0.92, 0.68, 0.32);
    c += bCol * disc * rim * blurEnv * 0.22;
  }

  // Soft highlight compression & reveal
  c = c / (1.0 + max(max(c.r, max(c.g, c.b)) - 0.84, 0.0));
  float alpha = clamp(smoothstep(0.0, 0.14, uP) * (1.0 - smoothstep(0.46, 0.98, uP)) * 0.92 + (uHasA > 0.5 ? (1.0 - smoothstep(0.35, 0.78, uP)) * 0.55 : 0.0), 0.0, 0.96);
  vec3 outCol = ditherOut(toSrgb(min(c, vec3(1.0))), uP);
  o = vec4(outCol * alpha, alpha);
}`;

interface ProgramRecord {
  prog: WebGLProgram;
  vao: WebGLVertexArrayObject;
  uniforms: Record<string, WebGLUniformLocation | null>;
}

const DURATIONS: Record<TransitionKind, number> = {
  'ink-unroll': 760,
  'ink-wash': 860,
  'mist-part': 980,
  'dawn-veil': 1080,
};

let overlayCanvas: HTMLCanvasElement | null = null;
let gl: WebGL2RenderingContext | null = null;
let texA: WebGLTexture | null = null;
let heightTex: WebGLTexture | null = null;
let heightFbo: WebGLFramebuffer | null = null;
let heightW = 0;
let heightH = 0;
let programs: Partial<Record<TransitionKind | 'wash-height', ProgramRecord>> = {};
let activeRaf = 0;
let activeStop: (() => void) | null = null;

function normalizeKind(kind: TransitionKindOrAlias): TransitionKind {
  if (kind === 'flaps' || kind === 'slam') return 'ink-unroll';
  if (kind === 'portal' || kind === 'tear') return 'mist-part';
  if (kind === 'daybreak') return 'dawn-veil';
  if (kind === 'wash') return 'ink-wash';
  return kind;
}

export function warmTransitionImages(): void {
  // Pure procedural WebGL2 transitions require zero preloaded bitmap images.
}

function compileShader(g: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const s = g.createShader(type)!;
  g.shaderSource(s, src);
  g.compileShader(s);
  if (!g.getShaderParameter(s, g.COMPILE_STATUS)) {
    const log = g.getShaderInfoLog(s);
    g.deleteShader(s);
    throw new Error(`[tangsongTransitions] shader error: ${log}`);
  }
  return s;
}

function linkProgram(g: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const vs = compileShader(g, g.VERTEX_SHADER, vsSrc);
  const fs = compileShader(g, g.FRAGMENT_SHADER, fsSrc);
  const prog = g.createProgram()!;
  g.attachShader(prog, vs);
  g.attachShader(prog, fs);
  g.linkProgram(prog);
  g.deleteShader(vs);
  g.deleteShader(fs);
  if (!g.getProgramParameter(prog, g.LINK_STATUS)) {
    throw new Error(`[tangsongTransitions] link error: ${g.getProgramInfoLog(prog)}`);
  }
  return prog;
}

function getLocations(g: WebGL2RenderingContext, prog: WebGLProgram, names: string[]) {
  const out: Record<string, WebGLUniformLocation | null> = {};
  for (const n of names) out[n] = g.getUniformLocation(prog, n);
  return out;
}

function createTex(g: WebGL2RenderingContext, mipmapped: boolean): WebGLTexture {
  const tex = g.createTexture()!;
  g.bindTexture(g.TEXTURE_2D, tex);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, mipmapped ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
  g.texImage2D(
    g.TEXTURE_2D,
    0,
    g.RGBA,
    2,
    2,
    0,
    g.RGBA,
    g.UNSIGNED_BYTE,
    new Uint8Array([16, 20, 22, 255, 16, 20, 22, 255, 16, 20, 22, 255, 16, 20, 22, 255]),
  );
  if (mipmapped) g.generateMipmap(g.TEXTURE_2D);
  return tex;
}

function ensureHeightFbo(g: WebGL2RenderingContext, mainW: number, mainH: number): boolean {
  const targetW = Math.max(128, Math.round(mainW * 0.5));
  const targetH = Math.max(96, Math.round(mainH * 0.5));
  if (heightFbo && heightTex && heightW === targetW && heightH === targetH) return true;

  if (!heightTex) heightTex = createTex(g, false);
  if (!heightFbo) heightFbo = g.createFramebuffer();
  if (!heightFbo || !heightTex) return false;

  heightW = targetW;
  heightH = targetH;
  g.bindTexture(g.TEXTURE_2D, heightTex);
  g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, targetW, targetH, 0, g.RGBA, g.UNSIGNED_BYTE, null);
  g.bindFramebuffer(g.FRAMEBUFFER, heightFbo);
  g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, heightTex, 0);
  const ok = g.checkFramebufferStatus(g.FRAMEBUFFER) === g.FRAMEBUFFER_COMPLETE;
  g.bindFramebuffer(g.FRAMEBUFFER, null);
  return ok;
}

function ensureGl(): boolean {
  if (typeof document === 'undefined') return false;
  if (gl && overlayCanvas && overlayCanvas.isConnected) return true;
  if (!overlayCanvas) {
    overlayCanvas = document.createElement('canvas');
    overlayCanvas.className = 'ts-transition-canvas';
    overlayCanvas.setAttribute('aria-hidden', 'true');
  }
  if (!overlayCanvas.isConnected) {
    document.body.appendChild(overlayCanvas);
  }
  if (!gl) {
    gl = overlayCanvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) return false;
    texA = createTex(gl, true);

    const makeRec = (fs: string, uniforms: string[]): ProgramRecord => {
      const prog = linkProgram(gl!, VERT_FULL, fs);
      const vao = gl!.createVertexArray()!;
      return { prog, vao, uniforms: getLocations(gl!, prog, uniforms) };
    };

    programs['ink-unroll'] = makeRec(INK_UNROLL_FRAG, ['uP', 'uAsp']);
    programs['ink-wash'] = makeRec(INK_WASH_FRAG, ['tA', 'uP', 'uAsp', 'uHasA', 'uMood']);
    programs['wash-height'] = makeRec(WASH_HEIGHT_FRAG, ['uP', 'uAsp']);
    programs['mist-part'] = makeRec(MIST_PART_WASH_COMP_FRAG, ['tH', 'uP', 'uAsp']);
    programs['dawn-veil'] = makeRec(DAWN_VEIL_FRAG, ['tA', 'uP', 'uAsp', 'uHasA']);
  }
  return true;
}

let probeCanvas: HTMLCanvasElement | null = null;
let probeCtx: CanvasRenderingContext2D | null = null;

function hasReadableCanvasPixels(source: HTMLCanvasElement): boolean {
  try {
    if (!probeCanvas) {
      probeCanvas = document.createElement('canvas');
      probeCanvas.width = 8;
      probeCanvas.height = 8;
      probeCtx = probeCanvas.getContext('2d', { willReadFrequently: true });
    }
    if (!probeCtx) return false;
    probeCtx.clearRect(0, 0, 8, 8);
    probeCtx.drawImage(source, 0, 0, 8, 8);
    const data = probeCtx.getImageData(0, 0, 8, 8).data;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > 6 || data[i + 1] > 6 || data[i + 2] > 6) return true;
    }
    return false;
  } catch {
    return false;
  }
}

function uploadSourceCanvas(g: WebGL2RenderingContext, tex: WebGLTexture, source?: HTMLCanvasElement | null): boolean {
  if (!source || source.width <= 0 || source.height <= 0) return false;
  if (!hasReadableCanvasPixels(source)) return false;
  try {
    g.bindTexture(g.TEXTURE_2D, tex);
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, source);
    g.generateMipmap(g.TEXTURE_2D);
    return true;
  } catch {
    return false;
  }
}

function renderTransitionFrame(kind: TransitionKind, p: number, hasA: boolean, mood = 0): void {
  if (!gl || !overlayCanvas) return;
  const w = overlayCanvas.width;
  const h = overlayCanvas.height;
  const asp = w / Math.max(1, h);

  if (kind === 'mist-part' && ensureHeightFbo(gl, w, h) && heightFbo && heightTex) {
    // Pass 1: half-res offscreen FBO writes fluid sheet height + droplets + lip/drain distances
    const hp = programs['wash-height']!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, heightFbo);
    gl.viewport(0, 0, heightW, heightH);
    gl.disable(gl.BLEND);
    gl.useProgram(hp.prog);
    gl.bindVertexArray(hp.vao);
    if (hp.uniforms.uP) gl.uniform1f(hp.uniforms.uP, p);
    if (hp.uniforms.uAsp) gl.uniform1f(hp.uniforms.uAsp, asp);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, w, h);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const pr = programs[kind]!;
  gl.useProgram(pr.prog);
  gl.bindVertexArray(pr.vao);
  if (kind === 'mist-part' && pr.uniforms.tH && heightTex) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, heightTex);
    gl.uniform1i(pr.uniforms.tH, 0);
  } else if (pr.uniforms.tA && texA) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texA);
    gl.uniform1i(pr.uniforms.tA, 0);
  }
  if (pr.uniforms.uP) gl.uniform1f(pr.uniforms.uP, p);
  if (pr.uniforms.uAsp) gl.uniform1f(pr.uniforms.uAsp, asp);
  if (pr.uniforms.uHasA) gl.uniform1f(pr.uniforms.uHasA, hasA ? 1 : 0);
  if (pr.uniforms.uMood) gl.uniform1f(pr.uniforms.uMood, mood);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindVertexArray(null);
}

export interface PlayTransitionOptions {
  from: SnapshotContext;
  to?: SnapshotContext;
  durationMs?: number;
  mood?: number;
  holdProgress?: number;
  force?: boolean;
}

export function stopActiveTransition(): void {
  if (activeRaf) cancelAnimationFrame(activeRaf);
  activeRaf = 0;
  activeStop?.();
  activeStop = null;
  stopTransitionAudio();
  if (overlayCanvas) overlayCanvas.style.display = 'none';
}

export function playTangSongTransition(rawKind: TransitionKindOrAlias, opts: PlayTransitionOptions): Promise<void> {
  const kind = normalizeKind(rawKind);
  if (typeof window === 'undefined' || (!opts.force && !cinematicFlowEnabled())) {
    return Promise.resolve();
  }
  if (!ensureGl() || !gl || !overlayCanvas || !texA) {
    return Promise.resolve();
  }
  stopActiveTransition();

  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const w = Math.max(320, Math.min(1600, Math.round(window.innerWidth * dpr)));
  const h = Math.max(240, Math.min(1600, Math.round(window.innerHeight * dpr)));
  overlayCanvas.width = w;
  overlayCanvas.height = h;
  overlayCanvas.style.display = 'block';

  const hasA = uploadSourceCanvas(gl, texA, opts.from.sourceCanvas);

  if (typeof opts.holdProgress === 'number') {
    renderTransitionFrame(kind, opts.holdProgress, hasA, opts.mood ?? 0);
    return Promise.resolve();
  }

  const dur = opts.durationMs ?? DURATIONS[kind];
  playTransitionAudio(kind, dur / 1000, opts.mood ?? 0);

  const t0 = performance.now();
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      activeRaf = 0;
      activeStop = null;
      if (overlayCanvas) overlayCanvas.style.display = 'none';
      resolve();
    };
    activeStop = finish;
    const step = (now: number) => {
      if (done) return;
      const p = Math.min(1, (now - t0) / dur);
      renderTransitionFrame(kind, p, hasA, opts.mood ?? 0);
      if (p >= 1) {
        finish();
        return;
      }
      activeRaf = requestAnimationFrame(step);
    };
    renderTransitionFrame(kind, 0.004, hasA, opts.mood ?? 0);
    activeRaf = requestAnimationFrame(step);
  });
}

export function installTransitionDebugHandle(): void {
  if (typeof window === 'undefined') return;
  (window as { __tsTransition?: unknown }).__tsTransition = {
    preview(rawKind: TransitionKindOrAlias, p: number, opts?: Partial<PlayTransitionOptions>) {
      const kind = normalizeKind(rawKind);
      return playTangSongTransition(kind, {
        from: opts?.from ?? { scene: 'select', heroId: 'sushi' },
        holdProgress: p,
        mood: opts?.mood ?? 0,
        force: true,
      });
    },
    stop: stopActiveTransition,
  };
}
