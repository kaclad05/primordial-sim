(function (global) {
  const STORAGE_KEY = 'primordial_audio_prefs';
  let ctx = null;
  let masterGain = null;
  let ambientGain = null;
  let sfxGain = null;
  let ambientSource = null;
  let currentWeather = null;

  const prefs = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return {
        master: typeof saved.master === 'number' ? saved.master : 0.6,
        ambient: typeof saved.ambient === 'number' ? saved.ambient : 0.4,
        sfx: typeof saved.sfx === 'number' ? saved.sfx : 0.7,
      };
    } catch {
      return { master: 0.6, ambient: 0.4, sfx: 0.7 };
    }
  })();

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }
    const AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    ambientGain = ctx.createGain();
    sfxGain = ctx.createGain();

    ambientGain.connect(masterGain);
    sfxGain.connect(masterGain);
    masterGain.connect(ctx.destination);
    applyGains();
    return ctx;
  }

  function applyGains() {
    if (!ctx) return;
    masterGain.gain.value = prefs.master;
    ambientGain.gain.value = prefs.ambient;
    sfxGain.gain.value = prefs.sfx;
  }

  function savePrefs() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    applyGains();
  }

  function playTone(freq, duration, type = 'sine', vol = 0.25, delay = 0) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(vol, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playNoiseBurst(duration, filterFreq, vol = 0.15) {
    const c = ensureContext();
    if (!c) return;
    const bufferSize = Math.floor(c.sampleRate * duration);
    const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(sfxGain);
    src.start();
  }

  function updateWeatherAmbient(weather, hasFire) {
    const target = weather === 'rain' || weather === 'blizzard' ? weather : hasFire ? 'fire' : 'none';
    if (target === currentWeather) return;
    currentWeather = target;

    if (ambientSource) {
      try { ambientSource.stop(); } catch {}
      ambientSource = null;
    }
    if (target === 'none') return;
    const c = ensureContext();
    if (!c) return;

    const bufferSize = c.sampleRate * 2;
    const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * 0.35;

    const src = c.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = c.createBiquadFilter();
    filter.type = target === 'rain' ? 'highpass' : 'lowpass';
    filter.frequency.value = target === 'rain' ? 1200 : target === 'blizzard' ? 420 : 280;

    src.connect(filter);
    filter.connect(ambientGain);
    src.start();
    ambientSource = src;
  }

  function openAudioSettingsModal(locale) {
    const isEn = locale === 'en';
    const modalBackdrop = document.getElementById('modalBackdrop');
    const modalBox = document.getElementById('modalBox');
    modalBox.innerHTML = `
      <h2 class="serif">${isEn ? 'Audio Settings' : 'Ustawienia Dźwięku'}</h2>
      <div class="form-row">
        <label>${isEn ? 'Master Volume' : 'Głośność główna'}: <span id="volMasterVal">${Math.round(prefs.master * 100)}%</span></label>
        <input type="range" min="0" max="1" step="0.05" value="${prefs.master}" oninput="PrimordialAudio.setVolume('master', this.value)" />
      </div>
      <div class="form-row">
        <label>${isEn ? 'Weather & Hearth Ambient' : 'Tło pogody i ogniska'}: <span id="volAmbientVal">${Math.round(prefs.ambient * 100)}%</span></label>
        <input type="range" min="0" max="1" step="0.05" value="${prefs.ambient}" oninput="PrimordialAudio.setVolume('ambient', this.value)" />
      </div>
      <div class="form-row">
        <label>${isEn ? 'Effects (SFX)' : 'Efekty (SFX)'}: <span id="volSfxVal">${Math.round(prefs.sfx * 100)}%</span></label>
        <input type="range" min="0" max="1" step="0.05" value="${prefs.sfx}" oninput="PrimordialAudio.setVolume('sfx', this.value)" />
      </div>
      <button class="primary" type="button" onclick="closeModal()">${isEn ? 'Done' : 'Gotowe'}</button>
    `;
    modalBackdrop.classList.remove('hidden');
  }

  global.PrimordialAudio = {
    playUiClick: () => playTone(620, 0.05, 'triangle', 0.12),
    playFireCrackle: () => playNoiseBurst(0.18, 900, 0.14),
    playDiscovery: () => {
      playTone(523.25, 0.22, 'sine', 0.2, 0);
      playTone(659.25, 0.25, 'sine', 0.2, 0.1);
      playTone(783.99, 0.35, 'sine', 0.22, 0.2);
    },
    playMetalForge: () => {
      playTone(880, 0.35, 'triangle', 0.24, 0);
      playTone(1318, 0.25, 'sine', 0.14, 0.02);
    },
    playBirth: () => {
      playTone(440, 0.2, 'sine', 0.18, 0);
      playTone(554.37, 0.28, 'sine', 0.18, 0.12);
    },
    playDeathBell: () => playTone(146.83, 0.85, 'sine', 0.28, 0),
    updateWeatherAmbient,
    openAudioSettingsModal,
    setVolume(channel, val) {
      const num = Math.max(0, Math.min(1, Number(val)));
      prefs[channel] = num;
      savePrefs();
      const labelId = channel === 'master' ? 'volMasterVal' : channel === 'ambient' ? 'volAmbientVal' : 'volSfxVal';
      const el = document.getElementById(labelId);
      if (el) el.textContent = `${Math.round(num * 100)}%`;
    },
  };
})(window);
