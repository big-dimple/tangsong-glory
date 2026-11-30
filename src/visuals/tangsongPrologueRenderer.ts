/**
 * Pure WebGL2 GLSL ES 3.00 fullscreen single-triangle renderer for the 30-second
 * 《唐宋荣耀》 Tang-Song Ink-Wash Wuxia Story & Era Prologue (zero external 3D deps),
 * featuring Blender AgX filmic tone mapping, Bianjing river bridge & watchtower silhouettes,
 * calligraphic ink-sword qi slash, scroll-spindle breath silence, antique-gold dawn bokeh,
 * triangular-PDF temporal dithering, EMA adaptive resolution, and full Canvas2D fallback.
 */

export interface PrologueRenderState {
  t: number;          // Canonical timeline seconds [0..30]
  realTime: number;   // Continuous wall seconds for subtle drift/dither
  ptrX: number;       // Smoothed pointer X [0..1]
  ptrY: number;       // Smoothed pointer Y [0..1]
  clickU: number;     // Last interactive tap U [0..1]
  clickV: number;     // Last interactive tap V [0..1]
  clickPulse: number; // Decaying ripple energy [0..1]
  holdWeight: number; // Co-breathing hold slow-time weight [0..1]
}

const VERT_SRC = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 oColor;

uniform vec2 uRes;
uniform float uT;
uniform float uRealT;
uniform vec2 uPtr;
uniform vec2 uClick;
uniform float uClickPulse;
uniform float uHold;

