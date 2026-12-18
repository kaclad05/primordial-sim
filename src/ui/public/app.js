let gameState = null;
let activeTab = 'chronicle';
let leftViewMode = 'camp'; // 'camp' | 'world'
let mapZoom = 1;
let selectedSettlementId = 'settlement-0';
let selectedAgentId = null;
let timerId = null;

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
  const speedConfig = {
    '1x': { ms: 250, count: 1 },
    '2x': { ms: 125, count: 1 },
    '4x': { ms: 125, count: 2 },
    '8x': { ms: 125, count: 4 },
    '16x': { ms: 125, count: 8 },
  };
  const cfg = speedConfig[gameState.speed] || speedConfig['1x'];
  let inFlight = false;
  timerId = setInterval(async () => {
    if (!gameState || gameState.isPaused || inFlight) return;
    inFlight = true;
    try {
      await apiPost('/api/game/step', { action: 'tick', count: cfg.count });
    } finally {
      inFlight = false;
    }
  }, cfg.ms);
}

function renderHud() {
  if (!gameState) return;
  const { summary, dictionary: d, epochProgress, biome } = gameState;
  const isEn = gameState.locale === 'en';
  const seasonLabel = d.seasons[summary.season] || summary.season;
  const phaseLabel = d.dayPhases?.[summary.dayPhase] || summary.dayPhase || '';
  const dayNum = summary.dayInSeason ?? 1;
  const timeStr = summary.timeString || '06:00';
  const weatherLabel = d.weather[summary.weather] || summary.weather;

  document.getElementById('hudDate').textContent =
    `${isEn ? 'Yr' : 'Rok'} ${summary.year} • ${seasonLabel} • ${isEn ? 'Day' : 'Dzień'} ${dayNum} • ${timeStr} (${phaseLabel})`;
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
  document.getElementById('viewCampBtn').textContent = isEn ? '⛺ Camp NPCs' : '⛺ Obóz NPC';
  document.getElementById('viewWorldBtn').textContent = isEn ? '🗺️ World Map' : '🗺️ Mapa Świata';
  document.getElementById('viewCampBtn').classList.toggle('active', leftViewMode === 'camp');
  document.getElementById('viewWorldBtn').classList.toggle('active', leftViewMode === 'world');

  document.querySelectorAll('.speed-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.speed === gameState.speed);
  });
}

function renderNpcBottomInspector() {
  const el = document.getElementById('ecologyInspector');
  if (!gameState || leftViewMode !== 'camp') return;
  const isEn = gameState.locale === 'en';
  const pop = gameState.alivePopulation || [];
  const agent = pop.find((a) => a.id === selectedAgentId) || pop[0];
  if (!agent) return;
  selectedAgentId = agent.id;

  const pct = agent.actionTotalTicks > 0
    ? Math.round(((agent.actionTotalTicks - agent.actionTicksRemaining) / agent.actionTotalTicks) * 100)
    : 0;
  const remMin = (agent.actionTicksRemaining || 0) * 5;
  const taskText = agent.actionLabel
    ? `${agent.actionLabel} (${pct}% • ~${remMin}m)`
    : (isEn ? 'Deciding next task...' : 'Wybiera kolejną czynność...');

  el.innerHTML = `
    <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px">
      <strong>👁️ ${agent.name} (${agent.age} ${isEn ? 'y' : 'l'}, ${gameState.dictionary.roles[agent.role] || agent.role})</strong>
      <span style="color:#e5b853">${taskText}</span>
    </div>
    <div style="font-size:0.78rem;margin-top:4px;color:#d6c7b2">
      ${isEn ? 'Hunger' : 'Głód'}: ${agent.hunger}/100 • ${isEn ? 'Energy' : 'Sen/Energia'}: ${agent.energy}/100 • ${isEn ? 'Warmth' : 'Ciepło'}: ${agent.warmth}/100 • ${isEn ? 'Health' : 'Zdrowie'}: ${agent.health}%
    </div>
  `;
}

function renderMap(timeMs = performance.now()) {
  const canvas = document.getElementById('worldMap');
  if (leftViewMode === 'camp') {
    window.PrimordialCampRenderer.renderCampView(canvas, gameState, selectedAgentId, timeMs);
  } else {
    window.PrimordialMapRenderer.renderWorldMap2D(
      canvas,
      gameState,
      mapZoom,
      selectedSettlementId,
      timeMs,
    );
  }
}

