// Cozy Web Audio synthesizer + generative lo-fi ambient space BGM

const CHORD_PROGRESSION = [
  [130.81, 164.81, 196.0, 246.94], // Cmaj7
  [110.0, 164.81, 196.0, 246.94],  // Am9
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [146.83, 196.0, 246.94, 293.66], // G6/D
];

const STAR_NOTES = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

class CozyAudio {
  constructor() {
    // mode: 'off' | 'sfx' | 'bgm'
    this.mode = 'off';
    this.enabled = false;
    this.bgmEnabled = false;
    this.ctx = null;
    this.lastLaserTime = 0;
    this.bgmTimer = null;
    this.chordIndex = 0;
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

  // Cycle: off -> bgm (BGM+SFX) -> sfx (SFX only) -> off
  cycleMode() {
    if (this.mode === 'off') {
      this.mode = 'bgm';
      this.enabled = true;
      this.bgmEnabled = true;
      this.ensureContext();
      this.startBgm();
      this.playChime(523.25, 0.14, 0.045);
    } else if (this.mode === 'bgm') {
      this.mode = 'sfx';
      this.enabled = true;
      this.bgmEnabled = false;
      this.stopBgm();
      this.playChime(440, 0.1, 0.04);
    } else {
      this.mode = 'off';
      this.enabled = false;
      this.bgmEnabled = false;
      this.stopBgm();
    }
    return this.mode;
  }

  toggle() {
    return this.cycleMode() !== 'off';
  }

  startBgm() {
    if (this.bgmTimer) return;
    this.playAmbientChord();
    this.bgmTimer = setInterval(() => {
      if (!this.bgmEnabled) return;
      this.playAmbientChord();
    }, 5200);
  }

  stopBgm() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  playAmbientChord() {
    if (!this.bgmEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = CHORD_PROGRESSION[this.chordIndex % CHORD_PROGRESSION.length];
    this.chordIndex++;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620, now);

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(0.028, now + 1.4);
    master.gain.linearRampToValueAtTime(0.022, now + 3.6);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 5.1);

    filter.connect(master);
    master.connect(ctx.destination);

    for (const freq of notes) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + 5.2);
    }

    // Soft distant starry bell pluck
    if (Math.random() < 0.72) {
      const delay = 1.2 + Math.random() * 2.2;
      const bellFreq = STAR_NOTES[Math.floor(Math.random() * STAR_NOTES.length)];
      setTimeout(() => {
        if (this.bgmEnabled) {
          this.playTone(bellFreq, 0.9, 0.015, 'triangle');
        }
      }, delay * 1000);
    }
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

  playLaser(isPlayer = false, isRailgun = false) {
    if (!this.enabled) return;
    const now = performance.now();
    if (now - this.lastLaserTime < (isPlayer ? 105 : 260)) return;
    this.lastLaserTime = now;
    if (isRailgun) {
      this.playTone(880, 0.14, 0.032, 'triangle', 260);
      return;
    }
    const base = isPlayer ? 520 : 340;
    this.playTone(base, 0.07, isPlayer ? 0.024 : 0.012, 'triangle', base * 0.62);
  }

  playExplosion(big = false) {
    if (!this.enabled) return;
    this.playTone(big ? 115 : 155, big ? 0.36 : 0.18, big ? 0.055 : 0.03, 'triangle', 45);
  }

  playBossHorn() {
    if (!this.enabled) return;
    this.playTone(130.81, 0.65, 0.055, 'sawtooth', 98.0);
    setTimeout(() => this.playTone(146.83, 0.7, 0.045, 'triangle', 110.0), 280);
  }

  playRaidVictory() {
    if (!this.enabled) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 0.34, 0.05, 'triangle'), idx * 105);
    });
  }

  playEmote() {
    if (!this.enabled) return;
    this.playTone(620, 0.08, 0.035, 'sine', 840);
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
