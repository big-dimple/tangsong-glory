import type { TowerDewSpot } from '../engine/tangsongDew';

export interface DewObject3D {
  name: string;
  visible: boolean;
  position: { x: number; y: number; z: number; set(x: number, y: number, z: number): void };
  rotation: { x: number; y: number; z: number; set(x: number, y: number, z: number): void };
  scale: { x: number; y: number; z: number; set(x: number, y: number, z: number): void; setScalar(s: number): void };
  add(...children: DewObject3D[]): void;
}

export interface DewThreeApi {
  Ji: new () => DewObject3D;
  Sn: new (geo: unknown, mat: unknown) => DewObject3D;
  Gl: new (w?: number, h?: number, ws?: number, hs?: number) => {
    rotateX(rad: number): void;
    dispose(): void;
  };
  uf: new (
    rt?: number,
    rb?: number,
    h?: number,
    rs?: number,
    hs?: number,
    openEnded?: boolean,
  ) => {
    translate?(x: number, y: number, z: number): void;
    dispose(): void;
  };
  yM: new (opts: Record<string, unknown>) => { opacity: number; dispose(): void };
  Z7: new (canvas: HTMLCanvasElement) => {
    needsUpdate: boolean;
    dispose(): void;
  };
  fi: number;
  hasTeamSight?: (
    sightUnits: { team: number; alive: boolean; pos: { x: number; y: number }; rt: { sight: number } }[],
    x: number,
    y: number,
    bush: number,
    revealDistSq: number,
  ) => boolean;
}

interface DewStateLike {
  over?: boolean;
  tsDews?: TowerDewSpot[];
  units?: {
    team: number;
    alive: boolean;
    pos: { x: number; y: number };
    rt: { sight: number };
  }[];
}

interface DewRig {
  root: DewObject3D;
  sealMat: { opacity: number };
  ringMesh: DewObject3D;
  ringMat: { opacity: number };
  orbGroup: DewObject3D;
  motes: DewObject3D[];
  pop: number;
}

const TAU = Math.PI * 2;
const NORMAL_BLENDING = 1;
const ADDITIVE_BLENDING = 2;

function createLotusSealTexture(Z7: DewThreeApi['Z7']) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  if (g) {
    const cx = 128;
    const cy = 128;

    const bg = g.createRadialGradient(cx, cy, 12, cx, cy, 120);
    bg.addColorStop(0, 'rgba(92, 255, 184, 0.36)');
    bg.addColorStop(0.55, 'rgba(54, 214, 152, 0.16)');
    bg.addColorStop(0.84, 'rgba(92, 255, 184, 0.42)');
    bg.addColorStop(0.92, 'rgba(255, 224, 134, 0.56)');
    bg.addColorStop(1, 'rgba(92, 255, 184, 0)');
    g.fillStyle = bg;
    g.fillRect(0, 0, 256, 256);

    // 六瓣唐宋青瓷碧莲纹
    for (let i = 0; i < 6; i++) {
      g.save();
      g.translate(cx, cy);
      g.rotate((i / 6) * TAU);
      g.fillStyle = 'rgba(136, 255, 206, 0.34)';
      g.strokeStyle = 'rgba(255, 232, 154, 0.62)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, -18);
      g.quadraticCurveTo(28, -56, 0, -96);
      g.quadraticCurveTo(-28, -56, 0, -18);
      g.fill();
      g.stroke();
      g.restore();
    }

    // 外圈金线结界环
    g.strokeStyle = 'rgba(255, 228, 146, 0.78)';
    g.lineWidth = 2.6;
    g.beginPath();
    g.arc(cx, cy, 102, 0, TAU);
    g.stroke();
  }
  const tex = new Z7(c);
  tex.needsUpdate = true;
  return tex;
}

function createDewGlowTexture(Z7: DewThreeApi['Z7']) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  if (g) {
    const rg = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    rg.addColorStop(0, 'rgba(255, 252, 230, 0.96)');
    rg.addColorStop(0.32, 'rgba(104, 255, 190, 0.72)');
    rg.addColorStop(0.7, 'rgba(42, 206, 140, 0.22)');
    rg.addColorStop(1, 'rgba(42, 206, 140, 0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, 128, 128);
  }
  const tex = new Z7(c);
  tex.needsUpdate = true;
  return tex;
}

function hasSightToEnemySpot(
  state: DewStateLike,
  playerTeam: number,
  x: number,
  y: number,
): boolean {
  const units = state.units;
  if (!units) return false;
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (u.team !== playerTeam || !u.alive) continue;
    const sight = u.rt?.sight ?? 11;
    if (sight <= 0) continue;
    const dx = u.pos.x - x;
    const dy = u.pos.y - y;
    if (dx * dx + dy * dy <= sight * sight) return true;
  }
  return false;
}

