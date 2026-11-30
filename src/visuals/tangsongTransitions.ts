/**
 * tangsongTransitions.ts — 《唐宋荣耀》水墨武侠 WebGL2 GLSL ES 3.00 物理/光学转场引擎
 *
 * 摒弃旧版花哨多色散景、机械翻牌与粗糙 Canvas2D 假截帧，全套收束至「墨 · 宣 · 淡金」三色水墨体系（空闲零消耗）：
 *   1. ink-unroll (墨卷展锋) — 大厅 → 点将台：宣纸烟墨横卷舒展，笔锋毛细纤维边缘伴微淡古金轴线，顺滑揭开实机水墨点将台
 *   2. ink-wash   (淡墨入阵) — 点将锁定 → 加载 / 战败 → 结算：松烟淡墨在宣纸水中自然晕染消散，克制清雅零花哨泡沫
 *   3. mist-part  (云开入画) — 加载 → 实机 3D 战场：宋画云岚由中央向四隅自然散开，中心 100% 透明直通实时 3D 汴京演武场
 *   4. dawn-veil  (霁光落印) — 胜利 → 结算：温润古绢晨岚与微淡古金薄雾轻拂，克制内敛无刺眼闪白
 */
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

// ── 1. ink-unroll（墨卷展锋：水墨宣纸横卷从左向右舒展，露出实机点将台）──
const INK_UNROLL_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform float uP, uAsp;
${GLSL_SHARED}
void main(){
  if (uP >= 0.995) { o = vec4(0.0); return; }
  float k = sm5(uP);
  vec2 q = vUv * vec2(uAsp, 1.0);

  // Subtle Xuan paper fiber + calligraphic brush bleed along the moving scroll front
  float fiber = fbm(q * vec2(4.2, 6.5) + vec2(0.3, -k * 0.4));
  float fine = vnoise(q * vec2(26.0, 14.0));
  float edgeWarp = (fiber - 0.5) * 0.18 + (fine - 0.5) * 0.035;

  // Scroll front sweeps gracefully across [0 -> 1]
  float front = mix(-0.14, 1.24, k);
  float dist = (vUv.x + edgeWarp) - front;

  // Still-covered region on the right of the unrolling edge fades out smoothly near end
  float cover = smoothstep(-0.04, 0.08, dist);
  float tailFade = 1.0 - smoothstep(0.76, 0.99, uP);
  float alpha = cover * tailFade;

  // Deep pine-soot ink silk backing transitioning to warm Xuan paper mist near the unrolling fold
  float paperBand = (1.0 - smoothstep(0.0, 0.24, max(dist, 0.0))) * cover;
  vec3 deepInk = vec3(0.075, 0.095, 0.106) * (0.88 + 0.22 * fiber);
  vec3 xuanMist = vec3(0.86, 0.83, 0.76) * (0.93 + 0.09 * fine);
  vec3 col = mix(deepInk, xuanMist, paperBand * 0.72);

  // Whisper-thin antique gold spindle line right along the unrolling crease
  float goldLine = exp(-abs(dist - 0.015) * 95.0) * (1.0 - smoothstep(0.82, 0.98, uP));
  col += vec3(0.76, 0.65, 0.44) * goldLine * 0.55;
  // Soft shadow cast onto incoming live Hero Select just behind the unrolling edge
  float dropSh = exp(-max(-dist, 0.0) * 16.0) * smoothstep(-0.22, -0.005, dist) * tailFade * 0.34;

  float aOut = clamp(max(alpha, max(dropSh, goldLine * 0.55)), 0.0, 1.0);
  vec3 outCol = mix(vec3(0.06, 0.075, 0.085), col, clamp(alpha / max(aOut, 0.001), 0.0, 1.0));
  outCol = ditherOut(outCol, uP);
  o = vec4(outCol * aOut, aOut);
}`;

// ── 2. ink-wash（淡墨入阵：松烟淡墨自然晕染并散去，零高饱和青绿与刺眼泡沫）──
const INK_WASH_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D tA;
uniform float uP, uAsp, uHasA, uMood;
${GLSL_SHARED}
void main(){
  if (uP >= 0.995) { o = vec4(0.0); return; }
  vec2 q = (vUv - 0.5) * vec2(uAsp, 1.0);

  // Two-stage capillary bloom -> gentle dissolution (all smoothstep edges strictly ascending!)
  float rise = sm5(clamp(uP / 0.36, 0.0, 1.0));
  float clearP = sm5(clamp((uP - 0.36) / 0.64, 0.0, 1.0));

  float n1 = fbm(q * 2.6 + vec2(uP * 0.35, -uP * 0.25));
  float n2 = fbm(q * 6.2 - vec2(uP * 0.5, uP * 0.2));
  float inkField = n1 * 0.68 + n2 * 0.32;

  // Radial ink-cloud envelope that blooms from center then dissolves outward cleanly
  float r = length(q * vec2(0.76, 1.0));
  float bloomR = mix(-0.14, 1.38, rise);
  float coverIn = 1.0 - smoothstep(bloomR - 0.34, bloomR + 0.08, r - (inkField - 0.5) * 0.48);
  float clearR = mix(-0.26, 1.42, clearP);
  float cleared = 1.0 - smoothstep(clearR - 0.32, clearR + 0.10, r + (inkField - 0.5) * 0.46);
  float veil = clamp(coverIn * (1.0 - cleared * 0.98), 0.0, 1.0) * (1.0 - smoothstep(0.84, 0.99, uP));

  // Monochrome pine-soot & silver-mist palette (uMood=0: warm Xuan-ink; uMood=1: cool rain-ink)
  vec3 inkDark = mix(vec3(0.068, 0.084, 0.094), vec3(0.055, 0.068, 0.085), uMood);
  vec3 inkMist = mix(vec3(0.82, 0.78, 0.72), vec3(0.58, 0.62, 0.65), uMood);
  float edgeRim = smoothstep(0.06, 0.48, veil) * (1.0 - smoothstep(0.48, 0.92, veil));
  vec3 col = mix(inkDark, inkMist, clamp(inkField * 0.42 + edgeRim * 0.52, 0.0, 1.0));

  // Optional live captured battlefield frame smoothly desaturating into ink during first half
  if (uHasA > 0.5 && uP < 0.58) {
    vec3 src = texture(tA, vUv).rgb;
    float lum = dot(src, vec3(0.2126, 0.7152, 0.0722));
    vec3 mono = mix(src, vec3(lum) * mix(vec3(0.95, 0.93, 0.88), vec3(0.82, 0.86, 0.90), uMood), sm5(uP / 0.45));
    float srcW = (1.0 - sm5(clamp((uP - 0.10) / 0.42, 0.0, 1.0))) * 0.78;
    col = mix(col, mono * 0.75, srcW);
    veil = max(veil, srcW);
  }

  float aOut = clamp(veil, 0.0, 1.0);
  col = ditherOut(col, uP);
  o = vec4(col * aOut, aOut);
}`;

