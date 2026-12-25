// Pure Web Audio API retro-aerospace SFX synthesizer + mobile haptics (zero external audio files)

const CUE_NAMES = Object.freeze([
  'click',
  'tab',
  'countdown',
  'clamp',
  'launch',
  'stage_sep',
  'booster_land',
  'dock',
  'build',
  'refit',
  'scan',
  'rover',
  'tech',
  'fanfare',
  'warn',
  'error',
  'trophy',
  'event',
]);

class RetroAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.compressor = null;
    this.muted = false;
    this.hapticsEnabled = true;
    this._unlockInstalled = false;
  }

  getCueNames() {
    return CUE_NAMES;
  }

  installGlobalUnlock() {
    if (this._unlockInstalled || typeof window === 'undefined') return;
    this._unlockInstalled = true;
    const handler = () => {
      this.unlock();
    };
    window.addEventListener('pointerdown', handler, { passive: true, once: true });
    window.addEventListener('keydown', handler, { passive: true, once: true });
  }

  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        try {
          this.ctx = new AC();
          this.compressor = this.ctx.createDynamicsCompressor();
          this.compressor.threshold.setValueAtTime(-18, this.ctx.currentTime);
          this.compressor.knee.setValueAtTime(20, this.ctx.currentTime);
          this.compressor.ratio.setValueAtTime(8, this.ctx.currentTime);
          this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
          this.compressor.release.setValueAtTime(0.18, this.ctx.currentTime);

          this.master = this.ctx.createGain();
          this.master.gain.setValueAtTime(0.85, this.ctx.currentTime);
          this.master.connect(this.compressor);
          this.compressor.connect(this.ctx.destination);
        } catch {
          this.ctx = null;
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _out() {
    return this.master || (this.ctx ? this.ctx.destination : null);
  }

  setMuted(flag) {
    this.muted = Boolean(flag);
  }

  isMuted() {
    return this.muted;
  }

  setHaptics(flag) {
    this.hapticsEnabled = Boolean(flag);
  }

  isHaptics() {
    return this.hapticsEnabled;
  }

  haptic(pattern) {
    if (!this.hapticsEnabled) return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore vibration restrictions on desktop/iOS
    }
  }

  play(type) {
    // Tactile micro-haptics fire even when audio is muted if haptics remain enabled
    switch (type) {
      case 'launch':
        this.haptic([18, 24, 38]);
        break;
      case 'trophy':
        this.haptic([16, 30, 16, 30, 32]);
        break;
      case 'fanfare':
      case 'tech':
        this.haptic([14, 24, 22]);
        break;
      case 'dock':
      case 'booster_land':
      case 'clamp':
        this.haptic([15, 20, 15]);
        break;
      case 'build':
      case 'refit':
      case 'rover':
        this.haptic(12);
        break;
      case 'warn':
      case 'error':
        this.haptic([22, 28, 22]);
        break;
      default:
        break;
    }

    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    switch (type) {
      case 'click':
        this.tone(640, 860, 0.045, 'square', 0.038, now);
        break;
      case 'tab':
        this.tone(520, 740, 0.04, 'triangle', 0.05, now);
        this.tone(740, 980, 0.045, 'sine', 0.035, now + 0.025);
        break;
      case 'countdown':
        this.tone(880, 880, 0.07, 'sine', 0.06, now);
        break;
      case 'clamp':
        this.noiseBurst(0.08, 0.07, now, 1400, 320);
        this.tone(210, 110, 0.09, 'triangle', 0.07, now);
        break;
      case 'launch':
        this.noiseBurst(0.62, 0.11, now, 1100, 200);
        this.tone(95, 245, 0.5, 'sawtooth', 0.045, now);
        this.tone(190, 390, 0.36, 'triangle', 0.035, now + 0.08);
        break;
      case 'stage_sep':
        this.noiseBurst(0.12, 0.07, now, 1800, 480);
        this.tone(420, 260, 0.1, 'sawtooth', 0.045, now + 0.02);
        break;
      case 'booster_land':
        this.noiseBurst(0.22, 0.065, now, 850, 180);
        this.tone(300, 140, 0.16, 'sawtooth', 0.04, now);
        this.tone(523.25, 659.25, 0.12, 'triangle', 0.06, now + 0.16);
        break;
      case 'dock':
        this.noiseBurst(0.06, 0.05, now, 1200, 350);
        this.tone(330, 440, 0.08, 'triangle', 0.06, now + 0.02);
        this.tone(660, 880, 0.13, 'sine', 0.055, now + 0.1);
        break;
      case 'build':
        this.tone(240, 320, 0.07, 'square', 0.048, now);
        this.tone(360, 480, 0.09, 'square', 0.048, now + 0.07);
        break;
      case 'refit':
        this.tone(330, 440, 0.06, 'triangle', 0.055, now);
        this.tone(495, 660, 0.07, 'triangle', 0.055, now + 0.06);
        this.tone(740, 988, 0.11, 'sine', 0.05, now + 0.12);
        break;
      case 'scan':
        this.tone(720, 1340, 0.11, 'sine', 0.05, now);
        this.tone(1340, 960, 0.12, 'sine', 0.04, now + 0.12);
        this.tone(980, 1560, 0.14, 'triangle', 0.045, now + 0.24);
        break;
      case 'rover':
        this.tone(150, 210, 0.09, 'sawtooth', 0.042, now);
        this.tone(220, 310, 0.11, 'triangle', 0.05, now + 0.08);
        this.tone(440, 587.33, 0.1, 'sine', 0.045, now + 0.18);
        break;
      case 'tech':
        this.tone(440, 554.37, 0.08, 'triangle', 0.065, now);
        this.tone(554.37, 659.25, 0.08, 'triangle', 0.065, now + 0.08);
        this.tone(880, 1108.73, 0.2, 'sine', 0.07, now + 0.16);
        break;
      case 'fanfare':
        this.tone(523.25, 523.25, 0.09, 'triangle', 0.075, now);
        this.tone(659.25, 659.25, 0.09, 'triangle', 0.075, now + 0.09);
        this.tone(783.99, 783.99, 0.12, 'triangle', 0.085, now + 0.18);
        this.tone(1046.5, 1046.5, 0.24, 'triangle', 0.085, now + 0.30);
        break;
      case 'trophy':
        this.tone(587.33, 587.33, 0.08, 'triangle', 0.08, now);
        this.tone(739.99, 739.99, 0.08, 'triangle', 0.08, now + 0.08);
        this.tone(880, 880, 0.1, 'triangle', 0.085, now + 0.16);
        this.tone(1174.66, 1174.66, 0.28, 'sine', 0.09, now + 0.26);
        this.tone(880, 1174.66, 0.26, 'triangle', 0.05, now + 0.28);
        break;
      case 'event':
        this.tone(587.33, 880, 0.09, 'sine', 0.06, now);
        this.tone(880, 659.25, 0.11, 'triangle', 0.055, now + 0.1);
        break;
      case 'warn':
        this.tone(440, 320, 0.14, 'sawtooth', 0.055, now);
        this.tone(440, 320, 0.14, 'sawtooth', 0.055, now + 0.18);
        break;
      case 'error':
        this.tone(180, 120, 0.12, 'square', 0.05, now);
        break;
      default:
        break;
    }
  }

  tone(f1, f2, dur, wave, gainVal, startTime) {
    try {
      const out = this._out();
      if (!out) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(f1, startTime);
      if (f2 !== f1) osc.frequency.exponentialRampToValueAtTime(Math.max(40, f2), startTime + dur);
      gain.gain.setValueAtTime(gainVal, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
      osc.connect(gain);
      gain.connect(out);
      osc.start(startTime);
      osc.stop(startTime + dur + 0.01);
    } catch {
      // Ignore audio errors on restricted devices
    }
  }

  noiseBurst(dur, gainVal, startTime, freqStart = 900, freqEnd = 220) {
    try {
      const out = this._out();
      if (!out) return;
      const sampleRate = this.ctx.sampleRate;
      const len = Math.max(1, Math.floor(sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(freqStart, startTime);
      filter.frequency.exponentialRampToValueAtTime(Math.max(60, freqEnd), startTime + dur);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(gainVal, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      src.start(startTime);
    } catch {
      // Ignore audio errors
    }
  }
}

export const audio = new RetroAudio();
