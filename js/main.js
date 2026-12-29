(function () {
  const STORAGE_KEY = 'sky_taxi_settings_v1';
  const BEST_KEY = 'sky_taxi_best_fare_v1';

  const defaultSettings = {
    sfx: true,
    difficulty: 'standard',
    clouds: 'medium'
  };

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? { ...defaultSettings, ...JSON.parse(raw) } : { ...defaultSettings };
    } catch {
      return { ...defaultSettings };
    }
  }

  function saveSettings(settings) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage errors
    }
  }

  function getBestFare() {
    try {
      return Number(localStorage.getItem(BEST_KEY)) || 0;
    } catch {
      return 0;
    }
  }

  function setBestFare(score) {
    try {
      const current = getBestFare();
      if (score > current) {
        localStorage.setItem(BEST_KEY, String(score));
        return score;
      }
      return current;
    } catch {
      return score;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const landingScreen = document.getElementById('landing-screen');
    const gameScreen = document.getElementById('game-screen');
    const bestScoreEl = document.getElementById('best-score-value');

    const sfxInput = document.getElementById('setting-sfx');
    const diffInput = document.getElementById('setting-difficulty');
    const cloudsInput = document.getElementById('setting-clouds');

    const settings = loadSettings();
    sfxInput.checked = settings.sfx;
    diffInput.value = settings.difficulty;
    cloudsInput.value = settings.clouds;

    window.SkyAudio.setEnabled(settings.sfx);

    const backdrop = new window.CloudBackdrop('cloud-bg-canvas');
    backdrop.setDensity(settings.clouds);
    backdrop.start();

    const updateBestDisplay = () => {
      bestScoreEl.textContent = `$${getBestFare()}`;
    };
    updateBestDisplay();

    const openModal = (id) => {
      window.SkyAudio.click();
      const el = document.getElementById(id);
      if (el) el.hidden = false;
    };

    const closeModal = (id) => {
      window.SkyAudio.click();
      const el = document.getElementById(id);
      if (el) el.hidden = true;
    };

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        closeModal(btn.getAttribute('data-close-modal'));
      });
    });

    document.querySelectorAll('.modal-backdrop').forEach((backdropEl) => {
      backdropEl.addEventListener('click', (e) => {
        if (e.target === backdropEl && backdropEl.id !== 'pause-modal' && backdropEl.id !== 'gameover-modal') {
          backdropEl.hidden = true;
        }
      });
    });

    document.getElementById('btn-how-to-play').addEventListener('click', () => openModal('how-to-play-modal'));
    document.getElementById('btn-settings').addEventListener('click', () => openModal('settings-modal'));

    const syncSettings = () => {
      settings.sfx = sfxInput.checked;
      settings.difficulty = diffInput.value;
      settings.clouds = cloudsInput.value;
      saveSettings(settings);
      window.SkyAudio.setEnabled(settings.sfx);
      backdrop.setDensity(settings.clouds);
    };

    sfxInput.addEventListener('change', syncSettings);
    diffInput.addEventListener('change', syncSettings);
    cloudsInput.addEventListener('change', syncSettings);

    const game = new window.SkyTaxiGame('game-canvas', {
      onGameOver: (score, trips, reason) => {
        const best = setBestFare(score);
        updateBestDisplay();
        document.getElementById('final-score').textContent = `$${score}`;
        document.getElementById('final-trips').textContent = String(trips);
        document.getElementById('gameover-reason').textContent = reason || `Best Fare: $${best}`;
        document.getElementById('gameover-modal').hidden = false;
      }
    });

    const startGame = () => {
      window.SkyAudio.click();
      landingScreen.classList.remove('active');
      gameScreen.classList.add('active');
      backdrop.stop();
      document.getElementById('pause-modal').hidden = true;
      document.getElementById('gameover-modal').hidden = true;
      game.start(settings);
    };

    const returnToMenu = () => {
      window.SkyAudio.click();
      game.stop();
      document.getElementById('pause-modal').hidden = true;
      document.getElementById('gameover-modal').hidden = true;
      gameScreen.classList.remove('active');
      landingScreen.classList.add('active');
      backdrop.start();
    };

    document.getElementById('btn-play').addEventListener('click', startGame);
    document.getElementById('btn-pause').addEventListener('click', () => {
      window.SkyAudio.click();
      game.setPaused(true);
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
