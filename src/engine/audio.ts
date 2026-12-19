/**
 * Procedural Web Audio Engine with Stereo Canyon/Indoor Reverb, Solo Violin Title Theme & Frontier Ambience
 *
 * - Noticeably louder, punchier caliber-specific gunshots with balanced pixel crunch & chest-thump kick
 * - Eerie solo bowed Violin Title Screen theme (starts on title, fades out cleanly on deployment)
 * - 2 Distant Woods Scream variants & 2 Distant Wolf Howl variants (more frequent on Full Moon nights!)
 * - Quiet Plane Crash ELT alarm beep, fire crackle, explosion boom, bow twang, handsaw push-pull stroke,
 *   mining chip, melee cleave, ladder rung step, quest/skill chime, and lively day/night wilderness ambience
 */

import type { ImpactMaterialKind } from '../sim/materialImpact';
import { HighlineAudioAssets } from './audioAssets';

export const MAX_3D_VOICES = 28;
export const MAX_ZOMBIE_GROANS = 4;
export const MAX_GUNSHOT_VOICES = 6;
export const HRTF_MAX_DIST_M = 28;
export const MAX_AUDIO_DIST_M = 96;

/** Pure distance-squared pre-culling check before allocating any Web Audio nodes. */
export function shouldCullVoiceDistSq(distSq: number, maxDistM = MAX_AUDIO_DIST_M): boolean {
  return !Number.isFinite(distSq) || distSq > maxDistM * maxDistM;
}

/** 2-tier spatialization LOD: close threats/gunfire use HRTF, distant ambient emitters use equalpower. */
export function chooseSpatialPanningModel(distM: number, isHighPriority = false): PanningModelType {
  return isHighPriority || distM < HRTF_MAX_DIST_M ? 'HRTF' : 'equalpower';
}

/** Realistic distance air-absorption lowpass frequency (~16 kHz close -> ~1.1 kHz far). */
export function computeAirAbsorptionHz(distM: number, occlusionLossDb = 0): number {
  const d = Math.max(0, Math.min(MAX_AUDIO_DIST_M, distM));
  const distCutoff = 16000 * Math.pow(1100 / 16000, d / MAX_AUDIO_DIST_M);
  const occFactor = Math.pow(0.5, Math.max(0, Math.min(24, occlusionLossDb)) / 10);
  return Math.max(420, Math.min(18000, distCutoff * occFactor));
}