export function createTowerDewVisuals(api: DewThreeApi) {
  const { Ji, Sn, Gl, uf, yM, Z7, fi } = api;
  const group = new Ji();
  group.name = 'ts-tower-dew-shrines';

  const disposables: { dispose(): void }[] = [];
  const sealTex = createLotusSealTexture(Z7);
  const glowTex = createDewGlowTexture(Z7);
  disposables.push(sealTex, glowTex);

  const sealGeo = new Gl(2.35, 2.35, 1, 1);
  sealGeo.rotateX(-Math.PI / 2);
  const ringGeo = new Gl(1.9, 1.9, 1, 1);
  ringGeo.rotateX(-Math.PI / 2);
  const haloGeo = new Gl(1.5, 1.5, 1, 1);
  const moteGeo = new Gl(0.28, 0.28, 1, 1);

  const gemTopGeo = new uf(0.02, 0.28, 0.36, 8, 1, false);
  gemTopGeo.translate?.(0, 0.18, 0);
  const gemBotGeo = new uf(0.28, 0.03, 0.28, 8, 1, false);
  gemBotGeo.translate?.(0, -0.14, 0);
  const coreGeo = new uf(0.02, 0.16, 0.22, 6, 1, false);
  disposables.push(sealGeo, ringGeo, haloGeo, moteGeo, gemTopGeo, gemBotGeo, coreGeo);

  const gemMat = new yM({
    color: 0x62ffba,
    transparent: true,
    opacity: 0.92,
    blending: NORMAL_BLENDING,
    depthWrite: false,
    side: fi,
  });
  const coreMat = new yM({
    color: 0xfff3c4,
    transparent: true,
    opacity: 0.95,
    blending: ADDITIVE_BLENDING,
    depthWrite: false,
  });
  const haloMat = new yM({
    map: glowTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.72,
    blending: ADDITIVE_BLENDING,
    depthWrite: false,
    side: fi,
  });
  disposables.push(gemMat, coreMat, haloMat);

  const rigs: DewRig[] = [];
  for (let i = 0; i < 6; i++) {
    const root = new Ji();
    root.name = `ts-dew-${i}`;
    root.visible = false;

    const sealMat = new yM({
      map: sealTex,
      transparent: true,
      opacity: 0.85,
      blending: NORMAL_BLENDING,
      depthWrite: false,
    });
    const ringMat = new yM({
      map: glowTex,
      color: 0x7bffc4,
      transparent: true,
      opacity: 0.32,
      blending: ADDITIVE_BLENDING,
      depthWrite: false,
    });
    disposables.push(sealMat, ringMat);

    const sealMesh = new Sn(sealGeo, sealMat);
    sealMesh.position.set(0, 0.055, 0);

    const ringMesh = new Sn(ringGeo, ringMat);
    ringMesh.position.set(0, 0.072, 0);

    const orbGroup = new Ji();
    orbGroup.position.set(0, 0.9, 0);

    const gemTop = new Sn(gemTopGeo, gemMat);
    const gemBot = new Sn(gemBotGeo, gemMat);
    const gemCore = new Sn(coreGeo, coreMat);
    const halo = new Sn(haloGeo, haloMat);
    halo.rotation.set(-0.62, 0, 0);

    const motes: DewObject3D[] = [];
    for (let m = 0; m < 2; m++) {
      const mote = new Sn(moteGeo, haloMat);
      mote.rotation.set(-0.65, 0, 0);
      motes.push(mote);
      orbGroup.add(mote);
    }

    orbGroup.add(halo, gemTop, gemBot, gemCore);
    root.add(sealMesh, ringMesh, orbGroup);
    group.add(root);

    rigs.push({
      root,
      sealMat,
      ringMesh,
      ringMat,
      orbGroup,
      motes,
      pop: 0,
    });
  }

  let time = 0;
  let lowQuality = false;

  return {
    group,
    setQuality(quality: string) {
      lowQuality = quality === 'low';
    },
    update(dt: number, state: DewStateLike, playerTeam: number) {
      time += Math.max(0, Math.min(0.1, dt || 0));
      const dews = state?.tsDews;
      if (!dews || state?.over) {
        for (const rig of rigs) rig.root.visible = false;
        return;
      }

      for (let i = 0; i < rigs.length; i++) {
        const rig = rigs[i];
        const dew = dews[i];
        if (!dew) {
          rig.root.visible = false;
          continue;
        }
        if (!dew.alive && !dew.towerAlive) {
          rig.root.visible = false;
          rig.pop = 0;
          continue;
        }

        const teamIdx = playerTeam === 1 ? 1 : 0;
        const visible = dew.team === teamIdx || hasSightToEnemySpot(state, teamIdx, dew.x, dew.y);
        if (!visible) {
          rig.root.visible = false;
          continue;
        }

        rig.root.visible = true;
        rig.root.position.set(dew.x, 0, dew.y);

        if (dew.alive) {
          rig.pop = Math.min(1, rig.pop + (dt || 0.016) * 4.5);
          const pulse = 0.86 + 0.14 * Math.sin(time * 3.1 + i * 1.3);
          rig.sealMat.opacity = 0.88 * rig.pop;
          rig.ringMat.opacity = 0.42 * pulse * rig.pop;
          rig.ringMesh.scale.setScalar(0.95 + 0.09 * pulse);

          rig.orbGroup.visible = true;
          rig.orbGroup.position.set(0, 0.9 + Math.sin(time * 2.5 + i * 1.1) * 0.13, 0);
          rig.orbGroup.rotation.set(0, time * 1.15 + i * 0.8, 0);
          rig.orbGroup.scale.setScalar(0.001 + 0.999 * rig.pop);

          for (let m = 0; m < rig.motes.length; m++) {
            const mote = rig.motes[m];
            mote.visible = !lowQuality;
            if (!lowQuality) {
              const a = time * 2.2 + m * Math.PI + i * 0.7;
              mote.position.set(Math.cos(a) * 0.46, Math.sin(a * 1.5) * 0.14, Math.sin(a) * 0.46);
            }
          }
        } else {
          rig.pop = 0;
          rig.orbGroup.visible = false;
          const total = Math.max(1, dew.maxCd || 50);
          const prog = Math.max(0, Math.min(1, 1 - dew.respawnIn / total));
          rig.sealMat.opacity = 0.24 + 0.34 * prog;
          rig.ringMat.opacity = 0.08 + 0.18 * prog;
          rig.ringMesh.scale.setScalar(0.35 + 0.65 * prog);
        }
      }
    },
    dispose() {
      for (const d of disposables) {
        try {
          d.dispose();
        } catch {
          // ignore
        }
      }
    },
  };
}