const float PI = 3.14159265359;
const float GOLDEN_ANGLE = 2.399963229728653;

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash21(float p) {
  vec3 p3 = fract(vec3(p) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm(vec2 p) {
  float a = 0.52;
  float s = 0.0;
  mat2 m = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    s += a * vnoise(p);
    p = m * p * 2.05 + vec2(1.7, 3.1);
    a *= 0.5;
  }
  return s;
}

float ridgedFbm(vec2 p) {
  float a = 0.54;
  float s = 0.0;
  mat2 m = mat2(0.82, 0.57, -0.57, 0.82);
  for (int i = 0; i < 3; i++) {
    float n = 1.0 - abs(vnoise(p) * 2.0 - 1.0);
    s += a * n * n;
    p = m * p * 2.12 + vec2(4.3, 1.9);
    a *= 0.5;
  }
  return s;
}

vec3 toLin(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}

vec3 toSrgb(vec3 c) {
  c = max(c, 0.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

// Blender AgX filmic tone mapper (from cinematic-webgl-craft)
vec3 agxDefaultContrastApprox(vec3 x) {
  vec3 x2 = x * x;
  vec3 x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
}

vec3 agx(vec3 val) {
  const mat3 agx_mat = mat3(
    0.842479062253094, 0.0423282422610123, 0.0423756549057051,
    0.0784335999999992, 0.878468636469772, 0.0784336,
    0.0792237451477643, 0.0791661274605434, 0.879142973793104
  );
  const mat3 agx_mat_inv = mat3(
    1.19687900512017, -0.0528968517574562, -0.0529716355144438,
    -0.0980208811401368, 1.15190312990417, -0.0980434501171241,
    -0.0990297440797205, -0.0989611768448433, 1.15107367264116
  );
  val = max(val, vec3(0.0));
  val = agx_mat * val;
  val = clamp(log2(max(val, vec3(1e-6))), -12.47393, 4.026069);
  val = (val - (-12.47393)) / (4.026069 - (-12.47393));
  val = agxDefaultContrastApprox(val);
  val = agx_mat_inv * val;
  return clamp(val, 0.0, 1.0);
}

float invstep(float lo, float hi, float x) {
  return 1.0 - smoothstep(lo, hi, x);
}

// --- ACT I (0.0 - 6.2s): Xuan Paper & Capillary Pine-Soot Ink Bloom ---
vec3 evalActPaper(vec2 uv, float asp, float t, vec2 cam, float ripple) {
  vec2 q = (uv - 0.5) * vec2(asp, 1.0) + cam * 0.032;
  float fiber = fbm(q * vec2(22.0, 8.5) + 1.3);
  float fine = vnoise(q * 95.0);
  float ribCoord = uv.y * 130.0;
  float rib = smoothstep(0.0, max(fwidth(ribCoord), 0.15) * 2.0, abs(fract(ribCoord) - 0.5));
  vec3 paper = toLin(vec3(0.935, 0.892, 0.808));
  paper *= 0.93 + 0.08 * fiber + 0.03 * fine;
  paper *= 0.985 + 0.015 * rib;

  float vig = 1.0 - 0.20 * dot(q * 0.82, q * 0.82);
  paper *= clamp(vig, 0.70, 1.0);

  // Subtle ghost Song mountain silhouette along bottom of Xuan scroll
  float ghostRidge = 0.22 + 0.10 * ridgedFbm(vec2(q.x * 1.15 + 1.4, 2.3)) + 0.05 * sin(q.x * 2.2);
  float ghostMask = invstep(ghostRidge - 0.03, ghostRidge + 0.04, uv.y) * smoothstep(0.0, 0.22, uv.y);
  paper = mix(paper, toLin(vec3(0.76, 0.72, 0.64)), ghostMask * 0.34);

  // Off-center calligraphic ink drop in upper-right margin at t = 0.35s
  float drop1P = smoothstep(0.35, 2.30, t);
  float warp = (fbm(q * 4.8 + vec2(t * 0.08, -t * 0.06)) - 0.5) * 0.18
             + (vnoise(q * 16.0 + 3.0) - 0.5) * 0.04;
  vec2 drop1Pos = vec2(0.46 * min(asp, 1.32), 0.15);
  float d1 = length(q - drop1Pos) + warp;
  float r1 = mix(-0.04, 0.25, pow(drop1P, 0.78));
  float ink1 = invstep(-0.045, 0.055, d1 - r1) * smoothstep(0.32, 0.62, t);

  // Sweeping pine-soot wash blooming swiftly across central calligraphy line (synced with inkMode flip at 2.24s)
  float drop2P = smoothstep(2.02, 3.55, t);
  float d2 = length(q * vec2(0.50, 1.0) - vec2(-0.01, -0.01)) + warp * 0.85;
  float r2 = mix(-0.05, 1.58, pow(drop2P, 0.44));
  float ink2 = invstep(-0.050, 0.060, d2 - r2) * smoothstep(2.00, 2.22, t);

  // Dry-brush mist stroke entering gently along lower margin
  float strokeU = clamp((q.x + 0.85) / 1.7, 0.0, 1.0);
  float strokeY = -0.34 + 0.04 * sin(strokeU * 4.2 + 0.7);
  float strokeDist = abs(q.y - strokeY) + (fiber - 0.5) * 0.045;
  float strokeEdge = smoothstep(0.50, 2.35, t);
  float strokeMask = invstep(0.008, 0.042, strokeDist)
                   * invstep(strokeEdge - 0.06, strokeEdge + 0.06, strokeU)
                   * smoothstep(0.50, 0.95, t);

  float inkBody = clamp(max(max(ink1 * 0.86, ink2), strokeMask * 0.56), 0.0, 1.0);
  float wetRim1 = exp(-abs(d1 - r1) * 22.0) * smoothstep(0.40, 1.20, t) * (1.0 - smoothstep(2.8, 4.0, t));
  float wetRim2 = exp(-abs(d2 - r2) * 18.0) * smoothstep(2.06, 2.40, t) * (1.0 - smoothstep(4.6, 5.9, t));
  float wetRim = clamp(max(wetRim1, wetRim2), 0.0, 1.0);

  float washTex = fbm(q * 3.8 + vec2(0.4, -t * 0.05));
  vec3 inkCore = mix(vec3(0.009, 0.014, 0.019), vec3(0.024, 0.054, 0.060), washTex * 0.85);
  vec3 inkHalo = vec3(0.068, 0.105, 0.108);

  vec3 col = mix(paper, inkCore, inkBody * 0.97);
  col = mix(col, inkHalo * 0.55, wetRim * 0.45);

  if (ripple > 0.001) {
    col = mix(col, vec3(0.028, 0.064, 0.070), ripple * 0.48);
  }
  return col;
}

// --- ACT II (6.2 - 13.8s): Bianjing River, Song Mountains & Double-Eave Watchtower Silhouettes ---
float mountainRidge(float x, float seed, float freq, float amp, float baseH, float peakShift) {
  float n1 = ridgedFbm(vec2(x * freq + seed * 3.7, seed * 1.9));
  float n2 = vnoise(vec2(x * freq * 2.4 - seed * 1.1, seed * 4.2));
  float summitA = exp(-pow((x - peakShift) * 1.45, 2.0)) * 0.42;
  float summitB = exp(-pow((x + peakShift * 1.2 + 0.55) * 1.7, 2.0)) * 0.30;
  float valley = 1.0 - 0.32 * exp(-pow((x - 0.32) * 1.9, 2.0));
  return baseH + amp * (0.64 * n1 + 0.24 * n2 + summitA + summitB) * valley;
}

// Authentic Song double-eave watchtower (重檐箭楼) with upturned curved eaves (飞檐翘角)
float songWatchtower(vec2 p, vec2 basePos, float sc) {
  float lx = (p.x - basePos.x) / sc;
  float ly = (p.y - basePos.y) / sc;
  if (abs(lx) > 0.065 || ly < -0.006 || ly > 0.125) return 0.0;
  float ax = abs(lx);
  // Stone bastion plinth
  float baseWall = invstep(0.032, 0.035, ax) * smoothstep(-0.004, 0.002, ly) * invstep(0.024, 0.028, ly);
  // Lower colonnade story
  float story1 = invstep(0.025, 0.028, ax) * smoothstep(0.022, 0.026, ly) * invstep(0.048, 0.052, ly);
  // Lower curved upturned eave (下檐飞檐)
  float eave1U = clamp(ax / 0.054, 0.0, 1.0);
  float eave1Bot = 0.046 + 0.008 * pow(eave1U, 2.2);
  float eave1Top = 0.064 - 0.015 * eave1U + 0.007 * pow(eave1U, 2.6);
  float roof1 = invstep(0.052, 0.056, ax) * smoothstep(eave1Bot - 0.002, eave1Bot + 0.002, ly) * invstep(eave1Top - 0.002, eave1Top + 0.002, ly);
  // Upper watch story
  float story2 = invstep(0.018, 0.021, ax) * smoothstep(0.058, 0.062, ly) * invstep(0.078, 0.082, ly);
  // Upper curved upturned double-eave hip-gable roof (重檐歇山顶)
  float eave2U = clamp(ax / 0.044, 0.0, 1.0);
  float eave2Bot = 0.076 + 0.008 * pow(eave2U, 2.2);
  float eave2Top = 0.102 - 0.024 * eave2U + 0.009 * pow(eave2U, 2.5);
  float roof2 = invstep(0.042, 0.046, ax) * smoothstep(eave2Bot - 0.002, eave2Bot + 0.002, ly) * invstep(eave2Top - 0.002, eave2Top + 0.002, ly);
  // Delicate roof ridge finial (宝顶)
  float finial = invstep(0.003, 0.005, ax) * smoothstep(0.098, 0.101, ly) * invstep(0.111, 0.115, ly);
  return clamp(max(max(max(baseWall, story1), roof1), max(max(story2, roof2), finial)), 0.0, 1.0);
}

// Restrained distant Song watchtower (重檐箭楼) & Bian River rainbow arch bridge silhouette
float bianjingBridgeMask(vec2 p, float waterLine, float scrollOff) {
  float bx = p.x - 0.5 + scrollOff * 0.08;
  float span = abs(bx);
  if (span > 0.42) return 0.0;
  // Curved rainbow bridge deck & slender parapet rail above Bian River
  float spanU = clamp(span / 0.34, 0.0, 1.0);
  float deckTop = waterLine + 0.048 * cos(spanU * PI * 0.5) + 0.007;
  float archUnder = waterLine + 0.033 * cos(clamp(span / 0.23, 0.0, 1.0) * PI * 0.5) - 0.002;
  float inArch = invstep(0.22, 0.235, span) * invstep(archUnder - 0.002, archUnder + 0.003, p.y);
  float deck = invstep(0.34, 0.355, span) * invstep(deckTop - 0.002, deckTop + 0.0025, p.y) * smoothstep(waterLine - 0.002, waterLine + 0.002, p.y);
  float rail = invstep(0.32, 0.335, span) * exp(-abs(p.y - (deckTop + 0.0055)) * 420.0) * 0.65;
  float bridge = clamp(max(deck * (1.0 - inArch), rail), 0.0, 1.0);
  // Twin distant Song double-eave watchtower pavilions flanking left & right banks
  float twL = songWatchtower(p, vec2(0.5 - scrollOff * 0.08 - 0.32, waterLine), 0.88);
  float twR = songWatchtower(p, vec2(0.5 - scrollOff * 0.08 + 0.32, waterLine), 0.96);
  return clamp(max(bridge, max(twL, twR)), 0.0, 1.0);
}

vec3 evalLandscape(vec2 uv, float asp, float t, float scrollOff, vec2 cam, float nightMix, float ripple) {
  vec2 p = uv + cam * vec2(0.020, 0.012);
  float waterLine = 0.29;
  bool inWater = p.y < waterLine;
  vec2 sampleUv = p;
  if (inWater) {
    float depth = clamp((waterLine - p.y) / waterLine, 0.0, 1.0);
    float wave = sin(p.y * 175.0 + t * 2.3 + vnoise(p * vec2(12.0, 32.0)) * 4.5) * 0.0040 * (0.2 + depth);
    sampleUv = vec2(p.x + wave, waterLine + (waterLine - p.y) * 1.06);
  }

  // Sky dome: restrained Xuan-silk dawn -> deep pine-soot wuxia night (never garish)
  float skyY = clamp((sampleUv.y - waterLine) / (1.0 - waterLine), 0.0, 1.0);
  vec3 dawnHorizon = vec3(1.06, 0.74, 0.42);
  vec3 dawnMid     = vec3(0.42, 0.43, 0.38);
  vec3 dawnZenith  = vec3(0.062, 0.125, 0.145);
  vec3 nightHorizon = vec3(0.024, 0.052, 0.068);
  vec3 nightZenith  = vec3(0.004, 0.008, 0.013);
  vec3 dawnSky = mix(dawnHorizon, dawnMid, smoothstep(0.0, 0.42, skyY));
  dawnSky = mix(dawnSky, dawnZenith, smoothstep(0.32, 1.0, skyY));
  vec3 nightSky = mix(nightHorizon, nightZenith, pow(skyY, 0.58));
  vec3 skyCol = mix(dawnSky, nightSky, nightMix);

  // Moon / antique-gold sun disc in upper-right breathing valley
  vec2 sunPos = vec2(0.70 - cam.x * 0.045, 0.75 - cam.y * 0.025);
  vec2 sunVec = (sampleUv - sunPos) * vec2(asp, 1.0);
  float sunD = length(sunVec);
  float sunDisc = invstep(0.040, 0.050, sunD);
  float sunHalo = exp(-sunD * 5.2) * 0.68 + exp(-sunD * 1.7) * 0.22;
  vec3 sunTint = mix(vec3(2.05, 1.48, 0.80), vec3(1.12, 1.26, 1.38), nightMix);
  skyCol += sunTint * (sunHalo * 0.46 + sunDisc * 1.35);

  float hiCloud = fbm(vec2(sampleUv.x * asp * 1.35 + t * 0.020 + scrollOff * 0.16, sampleUv.y * 3.6));
  vec3 cloudTint = mix(vec3(0.88, 0.74, 0.54), vec3(0.068, 0.115, 0.135), nightMix);
  skyCol = mix(skyCol, cloudTint, smoothstep(0.50, 0.84, hiCloud) * smoothstep(0.10, 0.72, skyY) * 0.34);

  // 6 parallax Song ink-wash & muted celadon-slate mountain layers
  vec3 col = skyCol;
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float depth01 = fi / 5.0;
    float par = 0.05 + depth01 * 0.32;
    float mx = (sampleUv.x - 0.5) * asp + scrollOff * par + cam.x * par * 0.24;
    float baseH = mix(0.45, 0.21, depth01);
    float amp = mix(0.32, 0.19, depth01);
    float freq = mix(0.62, 1.18, depth01);
    float peakShift = mix(-0.42, 0.58, mod(fi * 0.618, 1.0));
    float ridge = mountainRidge(mx, fi * 1.7 + 0.9, freq, amp, baseH, peakShift);

    if (i == 5) {
      float sideFrame = smoothstep(0.45, 1.05, abs((sampleUv.x - 0.5) * asp));
      ridge += sideFrame * 0.15;
    }

    float mask = invstep(ridge - 0.005, ridge + 0.007, sampleUv.y);
    if (mask > 0.001) {
      float crest = clamp((ridge - sampleUv.y) / max(0.05, amp * 0.9), 0.0, 1.0);
      float inkGrain = fbm(vec2(mx * 5.0, sampleUv.y * 13.0 + fi));

      vec3 mtnFar  = mix(vec3(0.078, 0.145, 0.160), vec3(0.016, 0.036, 0.048), nightMix);
      vec3 mtnMid  = mix(vec3(0.028, 0.095, 0.102), vec3(0.009, 0.025, 0.034), nightMix);
      vec3 mtnNear = mix(vec3(0.008, 0.014, 0.018), vec3(0.004, 0.006, 0.009), nightMix);
      vec3 mtnCol = mix(mtnFar, mtnMid, smoothstep(0.0, 0.58, depth01));
      mtnCol = mix(mtnCol, mtnNear, smoothstep(0.55, 1.0, depth01));

      float rim = exp(-crest * 8.5) * (0.50 + 0.50 * inkGrain);
      vec3 rimCol = mix(vec3(0.95, 0.68, 0.34), vec3(0.14, 0.28, 0.32), nightMix);
      mtnCol += rimCol * rim * (0.44 + 0.32 * (1.0 - depth01));

      float valleyMist = smoothstep(0.32, 0.94, crest) * (0.30 + 0.70 * fbm(vec2(mx * 2.0 - t * 0.042, sampleUv.y * 4.5 + fi)));
      vec3 mistCol = mix(vec3(0.54, 0.50, 0.42), vec3(0.034, 0.062, 0.080), nightMix);
      mtnCol = mix(mtnCol, mistCol, valleyMist * mix(0.62, 0.18, depth01));

      col = mix(col, mtnCol, mask);
    }

    if (i == 2 || i == 4) {
      float bandY = mix(0.40, 0.33, float(i - 2) * 0.5);
      float cNoise = fbm(vec2(mx * 1.35 - t * (0.036 + 0.02 * depth01), sampleUv.y * 6.0 + fi));
      float band = exp(-pow((sampleUv.y - bandY) / 0.055, 2.0)) * smoothstep(0.40, 0.80, cNoise);
      vec3 ribbonCol = mix(vec3(0.72, 0.66, 0.54), vec3(0.048, 0.088, 0.105), nightMix);
      col = mix(col, ribbonCol, band * 0.36);
    }
  }

  // Distant Bian River rainbow bridge & twin Song watchtower silhouettes
  float bridge = bianjingBridgeMask(sampleUv, waterLine, scrollOff);
  if (bridge > 0.001) {
    vec3 archCol = mix(vec3(0.022, 0.028, 0.032), vec3(0.006, 0.009, 0.013), nightMix);
    col = mix(col, archCol, bridge * 0.78);
  }

  if (inWater) {
    float depth = clamp((waterLine - p.y) / waterLine, 0.0, 1.0);
    vec3 waterTint = mix(vec3(0.014, 0.028, 0.032), vec3(0.005, 0.009, 0.013), nightMix);
    col = mix(col * mix(0.62, 0.28, depth), waterTint, depth * 0.42);

    float wNoise = fbm(vec2(p.x * asp * 8.0 + sin(t * 0.7) * 0.25, p.y * 52.0 - t * 1.1));
    float rippleLine = pow(max(0.0, sin(p.y * 290.0 + wNoise * 9.0 - t * 2.4)), 14.0);
    float microBreak = smoothstep(0.32, 0.78, vnoise(vec2(p.x * asp * 18.0 + t * 0.4, p.y * 38.0)));
    float sunXBand = exp(-pow((p.x - sunPos.x) * 4.4, 2.0));
    float waterFade = smoothstep(0.0, 0.12, depth) * (1.0 - depth * 0.55);
    vec3 glintCol = mix(vec3(1.38, 0.98, 0.52), vec3(0.62, 0.84, 0.96), nightMix);
    col += glintCol * rippleLine * microBreak * (0.08 + 1.08 * sunXBand) * waterFade;

    float shoreMist = exp(-abs(p.y - waterLine) * 48.0);
    col = mix(col, mix(vec3(0.52, 0.48, 0.40), vec3(0.035, 0.062, 0.078), nightMix), shoreMist * 0.48);
  }

  if (ripple > 0.001) {
    vec3 ripCol = mix(vec3(1.12, 0.92, 0.58), vec3(0.54, 0.84, 0.82), nightMix);
    col += ripCol * ripple * 0.42;
  }
  return col;
}

// --- ACT III (13.8 - 21.8s): Fibrous Paper-Tear Sword Rupture & Soft Song Lantern Beacons ---
vec3 evalWuxiaOverlay(vec2 uv, float asp, float t, vec3 baseCol) {
  float localT = t - 13.8;
  if (localT <= 0.0) return baseCol;

  vec2 q = (uv - 0.5) * vec2(asp, 1.0);
  vec3 col = baseCol;

  // Sweeping calligraphic sword-qi tear with fibrous parchment bevel across dark river mist
  float slashP = clamp(localT / 1.15, 0.0, 1.0);
  float slashFade = smoothstep(0.0, 0.07, localT) * (1.0 - smoothstep(1.65, 3.8, localT));
  if (slashFade > 0.001) {
    float u = (q.x + 0.95) / 1.90;
    float tearJag = 0.012 * (fbm(vec2(u * 14.0, 3.0)) - 0.5) + 0.004 * (vnoise(vec2(u * 68.0, 7.0)) - 0.5);
    float arcY = mix(-0.14, 0.36, u) + 0.11 * sin(u * PI) + tearJag;
    float distY = abs(q.y - arcY);
    float px = max(fwidth(distY), 0.0015);

    float tipMask = invstep(slashP - 0.08, slashP + 0.05, u) * smoothstep(-0.08, 0.06, u);
    float brushNoise = fbm(vec2(u * 13.0 - localT * 2.8, q.y * 26.0));
    float fibreTeeth = smoothstep(0.45, 0.85, vnoise(vec2(u * 140.0, q.y * 45.0))) * exp(-distY * 72.0);
    float taper = sin(clamp(u, 0.0, 1.0) * PI);
    float coreW = (0.0032 + 0.010 * taper) * (0.65 + 0.7 * brushNoise);

    float core = invstep(coreW * 0.22, coreW + px * 2.0, distY) * tipMask * slashFade;
    float bevel = exp(-abs(distY - coreW * 1.45) * 140.0) * (0.4 + 0.6 * fibreTeeth) * tipMask * slashFade;
    float halo = exp(-distY / max(0.018, 0.058 * taper)) * (0.45 + 0.55 * brushNoise) * tipMask * slashFade;
    float inkWake = exp(-distY / 0.11) * smoothstep(0.35, 0.78, brushNoise) * tipMask * slashFade;

    col = mix(col, vec3(0.004, 0.006, 0.009), inkWake * 0.68);
    col += vec3(1.15, 0.42, 0.22) * halo * 0.54;
    col += vec3(1.85, 1.55, 1.15) * bevel * 0.45;
    col += vec3(2.85, 2.35, 1.55) * core * 1.08;
  }

  // Rising restrained cinnabar & antique-gold embers (18 analytic sparks)
  float emberEnv = smoothstep(0.15, 0.9, localT) * (1.0 - smoothstep(6.6, 7.9, localT));
  if (emberEnv > 0.001) {
    for (int i = 0; i < 18; i++) {
      float fi = float(i);
      vec2 h = hash21(fi * 7.3 + 1.9);
      float life = fract(h.x + localT * (0.13 + 0.11 * h.y));
      vec2 ep = vec2(
        (h.y - 0.5) * asp * 1.25 + sin(localT * 1.4 + fi) * 0.06,
        mix(-0.48, 0.52, life)
      );
      float d = length(q - ep);
      float r = mix(0.0028, 0.0068, hash11(fi * 3.1));
      float glow = exp(-d / r) * sin(life * PI) * emberEnv;
      vec3 eCol = mod(fi, 3.0) < 1.0 ? vec3(1.85, 0.54, 0.28) : vec3(1.78, 1.32, 0.66);
      col += eCol * glow * 0.46;
    }
  }

  // Six atmospheric Song lantern-bokeh beacons igniting sequentially (14.6 .. 20.6s) — soft glowing discs, zero harsh outlines
  float sixOut = 1.0 - smoothstep(6.7, 7.8, localT);
  float bScale = mix(0.62, 1.0, smoothstep(0.42, 1.25, asp));
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float ignite = smoothstep(0.75 + fi * 1.02, 1.48 + fi * 1.02, localT) * sixOut;
    if (ignite <= 0.001) continue;
    float gx = mix(-0.54, 0.54, fi / 5.0) * min(asp, 1.55) * 0.72;
    float gy = 0.11 + 0.052 * sin(fi * 1.25 + 0.5);
    vec2 center = vec2(gx, gy);
    vec2 dv = q - center;
    vec2 cd = normalize(center + 1e-5);
    dv -= cd * dot(dv, cd) * min(0.32, length(center) * 0.26);
    float rn = length(dv) / max(0.01, 0.044 * bScale);
    float softDisc = (1.0 - smoothstep(0.32, 1.0, rn)) * (0.86 + 0.18 * smoothstep(0.55, 0.92, rn));
    float mistHalo = exp(-rn * rn * 0.85) * 0.34;
    vec3 hTint = mod(fi, 2.0) < 0.5 ? vec3(1.42, 1.02, 0.48) : vec3(0.48, 0.86, 0.78);
    col += hTint * (softDisc * 0.42 + mistHalo) * ignite * (0.86 + 0.14 * sin(uRealT * 2.1 + fi));
  }

  return col;
}

// --- ACT IV (21.8 - 24.4s): Line Vibrating Golden Silk String Collapse & Breath Stillness ---
float lineStringY(float x, float q) {
  float a = smoothstep(0.08, 0.36, q) * (1.0 - smoothstep(0.64, 0.94, q));
  float phaseT = q * 16.0;
  float w = sin(PI * x);
  return 0.5 + a * w * (
    0.048 * sin(PI * x) * cos(phaseT)
    + 0.026 * sin(2.0 * PI * x + 0.3) * cos(phaseT * 1.9 + 0.6)
    + 0.012 * sin(5.0 * PI * x) * cos(phaseT * 3.1)
  );
}

vec3 evalLineCollapse(vec2 uv, float asp, float localT, float tVal, vec2 cam) {
  float q = clamp(localT / 2.6, 0.0, 1.0);
  float distX = abs(uv.x - 0.5) * 2.0;
  float kCol = clamp((q - 0.02 - 0.14 * distX - 0.012 * sin(uv.x * 40.0)) / 0.38, 0.0, 1.0);
  kCol = kCol * kCol * (3.0 - 2.0 * kCol);
  float colH = mix(1.0, 0.0032, kCol);

  float y1 = lineStringY(uv.x, q);
  float yc = mix(0.5, y1, smoothstep(0.95, 0.35, colH));
  float yCol = (uv.y - yc) / colH + 0.5;

  vec3 lacquer = toLin(vec3(0.042, 0.052, 0.062));
  vec3 col = lacquer;

  if (q < 0.62 && yCol >= 0.0 && yCol <= 1.0) {
    float scrollOff = (21.8 - 6.2) * 0.068;
    vec2 su = vec2(uv.x, clamp(yCol, 0.001, 0.999));
    vec3 sceneCol = evalWuxiaOverlay(su, asp, 21.79, evalLandscape(su, asp, 21.79, scrollOff, cam, 1.0, 0.0));
    float cov = smoothstep(0.0, 0.012, min(yCol, 1.0 - yCol));
    float gainBoost = 1.0 + 1.15 * pow(1.0 - colH, 5.0);
    col = mix(lacquer, sceneCol * gainBoost * (1.0 - smoothstep(0.32, 0.62, q)), cov);
  }

  // Vibrating glowing golden-jade silk string with triple-exponential optical halo
  float holdStr = smoothstep(0.10, 0.34, q) * (1.0 - smoothstep(0.84, 1.0, q));
  float slope = (lineStringY(uv.x + 0.002, q) - lineStringY(uv.x - 0.002, q)) / 0.004 / asp;
  float dy = abs(uv.y - y1) / sqrt(1.0 + slope * slope);
  float strW = mix(0.0042, 0.0014, smoothstep(0.12, 0.45, q));
  float core = invstep(strW * 0.4, strW * 1.4, dy);
  float halo = exp(-dy * 78.0) * 0.55 + exp(-dy * 15.0) * 0.18 + exp(-dy * 4.2) * 0.055;
  float sweep = 0.85 + 0.15 * sin(uv.x * 24.0 - q * 54.0);
  vec3 threadCol = mix(vec3(1.18, 0.86, 0.44), vec3(2.35, 1.88, 1.22), core);
  col += threadCol * (core * 1.35 + halo * sweep) * holdStr * smoothstep(0.02, 0.25, colH < 0.7 ? 1.0 : q);

  // Subtle horizontal phosphor shimmer left behind by the collapsing mist
  float ghostFade = (1.0 - smoothstep(0.18, 0.65, q)) * smoothstep(0.95, 0.55, colH);
  col += vec3(0.18, 0.26, 0.28) * exp(-abs(uv.y - 0.5) * 7.5) * ghostFade * 0.22;

  // Warm pre-dawn ignition bead right before 24.4s
  float beadP = smoothstep(1.98, 2.60, localT);
  float bead = exp(-length((uv - 0.5) * vec2(asp, 1.0)) * 9.5) * beadP;
  col += vec3(2.75, 1.92, 0.98) * bead * 1.05;
  return col;
}

// --- ACT V (24.4 - 30.0s): Cat's-Eye Daybreak Optical Bokeh & Slam Seal Impact Ripple ---
vec3 evalDawnBokeh(vec2 uv, float asp, float localT, vec2 cam) {
  float openP = smoothstep(0.0, 1.05, localT);
  float sealT = localT - 0.75;

  // Seal impact camera shake & radial damped ripple (slam physics)
  vec2 shake = vec2(0.0);
  if (sealT > 0.0 && sealT < 1.6) {
    float decay = exp(-sealT * 6.5);
    float ph = sealT * 34.0;
    shake = vec2(sin(ph + 0.4) * 0.0045, cos(ph * 1.27) * 0.0085) * decay;
  }

  vec2 uvS = uv + shake;
  vec2 q = (uvS - 0.5) * vec2(asp, 1.0) + cam * 0.025;
  float r = length(q);
  vec2 rDir = q / max(r, 1e-4);

  if (sealT > 0.0 && sealT < 2.2) {
    float waveR = 0.04 + 1.38 * (1.0 - exp(-sealT * 2.3));
    float x = r - waveR;
    float amp = exp(-sealT * 2.6);
    float env = exp(-x * x * 38.0) * amp;
    float g = (cos(x * 34.0) * 34.0 - 2.0 * 38.0 * x * sin(x * 34.0)) * env / 34.0;
    q -= rDir * g * 0.010;
    uvS -= (rDir * g * 0.010) / vec2(asp, 1.0);
  }

  vec3 bgLow = vec3(0.010, 0.011, 0.015);
  vec3 bgMid = vec3(0.16, 0.072, 0.036);
  vec3 bgHi  = vec3(0.008, 0.011, 0.017);
  vec3 col = mix(bgLow, bgMid, smoothstep(0.08, 0.42, uvS.y));
  col = mix(col, bgHi, smoothstep(0.42, 0.96, uvS.y));

  float hBeam = exp(-abs(q.y + 0.05) * 9.0) * exp(-abs(q.x) * 1.15) * openP;
  float coreSun = exp(-length((q - vec2(0.0, -0.05)) * vec2(0.85, 1.25)) * 2.8) * openP;
  col += vec3(1.42, 0.72, 0.26) * hBeam * 0.52;
  col += vec3(1.80, 1.08, 0.42) * coreSun * 0.54;

  // Silhouetted Song peaks grounding the golden dawn
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float d01 = fi / 2.0;
    float mx = (uvS.x - 0.5) * asp + cam.x * (0.04 + d01 * 0.08) + fi * 0.35;
    float ridge = mountainRidge(mx, 9.2 + fi * 2.1, mix(0.75, 1.25, d01), mix(0.22, 0.14, d01), mix(0.32, 0.16, d01), mix(-0.35, 0.42, d01));
    float mask = invstep(ridge - 0.004, ridge + 0.006, uvS.y);
    float crest = clamp((ridge - uvS.y) / 0.14, 0.0, 1.0);
    vec3 peakCol = mix(vec3(0.022, 0.024, 0.030), vec3(0.005, 0.007, 0.010), d01);
    float rimGold = exp(-crest * 11.0) * openP * (1.0 - d01 * 0.45);
    peakCol += vec3(1.52, 0.88, 0.36) * rimGold * 0.38;
    col = mix(col, peakCol, mask);
  }

  // 18 Golden-angle Vogel-disk cat's-eye optical bokeh orbs (aperture squash + soft limb glow + onion diffraction)
  for (int i = 0; i < 18; i++) {
    float fi = float(i);
    float ang = fi * GOLDEN_ANGLE + localT * 0.055;
    float rDist = sqrt((fi + 0.5) / 18.0) * 0.74 * mix(0.25, 1.0, openP);
    vec2 center = vec2(cos(ang), sin(ang) * 0.58 + 0.04) * rDist;
    vec2 dv = q - center;
    vec2 cd = normalize(center + 1e-5);
    float cat = min(0.42, length(center) * 0.34);
    dv -= cd * dot(dv, cd) * cat;
    float rad = mix(0.024, 0.058, hash11(fi * 4.7 + 2.1)) * (0.78 + 0.22 * openP);
    float rn = length(dv) / max(0.001, rad);
    float soft = clamp(0.18 + 0.16 * hash11(fi * 2.9), 0.12, 0.45);
    float d = 1.0 - smoothstep(1.0 - soft, 1.0, rn);
    float rim = 0.82 + 0.28 * smoothstep(0.62, 0.94, rn) * (1.0 - soft);
    float onion = 1.0 + 0.03 * sin(rn * 26.0);
    float alpha = d * rim * onion * openP * (0.65 + 0.35 * sin(localT * 1.4 + fi));
    vec3 bCol = mod(fi, 4.0) < 1.0 ? vec3(1.85, 0.52, 0.28) : vec3(1.92, 1.38, 0.60);
    col += bCol * alpha * 0.19;
  }

  // Subtle seal ripple light glint & scattered paper fibres when «演武» stamps
  if (sealT > 0.0 && sealT < 1.8) {
    float waveR = 0.04 + 1.38 * (1.0 - exp(-sealT * 2.3));
    float amp = exp(-sealT * 3.0);
    float rimGlint = exp(-pow((r - waveR) * 42.0, 2.0)) * amp;
    col += vec3(1.65, 0.68, 0.34) * rimGlint * 0.14;
    float airDark = 1.0 - 0.12 * exp(-sealT * 5.0) * smoothstep(0.2, 1.1, r);
    col *= airDark;
  }

  // Reveal vertically outward from the collapsed golden thread in the first 0.58s
  float revealH = mix(0.003, 0.9, smoothstep(0.0, 0.58, localT));
  float reveal = invstep(revealH - 0.02, revealH + 0.08, abs(uv.y - 0.5));
  vec3 lacquer = toLin(vec3(0.042, 0.052, 0.062));
  col = mix(lacquer, col, reveal);
  return col;
}

