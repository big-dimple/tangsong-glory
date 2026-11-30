/**
 * tangsongTransitionAudio.ts — 48 kHz Procedural Audio Matched to Each Physical/Optical Transition
 *
 * Distilled from `audio-foley-and-beds.js`'s `createTransitionAudio()`:
 *   1. ink-unroll : Xuan-paper crease & soft silk unroll (`_crease`, `paper`, `pink` sweep)
 *   2. ink-wash   : `mood < 0.5` -> heavy imperial seal `slam` (`slam`, `boom`, air squeeze, `paper` fibres)
 *                   `mood >= 0.5` -> cool rain-on-glass `wash` (`brown`/`pink` rain sweep + `sub`)
 *   3. mist-part  : Bian-River `wash` parting onto battlefield (`brown` swell, `pink` L->R mist, `hiss`, `thud`, `warm`)
 *   4. dawn-veil  : `daybreak` sunrise bokeh (`low`/`warm`/`strings`/`choir` IFFT chord + soft `boom` & `sub`)
 *
 * Zero bright bells, chimes, or cartoon water plinks; never opens an AudioContext outside a real transition.
 */
import {
  type CinematicEngine,
  type GroupFader,
  type RawAudioData,
  clamp,
  createCinematicEngine,
  getAudioBufferForContext,
  getSharedCinemaBank,
  harmonic,
  warmSharedCinemaBank,
} from './cinematicDspCore';
import type { TransitionKind } from '../visuals/tangsongTransitions';

let sharedCtx: AudioContext | null = null;
let sharedEngine: CinematicEngine | null = null;
let activeGroup: GroupFader | null = null;
let cleanupTimer: ReturnType<typeof setTimeout> | 0 = 0;

function resolveTransitionSfxGain(): number {
  try {
    const s = (
      window as { __moba?: { settings?: { masterVolume?: number; sfxVolume?: number } } }
    ).__moba?.settings;
    if (!s) return 0.65;
    const master = typeof s.masterVolume === 'number' ? s.masterVolume : 0.85;
    const sfx = typeof s.sfxVolume === 'number' ? s.sfxVolume : 0.8;
    return clamp(master * sfx, 0, 1);
  } catch {
    return 0.65;
  }
}

function ensureEngine(): CinematicEngine | null {
  if (typeof window === 'undefined') return null;
  const AC =
    window.AudioContext ??
    (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;

  if (!sharedCtx || sharedCtx.state === 'closed') {
    sharedCtx = new AC({ latencyHint: 'playback' });
    sharedEngine = createCinematicEngine(sharedCtx, getSharedCinemaBank());
  }
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume().catch(() => {});
  }
  if (sharedEngine) {
    sharedEngine.ready();
  }
  return sharedEngine;
}

export function stopTransitionAudio(): void {
  if (cleanupTimer) {
    clearTimeout(cleanupTimer);
    cleanupTimer = 0;
  }
  if (activeGroup && sharedEngine && sharedCtx && sharedCtx.state !== 'closed') {
    const grp = activeGroup;
    activeGroup = null;
    try {
      grp.fade(0, sharedEngine.now, 0.14);
      setTimeout(() => grp.free(), 200);
    } catch {
      grp.free();
    }
  } else {
    activeGroup?.free();
    activeGroup = null;
  }
}