export interface DewPickupVfxHelpers {
  Lt: (hex: number) => unknown;
  Mt: Record<string, unknown>;
  Xt: Record<string, unknown>;
  bn: (
    kit: unknown,
    x: number,
    z: number,
    r: number,
    dur: number,
    c1: unknown,
    gain: number,
    w: number,
    fade: number,
  ) => void;
}

export function playDewPickupVfx(
  kit: {
    decals: { add(type: unknown, x: number, z: number, r: number, dur: number): { color(c: unknown, g?: number, a?: number): { under(c: unknown, a?: number): unknown } } };
    particles: { use(type: unknown): { tint(c1: unknown, c2: unknown): { spawn(...args: unknown[]): void } } };
    light: (x: number, z: number, y: number, c: unknown, int: number, dist: number, dur: number) => void;
    n: (v: number) => number;
    rnd: { next(): number; range(a: number, b: number): number };
  },
  ev: { pos?: { x: number; y: number } },
  _state: unknown,
  helpers: DewPickupVfxHelpers,
): void {
  const px = ev.pos?.x ?? 0;
  const pz = ev.pos?.y ?? 0;
  const jade = helpers.Lt(0x5effb8);
  const gold = helpers.Lt(0xffe99c);
  const deep = helpers.Lt(0x13543d);

  kit.decals.add(helpers.Xt.ring, px, pz, 2.55, 0.55).color(jade, 1.35, 0.9).under(deep, 0.35);
  helpers.bn(kit, px, pz, 2.35, 0.45, jade, 1.25, 0.14, 0.3);
  kit.light(px, pz, 1.4, jade, 4.2, 7.5, 0.42);

  const glints = kit.particles.use(helpers.Mt.glint).tint(jade, gold);
  const glintCount = kit.n(14);
  for (let i = 0; i < glintCount; i++) {
    const a = (i / Math.max(1, glintCount)) * TAU + kit.rnd.range(-0.2, 0.2);
    const spd = kit.rnd.range(1.2, 2.8);
    glints.spawn(
      px + Math.cos(a) * 0.35,
      0.7,
      pz + Math.sin(a) * 0.35,
      Math.cos(a) * spd,
      kit.rnd.range(2.2, 4.4),
      Math.sin(a) * spd,
      kit.rnd.range(0.45, 0.72),
      0.22,
      0.06,
    );
  }

  const pluses = kit.particles.use(helpers.Mt.plus).tint(jade, gold);
  const plusCount = kit.n(7);
  for (let i = 0; i < plusCount; i++) {
    const a = kit.rnd.next() * TAU;
    const r = kit.rnd.range(0.25, 0.95);
    pluses.spawn(
      px + Math.cos(a) * r,
      kit.rnd.range(0.8, 1.5),
      pz + Math.sin(a) * r,
      0,
      kit.rnd.range(1.4, 2.3),
      0,
      0.78,
      0.28,
      0.42,
    );
  }
}
