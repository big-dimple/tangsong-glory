/**
 * tangsongPrologueAudio.ts — Zero-asset 48 kHz procedural film score & physical foley
 * for the 30-second 《唐宋荣耀》 Story & Era Prologue.
 *
 * Uses conjugate-packed stereo PADsynth IFFT orchestral beds, Chamberlin SVF river/wind
 * beds, Karplus-Strong silk string plucks, Xuan-paper foley (`paper`, `_page`, `rip`, `whoosh`),
 * deep sub/boom/slam seals, and 4.6s Silk-Hall + 0.55s Room convolution IRs — zero bright
 * additive-sine chimes or bell pings.
 */
import {
  type CinematicEngine,
  type GroupFader,
  type PadVoiceHandle,
  clamp,
  createCinematicEngine,
  getAudioBufferForContext,
  getSharedCinemaBank,
  harmonic,
  lerp,
  warmSharedCinemaBank,
} from './cinematicDspCore';

const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = clamp((x - e0) / Math.max(1e-5, e1 - e0));
  return t * t * (3 - 2 * t);
};

// Warm lower-register D-Gong pentatonic hues (D3..D4 max 293.66 Hz — ancient guqin register, zero shrill pings)
const INTERACTIVE_PLUCK_HZ = [
  harmonic(4),     // D3  146.83 Hz
  harmonic(4.5),   // E3  165.19 Hz
  harmonic(5),     // F#3 183.54 Hz
  harmonic(6),     // A3  220.25 Hz
  harmonic(6.75),  // B3  247.78 Hz
  harmonic(8),     // D4  293.66 Hz
] as const;

interface ScoreVoices {
  room: PadVoiceHandle;
  riverLow: PadVoiceHandle;
  riverMist: PadVoiceHandle;
  low: PadVoiceHandle;
  warm: PadVoiceHandle;
  strL: PadVoiceHandle;
  strR: PadVoiceHandle;
  choirL: PadVoiceHandle;
  choirR: PadVoiceHandle;
  lineSine: PadVoiceHandle;
  lineAir: PadVoiceHandle;
  dawnBass: PadVoiceHandle;
  dawnWarm4: PadVoiceHandle;
  dawnWarm6: PadVoiceHandle;
  dawnStr8: PadVoiceHandle;
  dawnStr10: PadVoiceHandle;
  dawnChoir9: PadVoiceHandle;
  dawnChoir12: PadVoiceHandle;
  dawnOo16: PadVoiceHandle;
}

export class TangSongPrologueAudio {
  private ctx?: AudioContext;
  private engine?: CinematicEngine;
  private bedGroup?: GroupFader;
  private voices?: ScoreVoices;
  private readonly firedCues = new Set<string>();
  private readonly timers: ReturnType<typeof setTimeout>[] = [];
  private disposed = false;
  private baseGain = 0;
  private lastBreatheAt = -1;

