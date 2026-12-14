/**
 * Sound Engine for OCTOFLOW: Authentic Beach Waves & Classic Cinematic Slide Chime.
 * Features:
 *  - 100% Authentic Beach Ocean Waves (showcase/public/audio/relaxing_waves.mp3):
 *      Rolling breakers on sand, natural inter-wave calm, zero radio hiss/static.
 *  - Classic Slide Transition Sound:
 *      Dual-layer Sub-Bass Dive (82Hz -> 36Hz) + Ethereal Glass Harmonic Chime tuned to slide index.
 *  - Auto-start on first user interaction with manual mute toggle.
 */

export class SoundEngine {
  private isMuted = true;
  private hasUserExplicitlyMuted = false;
  private waveAudio: HTMLAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private isInitialized = false;

  constructor() {
    this.setupWaveAudio();
  }

  private setupWaveAudio() {
    try {
      this.waveAudio = new Audio('/audio/relaxing_waves.mp3');
      this.waveAudio.loop = true;
      this.waveAudio.preload = 'auto';
      this.waveAudio.volume = 0.90;
    } catch (e) {
      console.warn('Wave audio initialization error:', e);
    }
  }

  public init() {
    if (this.isInitialized && this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      // Master output gain
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.isMuted ? 0.0 : 0.85, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);

      // SFX bus
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.setValueAtTime(0.85, this.ctx.currentTime);
      this.sfxGain.connect(this.masterGain);

      this.isInitialized = true;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    } catch (e) {
      console.warn('Web Audio API not supported:', e);
    }
  }

  /**
   * Automatically start audio on the first user interaction unless user has explicitly muted.
   */
  public ensureAudioStarted(): boolean {
    if (this.hasUserExplicitlyMuted) return false;
    if (this.isMuted) {
      return this.unmute();
    }
    return true;
  }

  public unmute(): boolean {
    this.init();
    this.isMuted = false;
    this.hasUserExplicitlyMuted = false;

    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (this.masterGain) {
        this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
        this.masterGain.gain.setValueAtTime(0.85, this.ctx.currentTime);
      }
    }

    if (this.waveAudio) {
      this.waveAudio.volume = 0.90;
      const playPromise = this.waveAudio.play();
      if (playPromise !== undefined) {
        playPromise.catch((err) => {
          console.log('Wave audio waiting for user gesture:', err);
        });
      }
    }

    return !this.isMuted;
  }

  public mute(): boolean {
    this.isMuted = true;
    this.hasUserExplicitlyMuted = true;

    if (this.ctx && this.masterGain) {
      this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.masterGain.gain.setValueAtTime(0.0, this.ctx.currentTime);
    }

    if (this.waveAudio) {
      this.waveAudio.pause();
    }
    return this.isMuted;
  }

  public toggleMute(): boolean {
    if (this.isMuted) {
      this.unmute();
    } else {
      this.mute();
    }
    return this.isMuted;
  }

  public getIsMuted(): boolean {
    return this.isMuted;
  }

  /**
   * The Original Classic Slide Transition Sound:
   * Sub-bass dive (82Hz down to 36Hz) + Ethereal glass harmonic chime tuned to slide index
   */
  public playSlideTransition(slideIdx: number) {
    if (this.isMuted) return;

    this.init();
    if (!this.ctx || !this.sfxGain) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    const now = this.ctx.currentTime;

    // 1. Sub-bass dive (82Hz down to 36Hz) - tactile slide weight
    const subOsc = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(82, now);
    subOsc.frequency.exponentialRampToValueAtTime(36, now + 0.45);

    subGain.gain.setValueAtTime(0.40, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    subOsc.connect(subGain);
    subGain.connect(this.sfxGain);
    subOsc.start(now);
    subOsc.stop(now + 0.46);

    // 2. Ethereal Glass Chime tuned to slide index
    const chimeOsc = this.ctx.createOscillator();
    const chimeGain = this.ctx.createGain();
    const frequencies = [880, 987, 1046, 1174, 1318, 1396, 1567, 1760];
    const freq = frequencies[slideIdx % frequencies.length];

    chimeOsc.type = 'sine';
    chimeOsc.frequency.setValueAtTime(freq, now);

    chimeGain.gain.setValueAtTime(0.14, now);
    chimeGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.90);

    chimeOsc.connect(chimeGain);
    chimeGain.connect(this.sfxGain);
    chimeOsc.start(now);
    chimeOsc.stop(now + 0.92);
  }

  // Pure beach waves focus - other click sounds silenced
  public playSynapticSpark() {}
  public playShockwaveBurst() {}
  public playAmputationAlert(_isSevered: boolean) {}
  public playReticleLock() {}
  public setHydrostatTension(_elongationScale: number) {}

  public destroy() {
    if (this.waveAudio) {
      this.waveAudio.pause();
      this.waveAudio.src = '';
      this.waveAudio = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
