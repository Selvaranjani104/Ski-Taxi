(function () {
  class SoundManager {
    constructor() {
      this.ctx = null;
      this.enabled = true;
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
    }

    playTone(freq, duration, type = 'sine', volume = 0.12, slideTo = null) {
      if (!this.enabled) return;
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

      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + duration);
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
  }

  window.SkyAudio = new SoundManager();
})();
