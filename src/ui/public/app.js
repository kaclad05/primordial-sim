let gameState = null;
let activeTab = 'chronicle';
let mapZoom = 1;
let selectedSettlementId = 'settlement-0';
let timerId = null;

const BIOME_COLORS = {
  forest: '#2b593f',
  plains: '#6f8b4a',
  hills: '#8c7250',
  mountains: '#57534e',
  river: '#2d6a9f',
};

const langSelect = document.getElementById('langSelect');
langSelect.value = localStorage.getItem('primordial_lang') === 'en' ? 'en' : 'pl';
langSelect.addEventListener('change', async () => {
  localStorage.setItem('primordial_lang', langSelect.value);
  await fetchState();
});

async function apiPost(path, body = {}) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, lang: langSelect.value }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  gameState = data;
  renderAll();
  return data;
}

async function fetchState() {
  const res = await fetch(`/api/game/state?lang=${encodeURIComponent(langSelect.value)}`);
  gameState = await res.json();
  renderAll();
}

function syncLoopTimer() {
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
  }
  if (!gameState || gameState.isPaused || gameState.summary?.survived === false) return;
  const intervals = { '1x': 1500, '2x': 750, '4x': 350, '8x': 100 };
  const ms = intervals[gameState.speed] || 1500;
  timerId = setInterval(async () => {
    if (!gameState || gameState.isPaused) return;
    await apiPost('/api/game/step', { action: 'tick' });
  }, ms);
}

function renderHud() {
  if (!gameState) return;
  const { summary, dictionary: d, epochProgress, biome } = gameState;
  const isEn = gameState.locale === 'en';
  const seasonLabel = d.seasons[summary.season] || summary.season;
  const phaseLabel = d.dayPhases?.[summary.dayPhase] || summary.dayPhase || '';
  const dayNum = summary.dayInSeason ?? 1;
  const weatherLabel = d.weather[summary.weather] || summary.weather;

  document.getElementById('hudDate').textContent =
    `${isEn ? 'Yr' : 'Rok'} ${summary.year} • ${seasonLabel} • ${isEn ? 'Day' : 'Dzień'} ${dayNum} • ${phaseLabel}`;
  document.getElementById('hudWeather').textContent = `${weatherLabel} (${summary.temperature}°C)`;
  document.getElementById('hudEra').textContent = summary.eraName;
  document.getElementById('hudPop').textContent = `👥 ${summary.finalAlivePopulation}`;

  const stocks = biome.stocks || {};
  const food = (stocks.berries || 0) + (stocks.meat || 0) + (stocks.wild_grain || 0);
  const fuel = (stocks.wood || 0) + (stocks.coal || 0);
  document.getElementById('hudFood').textContent = `🌾 ${food}`;
  document.getElementById('hudFuel').textContent = `🪵 ${fuel}`;
  document.getElementById('hudGoals').textContent = `🏆 ${epochProgress.completedGoalIds.length}/${epochProgress.totalGoalsCount}`;

  document.getElementById('tabChronicleBtn').textContent = d.tabs.chronicle;
  document.getElementById('tabDirectivesBtn').textContent = isEn ? 'Directives' : 'Dyrektywy';
  document.getElementById('tabCodexBtn').textContent = d.tabs.discoveries;
  document.getElementById('tabClanBtn').textContent = d.tabs.population;
  document.getElementById('stepDayBtn').textContent = isEn ? '+1 Day' : '+1 Dzień';
  document.getElementById('stepSeasonBtn').textContent = isEn ? '+1 Season' : '+1 Pora';
  document.getElementById('mapTitle').textContent = isEn ? 'Cartographic World Map' : 'Mapa Kartograficzna Świata';

  document.querySelectorAll('.speed-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.speed === gameState.speed);
  });
}

function renderMap(timeMs = performance.now()) {
  const canvas = document.getElementById('worldMap');
  window.PrimordialMapRenderer.renderWorldMap2D(
    canvas,
    gameState,
    mapZoom,
    selectedSettlementId,
    timeMs,
  );
}