function renderTab() {
  const el = document.getElementById('tabContent');
  if (!gameState) return;
  const isEn = gameState.locale === 'en';
  const d = gameState.dictionary;

  if (activeTab === 'chronicle') {
    if (window.PrimordialChronicle) {
      window.PrimordialChronicle.renderChronicleTab(el, gameState);
      return;
    }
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
    if (window.PrimordialChronicle) {
      window.PrimordialChronicle.renderTechTree(el, gameState.discoveries, isEn);
      return;
    }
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
    const inspected = gameState.alivePopulation.find((a) => a.id === selectedAgentId) || gameState.alivePopulation[0];
    const inspectorHtml = inspected ? `
      <div style="background:rgba(255,255,255,0.55);border:1px solid var(--border-parchment);border-radius:8px;padding:10px;margin-bottom:12px">
        <strong>🔍 ${inspected.name}</strong> — ${inspected.actionLabel || (isEn ? 'Idle' : 'Bezczynny')}<br/>
        <small>${isEn ? 'Energy' : 'Energia'}: ${inspected.energy}% • ${isEn ? 'Hunger' : 'Głód'}: ${inspected.hunger}/100 • ${isEn ? 'Warmth' : 'Ciepło'}: ${inspected.warmth}/100</small>
        <div style="margin-top:6px;font-size:0.78rem;max-height:110px;overflow-y:auto">
          ${[...(inspected.dailyLog || [])].reverse().map((e) => `<div><strong>${isEn ? 'D' : 'Dz'}${e.day} ${e.timeStr}</strong> — ${e.label}</div>`).join('') || `<em>${isEn ? 'No completed activities yet today.' : 'Brak ukończonych czynności.'}</em>`}
        </div>
      </div>
    ` : '';

    el.innerHTML = `${inspectorHtml}
      <table>
        <thead><tr><th>${isEn ? 'Name' : 'Imię'}</th><th>${isEn ? 'Age' : 'Wiek'}</th><th>${isEn ? 'Activity' : 'Czynność'}</th><th>${isEn ? 'Role' : 'Rola'}</th></tr></thead>
        <tbody>
          ${gameState.alivePopulation.map((a) => `
            <tr onclick="selectNpc('${a.id}')" style="cursor:pointer;${a.id === selectedAgentId ? 'background:rgba(200,155,60,0.22)' : ''}">
              <td><strong>${a.name}</strong></td>
              <td>${a.age}</td>
              <td><small>${a.actionLabel || '—'}</small></td>
              <td>
                <select onclick="event.stopPropagation()" onchange="assignRole('${a.settlementId}', '${a.id}', this.value)">
                  ${roles.map((r) => `<option value="${r}" ${a.role === r ? 'selected' : ''}>${d.roles[r] || r}</option>`).join('')}
                </select>
              </td>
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
  renderNpcBottomInspector();
  renderTab();
  syncLoopTimer();
  window.PrimordialTutorial?.renderTutorialBanner(gameState);
}

window.selectNpc = (id) => { selectedAgentId = id; renderMap(); renderNpcBottomInspector(); renderTab(); };
window.resolveDilemma = (instanceId, choiceId) => apiPost('/api/game/dilemma', { instanceId, choiceId });
window.applyPreset = (preset) => apiPost('/api/game/directives', { settlementId: selectedSettlementId, preset });
window.assignRole = (settlementId, agentId, role) => apiPost('/api/game/role', { settlementId, agentId, role });

document.querySelectorAll('.speed-btn').forEach((btn) => {
  btn.addEventListener('click', () => apiPost('/api/game/speed', { speed: btn.dataset.speed }));
});
document.getElementById('stepHourBtn').addEventListener('click', () => apiPost('/api/game/step', { action: 'hour' }));
document.getElementById('stepDayBtn').addEventListener('click', () => apiPost('/api/game/step', { action: 'day' }));
document.getElementById('stepSeasonBtn').addEventListener('click', () => apiPost('/api/game/step', { action: 'season' }));

document.getElementById('viewCampBtn').addEventListener('click', () => { leftViewMode = 'camp'; renderHud(); renderMap(); renderNpcBottomInspector(); });
document.getElementById('viewWorldBtn').addEventListener('click', () => { leftViewMode = 'world'; renderHud(); renderMap(); });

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
  if (!gameState) return;
  const canvas = document.getElementById('worldMap');
  const rect = canvas.getBoundingClientRect();
  if (leftViewMode === 'camp') {
    const cx = ((e.clientX - rect.left) / rect.width) * 100;
    const cy = ((e.clientY - rect.top) / rect.height) * 100;
    let closest = null;
    let bestD = 12;
    for (const a of gameState.alivePopulation || []) {
      const d = Math.hypot((a.campX ?? 50) - cx, (a.campY ?? 50) - cy);
      if (d < bestD) { bestD = d; closest = a; }
    }
    if (closest) {
      selectedAgentId = closest.id;
      renderMap();
      renderNpcBottomInspector();
      if (activeTab === 'clan') renderTab();
    }
    return;
  }

  if (!gameState.map) return;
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
  if (!gameState || leftViewMode === 'camp' || !gameState.map) {
    mapTooltip.classList.add('hidden');
    return;
  }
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
  if (gameState) renderMap(now);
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
