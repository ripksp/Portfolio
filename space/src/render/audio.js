// Pure Web Audio API retro chiptune SFX synthesizer (no external audio files)

class RetroAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(flag) {
    this.muted = Boolean(flag);
  }

  play(type) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    switch (type) {
      case 'click':
        this.tone(620, 820, 0.05, 'square', 0.04, now);
        break;
      case 'build':
        this.tone(240, 320, 0.07, 'square', 0.05, now);
        this.tone(360, 480, 0.09, 'square', 0.05, now + 0.07);
        break;
      case 'fanfare':
        this.tone(523.25, 523.25, 0.09, 'triangle', 0.08, now);
        this.tone(659.25, 659.25, 0.09, 'triangle', 0.08, now + 0.09);
        this.tone(783.99, 783.99, 0.12, 'triangle', 0.09, now + 0.18);
        this.tone(1046.5, 1046.5, 0.24, 'triangle', 0.09, now + 0.30);
        break;
      case 'warn':
        this.tone(440, 320, 0.14, 'sawtooth', 0.06, now);
        this.tone(440, 320, 0.14, 'sawtooth', 0.06, now + 0.18);
        break;
      case 'error':
        this.tone(180, 120, 0.12, 'square', 0.05, now);
        break;
      case 'launch':
        this.noiseBurst(0.55, 0.1, now);
        this.tone(120, 260, 0.45, 'sawtooth', 0.04, now);
        break;
      default:
        break;
    }
  }

  tone(f1, f2, dur, wave, gainVal, startTime) {
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(f1, startTime);
      if (f2 !== f1) osc.frequency.exponentialRampToValueAtTime(Math.max(40, f2), startTime + dur);
      gain.gain.setValueAtTime(gainVal, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + dur + 0.01);
    } catch {
      // Ignore audio errors on restricted devices
    }
  }

  noiseBurst(dur, gainVal, startTime) {
    try {
      const sampleRate = this.ctx.sampleRate;
      const len = Math.floor(sampleRate * dur);
      const buf = this.ctx.createBuffer(1, len, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, startTime);
      filter.frequency.exponentialRampToValueAtTime(220, startTime + dur);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(gainVal, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(startTime);
    } catch {
      // Ignore audio errors
    }
  }
}

export const audio = new RetroAudio();
