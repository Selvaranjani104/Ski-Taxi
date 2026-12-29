(function () {
  class SoundManager {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.sfxVolume = 0.8;
      this.musicVolume = 0.45;
      this.musicTimer = null;
      this.musicStep = 0;
      this.thrustOsc = null;
      this.thrustGain = null;
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    setEnabled(enabled) {
      this.enabled = Boolean(enabled);
      if (!this.enabled) {
        this.setThrust(false);
      }
    }

    setSfxVolume(vol) {
      this.sfxVolume = Math.max(0, Math.min(1, Number(vol)));
    }

    setMusicVolume(vol) {
      this.musicVolume = Math.max(0, Math.min(1, Number(vol)));
    }

    playTone(freq, duration, type = 'sine', volume = 0.12, slideTo = null) {
      if (!this.enabled || this.sfxVolume <= 0) return;
      this.init();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
      }

      const scaledVol = volume * this.sfxVolume;
      gain.gain.setValueAtTime(scaledVol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + duration);
    }

    setThrust(active) {
      if (!this.enabled || this.sfxVolume <= 0 || !active) {
        if (this.thrustGain && this.ctx) {
          this.thrustGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
        }
        return;
      }
      this.init();
      if (!this.ctx) return;
      if (!this.thrustOsc) {
        this.thrustOsc = this.ctx.createOscillator();
        this.thrustGain = this.ctx.createGain();
        this.thrustOsc.type = 'triangle';
        this.thrustOsc.frequency.value = 68;
        this.thrustGain.gain.value = 0.0001;
        this.thrustOsc.connect(this.thrustGain);
        this.thrustGain.connect(this.ctx.destination);
        this.thrustOsc.start();
      }
      this.thrustGain.gain.setTargetAtTime(0.06 * this.sfxVolume, this.ctx.currentTime, 0.04);
    }

    startMusic() {
      if (this.musicTimer) return;
      const notes = [261.63, 329.63, 392.0, 523.25, 392.0, 329.63];
      this.musicTimer = setInterval(() => {
        if (!this.enabled || this.musicVolume <= 0) return;
        this.init();
        if (!this.ctx) return;
        const freq = notes[this.musicStep % notes.length];
        this.musicStep += 1;

        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.045 * this.musicVolume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.45);
      }, 520);
    }

    stopMusic() {
      if (this.musicTimer) {
        clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
    }

    click() {
      this.playTone(540, 0.06, 'triangle', 0.08, 720);
    }

    pickup() {
      this.playTone(523.25, 0.12, 'sine', 0.12);
      setTimeout(() => this.playTone(659.25, 0.14, 'sine', 0.12), 70);
    }

    deliver() {
      this.playTone(523.25, 0.1, 'triangle', 0.13);
      setTimeout(() => this.playTone(659.25, 0.1, 'triangle', 0.13), 75);
      setTimeout(() => this.playTone(783.99, 0.22, 'triangle', 0.14), 150);
    }

    coin() {
      this.playTone(880, 0.08, 'sine', 0.1, 1320);
    }

    fuel() {
      this.playTone(340, 0.16, 'sine', 0.11, 620);
    }

    hit() {
      this.playTone(150, 0.22, 'sawtooth', 0.14, 55);
    }

    warning() {
      this.playTone(440, 0.1, 'square', 0.06, 380);
    }

    victory() {
      this.deliver();
      setTimeout(() => this.playTone(1046.5, 0.3, 'triangle', 0.14), 220);
    }

    gameover() {
      this.playTone(260, 0.2, 'sawtooth', 0.12, 140);
      setTimeout(() => this.playTone(140, 0.35, 'sawtooth', 0.12, 75), 180);
    }
  }

  window.SkyAudio = new SoundManager();
})();
