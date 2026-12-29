(function () {
  class CloudBackdrop {
    constructor(canvasId) {
      this.canvas = document.getElementById(canvasId);
      this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
      this.clouds = [];
      this.density = 'medium';
      this.running = false;
      this.lastTime = 0;
      this.rafId = null;

      if (this.canvas && this.ctx) {
        this.resize();
        window.addEventListener('resize', () => this.resize());
      }
    }

    setDensity(density) {
      this.density = density || 'medium';
      this.populate();
    }

    resize() {
      if (!this.canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.canvas.width = this.width * dpr;
      this.canvas.height = this.height * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.populate();
    }

    populate() {
      const counts = { low: 8, medium: 15, high: 24 };
      const count = counts[this.density] || 15;
      this.clouds = [];

      for (let i = 0; i < count; i++) {
        const layer = Math.random();
        this.clouds.push({
          x: Math.random() * (this.width + 300) - 150,
          y: Math.random() * (this.height * 0.88),
          scale: 0.55 + layer * 1.15,
          speed: 10 + layer * 24,
          alpha: 0.35 + layer * 0.45,
          puffs: 3 + Math.floor(Math.random() * 3)
        });
      }
    }

    drawCloud(cloud) {
      const ctx = this.ctx;
      ctx.save();
      ctx.translate(cloud.x, cloud.y);
      ctx.scale(cloud.scale, cloud.scale);
      ctx.fillStyle = `rgba(255, 255, 255, ${cloud.alpha})`;

      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.arc(28, -10, 34, 0, Math.PI * 2);
      ctx.arc(62, -4, 28, 0, Math.PI * 2);
      ctx.arc(84, 8, 22, 0, Math.PI * 2);
      ctx.arc(-26, 8, 22, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    start() {
      if (this.running || !this.ctx) return;
      this.running = true;
      this.lastTime = performance.now();
      const loop = (now) => {
        if (!this.running) return;
        const dt = Math.min((now - this.lastTime) / 1000, 0.05);
        this.lastTime = now;
        this.update(dt);
        this.render();
        this.rafId = requestAnimationFrame(loop);
      };
      this.rafId = requestAnimationFrame(loop);
    }

    stop() {
      this.running = false;
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    update(dt) {
      for (const cloud of this.clouds) {
        cloud.x += cloud.speed * dt;
        if (cloud.x - 120 > this.width) {
          cloud.x = -180;
          cloud.y = Math.random() * (this.height * 0.88);
        }
      }
    }

    render() {
      this.ctx.clearRect(0, 0, this.width, this.height);
      for (const cloud of this.clouds) {
        this.drawCloud(cloud);
      }
    }
  }

  window.CloudBackdrop = CloudBackdrop;
})();