export function playTransitionAudio(kind: TransitionKind, durSec: number, mood = 0): void {
  if (typeof window === 'undefined') return;
  const vol = resolveTransitionSfxGain();
  if (vol <= 0.001) return;

  warmSharedCinemaBank();
  const engine = ensureEngine();
  if (!engine || engine.ctx.state === 'closed') return;

  stopTransitionAudio();

  const ctx = engine.ctx;
  const now = engine.now;
  const d = Math.max(0.35, durSec);
  const at = (u: number) => now + u * d;

  engine.master.gain.setTargetAtTime(vol * 0.86, now, 0.02);

  const grp = engine.group(engine.trBus, {
    gain: kind === 'dawn-veil' ? 0.82 : 0.92,
    mid: kind === 'ink-unroll' ? 0.16 : 0.25,
    wet: kind === 'dawn-veil' ? 0.68 : 0.5,
    room: kind === 'ink-unroll' || (kind === 'ink-wash' && mood < 0.5) ? 0.18 : 0.08,
  });
  activeGroup = grp;

  const needPad = (name: string): RawAudioData | null => {
    const key = `pad.${name}`;
    const rawData = engine.bank.getRaw(key);
    if (!rawData) engine.bank.need(key);
    return rawData;
  };

  const tonalLayer = (
    padName: string,
    baseHz: number,
    targetHz: number,
    gainPts: readonly [number, number][],
    opts: { lp?: readonly [number, number][]; pan?: number; bus?: 'dry' | 'mid' | 'wet' } = {},
  ) => {
    const raw = needPad(padName);
    if (!raw) return;
    const buf = getAudioBufferForContext(ctx, raw, false);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.playbackRate.value = targetHz / Math.max(1, baseHz);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.6;
    const g = ctx.createGain();
    g.gain.value = 0;

    src.connect(lp);
    lp.connect(g);
    let outNode: AudioNode = g;
    let panner: StereoPannerNode | null = null;
    if (opts.pan && typeof ctx.createStereoPanner === 'function') {
      panner = ctx.createStereoPanner();
      panner.pan.value = clamp(opts.pan, -1, 1);
      g.connect(panner);
      outNode = panner;
    }
    outNode.connect(grp[opts.bus ?? 'wet']);

    engine.curve(g.gain, now, d, gainPts);
    if (opts.lp) engine.curve(lp.frequency, now, d, opts.lp, true);
    else lp.frequency.value = 1800;

    const endAt = now + d * gainPts[gainPts.length - 1][0] + 0.2;
    src.start(now, Math.random() * Math.max(0.1, buf.duration - 0.1));
    src.stop(endAt);
    src.onended = () => {
      try {
        src.disconnect();
        lp.disconnect();
        g.disconnect();
        panner?.disconnect();
      } catch {
        /* Ignore. */
      }
    };
  };

  const hit = (name: string, u: number, opts: { g?: number; rate?: number; pan?: number; lp?: number; bus?: 'dry' | 'mid' | 'wet' } = {}) => {
    engine.raw(name, at(u), { to: grp[opts.bus ?? 'mid'], ...opts });
  };

  let extraTailSec = d + 1.8;

  if (kind === 'ink-unroll') {
    hit('_crease', 0.08, { g: 0.42, rate: 0.94, pan: -0.2, bus: 'dry', lp: 1200 });
    hit('paper', 0.06, { g: 0.28, rate: 0.96, pan: -0.26, bus: 'dry', lp: 1100 });
    hit('whoosh', 0.24, { g: 0.32, rate: 0.9, bus: 'wet', lp: 1050 });
    tonalLayer('warm', harmonic(4), harmonic(4), [[0, 0], [0.3, 0.16], [0.95, 0]], {
      lp: [[0, 260], [0.45, 920], [0.95, 340]],
    });
  } else if (kind === 'ink-wash' && mood < 0.5) {
    // Letterpress Imperial Seal Slam (Select Confirm)
    tonalLayer('low', harmonic(2), harmonic(2), [[0, 0], [0.22, 0.2], [0.65, 0.1], [1.0, 0]], {
      lp: [[0, 200], [0.29, 640], [0.95, 220]],
      bus: 'mid',
    });
    hit('slam', 0.285, { g: 0.85, bus: 'mid', lp: 1400 });
    hit('boom', 0.285, { g: 0.56, bus: 'mid', lp: 850 });
    hit('whoosh', 0.36, { g: 0.28, rate: 0.86, bus: 'wet', lp: 1000 });
    extraTailSec = d + 2.2;
  } else if (kind === 'ink-wash') {
    // Nocturnal Sub Wash (Defeat — pure low orchestral chord sweep, zero static)
    tonalLayer('low', harmonic(2), harmonic(2), [[0, 0], [0.3, 0.24], [0.7, 0.14], [1.15, 0]], {
      lp: [[0, 180], [0.35, 520], [1.15, 160]],
      bus: 'mid',
    });
    tonalLayer('warm', harmonic(4), harmonic(3), [[0, 0], [0.35, 0.12], [1.0, 0]], {
      lp: [[0, 220], [0.45, 620], [1.0, 200]],
    });
    hit('sub', 0.18, { g: 0.42, rate: 0.92, bus: 'dry' });
    extraTailSec = d + 2.0;
  } else if (kind === 'mist-part') {
    // River Harmonics & Silk Opening (Loading -> Live 3D Battlefield; zero high-pitched drips or hiss!)
    tonalLayer('low', harmonic(2), harmonic(2), [[0, 0], [0.36, 0.24], [0.78, 0.12], [1.15, 0]], {
      lp: [[0, 180], [0.48, 720], [1.15, 200]],
      bus: 'mid',
    });
    tonalLayer('warm', harmonic(4), harmonic(4), [[0, 0], [0.48, 0.18], [1.15, 0]], {
      lp: [[0, 280], [0.55, 1200], [1.15, 320]],
    });
    tonalLayer('strings', harmonic(6), harmonic(6), [[0, 0], [0.5, 0.12], [1.15, 0]], {
      lp: [[0, 320], [0.55, 1450], [1.15, 360]],
    });
    hit('thud', 0.44, { g: 0.36, rate: 0.88, lp: 520 });
    extraTailSec = d + 2.0;
  } else {
    // dawn-veil -> 6-Voice Daybreak Golden Bokeh Swell (Victory -> Result)
    const voices: readonly [string, number, number, number][] = [
      ['low', 2, 0.34, 0],
      ['warm', 4, 0.26, -0.2],
      ['warm', 6, 0.2, 0.25],
      ['strings', 8, 0.15, -0.38],
      ['strings', 10, 0.12, 0.4],
      ['choir', 12, 0.085, -0.18],
    ];
    voices.forEach(([padName, hMult, gVal, pan], idx) => {
      tonalLayer(
        padName,
        harmonic(padName === 'low' ? 2 : padName === 'warm' ? 4 : 6),
        harmonic(hMult),
        [
          [0, 0],
          [0.16 + 0.03 * idx, gVal * 0.3],
          [0.54 + 0.015 * idx, gVal],
          [1.0, gVal * 0.55],
          [1.6, 0],
        ],
        {
          pan,
          lp: [
            [0, 260],
            [0.55, 4200],
            [1.1, 2100],
            [1.6, 540],
          ],
        },
      );
    });
    hit('boom', 0.4, { g: 0.38, lp: 1000 });
    hit('sub', 0.22, { g: 0.42 });
    extraTailSec = d * 1.65 + 2.4;
  }

  cleanupTimer = setTimeout(() => {
    cleanupTimer = 0;
    if (activeGroup === grp) activeGroup = null;
    grp.free();
  }, Math.round(extraTailSec * 1000));
}