// ── 3. mist-part（云开入画：宋画烟岚从画面正中柔和散开，直通实时 3D 汴京演武场）──
const MIST_PART_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform float uP, uAsp;
${GLSL_SHARED}
void main(){
  if (uP >= 0.995) { o = vec4(0.0); return; }
  float k = sm5(uP);
  vec2 q = (vUv - 0.5) * vec2(uAsp, 1.0);

  // Drifting Song-landscape cloud mist parting radially from center
  vec2 drift = normalize(q + vec2(1e-4)) * k * 0.28;
  float cloud1 = fbm(q * 2.4 - drift * 2.2 + vec2(0.0, uP * 0.25));
  float cloud2 = fbm(q * 5.2 - drift * 3.8 + 4.1);
  float cloud = cloud1 * 0.65 + cloud2 * 0.35;

  float r = length(q * vec2(0.76, 1.0));
  float openR = mix(-0.18, 1.38, pow(k, 1.15));
  float mistEdge = r + (cloud - 0.5) * 0.52 - openR;
  float mistMask = smoothstep(-0.18, 0.28, mistEdge) * (1.0 - smoothstep(0.78, 0.99, uP));

  // Soft pale Xuan-mist outer veil with whisper-warm sunlight along the parting cloud rim
  vec3 outerInk = vec3(0.095, 0.118, 0.125);
  vec3 innerMist = vec3(0.84, 0.81, 0.74);
  float rimBand = exp(-abs(mistEdge) * 6.5) * (1.0 - smoothstep(0.72, 0.96, uP));
  vec3 col = mix(outerInk, innerMist, clamp(cloud * 0.62 + rimBand * 0.45, 0.0, 1.0));
  col += vec3(0.24, 0.19, 0.10) * rimBand * 0.55;

  float aOut = clamp(mistMask * (0.72 + 0.28 * cloud), 0.0, 1.0);
  col = ditherOut(col, uP);
  o = vec4(col * aOut, aOut);
}`;

// ── 4. dawn-veil（霁光落印：克制温润的古绢晨雾轻拂，衬托胜利结算落印）──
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

  float mist = fbm(q * 2.5 + vec2(-uP * 0.22, uP * 0.15));
  float env = smoothstep(0.0, 0.26, uP) * (1.0 - smoothstep(0.45, 0.98, uP));

  // Warm antique-silk dawn mist — restrained ivory & muted antique gold (ZERO blinding yellow or cyan!)
  vec3 silkDark = vec3(0.11, 0.095, 0.085);
  vec3 silkLight = vec3(0.84, 0.76, 0.61);
  float glow = exp(-length(q * vec2(0.85, 1.15)) * 1.85);
  vec3 col = mix(silkDark, silkLight, clamp(mist * 0.48 + glow * 0.52, 0.0, 1.0));

  float alpha = clamp(env * (0.58 + 0.34 * mist), 0.0, 0.88);
  if (uHasA > 0.5 && uP < 0.55) {
    vec3 src = texture(tA, vUv).rgb;
    float srcW = (1.0 - sm5(clamp(uP / 0.52, 0.0, 1.0))) * 0.82;
    col = mix(col, mix(src, silkLight * 0.82, k * 0.45), srcW);
    alpha = max(alpha, srcW);
  }

  col = ditherOut(col, uP);
  o = vec4(col * alpha, alpha);
}`;