  /** Synchronously unlock WebAudio inside user gesture; heavy PCM builds slice in background. */
  start(gain: number): void {
    this.baseGain = clamp(gain, 0, 1);
    if (this.disposed || this.baseGain <= 0.001 || typeof window === 'undefined') return;
    const AC =
      window.AudioContext ??
      (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;

    try {
      const bank = getSharedCinemaBank();
      warmSharedCinemaBank();
      // Prioritize Act I + reverb IRs immediately (time-sliced over idle frames)
      for (const key of [
        'ir.room',
        'hit.paper.0',
        'pad.room',
        'pad.low',
        'pad.warm',
        'hit.whoosh.0',
        'hit.thud.0',
        'ir.hall',
        'pad.brown',
        'pad.pink',
        'pad.strings',
        'hit.wave.0',
        'ins.pluck.4',
        'ins.pluck.8',
      ]) {
        bank.need(key);
      }

      const ctx = new AC({ latencyHint: 'interactive' });
      this.ctx = ctx;
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {});

      const engine = createCinematicEngine(ctx, bank);
      this.engine = engine;

      const now = ctx.currentTime;
      engine.master.gain.setValueAtTime(0, now);
      engine.master.gain.linearRampToValueAtTime(this.baseGain * 0.92, now + 0.75);

      engine.ready(1); // Attach room IR if already synthesized

      const bedGroup = engine.group(engine.bedBus, { gain: 1, mid: 0.2, wet: 0.54, room: 0.14 });
      this.bedGroup = bedGroup;

      this.voices = {
        room: engine.pad('room', 1, { g: 0.045, atk: 0.7, to: bedGroup.dry, drift: 0.1 }),
        riverLow: engine.pad('brown', 1, { g: 0, atk: 1.5, lp: 280, to: bedGroup.dry, drift: 0.18 }),
        riverMist: engine.pad('pink', 1, { g: 0, atk: 1.8, hp: 160, lp: 620, pan: 0.15, to: bedGroup.mid, drift: 0.25 }),
        low: engine.pad('low', harmonic(2), { g: 0.08, atk: 1.2, lp: 300, to: bedGroup.mid, drift: 0.12 }),
        warm: engine.pad('warm', harmonic(4), { g: 0.04, atk: 1.4, lp: 420, pan: -0.15, to: bedGroup.wet, drift: 0.15 }),
        strL: engine.pad('strings', harmonic(6), { g: 0, atk: 1.8, lp: 700, pan: -0.34, to: bedGroup.wet, drift: 0.18 }),
        strR: engine.pad('strings', harmonic(9), { g: 0, atk: 2.0, lp: 820, pan: 0.34, to: bedGroup.wet, drift: 0.2 }),
        choirL: engine.pad('choir', harmonic(6), { g: 0, atk: 1.8, lp: 900, pan: -0.26, to: bedGroup.wet, drift: 0.2 }),
        choirR: engine.pad('choir', harmonic(9), { g: 0, atk: 2.0, lp: 1050, pan: 0.28, to: bedGroup.wet, drift: 0.22 }),
        lineSine: engine.pad('sine', harmonic(6), { g: 0, atk: 0.35, to: bedGroup.mid, drift: 0.06 }),
        lineAir: engine.pad('air', harmonic(12), { g: 0, atk: 0.5, lp: 1100, to: bedGroup.wet, drift: 0.24 }),
        dawnBass: engine.pad('low', harmonic(2), { g: 0, atk: 1.4, lp: 420, to: bedGroup.mid, drift: 0.12 }),
        dawnWarm4: engine.pad('warm', harmonic(4), { g: 0, atk: 1.5, lp: 800, pan: -0.2, to: bedGroup.wet, drift: 0.16 }),
        dawnWarm6: engine.pad('warm', harmonic(6), { g: 0, atk: 1.6, lp: 1100, pan: 0.25, to: bedGroup.wet, drift: 0.16 }),
        dawnStr8: engine.pad('strings', harmonic(8), { g: 0, atk: 1.8, lp: 1400, pan: -0.4, to: bedGroup.wet, drift: 0.2 }),
        dawnStr10: engine.pad('strings', harmonic(10), { g: 0, atk: 2.0, lp: 1600, pan: 0.45, to: bedGroup.wet, drift: 0.2 }),
        dawnChoir9: engine.pad('choir', harmonic(9), { g: 0, atk: 2.0, lp: 1800, pan: 0.3, to: bedGroup.wet, drift: 0.22 }),
        dawnChoir12: engine.pad('choir', harmonic(12), { g: 0, atk: 2.1, lp: 2000, pan: -0.2, to: bedGroup.wet, drift: 0.22 }),
        dawnOo16: engine.pad('oo', harmonic(16), { g: 0, atk: 2.4, lp: 2200, pan: 0.38, to: bedGroup.wet, drift: 0.24 }),
      };

      const warmSecondary = setTimeout(() => {
        if (this.disposed) return;
        for (const key of [
          'pad.choir',
          'pad.oo',
          'pad.air',
          'pad.sine',
          'pad.rip',
          'hit.boom.0',
          'hit.slam.0',
          'hit.snap.0',
          'hit.riser.0',
          'hit._page.0',
        ]) {
          bank.need(key);
        }
      }, 260);
      this.timers.push(warmSecondary);
    } catch {
      this.disposeImmediate();
    }
  }

