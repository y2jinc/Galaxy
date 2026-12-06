// Gentle, low-fatigue Web Audio synthesizer for cozy space feedback

class CozyAudio {
  constructor() {
    this.enabled = false;
    this.ctx = null;
    this.lastLaserTime = 0;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.ensureContext();
      this.playChime(523.25, 0.12, 0.05);
    }
    return this.enabled;
  }

  playTone(freq, duration = 0.1, volume = 0.04, type = 'sine', slideTo = null) {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playChime(freq = 587.33, duration = 0.18, volume = 0.05) {
    this.playTone(freq, duration, volume, 'triangle');
  }

  playLaser(isPlayer = false) {
    if (!this.enabled) return;
    const now = performance.now();
    if (now - this.lastLaserTime < (isPlayer ? 110 : 260)) return;
    this.lastLaserTime = now;
    const base = isPlayer ? 520 : 340;
    this.playTone(base, 0.07, isPlayer ? 0.025 : 0.012, 'triangle', base * 0.62);
  }

  playLoot() {
    if (!this.enabled) return;
    this.playTone(587.33, 0.11, 0.04, 'sine');
    setTimeout(() => this.playTone(880, 0.14, 0.035, 'sine'), 70);
  }

  playBeacon(isDistress = false) {
    if (!this.enabled) return;
    if (isDistress) {
      this.playTone(440, 0.18, 0.055, 'triangle');
      setTimeout(() => this.playTone(349.23, 0.22, 0.05, 'triangle'), 160);
    } else {
      this.playTone(523.25, 0.15, 0.045, 'sine');
      setTimeout(() => this.playTone(659.25, 0.2, 0.045, 'sine'), 120);
    }
  }

  playSkill() {
    if (!this.enabled) return;
    this.playTone(392, 0.2, 0.05, 'triangle', 784);
  }

  playWarpStart() {
    if (!this.enabled) return;
    this.playTone(261.63, 0.35, 0.05, 'sine', 392);
  }

  playWarpComplete() {
    if (!this.enabled) return;
    [523.25, 659.25, 783.99].forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 0.25, 0.045, 'triangle'), idx * 80);
    });
  }

  playAlert() {
    if (!this.enabled) return;
    this.playTone(493.88, 0.14, 0.045, 'sine');
    setTimeout(() => this.playTone(493.88, 0.14, 0.035, 'sine'), 190);
  }

  playSell() {
    if (!this.enabled) return;
    this.playTone(659.25, 0.1, 0.045, 'triangle');
    setTimeout(() => this.playTone(987.77, 0.18, 0.045, 'triangle'), 85);
  }
}

export const audio = new CozyAudio();