function renderTab() {
  const el = document.getElementById('tabContent');
  if (!gameState) return;
  const isEn = gameState.locale === 'en';
  const d = gameState.dictionary;

  if (activeTab === 'chronicle') {
    const dilemmasHtml = (gameState.pendingDilemmas || []).map((dil) => `
      <div class="dilemma-card">
        <h3>⚖ ${dil.titlePl}</h3>
        <p>${dil.promptPl}</p>
        <div class="dilemma-choices">
          ${dil.choices.map((c) => `
            <button class="dilemma-choice-btn" onclick="resolveDilemma('${dil.instanceId}', '${c.id}')">
              <strong>${c.labelPl}</strong><br/><small>${c.descriptionPl}</small>
            </button>
          `).join('')}
        </div>
      </div>
    `).join('');

    const linesHtml = [...gameState.chronicleLines].reverse().map((l) => `<div class="chronicle-entry">${l}</div>`).join('');
    el.innerHTML = `${dilemmasHtml}${linesHtml || `<p>${isEn ? 'The chronicle awaits its first deeds.' : 'Kronika czeka na pierwsze czyny.'}</p>`}`;
    return;
  }

  if (activeTab === 'directives') {
    const presetsHtml = gameState.presets.map((p) => {
      const current = gameState.directivesBySettlement[selectedSettlementId]?.preset || 'balanced';
      return `<button class="preset-btn ${current === p.id ? 'active' : ''}" onclick="applyPreset('${p.id}')">${p.name}</button>`;
    }).join('');
    const settlementsOpts = (gameState.settlements.length ? gameState.settlements : [{ id: 'settlement-0', name: isEn ? 'Main Camp' : 'Osada Macierzysta' }])
      .map((s) => `<option value="${s.id}" ${s.id === selectedSettlementId ? 'selected' : ''}>${s.name}</option>`).join('');

    el.innerHTML = `
      <h3 class="serif">${isEn ? 'Settlement Directives' : 'Dyrektywy Osady'}</h3>
      <div class="form-row" style="margin-bottom:10px">
        <label>${isEn ? 'Active Settlement' : 'Wybrana osada'}</label>
        <select onchange="selectedSettlementId=this.value; renderTab(); renderMap();">${settlementsOpts}</select>
      </div>
      <div class="preset-grid">${presetsHtml}</div>
    `;
    return;
  }

  if (activeTab === 'codex') {
    el.innerHTML = `
      <table>
        <thead><tr><th>${isEn ? 'Technology' : 'Technologia'}</th><th>Tier</th><th>${isEn ? 'Year' : 'Rok'}</th><th>${isEn ? 'Discoverer' : 'Odkrywca'}</th><th>Status</th></tr></thead>
        <tbody>
          ${gameState.discoveries.map((disc) => `
            <tr>
              <td>${disc.itemName}</td>
              <td><span class="badge tier">T${disc.tier}</span></td>
              <td>${disc.firstDiscoveredYear}</td>
              <td>${disc.firstDiscovererName}</td>
              <td>${disc.isCurrentlyKnown ? `<span class="badge ok">${isEn ? 'Known' : 'Znana'}</span>` : `<span class="badge lost">${isEn ? 'Lost' : 'Utracona'}</span>`}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
    return;
  }

  if (activeTab === 'clan') {
    const roles = ['generalist', 'hunter', 'smith', 'farmer', 'herbalist', 'elder'];
    el.innerHTML = `
      <table>
        <thead><tr><th>${isEn ? 'Name' : 'Imię'}</th><th>${isEn ? 'Age' : 'Wiek'}</th><th>${isEn ? 'Role' : 'Rola'}</th><th>${isEn ? 'Health' : 'Zdrowie'}</th></tr></thead>
        <tbody>
          ${gameState.alivePopulation.map((a) => `
            <tr>
              <td>${a.name}</td>
              <td>${a.age}</td>
              <td>
                <select onchange="assignRole('${a.settlementId}', '${a.id}', this.value)">
                  ${roles.map((r) => `<option value="${r}" ${a.role === r ? 'selected' : ''}>${d.roles[r] || r}</option>`).join('')}
                </select>
              </td>
              <td>${a.health}%</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }
}

function renderAll() {
  renderHud();
  renderMap();
  renderTab();
  syncLoopTimer();
  window.PrimordialTutorial?.renderTutorialBanner(gameState);
}

window.resolveDilemma = (instanceId, choiceId) => apiPost('/api/game/dilemma', { instanceId, choiceId });
window.applyPreset = (preset) => apiPost('/api/game/directives', { settlementId: selectedSettlementId, preset });
window.assignRole = (settlementId, agentId, role) => apiPost('/api/game/role', { settlementId, agentId, role });

document.querySelectorAll('.speed-btn').forEach((btn) => {
  btn.addEventListener('click', () => apiPost('/api/game/speed', { speed: btn.dataset.speed }));
});
document.getElementById('stepDayBtn').addEventListener('click', () => apiPost('/api/game/step', { action: 'day' }));
document.getElementById('stepSeasonBtn').addEventListener('click', () => apiPost('/api/game/step', { action: 'season' }));
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    activeTab = btn.dataset.tab;
    renderTab();
  });
});

document.getElementById('zoomInBtn').addEventListener('click', () => { mapZoom = Math.min(2.5, mapZoom + 0.25); renderMap(); });
document.getElementById('zoomOutBtn').addEventListener('click', () => { mapZoom = Math.max(0.75, mapZoom - 0.25); renderMap(); });
document.getElementById('zoomResetBtn').addEventListener('click', () => { mapZoom = 1; renderMap(); });