  resumeIfNeeded(): void {
    if (this.ctx && !this.disposed && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  setSuspended(hidden: boolean): void {
    if (!this.ctx || this.disposed) return;
    try {
      if (hidden && this.ctx.state === 'running') void this.ctx.suspend().catch(() => {});
      else if (!hidden && this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
    } catch {
      /* Safe suspend/resume. */
    }
  }

  /** Synchronize continuous IFFT orchestral score & physical foley to canonical time `tSec` (0..30s). */
  update(tSec: number, holdWeight: number): void {
    const ctx = this.ctx;
    const engine = this.engine;
    const v = this.voices;
    const g = this.bedGroup;
    if (!ctx || !engine || !v || !g || this.disposed || this.baseGain <= 0.001) return;

    const audioRunning = ctx.state === 'running';
    if (audioRunning) {
      if (!engine.hallReady || !engine.roomReady) engine.ready();

      const now = engine.now;
      if (now - this.lastBreatheAt > 0.11) {
        this.lastBreatheAt = now;
        for (const voice of Object.values(v)) voice.breathe(now);
      }

      const holdScale = lerp(1, 0.62, clamp(holdWeight));

      if (tSec < 6.2) {
        // Act I: Quiet Xuan paper room stillness -> warm D2 harmonic anchor -> rising river breeze
        const inWash = smoothstep(1.9, 4.6, tSec);
        const intoRiver = smoothstep(4.8, 6.2, tSec);
        v.room.set(lerp(0.05, 0.032, intoRiver), 0.9);
        v.low.set(lerp(0.08, 0.23, inWash), 0.8).cut(lerp(280, 480, inWash) * holdScale, 0.8);
        v.warm.set(lerp(0.04, 0.15, inWash), 0.9).cut(lerp(420, 760, inWash) * holdScale, 0.8);
        v.riverLow.set(intoRiver * 0.13, 1.0).cut(310 * holdScale, 0.8);
        v.riverMist.set(intoRiver * 0.035, 1.2).cut(580 * holdScale, 0.8);
        v.strL.set(intoRiver * 0.08, 1.2);
        v.strR.set(intoRiver * 0.05, 1.2);
      } else if (tSec < 13.8) {
        // Act II: Vast Song river scroll — warm low-mid strings + gentle water mist
        const span = smoothstep(6.2, 12.6, tSec);
        const dusk = smoothstep(12.2, 13.8, tSec);
        v.room.set(0.025, 1.2);
        v.riverLow.set(lerp(0.14, 0.18, dusk), 0.9).cut(lerp(340, 260, dusk) * holdScale, 0.9);
        v.riverMist.set(lerp(0.045, 0.065, span), 1.0).cut(lerp(640, 920, span) * holdScale, 0.9);
        v.low.set(0.24, 0.9).cut(lerp(480, 620, span) * holdScale, 0.9);
        v.warm.set(0.18, 0.9).cut(lerp(760, 1080, span) * holdScale, 0.9);
        v.strL.set(lerp(0.10, 0.16, span), 1.0).cut(lerp(760, 1450, span) * holdScale, 0.9);
        v.strR.set(lerp(0.07, 0.12, span), 1.0).cut(lerp(880, 1650, span) * holdScale, 0.9);
        v.choirL.set(0.03 * span, 1.4);
      } else if (tSec < 21.8) {
        // Act III: Nocturnal Wuxia rupture -> six heroes ignite orchestral choir & deep strings
        const arc = smoothstep(13.8, 20.6, tSec);
        v.room.set(0.015, 0.8);
        v.riverLow.set(0.16, 0.8).cut(lerp(240, 380, arc) * holdScale, 0.7);
        v.riverMist.set(lerp(0.055, 0.08, arc), 0.8).cut(lerp(820, 1350, arc) * holdScale, 0.7);
        v.low.set(lerp(0.24, 0.30, arc), 0.8).cut(lerp(560, 740, arc) * holdScale, 0.7);
        v.warm.set(0.22, 0.8).cut(lerp(960, 1450, arc) * holdScale, 0.7);
        v.strL.set(lerp(0.16, 0.24, arc), 0.7).cut(lerp(1300, 2300, arc) * holdScale, 0.7);
        v.strR.set(lerp(0.13, 0.19, arc), 0.7).cut(lerp(1450, 2500, arc) * holdScale, 0.7);
        v.choirL.set(lerp(0.05, 0.12, arc), 0.8).cut(lerp(1000, 2100, arc) * holdScale, 0.7);
        v.choirR.set(lerp(0.04, 0.10, arc), 0.8).cut(lerp(1100, 2200, arc) * holdScale, 0.7);
      } else if (tSec < 24.4) {
        // Act IV: Line collapse & breath silence — sweep filters down into a hushed glowing thread
        const preBead = smoothstep(23.7, 24.4, tSec);
        v.riverLow.set(0.03, 0.35).cut(130, 0.3);
        v.riverMist.set(0.0, 0.3);
        v.low.set(0.06, 0.35).cut(150, 0.3);
        v.warm.set(0.03, 0.35).cut(180, 0.3);
        v.strL.set(0.0, 0.3).cut(240, 0.3);
        v.strR.set(0.0, 0.3).cut(240, 0.3);
        v.choirL.set(0.0, 0.3);
        v.choirR.set(0.0, 0.3);
        v.lineSine.set(lerp(0.065, 0.08, preBead), 0.25);
        v.lineAir.set(0.045, 0.35).cut(lerp(1050, 1450, preBead) * holdScale, 0.3);
      } else {
        // Act V: Cat's-eye Daybreak sunrise chord + subtle fade into Hero Select
        const localT = tSec - 24.4;
        const tailFade = 1 - smoothstep(27.8, 30.0, tSec);
        const swellLP = lerp(340, 3800, smoothstep(0.0, 1.85, localT)) * lerp(1, 0.48, smoothstep(2.4, 5.6, localT)) * holdScale;
        v.lineSine.set(0, 0.28);
        v.lineAir.set(0.025 * tailFade, 0.5);
        v.low.set(0.08 * tailFade, 0.6);
        v.warm.set(0.06 * tailFade, 0.6);
        v.riverLow.set(0.02 * tailFade, 0.6);

        const cCut = Math.max(260, swellLP);
        v.dawnBass.set(0.32 * tailFade, 0.5).cut(Math.min(700, cCut * 0.45), 0.5);
        v.dawnWarm4.set(0.24 * tailFade, 0.55).cut(cCut, 0.55);
        v.dawnWarm6.set(0.19 * tailFade, 0.6).cut(cCut, 0.55);
        v.dawnStr8.set(0.16 * tailFade, 0.65).cut(cCut * 1.15, 0.6);
        v.dawnStr10.set(0.13 * tailFade, 0.7).cut(cCut * 1.2, 0.6);
        v.dawnChoir9.set(0.095 * tailFade, 0.75).cut(cCut, 0.65);
        v.dawnChoir12.set(0.085 * tailFade, 0.8).cut(cCut * 1.1, 0.65);
        v.dawnOo16.set(0.045 * tailFade, 0.9).cut(cCut * 0.95, 0.65);
      }
    }

    // Story-synchronized physical foley & spacious orchestral cues across all 5 acts (ZERO tinkling chimes!)
    const hitMid = { bus: 'mid' as const, to: g.mid };
    const hitWet = { bus: 'wet' as const, to: g.wet };
    const hitDry = { bus: 'dry' as const, to: g.dry };

    this.fireCue('ink-touch', 0.42, tSec, audioRunning, () => {
      engine.raw('paper', engine.now, { ...hitMid, g: 0.48, rate: 0.92, pan: 0.38, lp: 3600 });
    });
    this.fireCue('ink-bloom', 2.08, tSec, audioRunning, () => {
      engine.raw('whoosh', engine.now, { ...hitMid, g: 0.52, rate: 0.88, lp: 1150 });
      engine.raw('thud', engine.now + 0.04, { ...hitMid, g: 0.34, rate: 0.76, lp: 520 });
    });
    this.fireCue('river-wash', 5.35, tSec, audioRunning, () => {
      engine.raw('wave', engine.now, { ...hitWet, g: 0.44, rate: 0.95, lp: 1850 });
    });
    this.fireCue('river-pluck-1', 7.45, tSec, audioRunning, () => {
      engine.note('pluck', harmonic(6), engine.now, { to: g.wet, g: 0.25, pan: -0.22, lp: 1450 });
    });
    this.fireCue('river-pluck-2', 11.15, tSec, audioRunning, () => {
      engine.note('pluck', harmonic(4), engine.now, { to: g.wet, g: 0.27, pan: 0.2, lp: 1350 });
    });
    this.fireCue('sword-tear', 13.76, tSec, audioRunning, () => {
      const now = engine.now;
      const ripRaw = engine.bank.getRaw('pad.rip') ?? engine.bank.syncRaw('pad.rip');
      if (ripRaw) {
        engine.play(getAudioBufferForContext(ctx, ripRaw, false), now, {
          to: g.mid,
          g: 0.26,
          dur: 0.62,
          rel: 0.16,
          lp: 2600,
          rate: 0.82,
        });
      }
      engine.raw('whoosh', now + 0.02, { ...hitMid, g: 0.76, rate: 1.04, lp: 2100 });
      engine.raw('boom', now + 0.12, { ...hitMid, g: 0.54, rate: 0.94, lp: 950 });
      engine.raw('snap', now + 0.24, { ...hitMid, g: 0.52, rate: 0.8, lp: 1800 });
    });

    // Six heroes enter sequentially with grounded deep banner thuds & soft parchment flicks — NEVER bright bells
    const heroBeatTimes = [14.6, 15.65, 16.7, 17.75, 18.8, 19.85];
    for (let i = 0; i < heroBeatTimes.length; i++) {
      const pan = lerp(-0.48, 0.48, i / 5);
      this.fireCue(`hero-${i}`, heroBeatTimes[i], tSec, audioRunning, () => {
        const now = engine.now;
        engine.raw('thud', now, {
          ...hitDry,
          g: 0.24 + i * 0.025,
          rate: 0.78 + i * 0.035,
          pan,
          lp: 580,
        });
        engine.raw('_page', now + 0.015, {
          ...hitMid,
          g: 0.28,
          rate: 0.9 + (i % 3) * 0.06,
          pan,
          lp: 2400,
        });
      });
    }

    this.fireCue('tension-riser', 19.55, tSec, audioRunning, () => {
      engine.raw('riser', engine.now, { ...hitWet, g: 0.3, rate: 0.92, lp: 2100 });
    });

    this.fireCue('line-collapse', 21.82, tSec, audioRunning, () => {
      const now = engine.now;
      engine.raw('sub', now, { ...hitDry, g: 0.44, rate: 0.9 });
      engine.raw('paper', now + 0.05, { ...hitWet, g: 0.22, rate: 0.84, lp: 2000 });
    });

    this.fireCue('dawn-break', 24.42, tSec, audioRunning, () => {
      const now = engine.now;
      engine.raw('sub', now, { ...hitDry, g: 0.42, rate: 1.0 });
      engine.raw('whoosh', now + 0.04, { ...hitWet, g: 0.48, rate: 0.86, lp: 2200 });
    });

    // Act V «演武» Imperial Seal Slam + trailing tactile paper fibres
    this.fireCue('seal-slam', 25.15, tSec, audioRunning, () => {
      const now = engine.now;
      engine.raw('slam', now, { ...hitMid, g: 0.94, v: 0, lp: 2400 });
      engine.raw('boom', now + 0.01, { ...hitMid, g: 0.66, lp: 1100 });
      for (let i = 0; i < 4; i++) {
        engine.raw(i % 2 === 0 ? 'paper' : '_page', now + 0.09 + i * 0.11, {
          ...hitDry,
          g: 0.34 - i * 0.05,
          rate: 0.85 + i * 0.07,
          pan: i % 2 === 0 ? -0.38 : 0.38,
          lp: 2600,
        });
      }
    });
  }

  /** Interactive canvas tap: warm low-mid Karplus-Strong guqin pluck + tactile paper grain (never shrill). */
  playInteractivePluck(uX: number): void {
    this.resumeIfNeeded();
    if (!this.ctx || !this.engine || !this.bedGroup || this.disposed || this.ctx.state !== 'running') return;
    if (this.baseGain <= 0.001) return;
    const idx = Math.min(INTERACTIVE_PLUCK_HZ.length - 1, Math.max(0, Math.floor(clamp(uX) * INTERACTIVE_PLUCK_HZ.length)));
    const pan = clamp(uX * 2 - 1, -0.72, 0.72);
    const now = this.engine.now;
    this.engine.note('pluck', INTERACTIVE_PLUCK_HZ[idx], now, {
      to: this.bedGroup.wet,
      g: 0.28,
      pan,
      lp: 1450,
    });
    this.engine.raw('paper', now, {
      to: this.bedGroup.mid,
      g: 0.16,
      rate: 0.92 + clamp(uX) * 0.12,
      pan,
      lp: 2200,
    });
  }

  private fireCue(id: string, cueTimeSec: number, tSec: number, audioRunning: boolean, fn: () => void): void {
    if (tSec < cueTimeSec || this.firedCues.has(id)) return;
    if (!audioRunning) {
      if (tSec - cueTimeSec > 0.35) this.firedCues.add(id);
      return;
    }
    this.firedCues.add(id);
    if (tSec - cueTimeSec <= 0.55) {
      fn();
    }
  }

  handoff(fadeSec = 0.85): void {
    if (this.disposed) return;
    this.disposed = true;
    const ctx = this.ctx;
    const engine = this.engine;
    if (!ctx || !engine) {
      this.disposeImmediate();
      return;
    }
    try {
      const now = ctx.currentTime;
      const dur = Math.max(0.05, fadeSec);
      const param = engine.master.gain as AudioParam & { cancelAndHoldAtTime?: (t: number) => void };
      if (typeof param.cancelAndHoldAtTime === 'function') param.cancelAndHoldAtTime(now);
      else {
        param.cancelScheduledValues(now);
        param.setValueAtTime(param.value, now);
      }
      param.linearRampToValueAtTime(0, now + dur);
      this.bedGroup?.fade(0, now, dur * 0.85);
      setTimeout(() => this.disposeImmediate(), Math.round(dur * 1000) + 70);
    } catch {
      this.disposeImmediate();
    }
  }

  disposeImmediate(): void {
    this.disposed = true;
    while (this.timers.length) {
      clearTimeout(this.timers.pop());
    }
    if (this.voices) {
      for (const voice of Object.values(this.voices)) voice.kill(this.ctx?.currentTime ?? 0, 0.15);
      this.voices = undefined;
    }
    this.bedGroup?.free();
    this.bedGroup = undefined;
    this.engine?.dispose();
    this.engine = undefined;
    const ctx = this.ctx;
    this.ctx = undefined;
    if (ctx && ctx.state !== 'closed') {
      void ctx.close().catch(() => {});
    }
  }
}
