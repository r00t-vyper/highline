/**
 * Procedural Web Audio Engine with Stereo Canyon/Indoor Reverb, Solo Violin Title Theme & Frontier Ambience
 *
 * - Noticeably louder, punchier caliber-specific gunshots with balanced pixel crunch & chest-thump kick
 * - Eerie solo bowed Violin Title Screen theme (starts on title, fades out cleanly on deployment)
 * - 2 Distant Woods Scream variants & 2 Distant Wolf Howl variants (more frequent on Full Moon nights!)
 * - Quiet Plane Crash ELT alarm beep, fire crackle, explosion boom, bow twang, handsaw push-pull stroke,
 *   mining chip, melee cleave, ladder rung step, quest/skill chime, and lively day/night wilderness ambience
 */

export class HighlineAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private crunchBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private outdoorReverb: ConvolverNode | null = null;
  private indoorReverb: ConvolverNode | null = null;
  private outdoorWetGain: GainNode | null = null;
  private indoorWetGain: GainNode | null = null;

  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private riverGain: GainNode | null = null;
  private birdTimer = 3.0;
  private wildlifeAmbTimer = 8.0;
  private isIndoors = false;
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

        this.dryBus = this.ctx.createGain();
        this.dryBus.gain.value = 1.0;
        this.dryBus.connect(this.masterGain);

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

        const windSrc = this.ctx.createBufferSource();
        windSrc.buffer = this.noiseBuffer;
        windSrc.loop = true;
        this.windFilter = this.ctx.createBiquadFilter();
        this.windFilter.type = 'bandpass';
        this.windFilter.frequency.value = 320;
        this.windFilter.Q.value = 1.9;
        this.windGain = this.ctx.createGain();
        this.windGain.gain.value = 0.015;
        windSrc.connect(this.windFilter).connect(this.windGain).connect(this.masterGain);
        windSrc.start();

        const riverSrc = this.ctx.createBufferSource();
        riverSrc.buffer = this.noiseBuffer;
        riverSrc.loop = true;
        const rFilter = this.ctx.createBiquadFilter();
        rFilter.type = 'bandpass';
        rFilter.frequency.value = 920;
        rFilter.Q.value = 0.85;
        this.riverGain = this.ctx.createGain();
        this.riverGain.gain.value = 0.0;
        riverSrc.connect(rFilter).connect(this.riverGain).connect(this.masterGain);
        riverSrc.start();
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

  private routeSfx(node: AudioNode, reverbSend = 0.45): void {
    if (!this.ctx || !this.dryBus) return;
    node.connect(this.dryBus);
    if (reverbSend > 0 && this.outdoorReverb && this.indoorReverb) {
      const send = this.ctx.createGain();
      send.gain.value = reverbSend;
      node.connect(send);
      send.connect(this.outdoorReverb);
      send.connect(this.indoorReverb);
    }
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : this.masterVolume, this.ctx.currentTime, 0.06);
    }
  }

  /**
   * Eerie solo bowed Violin Title Screen theme (mournful Wyoming D-minor frontier motif).
   */
  startTitleMusic(): void {
    this.unlock();
    if (this.titleMusicTimer !== null) return;
    // D4, F4, E4, A3, Bb3, A3, G3, F3, D4, C4, A3, D3 (slow mournful bowed phrase)
    const notes = [293.66, 349.23, 329.63, 220.0, 233.08, 220.0, 196.0, 174.61, 293.66, 261.63, 220.0, 146.83];
    const playNote = () => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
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
      this.routeSfx(g, 0.85);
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
      this.outdoorWetGain.gain.setTargetAtTime(underRoof ? 0.06 : 0.36, t, 0.25);
      this.indoorWetGain.gain.setTargetAtTime(underRoof ? 0.44 : 0.02, t, 0.25);
    }

    const indoorDamp = underRoof ? 0.36 : 1.0;
    const targetWind = this.muted || paused ? 0 : Math.min(0.085, (0.01 + (windSpeedMs / 20) * 0.055) * indoorDamp);
    this.windGain.gain.setTargetAtTime(targetWind, t, 0.16);
    this.windFilter.frequency.setTargetAtTime((underRoof ? 180 : 250) + windSpeedMs * 20, t, 0.16);

    const riverProx = Math.max(0, 1 - distToRiverM / 24);
    const targetRiver = this.muted || paused ? 0 : riverProx * riverProx * 0.052 * indoorDamp;
    this.riverGain.gain.setTargetAtTime(targetRiver, t, 0.2);

    // Lively day/night Wyoming wilderness soundscape!
    if (!this.muted && !paused && !underRoof && !isStorm) {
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
    if (this.muted || !this.ctx) return;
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
      this.routeSfx(g, 0.7);
      osc.start(start);
      osc.stop(start + 0.11);
    }
  }

  private playAmbientCrow(): void {
    if (this.muted || !this.ctx) return;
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
      this.routeSfx(g, 0.8);
      osc.start(start);
      osc.stop(start + 0.22);
    }
  }

  private playAmbientCricket(): void {
    if (this.muted || !this.ctx) return;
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
      this.routeSfx(g, 0.4);
      osc.start(start);
      osc.stop(start + 0.048);
    }
  }

  private playAmbientOwl(): void {
    if (this.muted || !this.ctx) return;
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
      this.routeSfx(g, 0.9);
      osc.start(start);
      osc.stop(start + 0.3);
    }
  }

  private playAmbientFrog(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.09);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.022, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.14);
    osc.connect(g);
    this.routeSfx(g, 0.5);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  /**
   * 2 Distant Woods Scream Variants (echoing eerie backcountry horror cries).
   */
  playDistantWoodsScream(variant: 0 | 1): void {
    if (this.muted || !this.ctx) return;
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
    this.routeSfx(g, 0.95);
    osc.start(now);
    osc.stop(now + 1.5);
  }

  /**
   * 2 Distant Timber Wolf Howl Variants (especially haunting during Full Moon nights!).
   */
  playDistantWolfHowl(variant: 0 | 1): void {
    if (this.muted || !this.ctx) return;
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
    this.routeSfx(g, 0.95);
    osc.start(now);
    osc.stop(now + 2.35);
  }

  /**
   * Quiet Plane Crash ELT Emergency Beacon Beep (attenuates cleanly with distance).
   */
  playPlaneEltBeep(distanceM: number): void {
    if (this.muted || !this.ctx || distanceM > 28) return;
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
    this.routeSfx(g, 0.35);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playFireCrackle(): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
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
    this.routeSfx(g, 0.25);
    n.start(now);
    n.stop(now + 0.065);
  }

  playExplosionBoom(): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(620, now);
    lp.frequency.exponentialRampToValueAtTime(55, now + 0.95);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.85, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
    n.connect(lp).connect(g);
    this.routeSfx(g, 0.95);
    n.start(now);
    n.stop(now + 1.1);

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.45);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.72, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(og);
    this.routeSfx(og, 0.65);
    osc.start(now);
    osc.stop(now + 0.52);
  }

  playBowRelease(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    this.routeSfx(g, 0.25);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playHandsawStroke(): void {
    if (this.muted || !this.ctx || !this.crunchBuffer) return;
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
    this.routeSfx(g, 0.22);
    n.start(now);
    n.stop(now + 0.16);
  }

  playMiningChip(): void {
    if (this.muted || !this.ctx || !this.crunchBuffer) return;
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
    this.routeSfx(g, 0.28);
    n.start(now);
    n.stop(now + 0.09);
  }

  playMeleeCleave(): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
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
    this.routeSfx(g, 0.35);
    n.start(now);
    n.stop(now + 0.24);
  }

  playLadderStep(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210 + Math.random() * 45, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.055);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.095, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g);
    this.routeSfx(g, 0.28);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playQuestChime(): void {
    if (this.muted || !this.ctx) return;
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
      this.routeSfx(g, 0.55);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  }

  /**
   * Noticeably louder, punchier caliber-tuned gunshots with balanced retro-pixel crunch!
   */
  playGunshot(
    suppressed: boolean,
    supersonicCrack: boolean,
    shotgun: boolean,
    action: 'bolt' | 'semi' | 'pump' | 'lever' | 'revolver' | 'bow' = 'bolt',
  ): void {
    if (action === 'bow') {
      this.playBowRelease();
      return;
    }
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const pitchJitter = 0.94 + Math.random() * 0.12;
    const isRevolver = action === 'revolver';
    const isLever = action === 'lever';

    // 1. Louder, Full-Bodied Primary Blast
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = suppressed ? 'lowpass' : 'bandpass';
    const baseFreq = suppressed ? 540 : shotgun ? 760 : isRevolver ? 1480 : isLever ? 1120 : 1240;
    filter.frequency.setValueAtTime(baseFreq * pitchJitter, now);
    filter.frequency.exponentialRampToValueAtTime(
      suppressed ? 130 : 155,
      now + (suppressed ? 0.1 : shotgun ? 0.34 : 0.26),
    );
    filter.Q.value = suppressed ? 0.8 : 0.68;

    const gain = this.ctx.createGain();
    const peak = suppressed ? 0.25 : shotgun ? 0.68 : isRevolver ? 0.54 : 0.58;
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (suppressed ? 0.12 : shotgun ? 0.36 : 0.28));

    noise.connect(filter).connect(gain);
    this.routeSfx(gain, suppressed ? 0.26 : 0.92);
    noise.start(now);
    noise.stop(now + 0.38);

    // 2. Balanced Pixel-Style Crunch Transient
    if (this.crunchBuffer) {
      const crunch = this.ctx.createBufferSource();
      crunch.buffer = this.crunchBuffer;
      const cFilter = this.ctx.createBiquadFilter();
      cFilter.type = 'bandpass';
      cFilter.frequency.setValueAtTime((suppressed ? 920 : shotgun ? 1280 : 1850) * pitchJitter, now);
      cFilter.Q.value = 1.05;
      const cGain = this.ctx.createGain();
      const cPeak = suppressed ? 0.11 : shotgun ? 0.32 : 0.24;
      cGain.gain.setValueAtTime(cPeak, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + (suppressed ? 0.06 : shotgun ? 0.15 : 0.1));
      crunch.connect(cFilter).connect(cGain);
      this.routeSfx(cGain, suppressed ? 0.14 : 0.48);
      crunch.start(now);
      crunch.stop(now + 0.16);
    }

    // 3. Heavy Chest-Thump Sub-Bass Kick
    const osc = this.ctx.createOscillator();
    osc.type = suppressed ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime((suppressed ? 115 : shotgun ? 148 : isRevolver ? 190 : 172) * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + (shotgun ? 0.14 : 0.11));
    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(suppressed ? 0.2 : shotgun ? 0.62 : 0.52, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + (shotgun ? 0.15 : 0.12));
    osc.connect(oGain);
    this.routeSfx(oGain, 0.45);
    osc.start(now);
    osc.stop(now + 0.16);

    // 4. Supersonic Whip Crack
    if (supersonicCrack) {
      const crack = this.ctx.createBufferSource();
      crack.buffer = this.crunchBuffer ?? this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2400, now + 0.012);
      const cGain = this.ctx.createGain();
      cGain.gain.setValueAtTime(0.001, now);
      cGain.gain.setValueAtTime(0.34, now + 0.012);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      crack.connect(hp).connect(cGain);
      this.routeSfx(cGain, 0.78);
      crack.start(now + 0.012);
      crack.stop(now + 0.095);
    }
  }

  playDryClick(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.025);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.connect(g);
    this.routeSfx(g, 0.2);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  playWeaponCycle(kind: 'bolt' | 'pump' | 'lever' | 'reload'): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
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
      this.routeSfx(g, 0.25);
      n.start(start);
      n.stop(start + s.dur + 0.015);
    }
  }

  playDoorToggle(isIron: boolean, opening: boolean): void {
    if (this.muted || !this.ctx) return;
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
    this.routeSfx(g, 0.5);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playGlassShatter(): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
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
      this.routeSfx(g, 0.6);
      osc.start(t);
      osc.stop(t + 0.1);
    }
  }

  playFoliageRustle(): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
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
    this.routeSfx(g, 0.2);
    n.start(now);
    n.stop(now + 0.16);
  }

  playSwimStroke(): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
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
    this.routeSfx(g, 0.35);
    n.start(now);
    n.stop(now + 0.26);
  }

  playGatherChime(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    this.routeSfx(g, 0.3);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playArmorClang(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1950 + Math.random() * 280, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    this.routeSfx(g, 0.55);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playImpact(kind: 'wood' | 'stone' | 'flesh' | 'collapse'): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = kind === 'collapse' ? 160 : kind === 'stone' ? 1400 : kind === 'wood' ? 680 : 420;
    const g = this.ctx.createGain();
    const dur = kind === 'collapse' ? 0.55 : 0.11;
    g.gain.setValueAtTime(kind === 'collapse' ? 0.38 : 0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(f).connect(g);
    this.routeSfx(g, kind === 'collapse' ? 0.85 : 0.4);
    noise.start(now);
    noise.stop(now + dur + 0.02);
  }

  playFootstep(surfaceName: string): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const jitter = 0.88 + Math.random() * 0.24;
    const isWater = surfaceName.includes('Water') || surfaceName.includes('Bentonite');
    const isWood =
      surfaceName.includes('Lumber') ||
      surfaceName.includes('Pine') ||
      surfaceName.includes('Barn') ||
      surfaceName.includes('Timber') ||
      surfaceName.includes('Door');
    const isMetal = surfaceName.includes('Steel') || surfaceName.includes('Tin') || surfaceName.includes('Iron');
    const isGravel =
      surfaceName.includes('Gravel') ||
      surfaceName.includes('Scree') ||
      surfaceName.includes('Granite') ||
      surfaceName.includes('Brick') ||
      surfaceName.includes('Concrete');

    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = (isWater ? 420 : isMetal ? 2400 : isGravel ? 1850 : isWood ? 620 : 880) * jitter;
    f.Q.value = isMetal ? 4.0 : isGravel ? 1.4 : 1.1;
    const g = this.ctx.createGain();
    const peak = isGravel ? 0.075 : isWater ? 0.085 : isMetal ? 0.068 : isWood ? 0.052 : 0.045;
    const dur = isWater ? 0.13 : isGravel ? 0.075 : 0.065;
    g.gain.setValueAtTime(peak, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    n.connect(f).connect(g);
    this.routeSfx(g, this.isIndoors ? 0.42 : 0.16);
    n.start(now);
    n.stop(now + dur + 0.02);

    if (isWood || isMetal || isGravel) {
      const osc = this.ctx.createOscillator();
      osc.type = isMetal ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime((isMetal ? 340 : isWood ? 115 : 145) * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(isMetal ? 180 : 48, now + 0.055);
      const og = this.ctx.createGain();
      og.gain.setValueAtTime(isWood ? 0.088 : 0.055, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(og);
      this.routeSfx(og, this.isIndoors ? 0.48 : 0.14);
      osc.start(now);
      osc.stop(now + 0.07);
    }
  }

  playGeigerClick(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(3200, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.065, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.008);
    osc.connect(g);
    this.routeSfx(g, 0.1);
    osc.start(now);
    osc.stop(now + 0.01);
  }

  playInfectedTelegraph(): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.linearRampToValueAtTime(86, now + 0.28);
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 480;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(f).connect(g);
    this.routeSfx(g, 0.55);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  playZombieAmbientRasp(distanceM: number): void {
    if (this.muted || !this.ctx || !this.noiseBuffer || distanceM > 36) return;
    const atten = Math.max(0.08, 1 - distanceM / 36);
    const now = this.ctx.currentTime;
    const pitch = 90 + Math.random() * 38;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.linearRampToValueAtTime(pitch * 0.72, now + 0.42);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260 + atten * 260;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.06 * atten, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.46);
    osc.connect(lp).connect(g);
    this.routeSfx(g, 0.65);
    osc.start(now);
    osc.stop(now + 0.48);
  }
}