document.getElementById('worldMap').addEventListener('click', (e) => {
  if (!gameState?.map) return;
  const canvas = document.getElementById('worldMap');
  const rect = canvas.getBoundingClientRect();
  const baseCell = Math.min(canvas.width / gameState.map.width, canvas.height / gameState.map.height) * mapZoom;
  const x = Math.floor((e.clientX - rect.left) / baseCell);
  const y = Math.floor((e.clientY - rect.top) / baseCell);
  const tile = gameState.map.tiles.find((t) => t.x === x && t.y === y);
  if (!tile) return;
  const settlement = gameState.settlements.find((s) => s.x === x && s.y === y);
  if (settlement) selectedSettlementId = settlement.id;
  const biomeName = gameState.dictionary.biomes[tile.biome] || tile.biome;
  document.getElementById('ecologyInspector').innerHTML =
    `<strong>(${tile.x}, ${tile.y}) ${biomeName}</strong> • Fertility: ${tile.fertility} • Wood: ${tile.woodDensity} • Ore: ${tile.oreRichness}` +
    (settlement ? ` | <strong style="color:#e5b853">${settlement.name}</strong>` : '');
  renderMap();
  if (activeTab === 'directives') renderTab();
});

const mapTooltip = document.getElementById('mapTooltip');
document.getElementById('worldMap').addEventListener('mousemove', (e) => {
  if (!gameState?.map) return;
  const canvas = document.getElementById('worldMap');
  const rect = canvas.getBoundingClientRect();
  const baseCell = Math.min(canvas.width / gameState.map.width, canvas.height / gameState.map.height) * mapZoom;
  const x = Math.floor((e.clientX - rect.left) / baseCell);
  const y = Math.floor((e.clientY - rect.top) / baseCell);
  const tile = gameState.map.tiles.find((t) => t.x === x && t.y === y);
  if (!tile) {
    mapTooltip.classList.add('hidden');
    return;
  }
  const settlement = gameState.settlements.find((s) => s.x === x && s.y === y && !s.isAbandoned);
  const biomeName = gameState.dictionary.biomes[tile.biome] || tile.biome;
  mapTooltip.innerHTML = `<strong>${biomeName} (${x},${y})</strong><br/>Wood: ${tile.woodDensity} • Ore: ${tile.oreRichness}` +
    (settlement ? `<br/><span style="color:#e5b853">${settlement.name} (T${settlement.highestTierReached})</span>` : '');
  mapTooltip.style.left = `${e.offsetX + 12}px`;
  mapTooltip.style.top = `${e.offsetY + 12}px`;
  mapTooltip.classList.remove('hidden');
});
document.getElementById('worldMap').addEventListener('mouseleave', () => {
  mapTooltip.classList.add('hidden');
});

function animateMap(now) {
  if (gameState?.map) renderMap(now);
  requestAnimationFrame(animateMap);
}
requestAnimationFrame(animateMap);

const modalBackdrop = document.getElementById('modalBackdrop');
const modalBox = document.getElementById('modalBox');
function closeModal() { modalBackdrop.classList.add('hidden'); }
modalBackdrop.addEventListener('click', (e) => { if (e.target === modalBackdrop) closeModal(); });

document.getElementById('menuBtn').addEventListener('click', () => {
  const isEn = langSelect.value === 'en';
  modalBox.innerHTML = `
    <h2 class="serif">primordial-sim</h2>
    <div class="menu-buttons">
      <button class="primary" onclick="openNewGameModal()">${isEn ? 'New Game' : 'Nowa gra'}</button>
      <button onclick="openLoadGameModal()">${isEn ? 'Load Game' : 'Wczytaj grę'}</button>
      <button onclick="closeModal()">${isEn ? 'Resume' : 'Wznów'}</button>
    </div>
  `;
  modalBackdrop.classList.remove('hidden');
});

window.closeModal = closeModal;
window.openNewGameModal = () => {
  const isEn = langSelect.value === 'en';
  modalBox.innerHTML = `
    <h2 class="serif">${isEn ? 'New Chronicle' : 'Nowa Kronika'}</h2>
    <div class="form-row"><label>Seed</label><input id="newSeed" value="saga-${Math.floor(Math.random() * 1000)}" /></div>
    <div class="form-row"><label>${isEn ? 'Game Mode' : 'Tryb gry'}</label>
      <select id="newGameMode">
        <option value="epochs">${isEn ? 'Chronicle of Ages' : 'Kronika Epok'}</option>
        <option value="survival_challenge">${isEn ? 'Trial of Time (100 yrs)' : 'Próba Czasu (100 lat)'}</option>
        <option value="sandbox">${isEn ? 'Sandbox / Observer' : 'Sandbox / Obserwator'}</option>
      </select>
    </div>
    <div class="form-row"><label>${isEn ? 'World Type' : 'Typ świata'}</label>
      <select id="newWorldMode">
        <option value="world">${isEn ? '2D World' : 'Świat 2D'}</option>
        <option value="classic">${isEn ? 'Classic (1 camp)' : 'Klasyczny (1 osada)'}</option>
      </select>
    </div>
    <button class="primary" onclick="startNewGameFromModal()">${isEn ? 'Begin' : 'Rozpocznij'}</button>
  `;
};