void main() {
  float asp = uRes.x / max(uRes.y, 1.0);
  float t = uT;

  vec2 breath = vec2(sin(uRealT * 0.11) * 0.018, sin(uRealT * 0.083 + 1.0) * 0.011);
  vec2 cam = (uPtr - 0.5) * 0.75 + breath;

  float ripple = 0.0;
  if (uClickPulse > 0.002) {
    float rd = length((vUv - uClick) * vec2(asp, 1.0));
    float ringR = (1.0 - uClickPulse) * 0.42;
    ripple = exp(-abs(rd - ringR) * 52.0) * uClickPulse;
  }

  vec3 lin = vec3(0.0);
  float agxMix = 0.0;
  float halation = 0.0;

  if (t < 6.2) {
    vec3 paper = evalActPaper(vUv, asp, t, cam, ripple);
    if (t > 4.65) {
      // Meniscus liquid wash front sweeping across Act I Xuan scroll into Act II Bian River
      float wp = clamp((t - 4.65) / 1.55, 0.0, 1.0);
      vec2 wq = vUv * vec2(asp, 1.0);
      float sDir = dot(wq, normalize(vec2(0.32, 1.0)));
      float lipFront = mix(-0.18, 1.75 + 0.25 * max(0.0, asp - 1.5), wp * (0.55 + 0.45 * wp));
      float lipWarp = 0.11 * (fbm(wq * 2.4 + vec2(wp * 2.0, 0.0)) - 0.5) * 2.0 + 0.022 * sin(wq.x * 9.0 + t * 4.0);
      float lipDist = lipFront - sDir + lipWarp;
      float wetMask = smoothstep(-0.04, 0.14, lipDist);
      float meniscusRim = exp(-pow(max(lipDist, -0.02) * 9.0, 2.0)) * (1.0 - smoothstep(0.75, 1.0, wp));
      vec2 refractCam = cam + vec2(lipDist * 0.045, -meniscusRim * 0.06);
      vec3 mtn = evalLandscape(vUv, asp, t, 0.0, refractCam, 0.0, ripple);
      mtn = mix(mtn, mtn * 0.78 + vec3(0.28, 0.24, 0.18), meniscusRim * 0.55);
      lin = mix(paper, mtn, wetMask);
      agxMix = wetMask;
      halation = wetMask * 0.16;
    } else {
      lin = paper;
    }
  } else if (t < 21.8) {
    float scrollOff = (t - 6.2) * 0.068;
    float nightMix = smoothstep(12.8, 14.6, t);
    lin = evalLandscape(vUv, asp, t, scrollOff, cam, nightMix, ripple);
    if (t >= 13.6) {
      lin = evalWuxiaOverlay(vUv, asp, t, lin);
    }
    agxMix = 1.0;
    halation = mix(0.16, 0.32, nightMix);
  } else if (t < 24.4) {
    lin = evalLineCollapse(vUv, asp, t - 21.8, t, cam);
    agxMix = 1.0;
    halation = 0.30;
  } else {
    lin = evalDawnBokeh(vUv, asp, t - 24.4, cam);
    agxMix = 1.0;
    halation = 0.34;
  }

  if (uHold > 0.005) {
    float edgeGlow = pow(length((vUv - 0.5) * 1.45), 2.0);
    lin += vec3(0.30, 0.22, 0.12) * edgeGlow * uHold * 0.26;
  }

  float peak = max(max(lin.r, lin.g), lin.b);
  lin += vec3(0.38, 0.20, 0.10) * max(peak - 0.9, 0.0) * halation;

  vec3 srgbPaper = toSrgb(clamp(lin, 0.0, 1.0));
  vec3 srgbAgx = agx(lin);
  srgbAgx = clamp((srgbAgx - 0.5) * 1.20 + 0.5, 0.0, 1.0);
  float agxLum = dot(srgbAgx, vec3(0.2126, 0.7152, 0.0722));
  srgbAgx = clamp(mix(vec3(agxLum), srgbAgx, 1.14), 0.0, 1.0);
  srgbAgx = clamp(srgbAgx * vec3(1.02, 1.00, 0.97) + vec3(0.002, 0.004, 0.006) * (1.0 - srgbAgx), 0.0, 1.0);
  vec3 srgb = mix(srgbPaper, srgbAgx, agxMix);

  float endFade = 1.0 - smoothstep(29.25, 30.0, t);
  vec2 vc = vUv - 0.5;
  float vig = 1.0 - 0.28 * dot(vc, vc) * mix(0.20, 1.0, agxMix);
  srgb *= clamp(vig, 0.58, 1.0);

  // Midtone-protected film/Xuan grain + triangular-PDF temporal dithering (zero 8-bit banding)
  float luma = dot(srgb, vec3(0.2126, 0.7152, 0.0722));
  float midWeight = 4.0 * luma * (1.0 - luma);
  float grain = (hash12(gl_FragCoord.xy + fract(uRealT * 17.3) * 256.0) - 0.5) * 0.018 * midWeight;
  srgb += grain;

  float n1 = hash12(gl_FragCoord.xy + fract(uRealT * 13.7) * 191.0);
  float n2 = hash12(gl_FragCoord.xy + fract(uRealT * 29.1) * 313.0 + 17.0);
  float dither = (n1 + n2 - 1.0) / 255.0;
  vec3 finalCol = srgb + dither * step(srgb, vec3(0.9985));

  vec3 endLacquer = vec3(0.055, 0.068, 0.078);
  finalCol = mix(endLacquer, clamp(finalCol, 0.0, 1.0), endFade);
  oColor = vec4(finalCol, 1.0);
}`;

const QUALITY_STEPS = [1.0, 0.8, 0.64, 0.5, 0.42] as const;
const MAX_PIXEL_AREA = 1920 * 1080;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smooth01(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / Math.max(1e-5, e1 - e0));
  return t * t * (3 - 2 * t);
}

export class TangSongPrologueRenderer {
  private readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private uniforms: {
    res: WebGLUniformLocation | null;
    t: WebGLUniformLocation | null;
    realT: WebGLUniformLocation | null;
    ptr: WebGLUniformLocation | null;
    click: WebGLUniformLocation | null;
    clickPulse: WebGLUniformLocation | null;
    hold: WebGLUniformLocation | null;
  } | null = null;
  private qualityIdx = 0;
  private emaFrameMs = 16.6;
  private lastSampleAt = 0;
  private disposed = false;
  readonly mode: 'webgl2' | 'canvas2d';

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    if (this.initWebGL2()) {
      this.mode = 'webgl2';
    } else {
      this.ctx2d = canvas.getContext('2d');
      this.mode = 'canvas2d';
    }
    this.resize();
  }

  private initWebGL2(): boolean {
    try {
      const gl = this.canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
      if (!gl) return false;
      const vs = gl.createShader(gl.VERTEX_SHADER);
      const fs = gl.createShader(gl.FRAGMENT_SHADER);
      if (!vs || !fs) return false;
      gl.shaderSource(vs, VERT_SRC);
      gl.compileShader(vs);
      if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        return false;
      }
      gl.shaderSource(fs, FRAG_SRC);
      gl.compileShader(fs);
      if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        return false;
      }
      const prog = gl.createProgram();
      if (!prog) return false;
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        gl.deleteProgram(prog);
        return false;
      }
      const vao = gl.createVertexArray();
      this.gl = gl;
      this.program = prog;
      this.vao = vao;
      this.uniforms = {
        res: gl.getUniformLocation(prog, 'uRes'),
        t: gl.getUniformLocation(prog, 'uT'),
        realT: gl.getUniformLocation(prog, 'uRealT'),
        ptr: gl.getUniformLocation(prog, 'uPtr'),
        click: gl.getUniformLocation(prog, 'uClick'),
        clickPulse: gl.getUniformLocation(prog, 'uClickPulse'),
        hold: gl.getUniformLocation(prog, 'uHold'),
      };
      return true;
    } catch {
      return false;
    }
  }

  resize(): void {
    if (this.disposed) return;
    const vw = Math.max(1, this.canvas.clientWidth || window.innerWidth || 1280);
    const vh = Math.max(1, this.canvas.clientHeight || window.innerHeight || 720);
    const maxDpr = vw < 820 ? 1.5 : 2.0;
    const baseDpr = Math.min(maxDpr, Math.max(1, window.devicePixelRatio || 1));
    const q = QUALITY_STEPS[this.qualityIdx];
    let pw = Math.max(2, Math.round(vw * baseDpr * q));
    let ph = Math.max(2, Math.round(vh * baseDpr * q));
    const area = pw * ph;
    if (area > MAX_PIXEL_AREA) {
      const shrink = Math.sqrt(MAX_PIXEL_AREA / area);
      pw = Math.max(2, Math.round(pw * shrink));
      ph = Math.max(2, Math.round(ph * shrink));
    }
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    if (this.gl) {
      this.gl.viewport(0, 0, pw, ph);
    }
  }

  render(state: PrologueRenderState, nowMs: number): void {
    if (this.disposed) return;

    if (this.lastSampleAt > 0) {
      const frameMs = Math.min(120, Math.max(4, nowMs - this.lastSampleAt));
      this.emaFrameMs = this.emaFrameMs * 0.84 + frameMs * 0.16;
      if (this.emaFrameMs > 28 && this.qualityIdx < QUALITY_STEPS.length - 1) {
        this.qualityIdx++;
        this.emaFrameMs = 18;
        this.resize();
      } else if (this.emaFrameMs < 13 && this.qualityIdx > 0) {
        this.qualityIdx--;
        this.emaFrameMs = 16;
        this.resize();
      }
    }
    this.lastSampleAt = nowMs;

    if (this.gl && this.program && this.uniforms) {
      const gl = this.gl;
      if (gl.isContextLost()) return;
      gl.useProgram(this.program);
      if (this.vao) gl.bindVertexArray(this.vao);
      gl.uniform2f(this.uniforms.res, this.canvas.width, this.canvas.height);
      gl.uniform1f(this.uniforms.t, state.t);
      gl.uniform1f(this.uniforms.realT, state.realTime);
      gl.uniform2f(this.uniforms.ptr, state.ptrX, state.ptrY);
      gl.uniform2f(this.uniforms.click, state.clickU, 1 - state.clickV);
      gl.uniform1f(this.uniforms.clickPulse, state.clickPulse);
      gl.uniform1f(this.uniforms.hold, state.holdWeight);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return;
    }

    if (this.ctx2d) {
      this.renderCanvas2D(this.ctx2d, state);
    }
  }

  private renderCanvas2D(ctx: CanvasRenderingContext2D, state: PrologueRenderState): void {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const t = state.t;

    ctx.save();
    if (t < 6.2) {
      const paper = ctx.createRadialGradient(w * 0.5, h * 0.48, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      paper.addColorStop(0, '#f3ebd8');
      paper.addColorStop(1, '#ddd0b6');
      ctx.fillStyle = paper;
      ctx.fillRect(0, 0, w, h);

      const drop1R = smooth01(0.35, 2.3, t) * Math.min(w, h) * 0.22;
      if (drop1R > 1) {
        const ink1 = ctx.createRadialGradient(w * 0.74, h * 0.35, 0, w * 0.74, h * 0.35, drop1R);
        ink1.addColorStop(0, 'rgba(18, 32, 36, 0.9)');
        ink1.addColorStop(1, 'rgba(32, 54, 58, 0)');
        ctx.fillStyle = ink1;
        ctx.beginPath();
        ctx.arc(w * 0.74, h * 0.35, drop1R, 0, Math.PI * 2);
        ctx.fill();
      }
      const dropR = Math.pow(smooth01(2.06, 4.15, t), 0.56) * Math.hypot(w, h) * 0.72;
      if (dropR > 1) {
        const ink = ctx.createRadialGradient(w * 0.5, h * 0.48, 0, w * 0.5, h * 0.48, dropR);
        ink.addColorStop(0, 'rgba(14, 24, 28, 0.96)');
        ink.addColorStop(0.72, 'rgba(26, 46, 50, 0.84)');
        ink.addColorStop(1, 'rgba(26, 46, 50, 0)');
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.48, dropR, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (t < 21.8) {
      const night = smooth01(12.8, 14.6, t);
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, night > 0.5 ? '#0b141a' : '#243c40');
      sky.addColorStop(0.68, night > 0.5 ? '#15252b' : '#ceb489');
      sky.addColorStop(1, '#0e161a');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = night > 0.5 ? 'rgba(186, 210, 218, 0.85)' : 'rgba(246, 206, 134, 0.9)';
      ctx.beginPath();
      ctx.arc(w * 0.7, h * 0.25, Math.min(w, h) * 0.042, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = `rgba(${18 + i * 6}, ${30 + i * 6}, ${34 + i * 5}, ${0.46 + i * 0.14})`;
        ctx.beginPath();
        ctx.moveTo(0, h * 0.71);
        for (let x = 0; x <= w; x += Math.max(16, Math.floor(w / 40))) {
          const ridge =
            h * (0.44 + i * 0.07) +
            Math.sin(x * 0.008 + i * 2.1 + t * 0.06) * h * 0.08 +
            Math.cos(x * 0.017 - i) * h * 0.04;
          ctx.lineTo(x, ridge);
        }
        ctx.lineTo(w, h * 0.71);
        ctx.lineTo(0, h * 0.71);
        ctx.closePath();
        ctx.fill();
      }
      // Subtle Bian River water band & arched bridge silhouette in Canvas2D fallback
      const waterY = h * 0.71;
      const river = ctx.createLinearGradient(0, waterY, 0, h);
      river.addColorStop(0, night > 0.5 ? '#101d22' : '#2c3d3f');
      river.addColorStop(1, '#090e11');
      ctx.fillStyle = river;
      ctx.fillRect(0, waterY, w, h - waterY);
      ctx.strokeStyle = night > 0.5 ? 'rgba(130, 168, 178, 0.24)' : 'rgba(232, 194, 128, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w * 0.22, waterY);
      ctx.quadraticCurveTo(w * 0.5, waterY - h * 0.08, w * 0.78, waterY);
      ctx.stroke();
    } else if (t < 24.4) {
      ctx.fillStyle = '#0e1215';
      ctx.fillRect(0, 0, w, h);
      const grad = ctx.createLinearGradient(0, h * 0.5 - 8, 0, h * 0.5 + 8);
      grad.addColorStop(0, 'rgba(218, 178, 108, 0)');
      grad.addColorStop(0.5, 'rgba(244, 216, 152, 0.88)');
      grad.addColorStop(1, 'rgba(218, 178, 108, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(w * 0.08, h * 0.5 - 8, w * 0.84, 16);
    } else {
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.54, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.68);
      grad.addColorStop(0, '#5a2d1a');
      grad.addColorStop(0.5, '#1b1414');
      grad.addColorStop(1, '#0e1215');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      // Warm soft antique-gold bokeh discs for WebGL-disabled browsers
      const localT = t - 24.4;
      for (let i = 0; i < 10; i++) {
        const ang = i * 2.399963 + localT * 0.05;
        const dist = Math.sqrt((i + 0.5) / 10) * Math.min(w, h) * 0.44;
        const bx = w * 0.5 + Math.cos(ang) * dist * 1.3;
        const by = h * 0.5 + Math.sin(ang) * dist * 0.72;
        const br = Math.min(w, h) * (0.022 + (i % 3) * 0.01);
        const bg = ctx.createRadialGradient(bx, by, 0, bx, by, br);
        bg.addColorStop(0, i % 4 === 0 ? 'rgba(212, 86, 56, 0.18)' : 'rgba(232, 184, 102, 0.18)');
        bg.addColorStop(1, 'rgba(232, 184, 102, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.gl) {
      try {
        if (this.program) this.gl.deleteProgram(this.program);
        if (this.vao) this.gl.deleteVertexArray(this.vao);
        this.gl.getExtension('WEBGL_lose_context')?.loseContext();
      } catch {
        /* Safe teardown. */
      }
    }
    this.gl = null;
    this.ctx2d = null;
    this.program = null;
    this.vao = null;
    this.uniforms = null;
  }
}