export class HighlineAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private brownNoiseBuffer: AudioBuffer | null = null;
  private crunchBuffer: AudioBuffer | null = null;
  private gritCurve: Float32Array<ArrayBuffer> | null = null;
  private gritShaper: WaveShaperNode | null = null;
  private masterGain: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private weaponsBus: GainNode | null = null;
  private uiBus: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private outdoorReverb: ConvolverNode | null = null;
  private indoorReverb: ConvolverNode | null = null;
  private caveReverb: ConvolverNode | null = null;
  private outdoorWetGain: GainNode | null = null;
  private indoorWetGain: GainNode | null = null;
  private caveWetGain: GainNode | null = null;
  private reverbSendBuses: GainNode[] = [];
  private activeSfxVoices = 0;
  private activeZombieGroans = 0;
  private activeGunshots = 0;
  private readonly maxActiveSfxVoices = MAX_3D_VOICES;
  readonly assets = new HighlineAudioAssets();
  private lastZombieGroanMs = 0;
  private lastOcclusionLossDb = 0;
  private currentBiomeId = 'sage_plains';

  private windSrc: AudioBufferSourceNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private riverSrc: AudioBufferSourceNode | null = null;
  private riverGain: GainNode | null = null;
  private rainSrc: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private birdTimer = 3.0;
  private wildlifeAmbTimer = 8.0;
  private isIndoors = false;
  private isInCave = false;
  private titleMusicTimer: number | null = null;
  private titleMusicStep = 0;
  private masterVolume = 0.85;
  muted = false;

  private createImpulseResponse(
    ctx: AudioContext,
    durationSec: number,
    decay: number,
    slapDelaySec: number,
  ): AudioBuffer {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * durationSec);
    const buf = ctx.createBuffer(2, len, rate);
    const slapSample = Math.floor(slapDelaySec * rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        let env = Math.pow(1 - t, decay);
        if (slapSample > 0 && Math.abs(i - slapSample) < rate * 0.035) {
          env += 0.35 * (1 - Math.abs(i - slapSample) / (rate * 0.035));
        }
        data[i] = (Math.random() * 2 - 1) * env * 0.65;
      }
    }
    return buf;
  }

  unlock(): void {
    if (this.muted) return;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();

        const len = this.ctx.sampleRate * 2;
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

        // Warm earthy brown/pink-tilted noise for gritty footsteps, wind rumble & chest impacts
        this.brownNoiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const bData = this.brownNoiseBuffer.getChannelData(0);
        let bLast = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          bLast = (bLast + 0.06 * white) / 1.06;
          bData[i] = Math.max(-1, Math.min(1, bLast * 3.1 + white * 0.22));
        }

        // Warm analog tape/tube soft-clip saturation curve for visceral gritty transients
        const curve = new Float32Array(new ArrayBuffer(512 * 4));
        for (let i = 0; i < 512; i++) {
          const x = (i * 2) / 511 - 1;
          curve[i] = Math.tanh(x * 2.8);
        }
        this.gritCurve = curve;
        this.gritShaper = this.ctx.createWaveShaper();
        this.gritShaper.curve = curve;

        this.crunchBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const cData = this.crunchBuffer.getChannelData(0);
        const holdStep = Math.max(2, Math.round(this.ctx.sampleRate / 11500));
        let held = 0;
        for (let i = 0; i < len; i++) {
          if (i % holdStep === 0) {
            const raw = Math.random() * 2 - 1;
            held = Math.round(raw * 18) / 18;
          }
          cData[i] = held;
        }

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
        this.masterGain.connect(this.ctx.destination);

        // Separate Gain Buses (SFX, Ambience, Weapons, UI)
        this.sfxBus = this.ctx.createGain();
        this.sfxBus.gain.value = 1.0;
        this.sfxBus.connect(this.masterGain);

        this.ambienceBus = this.ctx.createGain();
        this.ambienceBus.gain.value = 0.92;
        this.ambienceBus.connect(this.masterGain);

        this.weaponsBus = this.ctx.createGain();
        this.weaponsBus.gain.value = 1.0;
        this.weaponsBus.connect(this.masterGain);

        this.uiBus = this.ctx.createGain();
        this.uiBus.gain.value = 0.72;
        this.uiBus.connect(this.masterGain);

        this.dryBus = this.ctx.createGain();
        this.dryBus.gain.value = 1.0;
        this.dryBus.connect(this.sfxBus);

        this.outdoorReverb = this.ctx.createConvolver();
        this.outdoorReverb.buffer = this.createImpulseResponse(this.ctx, 1.95, 2.3, 0.25);
        this.outdoorWetGain = this.ctx.createGain();
        this.outdoorWetGain.gain.value = 0.3;
        this.outdoorReverb.connect(this.outdoorWetGain).connect(this.masterGain);

        this.indoorReverb = this.ctx.createConvolver();
        this.indoorReverb.buffer = this.createImpulseResponse(this.ctx, 0.62, 3.2, 0.04);
        this.indoorWetGain = this.ctx.createGain();
        this.indoorWetGain.gain.value = 0.0;
        this.indoorReverb.connect(this.indoorWetGain).connect(this.masterGain);

        this.caveReverb = this.ctx.createConvolver();
        this.caveReverb.buffer = this.createImpulseResponse(this.ctx, 2.85, 1.55, 0.19);
        this.caveWetGain = this.ctx.createGain();
        this.caveWetGain.gain.value = 0.0;
        this.caveReverb.connect(this.caveWetGain).connect(this.masterGain);

        // 4 pooled reverb send buses (0.25, 0.50, 0.75, 0.95) eliminate per-SFX GainNode leaks to 3 convolvers!
        this.reverbSendBuses = [0.25, 0.5, 0.75, 0.95].map((amt) => {
          const g = this.ctx!.createGain();
          g.gain.value = amt;
          g.connect(this.outdoorReverb!);
          g.connect(this.indoorReverb!);
          g.connect(this.caveReverb!);
          return g;
        });

        this.windSrc = this.ctx.createBufferSource();
        this.windSrc.buffer = this.noiseBuffer;
        this.windSrc.loop = true;
        this.windFilter = this.ctx.createBiquadFilter();
        this.windFilter.type = 'bandpass';
        this.windFilter.frequency.value = 320;
        this.windFilter.Q.value = 1.9;
        this.windGain = this.ctx.createGain();
        this.windGain.gain.value = 0.015;
        this.windSrc.connect(this.windFilter).connect(this.windGain).connect(this.masterGain);
        this.windSrc.start();

        this.riverSrc = this.ctx.createBufferSource();
        this.riverSrc.buffer = this.noiseBuffer;
        this.riverSrc.loop = true;
        const rFilter = this.ctx.createBiquadFilter();
        rFilter.type = 'bandpass';
        rFilter.frequency.value = 920;
        rFilter.Q.value = 0.85;
        this.riverGain = this.ctx.createGain();
        this.riverGain.gain.value = 0.0;
        this.riverSrc.connect(rFilter).connect(this.riverGain).connect(this.masterGain);
        this.riverSrc.start();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // Ignore audio errors in headless environments
    }
  }

  setMasterVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume, this.ctx.currentTime, 0.05);
    }
  }

  private canPlaySfx(): boolean {
    return !this.muted && this.ctx !== null && this.activeSfxVoices < this.maxActiveSfxVoices;
  }

  private routeSfx(
    node: AudioNode,
    reverbSend = 0.45,
    sourceNode?: AudioScheduledSourceNode,
    pan = 0,
  ): void {
    if (!this.ctx || !this.dryBus) return;
    if (this.activeSfxVoices >= this.maxActiveSfxVoices) {
      // Softly shed excess overlapping foley voices so rapid gunfire/footsteps never stall Web Audio
      if (node instanceof GainNode) {
        try { node.gain.value = 0; } catch { /* ignore */ }
      }
      return;
    }
    this.activeSfxVoices++;
    let outNode: AudioNode = node;
    let panner: StereoPannerNode | undefined;
    if (pan !== 0 && typeof this.ctx.createStereoPanner === 'function') {
      try {
        panner = this.ctx.createStereoPanner();
        panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), this.ctx.currentTime);
        node.connect(panner);
        outNode = panner;
      } catch {
        outNode = node;
      }
    }
    outNode.connect(this.dryBus);
    if (reverbSend > 0 && this.reverbSendBuses.length === 4) {
      const idx = reverbSend < 0.36 ? 0 : reverbSend < 0.62 ? 1 : reverbSend < 0.84 ? 2 : 3;
      outNode.connect(this.reverbSendBuses[idx]);
    }
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      try { node.disconnect(); } catch { /* already disconnected */ }
      if (panner) {
        try { panner.disconnect(); } catch { /* already disconnected */ }
      }
      this.activeSfxVoices = Math.max(0, this.activeSfxVoices - 1);
    };
    if (sourceNode) {
      sourceNode.onended = cleanup;
    } else {
      window.setTimeout(cleanup, 2600);
    }
  }

  dispose(): void {
    this.stopTitleMusic();
    try {
      this.windSrc?.stop();
      this.windSrc?.disconnect();
    } catch { /* already stopped */ }
    try {
      this.riverSrc?.stop();
      this.riverSrc?.disconnect();
    } catch { /* already stopped */ }
    try {
      this.gritShaper?.disconnect();
    } catch { /* already disconnected */ }
    if (this.ctx) {
      void this.ctx.close();
    }
    this.windSrc = null;
    this.windFilter = null;
    this.windGain = null;
    this.riverSrc = null;
    this.riverGain = null;
    this.gritShaper = null;
    this.gritCurve = null;
    this.noiseBuffer = null;
    this.brownNoiseBuffer = null;
    this.crunchBuffer = null;
    this.masterGain = null;
    this.dryBus = null;
    this.outdoorReverb = null;
    this.indoorReverb = null;
    this.caveReverb = null;
    this.outdoorWetGain = null;
    this.indoorWetGain = null;
    this.caveWetGain = null;
    this.reverbSendBuses = [];
    this.activeSfxVoices = 0;
    this.ctx = null;
  }

  setCaveAcoustics(inCave: boolean): void {
    this.isInCave = inCave;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.caveWetGain) {
      this.caveWetGain.gain.setTargetAtTime(inCave ? 0.68 : 0.0, t, 0.25);
    }
    if (this.outdoorWetGain) {
      this.outdoorWetGain.gain.setTargetAtTime(inCave ? 0.0 : this.isIndoors ? 0.06 : 0.36, t, 0.25);
    }
    if (this.indoorWetGain) {
      this.indoorWetGain.gain.setTargetAtTime(inCave ? 0.06 : this.isIndoors ? 0.44 : 0.02, t, 0.25);
    }
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : this.masterVolume, this.ctx.currentTime, 0.06);
    }
  }

  /**
   * Eerie solo bowed Violin Title Screen theme (mournful Highline D-minor frontier motif).
   */
  startTitleMusic(): void {
    this.unlock();
    if (this.titleMusicTimer !== null) return;
    // D4, F4, E4, A3, Bb3, A3, G3, F3, D4, C4, A3, D3 (slow mournful bowed phrase)
    const notes = [293.66, 349.23, 329.63, 220.0, 233.08, 220.0, 196.0, 174.61, 293.66, 261.63, 220.0, 146.83];
    const playNote = () => {
      if (!this.canPlaySfx() || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const freq = notes[this.titleMusicStep % notes.length];
      this.titleMusicStep++;

      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);

      // Gentle violin vibrato LFO
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.frequency.value = 5.2;
      lfoGain.gain.value = freq * 0.011;
      lfo.connect(lfoGain).connect(osc.frequency);

      // Warm resonant violin body formant filter
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = Math.min(1800, freq * 2.4);
      bp.Q.value = 1.6;

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1650;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0005, now);
      g.gain.linearRampToValueAtTime(0.065, now + 0.45);
      g.gain.exponentialRampToValueAtTime(0.032, now + 1.4);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 2.15);

      osc.connect(bp).connect(lp).connect(g);
      this.routeSfx(g, 0.85, osc);
      osc.start(now);
      lfo.start(now);
      osc.stop(now + 2.25);
      lfo.stop(now + 2.25);
    };

    playNote();
    this.titleMusicTimer = window.setInterval(playNote, 2200);
  }

  stopTitleMusic(): void {
    if (this.titleMusicTimer !== null) {
      window.clearInterval(this.titleMusicTimer);
      this.titleMusicTimer = null;
    }
  }

  updateAmbience(
    windSpeedMs: number,
    underRoof: boolean,
    distToRiverM: number,
    isStorm: boolean,
    paused: boolean,
    dt: number,
    isNight = false,
  ): void {
    if (!this.ctx || !this.windGain || !this.windFilter || !this.riverGain) return;
    const t = this.ctx.currentTime;
    this.isIndoors = underRoof;

    if (this.outdoorWetGain && this.indoorWetGain) {
      this.outdoorWetGain.gain.setTargetAtTime(this.isInCave ? 0.0 : underRoof ? 0.06 : 0.36, t, 0.25);
      this.indoorWetGain.gain.setTargetAtTime(this.isInCave ? 0.06 : underRoof ? 0.44 : 0.02, t, 0.25);
    }
    if (this.caveWetGain) {
      this.caveWetGain.gain.setTargetAtTime(this.isInCave ? 0.68 : 0.0, t, 0.25);
    }

    const indoorDamp = this.isInCave ? 0.14 : underRoof ? 0.36 : 1.0;
    const targetWind = this.muted || paused ? 0 : Math.min(0.085, (0.01 + (windSpeedMs / 20) * 0.055) * indoorDamp);
    this.windGain.gain.setTargetAtTime(targetWind, t, 0.16);
    this.windFilter.frequency.setTargetAtTime((this.isInCave ? 130 : underRoof ? 180 : 250) + windSpeedMs * 20, t, 0.16);

    const riverProx = Math.max(0, 1 - distToRiverM / 24);
    const targetRiver = this.muted || paused ? 0 : riverProx * riverProx * 0.052 * indoorDamp;
    this.riverGain.gain.setTargetAtTime(targetRiver, t, 0.2);

    // Lively day/night Highline wilderness soundscape!
    if (!this.muted && !paused && !underRoof && !isStorm && !this.isInCave) {
      this.birdTimer -= dt;
      if (this.birdTimer <= 0) {
        this.birdTimer = isNight ? 6.5 + Math.random() * 7.0 : 7.0 + Math.random() * 9.5;
        if (isNight) {
          if (Math.random() < 0.65) this.playAmbientCricket();
          else this.playAmbientOwl();
        } else {
          if (Math.random() < 0.72) this.playAmbientBirdChirp();
          else this.playAmbientCrow();
        }
      }

      if (distToRiverM < 18) {
        this.wildlifeAmbTimer -= dt;
        if (this.wildlifeAmbTimer <= 0) {
          this.wildlifeAmbTimer = 8.0 + Math.random() * 9.0;
          this.playAmbientFrog();
        }
      }
    }
  }

  private playAmbientBirdChirp(): void {
    if (!this.canPlaySfx() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const baseFreq = 2200 + Math.random() * 1400;
    for (let i = 0; i < 3; i++) {
      const start = now + i * 0.13;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, start);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * (i === 1 ? 1.32 : 0.86), start + 0.08);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.024, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0005, start + 0.1);
      osc.connect(g);
      this.routeSfx(g, 0.7, osc);
      osc.start(start);
      osc.stop(start + 0.11);
    }
  }

  private playAmbientCrow(): void {
    if (!this.canPlaySfx() || !this.ctx) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const start = now + i * 0.28;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(720 + Math.random() * 90, start);
      osc.frequency.exponentialRampToValueAtTime(480, start + 0.18);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1150;
      bp.Q.value = 2.4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.028, start + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0005, start + 0.2);
      osc.connect(bp).connect(g);
      this.routeSfx(g, 0.8, osc);
      osc.start(start);
      osc.stop(start + 0.22);
    }
  }

  private playAmbientCricket(): void {
    if (!this.canPlaySfx() || !this.ctx) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const start = now + i * 0.055;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(4350 + Math.random() * 140, start);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0005, start);
      g.gain.linearRampToValueAtTime(0.015, start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0005, start + 0.042);
      osc.connect(g);
      this.routeSfx(g, 0.4, osc);
      osc.start(start);
      osc.stop(start + 0.048);
    }
  }

  private playAmbientOwl(): void {
    if (!this.canPlaySfx() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const timings = [0, 0.42, 0.72];
    const freqs = [380, 345, 310];
    for (let i = 0; i < timings.length; i++) {
      const start = now + timings[i];
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqs[i], start);
      osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.92, start + 0.26);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.026, start + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0005, start + 0.28);
      osc.connect(g);
      this.routeSfx(g, 0.9, osc);
      osc.start(start);
      osc.stop(start + 0.3);
    }
  }

  private playAmbientFrog(): void {
    if (!this.canPlaySfx() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.09);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.022, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.14);
    osc.connect(g);
    this.routeSfx(g, 0.5, osc);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  /**
   * 2 Distant Woods Scream Variants (echoing eerie backcountry horror cries).
   */
  playDistantWoodsScream(variant: 0 | 1): void {
    if (!this.canPlaySfx() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    const startF = variant === 0 ? 780 : 620;
    const peakF = variant === 0 ? 1140 : 940;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.linearRampToValueAtTime(peakF, now + 0.28);
    osc.frequency.exponentialRampToValueAtTime(variant === 0 ? 440 : 340, now + 1.35);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = variant === 0 ? 1180 : 880;
    bp.Q.value = 3.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0008, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.22);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 1.45);
    osc.connect(bp).connect(g);
    this.routeSfx(g, 0.95, osc);
    osc.start(now);
    osc.stop(now + 1.5);
  }

  /**
   * 2 Distant Timber Wolf Howl Variants (especially haunting during Full Moon nights!).
   */
  playDistantWolfHowl(variant: 0 | 1): void {
    if (!this.canPlaySfx() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    const f0 = variant === 0 ? 290 : 250;
    const fPeak = variant === 0 ? 520 : 445;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(fPeak, now + 0.55);
    osc.frequency.linearRampToValueAtTime(fPeak * 0.94, now + 1.45);
    osc.frequency.exponentialRampToValueAtTime(f0 * 0.85, now + 2.2);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 950;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0005, now);
    g.gain.linearRampToValueAtTime(0.068, now + 0.45);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 2.3);
    osc.connect(lp).connect(g);
    this.routeSfx(g, 0.95, osc);
    osc.start(now);
    osc.stop(now + 2.35);
  }

  /**
   * Quiet Plane Crash ELT Emergency Beacon Beep (attenuates cleanly with distance).
   */
  playPlaneEltBeep(distanceM: number): void {
    if (!this.canPlaySfx() || !this.ctx || distanceM > 28) return;
    const atten = Math.max(0.04, 1 - distanceM / 28);
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1420, now);
    osc.frequency.linearRampToValueAtTime(980, now + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.022 * atten, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.16);
    osc.connect(g);
    this.routeSfx(g, 0.35, osc);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playFireCrackle(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 2400 + Math.random() * 1600;
    hp.Q.value = 2.5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.042, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.055);
    n.connect(hp).connect(g);
    this.routeSfx(g, 0.25, n);
    n.start(now);
    n.stop(now + 0.065);
  }

  playExplosionBoom(volume = 1.0, pan = 0): void {
    if (!this.canPlaySfx() || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const v = Math.max(0, Math.min(2, volume));
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(620, now);
    lp.frequency.exponentialRampToValueAtTime(55, now + 0.95);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.85 * v, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
    n.connect(lp).connect(g);
    this.routeSfx(g, 0.95, n, pan);
    n.start(now);
    n.stop(now + 1.1);

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.45);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.72 * v, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(og);
    this.routeSfx(og, 0.65, osc, pan);
    osc.start(now);
    osc.stop(now + 0.52);
  }

  playBowRelease(): void {
    if (!this.canPlaySfx() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    this.routeSfx(g, 0.25, osc);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playHandsawStroke(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.crunchBuffer) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.crunchBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450, now);
    bp.frequency.linearRampToValueAtTime(980, now + 0.14);
    bp.Q.value = 3.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    n.connect(bp).connect(g);
    this.routeSfx(g, 0.22, n);
    n.start(now);
    n.stop(now + 0.16);
  }

  playMiningChip(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.crunchBuffer) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.crunchBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1650 + Math.random() * 450;
    bp.Q.value = 2.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    n.connect(bp).connect(g);
    this.routeSfx(g, 0.28, n);
    n.start(now);
    n.stop(now + 0.09);
  }

  playMeleeCleave(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(920, now);
    bp.frequency.exponentialRampToValueAtTime(220, now + 0.19);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    n.connect(bp).connect(g);
    this.routeSfx(g, 0.35, n);
    n.start(now);
    n.stop(now + 0.24);
  }

  playLadderStep(): void {
    if (!this.canPlaySfx() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210 + Math.random() * 45, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.055);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.095, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g);
    this.routeSfx(g, 0.28, osc);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playQuestChime(): void {
    if (!this.canPlaySfx() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99];
    freqs.forEach((f, i) => {
      if (!this.ctx) return;
      const start = now + i * 0.09;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, start);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.09, start);
      g.gain.exponentialRampToValueAtTime(0.0008, start + 0.28);
      osc.connect(g);
      this.routeSfx(g, 0.55, osc);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  }

  /**
   * Gritty, raw caliber-tuned gunshots: saturated chamber bark + chest-thump sub kick +
   * supersonic crack + mechanical clack + subtle delayed brass casing tinkle.
   */
  playGunshot(
    suppressed: boolean,
    supersonicCrack: boolean,
    shotgun: boolean,
    action: 'bolt' | 'semi' | 'pump' | 'lever' | 'revolver' | 'bow' = 'bolt',
    volume = 1.0,
    pan = 0,
  ): void {
    if (action === 'bow') {
      this.playBowRelease();
      return;
    }
    if (volume <= 0.001) return;
    if (!this.canPlaySfx() || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const pitchJitter = 0.93 + Math.random() * 0.14;
    const isRevolver = action === 'revolver';
    const isLever = action === 'lever';
    const v = Math.max(0, Math.min(2, volume));

    // 1. Saturated Raw Chamber Bark (Waveshaper grit + bandpass punch)
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = suppressed ? 'lowpass' : 'bandpass';
    const baseFreq = suppressed ? 480 : shotgun ? 680 : isRevolver ? 1540 : isLever ? 1080 : 1220;
    filter.frequency.setValueAtTime(baseFreq * pitchJitter, now);
    filter.frequency.exponentialRampToValueAtTime(
      suppressed ? 115 : 140,
      now + (suppressed ? 0.11 : shotgun ? 0.36 : 0.27),
    );
    filter.Q.value = suppressed ? 0.85 : 0.62;

    const gain = this.ctx.createGain();
    const peak = (suppressed ? 0.26 : shotgun ? 0.72 : isRevolver ? 0.56 : 0.62) * v;
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (suppressed ? 0.12 : shotgun ? 0.38 : 0.29));

    if (this.gritShaper && !suppressed) {
      noise.connect(filter).connect(this.gritShaper).connect(gain);
      noise.addEventListener('ended', () => {
        try { this.gritShaper?.disconnect(gain); } catch { /* already disconnected */ }
      }, { once: true });
    } else {
      noise.connect(filter).connect(gain);
    }
    this.routeSfx(gain, suppressed ? 0.24 : 0.94, noise, pan);
    noise.start(now);
    noise.stop(now + 0.4);

    // 2. Gritty Mechanical Breech Snap + Crunch Transient
    if (this.crunchBuffer) {
      const crunch = this.ctx.createBufferSource();
      crunch.buffer = this.crunchBuffer;
      const cFilter = this.ctx.createBiquadFilter();
      cFilter.type = 'bandpass';
      cFilter.frequency.setValueAtTime((suppressed ? 1050 : shotgun ? 1320 : 1980) * pitchJitter, now);
      cFilter.Q.value = 1.15;
      const cGain = this.ctx.createGain();
      const cPeak = (suppressed ? 0.14 : shotgun ? 0.34 : 0.26) * v;
      cGain.gain.setValueAtTime(cPeak, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + (suppressed ? 0.055 : shotgun ? 0.15 : 0.095));
      crunch.connect(cFilter).connect(cGain);
      this.routeSfx(cGain, suppressed ? 0.15 : 0.5, crunch, pan);
      crunch.start(now);
      crunch.stop(now + 0.16);
    }

    // 3. Heavy Chest-Thump Sub-Bass Kick + Brown Tail Rumble
    const osc = this.ctx.createOscillator();
    osc.type = suppressed ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime((suppressed ? 110 : shotgun ? 142 : isRevolver ? 185 : 168) * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + (shotgun ? 0.16 : 0.12));
    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime((suppressed ? 0.2 : shotgun ? 0.68 : 0.56) * v, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + (shotgun ? 0.17 : 0.13));
    osc.connect(oGain);
    this.routeSfx(oGain, 0.5, osc, pan);
    osc.start(now);
    osc.stop(now + 0.18);

    // 4. Supersonic Whip Crack
    if (supersonicCrack) {
      const crack = this.ctx.createBufferSource();
      crack.buffer = this.crunchBuffer ?? this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2550, now + 0.01);
      const cGain = this.ctx.createGain();
      cGain.gain.setValueAtTime(0.001, now);
      cGain.gain.setValueAtTime(0.36 * v, now + 0.01);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      crack.connect(hp).connect(cGain);
      this.routeSfx(cGain, 0.8, crack, pan);
      crack.start(now + 0.01);
      crack.stop(now + 0.095);
    }

    // 5. Subtle Delayed Spent Brass Shell Tinkle on Semi-Auto
    if (action === 'semi') {
      const tShell = now + 0.24 + Math.random() * 0.08;
      const shell = this.ctx.createOscillator();
      shell.type = 'sine';
      shell.frequency.setValueAtTime(4200 + Math.random() * 900, tShell);
      shell.frequency.exponentialRampToValueAtTime(2600, tShell + 0.032);
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.001, tShell);
      sg.gain.linearRampToValueAtTime(0.024 * v, tShell + 0.004);
      sg.gain.exponentialRampToValueAtTime(0.0005, tShell + 0.042);
      shell.connect(sg);
      this.routeSfx(sg, 0.25, shell, pan);
      shell.start(tShell);
      shell.stop(tShell + 0.048);
    }
  }

  /**
   * Distance-attenuated, stereo-panned gunshot for NPCs (raiders, town guards, remote players).
   * Noticeably lower volume than first-person player gunshots, with natural distance roll-off
   * and stereo spatialization so distant firefights add atmosphere without deafening the player.
   */
  playNpcGunshot(
    distM: number,
    relativeBearingDeg = 0,
    suppressed = false,
    shotgun = false,
    action: 'bolt' | 'semi' | 'pump' | 'lever' | 'revolver' = 'semi',
  ): void {
    if (distM > 85) return;
    // NPC gunshots base scale is ~0.24 of player first-person volume at close range
    const distFactor = Math.max(0.03, 1 / (1 + distM * 0.075));
    const npcVolume = (suppressed ? 0.16 : 0.24) * distFactor;
    if (npcVolume < 0.008) return;

    // Stereo panning based on relative bearing to player (-90 = left, +90 = right)
    const pan = Math.max(-0.95, Math.min(0.95, Math.sin((relativeBearingDeg * Math.PI) / 180)));

    // Distant shots (> 16m) soften/skip supersonic crack unless nearby
    const playCrack = !suppressed && distM < 16;

    // Spent brass casing audio only audible within 8m
    const effectiveAction = distM < 8 ? action : 'bolt';

    this.playGunshot(suppressed, playCrack, shotgun, effectiveAction, npcVolume, pan);
  }

  playDryClick(): void {
    if (!this.canPlaySfx() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.025);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.connect(g);
    this.routeSfx(g, 0.2, osc);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  playWeaponCycle(kind: 'bolt' | 'pump' | 'lever' | 'reload'): void {
    if (!this.canPlaySfx() || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const steps =
      kind === 'bolt'
        ? [
            { t: 0.22, f: 2100, dur: 0.045, gain: 0.075 },
            { t: 0.34, f: 1450, dur: 0.055, gain: 0.085 },
            { t: 0.46, f: 2400, dur: 0.04, gain: 0.07 },
          ]
        : kind === 'pump'
          ? [
              { t: 0.16, f: 1150, dur: 0.065, gain: 0.11 },
              { t: 0.28, f: 1620, dur: 0.06, gain: 0.1 },
            ]
          : kind === 'lever'
            ? [
                { t: 0.14, f: 1820, dur: 0.042, gain: 0.09 },
                { t: 0.24, f: 2320, dur: 0.045, gain: 0.085 },
              ]
            : [
                { t: 0.08, f: 1750, dur: 0.04, gain: 0.08 },
                { t: 0.48, f: 1320, dur: 0.05, gain: 0.095 },
                { t: 0.92, f: 2250, dur: 0.045, gain: 0.09 },
              ];
    for (const s of steps) {
      const start = now + s.t;
      const n = this.ctx.createBufferSource();
      n.buffer = this.crunchBuffer ?? this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(s.f * (0.94 + Math.random() * 0.12), start);
      bp.Q.value = 3.0;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(s.gain, start + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0008, start + s.dur);
      n.connect(bp).connect(g);
      this.routeSfx(g, 0.25, n);
      n.start(start);
      n.stop(start + s.dur + 0.015);
    }
  }

  playDoorToggle(isIron: boolean, opening: boolean): void {
    if (!this.canPlaySfx() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = isIron ? 'sawtooth' : 'triangle';
    const startF = isIron ? (opening ? 240 : 340) : (opening ? 190 : 280);
    const endF = isIron ? (opening ? 460 : 140) : (opening ? 340 : 120);
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(endF, now + 0.16);
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = isIron ? 760 : 420;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(f).connect(g);
    this.routeSfx(g, 0.5, osc);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playGlassShatter(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.022;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(2800 + Math.random() * 2400, t);
      osc.frequency.exponentialRampToValueAtTime(1100, t + 0.08);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(g);
      this.routeSfx(g, 0.6, osc);
      osc.start(t);
      osc.stop(t + 0.1);
    }
  }

  playFoliageRustle(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 1900;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    n.connect(f).connect(g);
    this.routeSfx(g, 0.2, n);
    n.start(now);
    n.stop(now + 0.16);
  }

  playSwimStroke(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(540, now);
    f.frequency.exponentialRampToValueAtTime(240, now + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.1, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    n.connect(f).connect(g);
    this.routeSfx(g, 0.35, n);
    n.start(now);
    n.stop(now + 0.26);
  }

  playGatherChime(): void {
    if (!this.canPlaySfx() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    this.routeSfx(g, 0.3, osc);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playArmorClang(): void {
    if (!this.canPlaySfx() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1950 + Math.random() * 280, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    this.routeSfx(g, 0.55, osc);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playImpact(kind: 'wood' | 'stone' | 'flesh' | 'collapse', volume = 1.0, pan = 0): void {
    if (!this.canPlaySfx() || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const v = Math.max(0, Math.min(2, volume));
    const noise = this.ctx.createBufferSource();
    noise.buffer = kind === 'flesh' || kind === 'collapse' ? (this.brownNoiseBuffer ?? this.noiseBuffer) : this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = kind === 'collapse' ? 140 : kind === 'stone' ? 1550 : kind === 'wood' ? 620 : 340;
    f.Q.value = kind === 'flesh' ? 1.2 : 1.8;
    const g = this.ctx.createGain();
    const dur = kind === 'collapse' ? 0.58 : kind === 'flesh' ? 0.13 : 0.11;
    g.gain.setValueAtTime((kind === 'collapse' ? 0.44 : kind === 'flesh' ? 0.24 : 0.18) * v, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(f).connect(g);
    this.routeSfx(g, kind === 'collapse' ? 0.85 : 0.36, noise, pan);
    noise.start(now);
    noise.stop(now + dur + 0.02);

    // Visceral wet thud for flesh hits or hollow knock for wood
    if (kind === 'flesh' || kind === 'wood') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(kind === 'flesh' ? 128 : 195, now);
      osc.frequency.exponentialRampToValueAtTime(kind === 'flesh' ? 42 : 78, now + 0.085);
      const og = this.ctx.createGain();
      og.gain.setValueAtTime((kind === 'flesh' ? 0.22 : 0.14) * v, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      osc.connect(og);
      this.routeSfx(og, 0.22, osc, pan);
      osc.start(now);
      osc.stop(now + 0.1);
    }
  }

  /**
   * Realistic per-material Web Audio foley for bullets, HL2-style melee strikes, block breaks & placements.
   */
  playMaterialImpact(kind: ImpactMaterialKind, mode: 'bullet' | 'melee' | 'break' | 'place'): void {
    if (!this.canPlaySfx() || !this.ctx || !this.noiseBuffer) return;
    if (kind === 'glass' && (mode === 'break' || mode === 'bullet')) {
      this.playGlassShatter();
      return;
    }

    const now = this.ctx.currentTime;
    const jitter = 0.88 + Math.random() * 0.24;
    const volScale = mode === 'break' ? 1.25 : mode === 'place' ? 0.62 : mode === 'melee' ? 1.05 : 0.92;
    const durScale = mode === 'break' ? 1.45 : mode === 'place' ? 0.72 : 1.0;

    // 1. Primary textured noise transient per material
    const noise = this.ctx.createBufferSource();
    noise.buffer =
      kind === 'dirt' || kind === 'mud' || kind === 'wood'
        ? (this.brownNoiseBuffer ?? this.noiseBuffer)
        : (this.crunchBuffer ?? this.noiseBuffer);
    const filter = this.ctx.createBiquadFilter();
    filter.type = kind === 'sand' || kind === 'snow' ? 'highpass' : 'bandpass';
    const baseFreq: Record<ImpactMaterialKind, number> = {
      dirt: 440,
      sand: 1850,
      mud: 310,
      snow: 1450,
      grass: 1200,
      wood: 660,
      stone: 1480,
      concrete: 1180,
      metal: 2850,
      glass: 3400,
    };
    filter.frequency.setValueAtTime(baseFreq[kind] * jitter, now);
    if (kind === 'mud') filter.frequency.exponentialRampToValueAtTime(160, now + 0.11 * durScale);
    filter.Q.value = kind === 'metal' ? 4.2 : kind === 'stone' || kind === 'concrete' ? 2.1 : kind === 'grass' ? 1.1 : 1.6;

    const ng = this.ctx.createGain();
    const dur = (kind === 'sand' ? 0.14 : kind === 'snow' ? 0.11 : kind === 'metal' ? 0.08 : 0.1) * durScale;
    ng.gain.setValueAtTime(Math.min(0.45, 0.19 * volScale), now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(filter).connect(ng);
    this.routeSfx(ng, this.isInCave ? 0.68 : 0.34, noise);
    noise.start(now);
    noise.stop(now + dur + 0.02);

    // 2. Body resonance / HL2 crowbar-on-metal dual-harmonic ring
    if (kind === 'metal') {
      const f1 = (mode === 'melee' ? 980 : 1620) * jitter;
      const f2 = (mode === 'melee' ? 2360 : 3180) * jitter;
      const ringDur = (mode === 'melee' ? 0.28 : mode === 'break' ? 0.34 : 0.18);
      for (let i = 0; i < 2; i++) {
        const osc = this.ctx.createOscillator();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(i === 0 ? f1 : f2, now);
        osc.frequency.exponentialRampToValueAtTime((i === 0 ? f1 : f2) * 0.78, now + ringDur);
        const og = this.ctx.createGain();
        og.gain.setValueAtTime((i === 0 ? 0.18 : 0.12) * volScale, now);
        og.gain.exponentialRampToValueAtTime(0.001, now + ringDur);
        osc.connect(og);
        this.routeSfx(og, this.isInCave ? 0.78 : 0.48, osc);
        osc.start(now);
        osc.stop(now + ringDur + 0.02);
      }
      return;
    }

    if (kind === 'glass') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(3200 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(2100, now + 0.09);
      const og = this.ctx.createGain();
      og.gain.setValueAtTime(0.11 * volScale, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(og);
      this.routeSfx(og, 0.3, osc);
      osc.start(now);
      osc.stop(now + 0.11);
      return;
    }

    // Low earthy thump / hollow wood knock / stone crack body
    const osc = this.ctx.createOscillator();
    osc.type = kind === 'wood' ? 'triangle' : 'sine';
    const startHz =
      kind === 'wood' ? 215 : kind === 'dirt' ? 112 : kind === 'mud' ? 96 : kind === 'stone' || kind === 'concrete' ? 168 : 135;
    osc.frequency.setValueAtTime(startHz * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(startHz * 0.42, now + 0.08 * durScale);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(Math.min(0.28, (kind === 'wood' ? 0.17 : kind === 'dirt' ? 0.16 : 0.12) * volScale), now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.09 * durScale);
    osc.connect(og);
    this.routeSfx(og, this.isInCave ? 0.62 : 0.24, osc);
    osc.start(now);
    osc.stop(now + 0.1 * durScale + 0.01);
  }

  /**
   * Stereo Doppler bullet whiz & supersonic snap when enemy gunfire misses close past the player.
   */
  playBulletWhiz(closestDistM: number, relativeBearingDeg: number): void {
    if (!this.canPlaySfx() || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const closeness = Math.max(0.15, Math.min(1, 1 - closestDistM / 3.6));
    const pan = Math.max(-1, Math.min(1, Math.sin((relativeBearingDeg * Math.PI) / 180)));

    const out: AudioNode =
      typeof this.ctx.createStereoPanner === 'function'
        ? (() => {
            const p = this.ctx!.createStereoPanner();
            p.pan.setValueAtTime(pan, now);
            return p;
          })()
        : this.ctx.createGain();

    // Doppler zip sweep
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3400 + closeness * 1600, now);
    bp.frequency.exponentialRampToValueAtTime(420, now + 0.19);
    bp.Q.value = 3.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.004, now);
    g.gain.linearRampToValueAtTime(0.24 * closeness, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.21);

    n.connect(bp).connect(g).connect(out);
    this.routeSfx(out, 0.28, n);
    n.start(now);
    n.stop(now + 0.22);

    // Sharp supersonic crack transient for very close passes (< 2.2m)
    if (closestDistM < 2.2) {
      const snap = this.ctx.createOscillator();
      snap.type = 'sawtooth';
      snap.frequency.setValueAtTime(1950 + Math.random() * 450, now + 0.02);
      snap.frequency.exponentialRampToValueAtTime(220, now + 0.065);
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.18 * closeness, now + 0.02);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      snap.connect(sg).connect(out);
      snap.start(now + 0.02);
      snap.stop(now + 0.075);
    }
  }

  playFootstep(surfaceName: string): void {
    if (!this.canPlaySfx() || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const jitter = 0.86 + Math.random() * 0.28;
    const isWater = surfaceName.includes('Water') || surfaceName.includes('Bentonite') || surfaceName.includes('Mud');
    const isSnow = surfaceName.includes('Snow') || surfaceName.includes('Frost') || surfaceName.includes('Ice');
    const isWood =
      surfaceName.includes('Lumber') ||
      surfaceName.includes('Pine') ||
      surfaceName.includes('Barn') ||
      surfaceName.includes('Timber') ||
      surfaceName.includes('Plank') ||
      surfaceName.includes('Door');
    const isMetal = surfaceName.includes('Steel') || surfaceName.includes('Tin') || surfaceName.includes('Iron') || surfaceName.includes('Corrugated');
    const isGravel =
      surfaceName.includes('Gravel') ||
      surfaceName.includes('Scree') ||
      surfaceName.includes('Granite') ||
      surfaceName.includes('Limestone') ||
      surfaceName.includes('Asphalt') ||
      surfaceName.includes('Brick') ||
      surfaceName.includes('Concrete');

    // Heel strike + gritty toe crunch (2-stage natural boot roll)
    const n = this.ctx.createBufferSource();
    n.buffer = isGravel || isSnow ? (this.crunchBuffer ?? this.noiseBuffer) : (this.brownNoiseBuffer ?? this.noiseBuffer);
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = (isWater ? 460 : isSnow ? 1520 : isMetal ? 2550 : isGravel ? 1780 : isWood ? 580 : 820) * jitter;
    f.Q.value = isMetal ? 3.8 : isSnow ? 1.7 : isGravel ? 1.5 : 1.05;
    const g = this.ctx.createGain();
    const peak = isGravel ? 0.088 : isWater ? 0.096 : isSnow ? 0.074 : isMetal ? 0.072 : isWood ? 0.058 : 0.055;
    const dur = isWater ? 0.14 : isSnow ? 0.095 : isGravel ? 0.08 : 0.068;
    g.gain.setValueAtTime(peak, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    n.connect(f).connect(g);
    this.routeSfx(g, this.isInCave ? 0.65 : this.isIndoors ? 0.44 : 0.16, n);
    n.start(now);
    n.stop(now + dur + 0.02);

    // Boot heel weight thud (wood creak / stone tap / earthy dirt stomp)
    const osc = this.ctx.createOscillator();
    osc.type = isMetal ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime((isMetal ? 360 : isWood ? 118 : isGravel ? 152 : 94) * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(isMetal ? 185 : 42, now + 0.06);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(isWood ? 0.095 : isMetal ? 0.06 : 0.052, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(og);
    this.routeSfx(og, this.isInCave ? 0.62 : this.isIndoors ? 0.46 : 0.14, osc);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  playGeigerClick(): void {
    if (!this.canPlaySfx() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(3200, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.065, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.008);
    osc.connect(g);
    this.routeSfx(g, 0.1, osc);
    osc.start(now);
    osc.stop(now + 0.01);
  }

  /**
   * Guttural dual-formant infected lunge snarl (raw vocal rasp + chest growl).
   */
  playInfectedTelegraph(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(148 + Math.random() * 22, now);
    osc.frequency.linearRampToValueAtTime(78, now + 0.34);

    const formant = this.ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(640, now);
    formant.frequency.linearRampToValueAtTime(360, now + 0.34);
    formant.Q.value = 2.6;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    if (this.gritShaper) {
      osc.connect(this.gritShaper).connect(formant).connect(g);
      osc.addEventListener('ended', () => {
        try { this.gritShaper?.disconnect(formant); } catch { /* already disconnected */ }
      }, { once: true });
    } else {
      osc.connect(formant).connect(g);
    }
    this.routeSfx(g, 0.58, osc);
    osc.start(now);
    osc.stop(now + 0.38);

    // Breathy throat hiss layer
    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.crunchBuffer ?? this.noiseBuffer;
    const hbp = this.ctx.createBiquadFilter();
    hbp.type = 'bandpass';
    hbp.frequency.value = 1180;
    hbp.Q.value = 2.0;
    const hg = this.ctx.createGain();
    hg.gain.setValueAtTime(0.055, now);
    hg.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    hiss.connect(hbp).connect(hg);
    this.routeSfx(hg, 0.45, hiss);
    hiss.start(now);
    hiss.stop(now + 0.3);
  }

  playZombieAmbientRasp(distanceM: number, relativeBearingDeg = 0): void {
    if (!this.canPlaySfx() || !this.ctx || !this.noiseBuffer || distanceM > 36) return;
    const atten = Math.max(0.08, 1 - distanceM / 36);
    const pan = Math.max(-0.95, Math.min(0.95, Math.sin((relativeBearingDeg * Math.PI) / 180)));
    const now = this.ctx.currentTime;
    const pitch = 84 + Math.random() * 34;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.linearRampToValueAtTime(pitch * 0.68, now + 0.48);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 340 + atten * 240;
    bp.Q.value = 2.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.072 * atten, now + 0.09);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.52);
    osc.connect(bp).connect(g);
    this.routeSfx(g, 0.68, osc, pan);
    osc.start(now);
    osc.stop(now + 0.54);
  }

  playZombieFeed(distanceM: number, relativeBearingDeg = 0): void {
    if (!this.canPlaySfx() || !this.ctx || !this.noiseBuffer || distanceM > 28) return;
    const atten = Math.max(0.08, 1 - distanceM / 28);
    const pan = Math.max(-0.95, Math.min(0.95, Math.sin((relativeBearingDeg * Math.PI) / 180)));
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.crunchBuffer ?? this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520 + Math.random() * 240, now);
    bp.frequency.linearRampToValueAtTime(240, now + 0.28);
    bp.Q.value = 1.9;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.095 * atten, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.3);
    n.connect(bp).connect(g);
    this.routeSfx(g, 0.52, n, pan);
    n.start(now);
    n.stop(now + 0.32);
  }

  /**
   * Distance-attenuated haunting Timber Wolf pack howl (dual-harmonic pitch contour).
   */
  playWolfHowl(distanceM: number, relativeBearingDeg = 0): void {
    if (!this.canPlaySfx() || !this.ctx || distanceM > 82) return;
    const atten = Math.max(0.12, 1 - distanceM / 82);
    const pan = Math.max(-0.95, Math.min(0.95, Math.sin((relativeBearingDeg * Math.PI) / 180)));
    const now = this.ctx.currentTime;
    const base = 245 + Math.random() * 48;
    for (let h = 0; h < 2; h++) {
      const osc = this.ctx.createOscillator();
      osc.type = h === 0 ? 'triangle' : 'sine';
      const mult = h === 0 ? 1.0 : 1.5;
      osc.frequency.setValueAtTime(base * mult, now);
      osc.frequency.exponentialRampToValueAtTime(base * mult * 1.72, now + 0.55);
      osc.frequency.linearRampToValueAtTime(base * mult * 1.58, now + 1.55);
      osc.frequency.exponentialRampToValueAtTime(base * mult * 0.88, now + 2.35);

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 640 * mult;
      bp.Q.value = 2.0;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0006, now);
      g.gain.linearRampToValueAtTime((h === 0 ? 0.085 : 0.032) * atten, now + 0.42);
      g.gain.exponentialRampToValueAtTime(0.0006, now + 2.45);
      osc.connect(bp).connect(g);
      this.routeSfx(g, 0.92, osc, pan);
      osc.start(now);
      osc.stop(now + 2.5);
    }
  }

  /**
   * Tactile 7 Days to Die–style rummaging foley while searching cars, trunks, and crates.
   */
  playSearchRummage(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.crunchBuffer ?? this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(980 + Math.random() * 720, now);
    bp.frequency.linearRampToValueAtTime(520 + Math.random() * 340, now + 0.16);
    bp.Q.value = 2.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.075, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    n.connect(bp).connect(g);
    this.routeSfx(g, 0.22, n);
    n.start(now);
    n.stop(now + 0.21);
  }

  /**
   * Subtle to heavy out-of-breath panting/exhale noise scaled by stamina depletion or cold weather.
   */
  playBreathExhale(intensity01: number): void {
    if (!this.canPlaySfx() || !this.ctx || !this.noiseBuffer) return;
    const lvl = Math.max(0.05, Math.min(1, intensity01));
    const now = this.ctx.currentTime;
    const dur = 0.28 + lvl * 0.26;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520 + lvl * 340, now);
    bp.frequency.exponentialRampToValueAtTime(280 + lvl * 120, now + dur);
    bp.Q.value = 1.65;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0008, now);
    g.gain.linearRampToValueAtTime(0.022 + lvl * 0.068, now + dur * 0.24);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    n.connect(bp).connect(g);
    this.routeSfx(g, 0.05, n);
    n.start(now);
    n.stop(now + dur + 0.03);
  }

  /**
   * Echoing water droplet splash inside limestone caves.
   */
  playCaveDrip(): void {
    if (!this.canPlaySfx() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const base = 1050 + Math.random() * 680;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 2.15, now + 0.055);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.065, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0006, now + 0.09);
    osc.connect(g);
    this.routeSfx(g, 0.95, osc);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /**
   * Crisp bicycle freehub ratchet & spoke tick scaled to wheel rotation speed.
   */
  playBikeTick(): void {
    if (!this.canPlaySfx() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1920 + Math.random() * 280, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.013);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.038, now);
    g.gain.exponentialRampToValueAtTime(0.0006, now + 0.017);
    osc.connect(g);
    this.routeSfx(g, 0.16, osc);
    osc.start(now);
    osc.stop(now + 0.019);
  }

  /**
   * Stereo-panned gritty radio-squelch raider voice chatter so players can locate raiders by ear.
   */
  playRaiderChatter(relativeBearingDeg: number, distM: number): void {
    if (!this.canPlaySfx() || !this.ctx || distM > 34) return;
    const now = this.ctx.currentTime;
    const atten = Math.max(0.08, 1 - distM / 34);
    const pan = Math.max(-1, Math.min(1, Math.sin((relativeBearingDeg * Math.PI) / 180)));

    const out: AudioNode =
      typeof this.ctx.createStereoPanner === 'function'
        ? (() => {
            const p = this.ctx!.createStereoPanner();
            p.pan.value = pan;
            return p;
          })()
        : this.ctx.createGain();

    // Subtle walkie-talkie static squelch click before syllables
    if (this.noiseBuffer) {
      const sq = this.ctx.createBufferSource();
      sq.buffer = this.noiseBuffer;
      const sbp = this.ctx.createBiquadFilter();
      sbp.type = 'bandpass';
      sbp.frequency.value = 2400;
      sbp.Q.value = 3.2;
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.025 * atten, now);
      sg.gain.exponentialRampToValueAtTime(0.0006, now + 0.032);
      sq.connect(sbp).connect(sg).connect(out);
      sq.start(now);
      sq.stop(now + 0.038);
    }

    const syllables = 2 + Math.floor(Math.random() * 2);
    const pitchBase = 114 + Math.random() * 44;
    let lastOsc: OscillatorNode | undefined;
    for (let i = 0; i < syllables; i++) {
      const t = now + 0.03 + i * 0.125 + Math.random() * 0.02;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(pitchBase * (0.9 + Math.random() * 0.25), t);
      osc.frequency.linearRampToValueAtTime(pitchBase * (0.76 + Math.random() * 0.3), t + 0.09);

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 560 + Math.random() * 580;
      bp.Q.value = 2.8;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.082 * atten, t + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.1);

      osc.connect(bp).connect(g).connect(out);
      osc.start(t);
      osc.stop(t + 0.11);
      lastOsc = osc;
    }

    this.routeSfx(out, 0.46, lastOsc);
  }

  /**
   * Single zero-allocation AudioListener transform update per frame.
   */
  updateListener(x: number, y: number, z: number, yaw: number, pitch = 0): void {
    if (!this.ctx) return;
    const l = this.ctx.listener;
    const t = this.ctx.currentTime;
    const fx = -Math.sin(yaw) * Math.cos(pitch);
    const fy = Math.sin(pitch);
    const fz = -Math.cos(yaw) * Math.cos(pitch);
    if (l.positionX && l.forwardX) {
      l.positionX.setValueAtTime(x, t);
      l.positionY.setValueAtTime(y, t);
      l.positionZ.setValueAtTime(z, t);
      l.forwardX.setValueAtTime(fx, t);
      l.forwardY.setValueAtTime(fy, t);
      l.forwardZ.setValueAtTime(fz, t);
      l.upX.setValueAtTime(0, t);
      l.upY.setValueAtTime(1, t);
      l.upZ.setValueAtTime(0, t);
    } else if (typeof l.setPosition === 'function') {
      l.setPosition(x, y, z);
      l.setOrientation?.(fx, fy, fz, 0, 1, 0);
    }
  }

  /**
   * Creates a 2-tier spatial PannerNode + distance air-absorption lowpass filter chain.
   * Caller connects source -> returned inputNode; cleaned up automatically on `source.onended`.
   */
  playSpatialTone3d(
    sx: number,
    sy: number,
    sz: number,
    listenerX: number,
    listenerY: number,
    listenerZ: number,
    category: 'sfx' | 'zombie' | 'gunshot',
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    gainPeak: number,
    occlusionLossDb = this.lastOcclusionLossDb,
  ): void {
    if (this.muted || !this.ctx || !this.dryBus) return;
    const dx = sx - listenerX;
    const dy = sy - listenerY;
    const dz = sz - listenerZ;
    const distSq = dx * dx + dy * dy + dz * dz;
    if (shouldCullVoiceDistSq(distSq)) return;
    if (this.activeSfxVoices >= this.maxActiveSfxVoices) return;
    if (category === 'zombie') {
      const nowMs = performance.now();
      if (this.activeZombieGroans >= MAX_ZOMBIE_GROANS || nowMs - this.lastZombieGroanMs < 380) return;
      this.lastZombieGroanMs = nowMs;
      this.activeZombieGroans++;
    } else if (category === 'gunshot') {
      if (this.activeGunshots >= MAX_GUNSHOT_VOICES) return;
      this.activeGunshots++;
    }

    const distM = Math.sqrt(distSq);
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = category === 'zombie' ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + durationSec);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(computeAirAbsorptionHz(distM, occlusionLossDb), now);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, now + durationSec);

    const panner = this.ctx.createPanner();
    panner.panningModel = chooseSpatialPanningModel(distM, category === 'gunshot');
    panner.distanceModel = 'inverse';
    panner.refDistance = category === 'gunshot' ? 6 : 2.5;
    panner.maxDistance = MAX_AUDIO_DIST_M;
    panner.rolloffFactor = 1.2;
    if (panner.positionX) {
      panner.positionX.setValueAtTime(sx, now);
      panner.positionY.setValueAtTime(sy, now);
      panner.positionZ.setValueAtTime(sz, now);
    } else {
      panner.setPosition?.(sx, sy, sz);
    }

    this.activeSfxVoices++;
    osc.connect(lp).connect(g).connect(panner).connect(category === 'gunshot' && this.weaponsBus ? this.weaponsBus : this.dryBus);
    osc.onended = () => {
      try { osc.disconnect(); lp.disconnect(); g.disconnect(); panner.disconnect(); } catch { /* ignore */ }
      this.activeSfxVoices = Math.max(0, this.activeSfxVoices - 1);
      if (category === 'zombie') this.activeZombieGroans = Math.max(0, this.activeZombieGroans - 1);
      if (category === 'gunshot') this.activeGunshots = Math.max(0, this.activeGunshots - 1);
    };
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  /**
   * Caliber-distinct gunshot profile wrapper with optional CC0 buffer override & gunshot voice cap.
   */
  playCaliberGunshot(
    caliber: '22lr' | '9mm' | '357' | 'shotgun' | '3030' | '308' | '762' | '556' | 'suppressed',
    suppressed: boolean,
    action: 'bolt' | 'semi' | 'pump' | 'lever' | 'revolver' | 'bow' = 'semi',
    volume = 1.0,
    pan = 0,
  ): void {
    if (this.activeGunshots >= MAX_GUNSHOT_VOICES && action !== 'bow') return;
    const scaleByCaliber: Record<string, number> = {
      '22lr': 0.56,
      '9mm': 0.78,
      '357': 1.05,
      shotgun: 1.25,
      '3030': 1.08,
      '308': 1.18,
      '762': 1.12,
      '556': 0.96,
      suppressed: 0.45,
    };
    const effectiveVol = volume * (scaleByCaliber[caliber] ?? 1.0);
    const isShotgun = caliber === 'shotgun';
    const crack = !suppressed && caliber !== '22lr';
    this.playGunshot(suppressed || caliber === 'suppressed', crack, isShotgun, action, effectiveVol, pan);
  }

  /**
   * Smoothly crossfades biome & weather ambience filter characteristics + cached occlusion.
   */
  setBiomeAmbience(biomeId: string, rainIntensity01 = 0, occlusionLossDb = 0): void {
    this.currentBiomeId = biomeId;
    this.lastOcclusionLossDb = Math.max(0, Math.min(24, occlusionLossDb));
    if (!this.ctx || !this.windFilter || !this.ambienceBus) return;
    const t = this.ctx.currentTime;
    const baseFreq =
      biomeId === 'alpine_ridge' || biomeId === 'alpine_talus_ridge'
        ? 440
        : biomeId === 'ashfall_exclusion_zone' || biomeId === 'scorched_timber_burn'
          ? 210
          : biomeId === 'peat_bog_mire'
            ? 280
            : biomeId === 'conifer_forest'
              ? 360
              : 320;
    const occScale = this.isInCave ? 0.42 : this.isIndoors ? 0.62 : 1.0;
    this.windFilter.frequency.setTargetAtTime(baseFreq * occScale + rainIntensity01 * 220, t, 0.45);
    this.ambienceBus.gain.setTargetAtTime(this.muted ? 0 : 0.92 * (this.isInCave ? 0.45 : 1), t, 0.35);
    void this.currentBiomeId;
  }

  /** Tactile wildlife skinning/harvest foley. */
  playSkinningFoley(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.crunchBuffer) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.crunchBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(940, now);
    bp.frequency.exponentialRampToValueAtTime(420, now + 0.14);
    bp.Q.value = 1.9;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    n.connect(bp).connect(g);
    this.routeSfx(g, 0.18, n);
    n.start(now);
    n.stop(now + 0.16);
  }

  /** Sharp metallic tripwire / alarm snap cue. */
  playTripwireAlarm(): void {
    if (!this.canPlaySfx() || !this.ctx) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.09;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1680 - i * 240, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      osc.connect(g);
      this.routeSfx(g, 0.45, osc);
      osc.start(t);
      osc.stop(t + 0.085);
    }
  }

  /** Subtle 2D UI focus tick for controller/menu navigation. */
  playUiFocusTick(): void {
    if (this.muted || !this.ctx || !this.uiBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.028);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.connect(g).connect(this.uiBus);
    osc.onended = () => {
      try { osc.disconnect(); g.disconnect(); } catch { /* ignore */ }
    };
    osc.start(now);
    osc.stop(now + 0.035);
  }

  /** Crisp 2D UI confirm click. */
  playUiConfirm(): void {
    if (this.muted || !this.ctx || !this.uiBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.045);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g).connect(this.uiBus);
    osc.onended = () => {
      try { osc.disconnect(); g.disconnect(); } catch { /* ignore */ }
    };
    osc.start(now);
    osc.stop(now + 0.065);
  }
}