window.startNewGameFromModal = async () => {
  await apiPost('/api/game/new', {
    seed: document.getElementById('newSeed').value,
    gameMode: document.getElementById('newGameMode').value,
    mode: document.getElementById('newWorldMode').value,
  });
  closeModal();
};

window.openLoadGameModal = async () => {
  const isEn = langSelect.value === 'en';
  const res = await fetch('/api/game/saves');
  const { slots } = await res.json();
  modalBox.innerHTML = `
    <h2 class="serif">${isEn ? 'Saved Chronicles' : 'Zapisane Kroniki'}</h2>
    <div class="menu-buttons">
      ${slots.length ? slots.map((s) => `
        <button onclick="loadSlotFromModal('${s.slotId}')">${s.namePl} (${isEn ? 'Yr' : 'Rok'} ${s.year} • 👥 ${s.populationAlive})</button>
      `).join('') : `<p>${isEn ? 'No saves found.' : 'Brak zapisów.'}</p>`}
    </div>
  `;
};

window.loadSlotFromModal = async (slotId) => {
  await apiPost('/api/game/load', { slotId });
  closeModal();
};

document.getElementById('quickSaveBtn').addEventListener('click', async () => {
  if (!gameState) return;
  await apiPost('/api/game/save', { slotId: 'manual-1', namePl: `Zapis — Rok ${gameState.summary.year}` });
});

document.getElementById('encyclopediaBtn').addEventListener('click', () => {
  window.PrimordialTutorial?.openEncyclopediaModal(langSelect.value);
});
document.getElementById('audioBtn').addEventListener('click', () => {
  window.PrimordialAudio?.openAudioSettingsModal(langSelect.value);
});
document.addEventListener('click', (e) => {
  if (e.target.tagName === 'BUTTON') window.PrimordialAudio?.playUiClick();
});

let prevDiscCount = 0;
let prevDeathCount = 0;
let demoModalShown = false;
const origRenderAll = renderAll;
renderAll = function () {
  origRenderAll();
  if (!gameState) return;
  if (gameState.steamDemo?.limitReached && !demoModalShown) {
    demoModalShown = true;
    const isEn = gameState.locale === 'en';
    modalBox.innerHTML = `
      <h2 class="serif">${isEn ? 'Steam Next Fest Demo Complete' : 'Koniec Wersji Demo (Steam Next Fest)'}</h2>
      <p>${isEn ? 'You have reached the demo milestone! Wishlist primordial-sim on Steam to continue through the Iron & Classical Ages.' : 'Osiągnięto limit wersji demo! Dodaj primordial-sim do listy życzeń na Steam, aby odkryć Epokę Żelaza i Klasyczną.'}</p>
      <a href="https://store.steampowered.com" target="_blank" rel="noopener noreferrer" style="display:inline-block;text-align:center;background:#c89b3c;color:#18130e;padding:10px 14px;border-radius:6px;font-weight:700;text-decoration:none">
        ${isEn ? '★ Wishlist on Steam' : '★ Dodaj do listy życzeń na Steam'}
      </a>
      <button type="button" onclick="closeModal()">${isEn ? 'Close' : 'Zamknij'}</button>
    `;
    modalBackdrop.classList.remove('hidden');
  }
  window.PrimordialAudio?.updateWeatherAmbient(
    gameState.summary.weather,
    (gameState.biome?.activeFireTicks ?? 0) > 0,
  );
  const discCount = gameState.discoveries?.length ?? 0;
  if (discCount > prevDiscCount && prevDiscCount > 0) {
    const latest = gameState.discoveries[discCount - 1];
    if (latest?.tier >= 3) window.PrimordialAudio?.playMetalForge();
    else window.PrimordialAudio?.playDiscovery();
  }
  prevDiscCount = discCount;
  const totalDeaths = (gameState.summary?.deathsSummary || []).reduce((s, d) => s + d.count, 0);
  if (totalDeaths > prevDeathCount && prevDeathCount > 0) {
    window.PrimordialAudio?.playDeathBell();
  }
  prevDeathCount = totalDeaths;
};

fetchState();
