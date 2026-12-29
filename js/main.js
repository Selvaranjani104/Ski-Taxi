(function () {
  const SETTINGS_KEY = 'sky_taxi_settings_v1';
  const PROFILE_KEY = 'sky_taxi_profile_v1';

  const defaultSettings = {
    sfx: true,
    sfxVol: 80,
    musicVol: 45,
    difficulty: 'standard',
    clouds: 'medium'
  };

  const LEVELS = [
    { id: 1, name: 'Cloud City', desc: '2 platforms • 1 delivery • Gentle skies' },
    { id: 2, name: 'Windy Sky', desc: '5 platforms • 2 deliveries • Shifting winds' },
    { id: 3, name: 'Sky Highway', desc: 'Moving pads • 3 deliveries • High traffic' },
    { id: 4, name: 'Storm Valley', desc: 'Dark rain • 4 deliveries • Lightning' },
    { id: 5, name: 'Sky Kingdom', desc: 'Golden skies • 5 deliveries • Final test' }
  ];

  const defaultProfile = {
    name: 'Pilot',
    taxiColor: '#fbbf24',
    bestFare: 0,
    highestLevel: 1,
    totalTrips: 0,
    totalEarnings: 0,
    levelStats: {}
  };

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? { ...fallback, ...JSON.parse(raw) } : { ...fallback };
    } catch {
      return { ...fallback };
    }
  }

  function saveJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore storage errors
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const screens = document.querySelectorAll('.screen');
    const loadingOverlay = document.getElementById('loading-overlay');
    const loadingText = document.getElementById('loading-text');

    const bestScoreEl = document.getElementById('best-score-value');
    const menuPilotNameEl = document.getElementById('menu-pilot-name');

    const sfxInput = document.getElementById('setting-sfx');
    const sfxVolInput = document.getElementById('setting-sfx-vol');
    const musicVolInput = document.getElementById('setting-music-vol');
    const diffInput = document.getElementById('setting-difficulty');
    const cloudsInput = document.getElementById('setting-clouds');

    const profileNameInput = document.getElementById('profile-name-input');
    const profileBestEl = document.getElementById('profile-best-fare');
    const profileTripsEl = document.getElementById('profile-total-trips');
    const profileEarningsEl = document.getElementById('profile-total-earnings');
    const liveryButtons = document.querySelectorAll('.livery-option');

    const settings = loadJson(SETTINGS_KEY, defaultSettings);
    const profile = loadJson(PROFILE_KEY, defaultProfile);

    sfxInput.checked = settings.sfx;
    sfxVolInput.value = settings.sfxVol;
    musicVolInput.value = settings.musicVol;
    diffInput.value = settings.difficulty;
    cloudsInput.value = settings.clouds;
    window.SkyAudio.setEnabled(settings.sfx);
    window.SkyAudio.setSfxVolume(settings.sfxVol / 100);
    window.SkyAudio.setMusicVolume(settings.musicVol / 100);

    const backdrop = new window.CloudBackdrop('cloud-bg-canvas');
    backdrop.setDensity(settings.clouds);
    backdrop.start();

    const syncProfileUI = () => {
      const displayName = profile.name.trim() || 'Pilot';
      menuPilotNameEl.textContent = displayName;
      profileNameInput.value = profile.name;
      bestScoreEl.textContent = `$${profile.bestFare}`;
      profileBestEl.textContent = `$${profile.bestFare}`;
      profileTripsEl.textContent = String(profile.totalTrips);
      profileEarningsEl.textContent = `$${profile.totalEarnings}`;

      liveryButtons.forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-color') === profile.taxiColor);
      });
    };

    syncProfileUI();

    const navigateTo = (targetId, message = 'Loading...') => {
      window.SkyAudio.click();
      loadingText.textContent = message;
      loadingOverlay.classList.add('active');

      setTimeout(() => {
        screens.forEach((s) => s.classList.toggle('active', s.id === targetId));
        if (targetId === 'game-screen') {
          backdrop.stop();
        } else {
          backdrop.start();
        }
        loadingOverlay.classList.remove('active');
      }, 280);
    };

    // Back & navigation buttons
    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-nav');
        navigateTo(target, 'Returning to Hangar...');
      });
    });

    document.getElementById('btn-how-to-play').addEventListener('click', () => {
      navigateTo('how-to-play-screen', 'Opening Flight Manual...');
    });

    document.getElementById('btn-settings').addEventListener('click', () => {
      navigateTo('settings-screen', 'Opening Settings...');
    });

    document.getElementById('btn-profile').addEventListener('click', () => {
      syncProfileUI();
      navigateTo('profile-screen', 'Loading Pilot Profile...');
    });

    // Settings listeners
    const syncSettings = () => {
      settings.sfx = sfxInput.checked;
      settings.sfxVol = Number(sfxVolInput.value);
      settings.musicVol = Number(musicVolInput.value);
      settings.difficulty = diffInput.value;
      settings.clouds = cloudsInput.value;
      saveJson(SETTINGS_KEY, settings);
      window.SkyAudio.setEnabled(settings.sfx);
      window.SkyAudio.setSfxVolume(settings.sfxVol / 100);
      window.SkyAudio.setMusicVolume(settings.musicVol / 100);
      backdrop.setDensity(settings.clouds);
    };

    sfxInput.addEventListener('change', syncSettings);
    sfxVolInput.addEventListener('input', syncSettings);
    musicVolInput.addEventListener('input', syncSettings);
    diffInput.addEventListener('change', syncSettings);
    cloudsInput.addEventListener('change', syncSettings);

    // Profile listeners
    profileNameInput.addEventListener('input', () => {
      profile.name = profileNameInput.value;
      saveJson(PROFILE_KEY, profile);
      menuPilotNameEl.textContent = profile.name.trim() || 'Pilot';
    });

    liveryButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        window.SkyAudio.click();
        profile.taxiColor = btn.getAttribute('data-color');
        saveJson(PROFILE_KEY, profile);
        syncProfileUI();
      });
    });

    const resetBtn = document.getElementById('btn-reset-progress');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        window.SkyAudio.click();
        if (window.confirm('Reset all saved scores, stars, and unlocked levels? This cannot be undone.')) {
          Object.assign(profile, {
            bestFare: 0,
            highestLevel: 1,
            totalTrips: 0,
            totalEarnings: 0,
            levelStats: {}
          });
          saveJson(PROFILE_KEY, profile);
          syncProfileUI();
          renderLevelGrid();
        }
      });
    }

    // Game instance
    const game = new window.SkyTaxiGame('game-canvas', {
      onLevelComplete: (score, elapsedTime, level, stars = 3) => {
        if (score > profile.bestFare) {
          profile.bestFare = score;
        }
        profile.highestLevel = Math.max(profile.highestLevel || 1, level + 1);
        const prev = profile.levelStats[level] || { stars: 0, score: 0 };
        profile.levelStats[level] = {
          stars: Math.max(prev.stars, stars),
          score: Math.max(prev.score, score)
        };
        saveJson(PROFILE_KEY, profile);
        syncProfileUI();
        renderLevelGrid();

        const mins = Math.floor(elapsedTime / 60);
        const secs = Math.floor(elapsedTime % 60);
        const titleEl = document.getElementById('level-complete-title');
        const nextBtn = document.getElementById('btn-next-level');
        const starsEl = document.getElementById('lc-stars');
        if (starsEl) {
          starsEl.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
        }
        if (level >= 5) {
          titleEl.textContent = '🏆 SKY KINGDOM VICTORY!';
          nextBtn.textContent = 'Play Again ↻';
          nextBtn.onclick = () => startGame();
        } else if (level === 4) {
          titleEl.textContent = 'Storm Valley Complete!';
          nextBtn.textContent = 'Continue to Level 5 ▶';
        } else if (level === 3) {
          titleEl.textContent = 'Sky Highway Complete!';
          nextBtn.textContent = 'Continue to Level 4 ▶';
        } else if (level === 2) {
          titleEl.textContent = 'Windy Sky Complete!';
          nextBtn.textContent = 'Continue to Level 3 ▶';
        } else {
          titleEl.textContent = 'Cloud City Complete!';
          nextBtn.textContent = 'Continue to Level 2 ▶';
        }
        document.getElementById('lc-score').textContent = `$${score}`;
        document.getElementById('lc-time').textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        document.getElementById('level-complete-modal').hidden = false;
      },
      onGameOver: (score, trips, reason) => {
        profile.totalTrips += trips;
        profile.totalEarnings += score;
        if (score > profile.bestFare) {
          profile.bestFare = score;
        }
        saveJson(PROFILE_KEY, profile);
        syncProfileUI();

        document.getElementById('final-score').textContent = `$${score}`;
        document.getElementById('final-trips').textContent = String(trips);
        document.getElementById('gameover-reason').textContent = reason || `Best Fare: $${profile.bestFare}`;
        document.getElementById('gameover-modal').hidden = false;
      }
    });

    const startGame = () => {
      document.getElementById('pause-modal').hidden = true;
      document.getElementById('gameover-modal').hidden = true;
      document.getElementById('level-complete-modal').hidden = true;
      navigateTo('game-screen', 'Preparing Flight...');
      setTimeout(() => {
        game.start({ ...settings, taxiColor: profile.taxiColor });
      }, 290);
    };

    const returnToMenu = () => {
      game.stop();
      document.getElementById('pause-modal').hidden = true;
      document.getElementById('gameover-modal').hidden = true;
      document.getElementById('level-complete-modal').hidden = true;
      navigateTo('landing-screen', 'Returning to Hangar...');
    };

    document.getElementById('btn-next-level').addEventListener('click', () => {
      window.SkyAudio.click();
      document.getElementById('level-complete-modal').hidden = true;
      game.advanceToLevel2();
    });
    document.getElementById('btn-lc-menu').addEventListener('click', returnToMenu);

    document.getElementById('btn-play').addEventListener('click', startGame);
    document.getElementById('btn-htp-play').addEventListener('click', startGame);

    document.getElementById('btn-pause').addEventListener('click', () => {
      window.SkyAudio.click();
      game.setPaused(true);
      document.getElementById('pause-level').textContent = String(game.level || 1);
      document.getElementById('pause-score').textContent = `$${game.score || 0}`;
      document.getElementById('pause-modal').hidden = false;
    });
    document.getElementById('btn-resume').addEventListener('click', () => {
      window.SkyAudio.click();
      document.getElementById('pause-modal').hidden = true;
      game.setPaused(false);
    });
    document.getElementById('btn-restart-pause').addEventListener('click', startGame);
    document.getElementById('btn-quit-menu').addEventListener('click', returnToMenu);
    document.getElementById('btn-play-again').addEventListener('click', startGame);
    document.getElementById('btn-gameover-menu').addEventListener('click', returnToMenu);
  });
})();
