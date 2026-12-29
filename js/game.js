(function () {
  const DIFFICULTY_PRESETS = {
    casual: { gravity: 230, thrust: 480, fuelDrain: 3.2, stormCount: 2, maxLandingVy: 175 },
    standard: { gravity: 280, thrust: 540, fuelDrain: 4.5, stormCount: 3, maxLandingVy: 145 },
    ace: { gravity: 330, thrust: 600, fuelDrain: 5.8, stormCount: 5, maxLandingVy: 120 }
  };

  const LEVEL_CONFIGS = {
    2: { storms: 2, birds: 2, barriers: 1, wind: 45, speedMult: 1.0 },
    3: { storms: 3, birds: 3, barriers: 2, wind: 60, speedMult: 1.15 },
    4: { storms: 4, birds: 4, barriers: 2, wind: 75, speedMult: 1.3 },
    5: { storms: 5, birds: 5, barriers: 3, wind: 90, speedMult: 1.45 }
  };

  class SkyTaxiGame {
    constructor(canvasId, callbacks = {}) {
      this.canvas = document.getElementById(canvasId);
      this.ctx = this.canvas.getContext('2d');
      this.callbacks = callbacks;

      this.keys = new Set();
      this.running = false;
      this.paused = false;
      this.rafId = null;
      this.lastTime = 0;

      this.width = window.innerWidth;
      this.height = window.innerHeight;

      this.hudScore = document.getElementById('hud-score');
      this.hudLevel = document.getElementById('hud-level');
      this.hudTimer = document.getElementById('hud-timer');
      this.hudTrips = document.getElementById('hud-trips');
      this.hudFuelBar = document.getElementById('hud-fuel-bar');
      this.hudHull = document.getElementById('hud-hull');
      this.hudPassengerText = document.getElementById('hud-passenger-text');
      this.missionTip = document.getElementById('mission-tip');

      this.bindInputs();
      this.resize();
      window.addEventListener('resize', () => this.resize());
    }

    bindInputs() {
      window.addEventListener('keydown', (e) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', ' '].includes(e.key)) {
          if (this.running) e.preventDefault();
        }
        this.keys.add(e.key.toLowerCase());
        if (e.key === ' ') this.keys.add('space');
      });

      window.addEventListener('keyup', (e) => {
        this.keys.delete(e.key.toLowerCase());
        if (e.key === ' ') this.keys.delete('space');
      });

      document.querySelectorAll('.touch-btn').forEach((btn) => {
        const key = btn.getAttribute('data-key').toLowerCase();
        const press = (e) => {
          e.preventDefault();
          this.keys.add(key);
        };
        const release = (e) => {
          e.preventDefault();
          this.keys.delete(key);
        };
        btn.addEventListener('touchstart', press, { passive: false });
        btn.addEventListener('touchend', release, { passive: false });
        btn.addEventListener('touchcancel', release, { passive: false });
        btn.addEventListener('mousedown', press);
        btn.addEventListener('mouseup', release);
        btn.addEventListener('mouseleave', release);
      });
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.canvas.width = this.width * dpr;
      this.canvas.height = this.height * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (this.running) {
        this.layoutPlatforms();
      }
    }

    start(settings = {}) {
      this.settings = settings;
      this.preset = DIFFICULTY_PRESETS[settings.difficulty] || DIFFICULTY_PRESETS.standard;

      this.score = 0;
      this.trips = 0;
      this.level = settings.startLevel || 1;
      this.elapsedTime = 0;
      this.timeRemaining = 90 + (this.level - 1) * 20;
      this.fuel = 100;
      this.hull = 3;
      this.invulnTimer = 0;
      this.shakeTimer = 0;
      this.damageFlash = 0;
      this.windForce = 0;
      this.windTimer = 0;
      this.levelDeliveries = 0;
      this.rainDrops = [];
      this.paused = false;

      this.particles = [];
      this.floatingTexts = [];
      this.collectibles = [];
      this.storms = [];
      this.birds = [];
      this.barriers = [];
      this.bgClouds = [];
      this.floatingIslands = [];

      this.layoutPlatforms();
      this.resetTaxi();
      this.spawnClouds(settings.clouds || 'medium');
      this.spawnFloatingIslands();
      this.spawnStorms(this.level === 1 ? 1 : this.preset.stormCount);
      this.spawnCollectibles(5);
      this.spawnPassenger();
      this.updateMissionTip();

      this.updateHUD();
      window.SkyAudio.startMusic();
      this.running = true;
      this.lastTime = performance.now();

      if (this.rafId) cancelAnimationFrame(this.rafId);
      const loop = (now) => {
        if (!this.running) return;
        const dt = Math.min((now - this.lastTime) / 1000, 0.04);
        this.lastTime = now;
        if (!this.paused) {
          this.update(dt);
        }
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

    setPaused(paused) {
      this.paused = Boolean(paused);
      if (this.paused) {
        window.SkyAudio.setThrust(false);
      }
    }

    layoutPlatforms() {
      const w = this.width;
      const h = this.height;
      const padW = this.level >= 4
        ? Math.max(82, Math.min(115, w * 0.11))
        : Math.max(105, Math.min(145, w * 0.15));
      if (this.level === 1) {
        this.platforms = [
          { id: 0, name: 'CLOUD CITY A', x: w * 0.24 - padW / 2, y: h * 0.72, w: padW, h: 18 },
          { id: 1, name: 'CLOUD CITY B', x: w * 0.76 - padW / 2, y: h * 0.56, w: padW, h: 18 }
        ];
        return;
      }
      this.platforms = [
        { id: 0, name: 'SKYPORT', x: w * 0.12 - padW / 2, y: h * 0.78, w: padW, h: 18, baseX: w * 0.12 - padW / 2, moveAmp: 0 },
        { id: 1, name: 'CLOUD 9', x: w * 0.48 - padW / 2, y: h * 0.62, w: padW, h: 18, baseX: w * 0.48 - padW / 2, moveAmp: this.level >= 3 ? 45 : 0 },
        { id: 2, name: 'BEACON', x: w * 0.84 - padW / 2, y: h * 0.74, w: padW, h: 18, baseX: w * 0.84 - padW / 2, moveAmp: 0 },
        { id: 3, name: 'SUMMIT', x: w * 0.25 - padW / 2, y: h * 0.36, w: padW, h: 18, baseX: w * 0.25 - padW / 2, moveAmp: this.level >= 3 ? 35 : 0 },
        { id: 4, name: 'APEX', x: w * 0.72 - padW / 2, y: h * 0.32, w: padW, h: 18, baseX: w * 0.72 - padW / 2, moveAmp: 0 }
      ];
    }

    updateMissionTip() {
      if (!this.missionTip) return;
      if (this.level === 1) {
        this.missionTip.hidden = false;
        this.missionTip.textContent = this.taxi.carrying
          ? 'Fly gently to CLOUD CITY B and land slowly to drop off!'
          : 'Use W/↑/Space to thrust & A/D/←/→ to steer. Pick up the passenger!';
      } else if (this.level === 2) {
        this.missionTip.hidden = false;
        const dir = this.windForce >= 0 ? '→' : '←';
        this.missionTip.textContent = `Windy Sky (${this.levelDeliveries}/2 deliveries) • Wind ${dir} ${Math.abs(Math.round(this.windForce))}`;
      } else if (this.level === 3) {
        this.missionTip.hidden = false;
        this.missionTip.textContent = `Sky Highway (${this.levelDeliveries}/3 deliveries) • Watch moving pads!`;
      } else if (this.level === 4) {
        this.missionTip.hidden = false;
        const dir = this.windForce >= 0 ? '→' : '←';
        this.missionTip.textContent = `Storm Valley (${this.levelDeliveries}/4 deliveries) • Strong Wind ${dir}`;
      } else if (this.level >= 5) {
        this.missionTip.hidden = false;
        this.missionTip.textContent = `Sky Kingdom (${this.levelDeliveries}/5 deliveries) • Final Mission!`;
      } else {
        this.missionTip.hidden = true;
      }
    }

    advanceToLevel2() {
      this.level = this.level === 1 ? 2 : this.level + 1;
      this.levelDeliveries = 0;
      this.timeRemaining = 90 + (this.level - 1) * 20;
      this.fuel = Math.max(this.fuel, 75);
      const cfg = LEVEL_CONFIGS[Math.min(5, this.level)] || LEVEL_CONFIGS[5];
      this.windForce = this.level >= 2 ? cfg.wind : 0;
      this.paused = false;
      this.layoutPlatforms();
      this.spawnStorms(cfg.storms);
      this.spawnBirds(cfg.birds, cfg.speedMult);
      this.spawnBarriers(cfg.barriers, cfg.speedMult);
      this.spawnPassenger();
      this.updateMissionTip();
      this.updateHUD();
    }

    spawnBirds(count, speedMult = 1) {
      this.birds = [];
      for (let i = 0; i < count; i++) {
        const dir = Math.random() > 0.5 ? 1 : -1;
        this.birds.push({
          x: Math.random() * this.width,
          y: 95 + Math.random() * (this.height * 0.6),
          vx: dir * (75 + Math.random() * 55) * speedMult,
          wing: Math.random() * Math.PI * 2
        });
      }
    }

    spawnBarriers(count, speedMult = 1) {
      this.barriers = [];
      for (let i = 0; i < count; i++) {
        this.barriers.push({
          x: this.width * (0.3 + (i * 0.25) % 0.5),
          baseY: this.height * 0.45,
          y: this.height * 0.45,
          w: 16,
          h: 64,
          phase: i * 1.7,
          speed: 1.8 * speedMult
        });
      }
    }

    resetTaxi() {
      const startPad = this.platforms[0];
      this.taxi = {
        x: startPad.x + startPad.w / 2,
        y: startPad.y - 22,
        vx: 0,
        vy: 0,
        w: 48,
        h: 26,
        tilt: 0,
        thrusting: false,
        landed: true,
        carrying: false,
        targetPadId: null,
        pickupPadId: null
      };
    }

    spawnClouds(density) {
      const count = density === 'low' ? 6 : density === 'high' ? 16 : 10;
      this.bgClouds = [];
      for (let i = 0; i < count; i++) {
        this.bgClouds.push({
          x: Math.random() * this.width,
          y: Math.random() * (this.height * 0.8),
          scale: 0.5 + Math.random() * 0.9,
          speed: 8 + Math.random() * 16,
          alpha: 0.25 + Math.random() * 0.35
        });
      }
    }

    spawnFloatingIslands() {
      this.floatingIslands = [
        { x: this.width * 0.16, y: this.height * 0.48, w: 92, bob: 0.4, speed: 1.4 },
        { x: this.width * 0.56, y: this.height * 0.25, w: 76, bob: 2.1, speed: 1.1 },
        { x: this.width * 0.86, y: this.height * 0.52, w: 84, bob: 3.7, speed: 1.3 }
      ];
    }

    spawnStorms(count) {
      this.storms = [];
      for (let i = 0; i < count; i++) {
        this.storms.push({
          x: Math.random() * this.width,
          y: 110 + Math.random() * (this.height * 0.55),
          r: 36 + Math.random() * 14,
          vx: (Math.random() > 0.5 ? 1 : -1) * (28 + Math.random() * 32),
          pulse: Math.random() * Math.PI * 2
        });
      }
    }

    spawnCollectibles(count) {
      while (this.collectibles.length < count) {
        const isFuel = Math.random() < 0.35;
        this.collectibles.push({
          x: 60 + Math.random() * (this.width - 120),
          y: 100 + Math.random() * (this.height - 220),
          type: isFuel ? 'fuel' : 'coin',
          bob: Math.random() * Math.PI * 2
        });
      }
    }

    spawnPassenger() {
      const pad = this.platforms[Math.floor(Math.random() * this.platforms.length)];
      this.taxi.carrying = false;
      this.taxi.pickupPadId = pad.id;
      this.taxi.targetPadId = null;
      this.hudPassengerText.textContent = `Pick up at ${pad.name}`;
    }

    assignDestination(fromPadId) {
      const choices = this.platforms.filter((p) => p.id !== fromPadId);
      const dest = choices[Math.floor(Math.random() * choices.length)];
      this.taxi.carrying = true;
      this.taxi.pickupPadId = null;
      this.taxi.targetPadId = dest.id;
      this.hudPassengerText.textContent = `Deliver to ${dest.name}`;
    }

    emitParticles(x, y, color, count = 4, speed = 80) {
      if (this.particles.length > 120) return;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const mag = Math.random() * speed;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * mag,
          vy: Math.sin(angle) * mag,
          life: 0.35 + Math.random() * 0.35,
          maxLife: 0.7,
          size: 2.5 + Math.random() * 3.5,
          color
        });
      }
    }

    update(dt) {
      this.elapsedTime += dt;
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (this.timeRemaining <= 0) {
        this.endGame('Mission time expired!');
        return;
      }
      const t = this.taxi;
      const up = this.keys.has('arrowup') || this.keys.has('w') || this.keys.has('space');
      const left = this.keys.has('arrowleft') || this.keys.has('a');
      const right = this.keys.has('arrowright') || this.keys.has('d');

      if (this.invulnTimer > 0) this.invulnTimer -= dt;
      if (this.shakeTimer > 0) this.shakeTimer -= dt;
      if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 2.5);

      t.thrusting = up && this.fuel > 0;
      window.SkyAudio.setThrust(t.thrusting);
      if (t.thrusting) {
        if (t.landed) {
          // Takeoff burst animation
          t.landed = false;
          t.warnedPad = false;
          t.vy = -85;
          this.emitParticles(t.x, t.y + t.h / 2 + 4, '#ffffff', 12, 95);
        }
        t.vy -= this.preset.thrust * dt;
        this.fuel = Math.max(0, this.fuel - this.preset.fuelDrain * dt);
        // Main downward exhaust plume
        this.emitParticles(t.x - 10, t.y + t.h / 2 + 4, '#fbbf24', 2, 65);
        this.emitParticles(t.x + 10, t.y + t.h / 2 + 4, '#f97316', 2, 65);
      }

      const horizAccel = 420;
      if (left) {
        t.vx -= horizAccel * dt;
        this.emitParticles(t.x + t.w / 2, t.y, '#e0f2fe', 1, 35);
      } else if (right) {
        t.vx += horizAccel * dt;
        this.emitParticles(t.x - t.w / 2, t.y, '#e0f2fe', 1, 35);
      }

      // Smooth directional rotation based on horizontal velocity & input
      const targetTilt = Math.max(-0.3, Math.min(0.3, (t.vx / 260) * 0.28));
      t.tilt += (targetTilt - t.tilt) * Math.min(1, dt * 10);

      // Wind force with smooth gusts on Level 2+
      if (this.level >= 2) {
        this.windTimer += dt;
        if (this.windTimer > 6) {
          this.windTimer = 0;
          this.windForce = (this.windForce >= 0 ? -1 : 1) * (40 + this.level * 10);
          this.updateMissionTip();
        }
        const gust = Math.sin(this.elapsedTime * 1.3) * 18;
        t.vx += (this.windForce + gust) * dt;
      }

      // Gravity and smooth aerodynamic deceleration
      t.vy += this.preset.gravity * dt;
      t.vx *= Math.pow(0.28, dt);
      t.vy *= Math.pow(0.75, dt);

      t.x += t.vx * dt;
      t.y += t.vy * dt;

      // Playable boundary restrictions
      const marginX = 32;
      const minY = 72;
      const maxY = this.height - 28;
      if (t.x < marginX) {
        t.x = marginX;
        t.vx = Math.max(0, -t.vx * 0.35);
      } else if (t.x > this.width - marginX) {
        t.x = this.width - marginX;
        t.vx = Math.min(0, -t.vx * 0.35);
      }

      if (t.y < minY) {
        t.y = minY;
        t.vy = Math.max(0, -t.vy * 0.25);
      } else if (t.y > maxY) {
        t.y = maxY;
        t.vy = Math.min(0, -t.vy * 0.4);
      }

      // Platform collisions & safe landing zones
      t.landed = false;
      for (const pad of this.platforms) {
        if (pad.moveAmp) {
          pad.x = pad.baseX + Math.sin(this.elapsedTime * 1.4 + pad.id) * pad.moveAmp;
        }
        const halfW = t.w / 2;
        const halfH = t.h / 2;
        const withinX = t.x + halfW > pad.x && t.x - halfW < pad.x + pad.w;
        const bottom = t.y + halfH;
        const top = t.y - halfH;

        // Top landing zone
        if (withinX && t.vy >= 0 && bottom >= pad.y && bottom <= pad.y + 18) {
          if (t.vy > this.preset.maxLandingVy) {
            this.damageHull('Hard landing!');
            t.vy = -130;
            this.emitParticles(t.x, pad.y, '#ef4444', 12, 120);
          } else {
            t.y = pad.y - halfH;
            t.vy = 0;
            t.vx *= 0.82;
            t.tilt *= 0.6;
            t.landed = true;
            // Refuel at platform fuel station
            if (this.fuel < 100) {
              this.fuel = Math.min(100, this.fuel + 18 * dt);
            }
            this.handlePadLanding(pad);
          }
        } else if (withinX && t.vy < 0 && top <= pad.y + pad.h && top >= pad.y) {
          // Underside bump
          t.y = pad.y + pad.h + halfH;
          t.vy = Math.abs(t.vy) * 0.4;
        } else if (bottom > pad.y + 4 && top < pad.y + pad.h - 2) {
          // Left/Right side collision
          if (t.x + halfW > pad.x && t.x < pad.x && t.vx > 0) {
            t.x = pad.x - halfW;
            t.vx = -Math.abs(t.vx) * 0.45;
          } else if (t.x - halfW < pad.x + pad.w && t.x > pad.x + pad.w && t.vx < 0) {
            t.x = pad.x + pad.w + halfW;
            t.vx = Math.abs(t.vx) * 0.45;
          }
        }
      }

      // Collectibles
      for (let i = this.collectibles.length - 1; i >= 0; i--) {
        const c = this.collectibles[i];
        c.bob += dt * 3;
        const dx = t.x - c.x;
        const dy = t.y - c.y;
        if (dx * dx + dy * dy < 32 * 32) {
          if (c.type === 'coin') {
            this.score += 25;
            window.SkyAudio.coin();
            this.emitParticles(c.x, c.y, '#fbbf24', 10, 110);
          } else {
            this.fuel = Math.min(100, this.fuel + 32);
            window.SkyAudio.fuel();
            this.emitParticles(c.x, c.y, '#10b981', 10, 110);
          }
          this.collectibles.splice(i, 1);
          this.spawnCollectibles(5);
        }
      }

      // Storms
      for (const s of this.storms) {
        s.x += s.vx * dt;
        s.pulse += dt * 4;
        if (s.x < -60) s.x = this.width + 60;
        if (s.x > this.width + 60) s.x = -60;

        const dx = t.x - s.x;
        const dy = t.y - s.y;
        const distSq = dx * dx + dy * dy;
        // Turbulence zone around storm clouds
        if (distSq < (s.r + 65) * (s.r + 65)) {
          t.vy += (Math.random() - 0.5) * 120 * dt;
          t.vx += (Math.random() - 0.5) * 90 * dt;
        }
        if (this.invulnTimer <= 0 && distSq < (s.r + 18) * (s.r + 18)) {
          this.damageHull('Struck by a storm cloud!');
          this.emitParticles(t.x, t.y, '#38bdf8', 12, 140);
        }
      }

      // Flying birds
      for (const b of this.birds) {
        b.x += b.vx * dt;
        b.wing += dt * 12;
        if (b.x < -30) b.x = this.width + 30;
        if (b.x > this.width + 30) b.x = -30;

        if (this.invulnTimer <= 0 && Math.hypot(t.x - b.x, t.y - b.y) < 26) {
          this.damageHull('Collided with a sky bird!');
          this.emitParticles(t.x, t.y, '#f59e0b', 10, 120);
        }
      }

      // Moving barriers
      for (const bar of this.barriers) {
        bar.phase += dt * bar.speed;
        bar.y = bar.baseY + Math.sin(bar.phase) * 75;

        const halfW = t.w / 2;
        const halfH = t.h / 2;
        if (
          this.invulnTimer <= 0 &&
          t.x + halfW > bar.x - bar.w / 2 &&
          t.x - halfW < bar.x + bar.w / 2 &&
          t.y + halfH > bar.y - bar.h / 2 &&
          t.y - halfH < bar.y + bar.h / 2
        ) {
          this.damageHull('Hit a moving sky barrier!');
          this.emitParticles(t.x, t.y, '#ef4444', 12, 130);
        }
      }

      // Background clouds
      for (const c of this.bgClouds) {
        c.x += c.speed * dt;
        if (c.x - 100 > this.width) {
          c.x = -140;
          c.y = Math.random() * (this.height * 0.8);
        }
      }

      // Floating islands
      for (const isl of this.floatingIslands) {
        isl.bob += dt * isl.speed;
      }

      // Particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }

      // Floating pickup/delivery texts
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.y -= 32 * dt;
        ft.life -= dt;
        if (ft.life <= 0) this.floatingTexts.splice(i, 1);
      }

      if (this.fuel <= 0 && Math.abs(t.vy) < 1 && Math.abs(t.vx) < 1) {
        this.endGame('Out of fuel!');
      }

      this.updateHUD();
    }

    handlePadLanding(pad) {
      if (!this.taxi.carrying && this.taxi.pickupPadId === pad.id) {
        this.taxi.carrying = true;
        this.taxi.pickupPadId = null;
        const accurate = this.taxi.vy <= this.preset.maxLandingVy * 0.5;
        const bonus = accurate ? 30 : 0;
        this.score += 25 + bonus;
        window.SkyAudio.pickup();
        this.emitParticles(pad.x + pad.w / 2, pad.y, '#38bdf8', 14, 105);
        this.floatingTexts.push({
          x: pad.x + pad.w / 2,
          y: pad.y - 24,
          text: accurate ? 'BOARDED! +$55' : 'BOARDED! +$25',
          color: '#0ea5e9',
          life: 1.0
        });
        this.assignDestination(pad.id);
        this.updateMissionTip();
      } else if (this.taxi.carrying && this.taxi.targetPadId === pad.id) {
        this.trips += 1;
        this.levelDeliveries += 1;
        const accurate = this.taxi.vy <= this.preset.maxLandingVy * 0.5;
        const reward = 100 + (accurate ? 30 : 0);
        this.score += reward;
        this.fuel = Math.min(100, this.fuel + 15);
        window.SkyAudio.deliver();
        this.emitParticles(pad.x + pad.w / 2, pad.y, '#10b981', 18, 130);
        this.floatingTexts.push({
          x: pad.x + pad.w / 2,
          y: pad.y - 26,
          text: accurate ? `+$${reward} PERFECT!` : `+$${reward} DELIVERED!`,
          color: '#10b981',
          life: 1.25
        });

        if (
          this.level === 1 ||
          (this.level === 2 && this.levelDeliveries >= 2) ||
          (this.level === 3 && this.levelDeliveries >= 3) ||
          (this.level === 4 && this.levelDeliveries >= 4) ||
          (this.level >= 5 && this.levelDeliveries >= 5)
        ) {
          if (this.level === 3) this.score += 150;
          if (this.level === 4) this.score += 200;
          if (this.level >= 5) this.score += 300;
          const stars = this.hull === 3 && this.timeRemaining >= 35 ? 3 : this.hull >= 2 ? 2 : 1;
          window.SkyAudio.setThrust(false);
          window.SkyAudio.victory();
          this.emitParticles(pad.x + pad.w / 2, pad.y - 10, '#fbbf24', 24, 160);
          this.paused = true;
          this.updateHUD();
          if (this.callbacks.onLevelComplete) {
            this.callbacks.onLevelComplete(this.score, this.elapsedTime, this.level, stars);
          }
          return;
        }

        if (this.level > 2) {
          this.level = 3 + Math.floor((this.trips - 3) / 3);
        }
        this.spawnPassenger();
        this.updateMissionTip();
      } else if (this.taxi.carrying && this.taxi.targetPadId !== pad.id && !this.taxi.warnedPad) {
        const dest = this.platforms.find((p) => p.id === this.taxi.targetPadId);
        const destName = dest ? dest.name : 'destination';
        this.taxi.warnedPad = true;
        this.floatingTexts.push({ x: pad.x + pad.w / 2, y: pad.y - 24, text: `GO TO ${destName}!`, color: '#f59e0b', life: 1.1 });
      }
    }

    damageHull(reason) {
      if (this.invulnTimer > 0) return;
      this.hull -= 1;
      this.score = Math.max(0, this.score - 20);
      this.invulnTimer = 1.6;
      this.shakeTimer = 0.28;
      this.damageFlash = 0.45;
      this.floatingTexts.push({ x: this.taxi.x, y: this.taxi.y - 24, text: '-1 HULL -$20', color: '#ef4444', life: 0.9 });
      window.SkyAudio.hit();
      if (this.hull <= 0) {
        this.endGame(reason);
      }
    }

    endGame(reason) {
      window.SkyAudio.setThrust(false);
      window.SkyAudio.stopMusic();
      window.SkyAudio.gameover();
      this.stop();
      this.updateHUD();
      if (this.callbacks.onGameOver) {
        this.callbacks.onGameOver(this.score, this.trips, reason);
      }
    }

    updateHUD() {
      this.hudScore.textContent = `$${this.score}`;
      if (this.hudLevel) this.hudLevel.textContent = String(this.level);
      if (this.hudTimer) {
        const mins = Math.floor(this.timeRemaining / 60);
        const secs = Math.floor(this.timeRemaining % 60);
        this.hudTimer.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        this.hudTimer.style.color = this.timeRemaining <= 15 ? '#ef4444' : '';
      }
      this.hudTrips.textContent = String(this.trips);
      this.hudFuelBar.style.width = `${Math.round(this.fuel)}%`;
      this.hudFuelBar.style.opacity = this.fuel < 25 && Math.floor(this.elapsedTime * 6) % 2 === 0 ? '0.45' : '1';
      this.hudHull.textContent = '♥'.repeat(Math.max(0, this.hull)) + '♡'.repeat(Math.max(0, 3 - this.hull));
    }

    render() {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;

      ctx.save();
      if (this.shakeTimer > 0) {
        const mag = 6 * (this.shakeTimer / 0.28);
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      // Sky gradient (Golden skies on Level 5, dark storm skies on Level 4)
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      if (this.level >= 5) {
        grad.addColorStop(0, '#b45309');
        grad.addColorStop(0.5, '#f59e0b');
        grad.addColorStop(1, '#fef3c7');
      } else if (this.level === 4) {
        grad.addColorStop(0, '#0f172a');
        grad.addColorStop(0.55, '#1e293b');
        grad.addColorStop(1, '#334155');
      } else {
        grad.addColorStop(0, '#0284c7');
        grad.addColorStop(0.55, '#38bdf8');
        grad.addColorStop(1, '#e0f2fe');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Animated rain on Level 4 only
      if (this.level === 4) {
        ctx.save();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        const windTilt = this.windForce * 0.08;
        for (let i = 0; i < 65; i++) {
          const rx = ((i * 97 + this.elapsedTime * (140 + windTilt * 10)) % (w + 80)) - 40;
          const ry = (i * 53 + this.elapsedTime * 520) % h;
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx + windTilt, ry + 14);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Sun with soft halo
      ctx.save();
      const sunX = w * 0.85;
      const sunY = h * 0.16;
      const halo = ctx.createRadialGradient(sunX, sunY, 20, sunX, sunY, 120);
      halo.addColorStop(0, 'rgba(254, 243, 199, 0.9)');
      halo.addColorStop(1, 'rgba(254, 243, 199, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 120, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Layered parallax mountains
      ctx.save();
      ctx.fillStyle = 'rgba(14, 116, 144, 0.25)';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h * 0.78);
      ctx.lineTo(w * 0.18, h * 0.62);
      ctx.lineTo(w * 0.36, h * 0.74);
      ctx.lineTo(w * 0.58, h * 0.56);
      ctx.lineTo(w * 0.8, h * 0.72);
      ctx.lineTo(w, h * 0.6);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h * 0.85);
      ctx.lineTo(w * 0.24, h * 0.72);
      ctx.lineTo(w * 0.45, h * 0.83);
      ctx.lineTo(w * 0.68, h * 0.68);
      ctx.lineTo(w * 0.9, h * 0.82);
      ctx.lineTo(w, h * 0.76);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Floating islands
      for (const isl of this.floatingIslands) {
        const iy = isl.y + Math.sin(isl.bob) * 6;
        ctx.save();
        // Rocky underside
        ctx.fillStyle = 'rgba(100, 116, 139, 0.55)';
        ctx.beginPath();
        ctx.moveTo(isl.x - isl.w / 2, iy);
        ctx.lineTo(isl.x + isl.w / 2, iy);
        ctx.lineTo(isl.x + isl.w * 0.22, iy + 26);
        ctx.lineTo(isl.x - isl.w * 0.18, iy + 30);
        ctx.closePath();
        ctx.fill();

        // Grassy top
        ctx.fillStyle = 'rgba(34, 197, 94, 0.65)';
        ctx.beginPath();
        ctx.roundRect(isl.x - isl.w / 2 - 3, iy - 7, isl.w + 6, 10, 5);
        ctx.fill();

        ctx.restore();
      }

      // Background clouds
      for (const c of this.bgClouds) {
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.scale(c.scale, c.scale);
        ctx.fillStyle = `rgba(255, 255, 255, ${c.alpha})`;
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.arc(24, -8, 30, 0, Math.PI * 2);
        ctx.arc(52, 0, 24, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      // Platforms with cloud bases & visible landing indicators
      for (const pad of this.platforms) {
        const isPickup = !this.taxi.carrying && this.taxi.pickupPadId === pad.id;
        const isDest = this.taxi.carrying && this.taxi.targetPadId === pad.id;

        ctx.save();

        // Fluffy cloud base under each platform
        ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
        ctx.beginPath();
        ctx.arc(pad.x + 18, pad.y + 18, 18, 0, Math.PI * 2);
        ctx.arc(pad.x + pad.w * 0.5, pad.y + 20, 22, 0, Math.PI * 2);
        ctx.arc(pad.x + pad.w - 18, pad.y + 18, 18, 0, Math.PI * 2);
        ctx.fill();

        // Platform deck
        ctx.fillStyle = isDest ? '#10b981' : isPickup ? '#f59e0b' : '#334155';
        ctx.beginPath();
        ctx.roundRect(pad.x, pad.y, pad.w, pad.h, 8);
        ctx.fill();

        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.font = '700 11px Outfit, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(pad.name, pad.x + pad.w / 2, pad.y + 13);

        // Visible landing indicator & safe speed cue
        if (isPickup || isDest) {
          const pulse = 0.5 + 0.5 * Math.sin(this.elapsedTime * 5);
          const indicatorColor = isDest ? `rgba(16, 185, 129, ${0.45 + pulse * 0.45})` : `rgba(245, 158, 11, ${0.45 + pulse * 0.45})`;
          ctx.strokeStyle = indicatorColor;
          ctx.lineWidth = 3;
          ctx.strokeRect(pad.x - 4, pad.y - 4, pad.w + 8, pad.h + 8);

          // Bouncing chevron above target pad
          const arrowY = pad.y - 26 - pulse * 6;
          ctx.fillStyle = isDest ? '#10b981' : '#f59e0b';
          ctx.beginPath();
          ctx.moveTo(pad.x + pad.w / 2 - 8, arrowY - 6);
          ctx.lineTo(pad.x + pad.w / 2 + 8, arrowY - 6);
          ctx.lineTo(pad.x + pad.w / 2, arrowY + 4);
          ctx.closePath();
          ctx.fill();

          // Safe landing speed indicator when approaching
          const dist = Math.hypot(this.taxi.x - (pad.x + pad.w / 2), this.taxi.y - pad.y);
          if (dist < 140 && !this.taxi.landed) {
            const safe = this.taxi.vy <= this.preset.maxLandingVy;
            ctx.fillStyle = safe ? '#10b981' : '#ef4444';
            ctx.font = '800 10px Outfit, sans-serif';
            ctx.fillText(safe ? 'SAFE LANDING' : 'TOO FAST!', pad.x + pad.w / 2, pad.y - 40);
          }
        }

        if (isPickup) {
          // Animated waving passenger
          const px = pad.x + pad.w / 2;
          const bob = Math.sin(this.elapsedTime * 6) * 1.5;
          const py = pad.y - 12 + bob;
          const wave = Math.sin(this.elapsedTime * 10) * 6;

          // Body & head
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(px, py - 10, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillRect(px - 4, py - 5, 8, 13);

          // Waving arm
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(px + 4, py - 2);
          ctx.lineTo(px + 12, py - 8 + wave);
          ctx.stroke();

          // "TAXI!" hail bubble
          ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
          ctx.beginPath();
          ctx.roundRect(px + 10, py - 26, 36, 15, 6);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.font = '800 9px Outfit, sans-serif';
          ctx.fillText('TAXI!', px + 28, py - 15);
        }

        ctx.restore();
      }

      // Collectibles
      for (const c of this.collectibles) {
        const y = c.y + Math.sin(c.bob) * 5;
        ctx.save();
        ctx.fillStyle = c.type === 'coin' ? '#fbbf24' : '#10b981';
        ctx.beginPath();
        ctx.arc(c.x, y, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = '800 11px Outfit, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(c.type === 'coin' ? '$' : 'F', c.x, y + 4);

        ctx.restore();
      }

      // Storm clouds
      for (const s of this.storms) {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.fillStyle = 'rgba(51, 65, 85, 0.86)';
        ctx.beginPath();
        ctx.arc(-18, 4, s.r * 0.65, 0, Math.PI * 2);
        ctx.arc(18, 4, s.r * 0.65, 0, Math.PI * 2);
        ctx.arc(0, -10, s.r * 0.8, 0, Math.PI * 2);
        ctx.fill();

        const pulseVal = Math.sin(s.pulse);
        if (pulseVal > 0.45 && pulseVal <= 0.75) {
          // Lightning warning indicator
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.7)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, s.r + 8, 0, Math.PI * 2);
          ctx.stroke();
        } else if (pulseVal > 0.75) {
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(0, 10);
          ctx.lineTo(-6, 24);
          ctx.lineTo(4, 24);
          ctx.lineTo(-2, 38);
          ctx.stroke();
        }

        ctx.restore();
      }

      // Particles
      for (const p of this.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      // Floating texts
      for (const ft of this.floatingTexts) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, ft.life);
        ctx.fillStyle = ft.color;
        ctx.font = '800 14px Outfit, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(ft.text, ft.x, ft.y);

        ctx.restore();
      }

      // Taxi
      const t = this.taxi;
      if (this.invulnTimer <= 0 || Math.floor(this.invulnTimer * 10) % 2 === 0) {
        ctx.save();
        ctx.translate(t.x, t.y);
        ctx.rotate(t.tilt);

        // Animated engine flame cones when thrusting
        if (t.thrusting) {
          const flameH = 12 + Math.random() * 10;
          ctx.fillStyle = 'rgba(249, 115, 22, 0.85)';
          ctx.beginPath();
          ctx.moveTo(-15, 12);
          ctx.lineTo(-10, 12 + flameH);
          ctx.lineTo(-5, 12);
          ctx.moveTo(5, 12);
          ctx.lineTo(10, 12 + flameH);
          ctx.lineTo(15, 12);
          ctx.fill();

          ctx.fillStyle = 'rgba(254, 240, 138, 0.95)';
          ctx.beginPath();
          ctx.moveTo(-13, 12);
          ctx.lineTo(-10, 12 + flameH * 0.6);
          ctx.lineTo(-7, 12);
          ctx.moveTo(7, 12);
          ctx.lineTo(10, 12 + flameH * 0.6);
          ctx.lineTo(13, 12);
          ctx.fill();
        }

        // Landing skids
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-17, 12);
        ctx.lineTo(-13, 17);
        ctx.lineTo(13, 17);
        ctx.lineTo(17, 12);
        ctx.stroke();

        // Thruster pods
        ctx.fillStyle = '#334155';
        ctx.fillRect(-15, 9, 10, 5);
        ctx.fillRect(5, 9, 10, 5);

        // Body
        ctx.fillStyle = (this.settings && this.settings.taxiColor) || '#fbbf24';
        ctx.beginPath();
        ctx.roundRect(-t.w / 2, -t.h / 2, t.w, t.h, 11);
        ctx.fill();

        // Checkered taxi stripe
        ctx.fillStyle = '#0f172a';
        for (let sx = -16; sx < 16; sx += 8) {
          ctx.fillRect(sx, 2, 4, 4);
        }

        // Windshield
        ctx.fillStyle = '#0ea5e9';
        ctx.beginPath();
        ctx.roundRect(-13, -t.h / 2 + 4, 26, 10, 5);
        ctx.fill();

        // Headlight glow
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(t.w / 2 - 3, 2, 3, 0, Math.PI * 2);
        ctx.fill();

        // Taxi roof sign
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.roundRect(-10, -t.h / 2 - 6, 20, 6, 3);
        ctx.fill();


        ctx.restore();
      }

      if (this.damageFlash > 0) {
        ctx.fillStyle = `rgba(239, 68, 68, ${this.damageFlash})`;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
    }
  }

  window.SkyTaxiGame = SkyTaxiGame;
})();