interface ProgramRecord {
  prog: WebGLProgram;
  vao: WebGLVertexArrayObject;
  uniforms: Record<string, WebGLUniformLocation | null>;
}

const DURATIONS: Record<TransitionKind, number> = {
  'ink-unroll': 560,
  'ink-wash': 640,
  'mist-part': 740,
  'dawn-veil': 780,
};

let overlayCanvas: HTMLCanvasElement | null = null;
let gl: WebGL2RenderingContext | null = null;
let texA: WebGLTexture | null = null;
let programs: Partial<Record<TransitionKind, ProgramRecord>> = {};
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
  // Pure procedural ink-wash shaders require zero preloaded snapshot images.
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

function createTex(g: WebGL2RenderingContext): WebGLTexture {
  const tex = g.createTexture()!;
  g.bindTexture(g.TEXTURE_2D, tex);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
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
  return tex;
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
    texA = createTex(gl);

    const makeRec = (fs: string, uniforms: string[]): ProgramRecord => {
      const prog = linkProgram(gl!, VERT_FULL, fs);
      const vao = gl!.createVertexArray()!;
      return { prog, vao, uniforms: getLocations(gl!, prog, uniforms) };
    };

    programs['ink-unroll'] = makeRec(INK_UNROLL_FRAG, ['uP', 'uAsp']);
    programs['ink-wash'] = makeRec(INK_WASH_FRAG, ['tA', 'uP', 'uAsp', 'uHasA', 'uMood']);
    programs['mist-part'] = makeRec(MIST_PART_FRAG, ['uP', 'uAsp']);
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
  gl.viewport(0, 0, w, h);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const pr = programs[kind]!;
  gl.useProgram(pr.prog);
  gl.bindVertexArray(pr.vao);
  if (pr.uniforms.tA && texA) {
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
