let gameState = null;
let activeTab = 'chronicle';
let leftViewMode = 'camp'; // 'camp' | 'world'
const camera = { zoom: 1, panX: 0, panY: 0 };
let selectedSettlementId = 'settlement-0';
let selectedAgentId = null;
let selectedObjectId = null;
let followNpc = false;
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
  const foodKeys = [
    'berries', 'meat', 'wild_grain', 'milk', 'roasted_meat', 'roasted_berries',
    'smoked_meat', 'dried_berries', 'bread', 'hearty_stew', 'cheese', 'fermented_berries',
  ];
  const food = foodKeys.reduce((s, k) => s + (stocks[k] || 0), 0) + (biome.storedFood || 0);
  const fuel = (stocks.wood || 0) + (stocks.stick || 0) + (stocks.charcoal || 0) + (stocks.coal || 0);
  document.getElementById('hudFood').textContent = `🌾 ${food}`;
  document.getElementById('hudFuel').textContent = `🪵 ${fuel}`;
  document.getElementById('hudGoals').textContent = `🏆 ${epochProgress.completedGoalIds.length}/${epochProgress.totalGoalsCount}`;

  document.getElementById('tabChronicleBtn').textContent = d.tabs.chronicle;
  const workBtn = document.getElementById('tabWorkBtn');
  if (workBtn) workBtn.textContent = isEn ? 'Work' : 'Praca';
  const buildBtn = document.getElementById('tabBuildBtn');
  if (buildBtn) buildBtn.textContent = isEn ? 'Build' : 'Budowa';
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

function renderObjectInspector(el, objectId) {
  const b = gameState.biome || {};
  const stocks = b.stocks || {};
  const isEn = gameState.locale === 'en';
  const entries = {
    wood_pile: {
      title: isEn ? '🪵 Fallen Timber & Sticks' : '🪵 Sterta Drewna i Patyków',
      detail: `${isEn ? 'Sticks' : 'Patyki'}: ${stocks.stick || 0} • ${isEn ? 'Timber' : 'Drewno'}: ${stocks.wood || 0} • ${isEn ? 'Vine' : 'Liany'}: ${stocks.vine || 0} • ${isEn ? 'Charcoal' : 'Węgiel drzewny'}: ${stocks.charcoal || 0}`,
      hint: isEn ? 'Used for fire, shelters, tools and fuel.' : 'Surowiec na opał, narzędzia i schronienia.',
    },
    berry_bush: {
      title: isEn ? '🫐 Wild Bushes & Herbs' : '🫐 Krzewy Jagód i Zioła',
      detail: `${isEn ? 'Berries' : 'Jagody'}: ${stocks.berries || 0} • ${isEn ? 'Herbs' : 'Zioła'}: ${stocks.herbs || 0} • ${isEn ? 'Meat' : 'Mięso'}: ${stocks.meat || 0} • ${isEn ? 'Hide' : 'Skóry'}: ${stocks.hide || 0}`,
      hint: isEn ? 'Provides immediate food, leather and medicine.' : 'Źródło jedzenia, ziół leczniczych i skór.',
    },
    stone_outcrop: {
      title: isEn ? '🪨 Stone & Clay Deposit' : '🪨 Głazy, Krzemień i Glina',
      detail: `${isEn ? 'Sharp Stone' : 'Ostry kamień'}: ${stocks.sharp_stone || 0} • ${isEn ? 'Flint' : 'Krzemień'}: ${stocks.flint || 0} • ${isEn ? 'Clay' : 'Glina'}: ${stocks.clay || 0} • ${isEn ? 'Sand' : 'Piasek'}: ${stocks.quartz_sand || 0}`,
      hint: isEn ? 'Knapped into flint blades or shaped into pottery.' : 'Łupany na krzemienne ostrza lub lepiony w ceramikę.',
    },
    hearth: {
      title: isEn ? '🔥 Central Hearth' : '🔥 Palenisko / Ognisko',
      detail: `${isEn ? 'Active fire ticks' : 'Czas żaru'}: ${b.activeFireTicks || 0} • ${isEn ? 'Wood' : 'Drewno'}: ${stocks.wood || 0} • ${isEn ? 'Coal' : 'Węgiel'}: ${stocks.coal || 0}`,
      hint: isEn ? 'Warms villagers at night and enables cooking & pottery firing.' : 'Ogrzewa osadników w nocy i pozwala gotować oraz wypalać glinę.',
    },
    shelters: {
      title: isEn ? '⛺ Settlement Shelters' : '⛺ Schronienia i Budowle',
      detail: `${isEn ? 'Huts' : 'Szałasy'}: ${b.shelterCount || 0} • ${isEn ? 'Stone Halls' : 'Kamienne domy'}: ${b.stoneBuildingCount || 0} • ${isEn ? 'Capacity' : 'Miejsca'}: ${(b.shelterCount || 0) * 3}`,
      hint: isEn ? 'Protects against blizzards, frost and disease.' : 'Chroni przed śnieżycą, mrozem i epidemiami.',
    },
    workshop: {
      title: isEn ? '🔨 Workshop & Camp Store' : '🔨 Warsztat i Magazyn Wyrobów',
      detail: (b.communalStoreSummary || []).length
        ? b.communalStoreSummary.slice(0, 8).map((it) => `${it.name} ×${it.count}`).join(' • ')
        : (isEn ? 'Tools & crafted gear are stored here.' : 'Tutaj trafiają wytworzone narzędzia i wyroby.'),
      hint: b.hasKiln ? (isEn ? '🏺 Kiln furnace active (high-temp smelting).' : '🏺 Piec hutniczy gotowy do wytopu metali.') : (isEn ? 'Craft benches & communal storage.' : 'Stanowisko rzemieślnicze osady.'),
    },
    mine: {
      title: isEn ? '⛏ Ore Seam & Coal' : '⛏ Złoża Rud i Węgla',
      detail: `${isEn ? 'Copper ore' : 'Ruda miedzi'}: ${stocks.copper_ore || 0} • ${isEn ? 'Tin' : 'Cyna'}: ${stocks.tin_ore || 0} • ${isEn ? 'Iron' : 'Żelazo'}: ${stocks.iron_ore || 0} • ${isEn ? 'Coal' : 'Węgiel'}: ${stocks.coal || 0}`,
      hint: isEn ? 'Smelted inside a kiln furnace into bronze, iron and steel.' : 'Przetapiane w piecu hutniczym na brąz, żelazo i stal.',
    },
    farm: {
      title: isEn ? '🌾 Cultivated Soil' : '🌾 Pole Uprawne i Gleba',
      detail: `${isEn ? 'Soil fertility' : 'Żyzność gleby'}: ${b.soilHealth ?? 100}% • ${isEn ? 'Grain' : 'Ziarno'}: ${stocks.wild_grain || 0} • ${isEn ? 'Flour' : 'Mąka'}: ${stocks.flour || 0}`,
      hint: isEn ? 'Fertilized by livestock manure and worked with hoes/sickles.' : 'Nawożone przez stado i uprawiane motyką/sierpem.',
    },
    livestock: {
      title: isEn ? '🐐 Domesticated Herd' : '🐐 Udomowione Stado',
      detail: `${isEn ? 'Animals' : 'Sztuk'}: ${b.livestockCount || 0} • ${isEn ? 'Milk' : 'Mleko'}: ${stocks.milk || 0} • ${isEn ? 'Cheese' : 'Ser'}: ${stocks.cheese || 0}`,
      hint: isEn ? 'Supplies milk, cheese, hides and manure for fields.' : 'Daje mleko, ser dojrzewający, skóry i nawóz pod uprawy.',
    },
    granary: {
      title: isEn ? '🏚 Village Granary' : '🏚 Spichlerz Osady',
      detail: `${isEn ? 'Granaries' : 'Spichlerze'}: ${b.granaryCount || 0} • ${isEn ? 'Stored reserves' : 'Zmagazynowane zapasy'}: ${b.storedFood || 0}`,
      hint: isEn ? 'Preserves surplus food safely for winter.' : 'Chroni nadwyżki żywności przed zepsuciem i zimą.',
    },
    archive: {
      title: isEn ? '📜 Knowledge Archive' : '📜 Archiwum Tabliczek i Zwojów',
      detail: `${isEn ? 'Recorded recipes' : 'Zapisane receptury'}: ${b.archiveCount || 0}` +
        ((b.archiveRecords || []).length ? ` (${b.archiveRecords.slice(0, 5).map((r) => r.itemName).join(', ')})` : ''),
      hint: isEn ? 'Protects technologies from being lost when elders die.' : 'Chroni wiedzę przed utratą po śmierci starszyzny.',
    },
    wildlife: {
      title: isEn ? '🦌 Wild Game Herd' : '🦌 Dzika Zwierzyna Łowna',
      detail: `${isEn ? 'Density' : 'Gęstość populacji'}: ${Math.round((gameState.mainCampEcology?.wildlifeDensity ?? 0.8) * 100)}% • ${isEn ? 'Biome' : 'Biom'}: ${gameState.dictionary.biomes[gameState.mainCampEcology?.biome] || gameState.mainCampEcology?.biome || '—'}`,
      hint: isEn ? 'Depleted by overhunting; regenerates in spring & summer.' : 'Maleje od intensywnych polowań; odradza się wiosną i latem.',
    },
    river: {
      title: isEn ? '💧 Flowing River' : '💧 Rzeka i Brzeg',
      detail: `${isEn ? 'Soil fertility bonus' : 'Bonus żyzności gleby'}: +${Math.round((gameState.mainCampEcology?.fertility ?? 0.8) * 100)}% • ${isEn ? 'Sand/Clay' : 'Piasek/Glina'}: ${(stocks.quartz_sand || 0) + (stocks.clay || 0)}`,
      hint: isEn ? 'Protects crops from drought and supplies clay & quartz sand.' : 'Chroni uprawy przed suszą oraz dostarcza gliny i piasku.',
    },
  };
  if (objectId.startsWith('blueprint:')) {
    const bp = (b.blueprints || []).find((x) => x.id === objectId.slice(10));
    if (!bp) return false;
    const pct = bp.workRequired > 0 ? Math.round((bp.progress / bp.workRequired) * 100) : 0;
    const mats = Object.entries(bp.requiredMaterials || {}).map(([k, req]) => `${k} ${bp.deliveredMaterials?.[k] || 0}/${req}`).join(', ');
    el.innerHTML = `<div style="display:flex;justify-content:space-between;gap:6px"><strong>📐 ${isEn ? bp.labelEn : bp.labelPl}</strong><span style="color:#38bdf8;font-size:0.76rem">${bp.status === 'building' ? `${pct}%` : (isEn ? 'Needs mats' : 'Czeka na mat.')}</span></div><div style="font-size:0.78rem;margin-top:4px;color:#d6c7b2">${mats}</div>`;
    return true;
  }
  if (objectId.startsWith('raider:')) {
    const r = (b.raiders || []).find((x) => x.id === objectId.slice(7));
    if (!r) return false;
    el.innerHTML = `<div style="display:flex;justify-content:space-between;gap:6px"><strong>⚔ ${r.name}</strong><span style="color:#f87171;font-size:0.76rem">${r.health}/${r.maxHealth} HP</span></div><div style="font-size:0.78rem;margin-top:4px;color:#d6c7b2">${isEn ? r.weaponLabelEn : r.weaponLabelPl} • ${isEn ? 'Morale' : 'Morale'}: ${r.morale}% • ${r.state}</div>`;
    return true;
  }
  if (objectId.startsWith('fire:')) {
    const f = (b.campFires || []).find((x) => x.id === objectId.slice(5));
    if (!f) return false;
    el.innerHTML = `<div style="display:flex;justify-content:space-between;gap:6px"><strong>🔥 ${isEn ? 'Wildfire' : 'Pożar'}</strong><span style="color:#fb923c;font-size:0.76rem">${Math.round(f.intensity)}%</span></div><div style="font-size:0.78rem;margin-top:4px;color:#d6c7b2">${isEn ? 'Colonists rush to extinguish active camp fires.' : 'Osadnicy biegną gasić aktywny pożar.'}</div>`;
    return true;
  }
  if (objectId.startsWith('grave:')) {
    const gid = objectId.slice(6);
    const grave = (b.graves || []).find((g) => g.agentId === gid);
    if (!grave) return false;
    const causes = {
      starvation: isEn ? 'starvation' : 'głodu',
      hypothermia: isEn ? 'hypothermia' : 'wychłodzenia',
      old_age: isEn ? 'old age' : 'podeszłego wieku',
      conflict: isEn ? 'conflict' : 'walki w osadzie',
      accident: isEn ? 'accident' : 'nieszczęśliwego wypadku',
    };
    el.innerHTML = `
      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px">
        <strong>🪦 ${grave.name} (${grave.age} ${isEn ? 'y' : 'l'})</strong>
        <span style="color:#e5b853;font-size:0.76rem">${isEn ? 'Memorial Cairn' : 'Kurhan / Mogiła'}</span>
      </div>
      <div style="font-size:0.78rem;margin-top:4px;color:#d6c7b2">
        ${isEn ? 'Died in Year' : 'Zmarł(a) w roku'} ${grave.deathYear} — ${isEn ? 'cause' : 'przyczyna'}: ${causes[grave.causeOfDeath] || grave.causeOfDeath}.
      </div>
    `;
    return true;
  }

  const info = entries[objectId];
  if (!info) return false;
  el.innerHTML = `
    <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px">
      <strong>${info.title}</strong>
      <span style="color:#e5b853;font-size:0.76rem">${info.hint}</span>
    </div>
    <div style="font-size:0.78rem;margin-top:4px;color:#d6c7b2">${info.detail}</div>
  `;
  return true;
}

function renderNpcBottomInspector() {
  const el = document.getElementById('ecologyInspector');
  if (!gameState || leftViewMode !== 'camp') return;

  window.PrimordialColonyWork?.renderAlertStack(gameState, (type, id) => {
    if (type === 'npc') {
      selectedAgentId = id;
      selectedObjectId = null;
    } else {
      selectedObjectId = id;
    }
    renderMap();
    renderNpcBottomInspector();
  });

  window.PrimordialPawnInspector?.renderColonistBar(gameState, selectedAgentId, (id) => {
    selectedAgentId = id;
    selectedObjectId = null;
    renderMap();
    renderNpcBottomInspector();
    if (activeTab === 'clan') renderTab();
  });

  if (selectedObjectId && renderObjectInspector(el, selectedObjectId)) return;

  const pop = gameState.alivePopulation || [];
  const agent = pop.find((a) => a.id === selectedAgentId) || pop[0];
  if (!agent) return;
  selectedAgentId = agent.id;

  if (window.PrimordialPawnInspector) {
    window.PrimordialPawnInspector.renderPawnInspector(el, agent, gameState);
    return;
  }
}

function renderMap(timeMs = performance.now()) {
  const canvas = document.getElementById('worldMap');
  if (leftViewMode === 'camp') {
    if (followNpc && selectedAgentId && gameState) {
      const target = (gameState.alivePopulation || []).find((a) => a.id === selectedAgentId);
      if (target) {
        const pos = window.PrimordialCampPawns?.getSmoothCampCoords(target) || { x: target.campX ?? 50, y: target.campY ?? 50 };
        const desiredPanX = (canvas.width / 2 - (pos.x / 100) * canvas.width) * camera.zoom;
        const desiredPanY = (canvas.height / 2 - (pos.y / 100) * canvas.height) * camera.zoom;
        camera.panX += (desiredPanX - camera.panX) * 0.12;
        camera.panY += (desiredPanY - camera.panY) * 0.12;
      }
    }
    window.PrimordialCampRenderer.renderCampView(canvas, gameState, selectedAgentId, selectedObjectId, timeMs, camera);
  } else {
    window.PrimordialMapRenderer.renderWorldMap2D(
      canvas,
      gameState,
      camera,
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

  if (activeTab === 'work') {
    window.PrimordialColonyWork?.renderWorkTab(el, gameState, (agentId, category, priority) => {
      apiPost('/api/game/work-priority', { agentId, category, priority });
    });
    return;
  }

  if (activeTab === 'build') {
    window.ColonyBuild?.renderBuildTab(el, gameState, gameState.locale || 'pl', {
      onQueueBlueprint: (kind) => apiPost('/api/game/blueprint', { kind }),
      onCancelBlueprint: (blueprintId) => apiPost('/api/game/blueprint/cancel', { blueprintId }),
      onToggleZone: (zoneId, enabled) => apiPost('/api/game/stockpile', { zoneId, enabled }),
      onTriggerRaid: () => apiPost('/api/game/raid', {}),
      onDraftAll: (drafted) => apiPost('/api/game/draft', { agentId: 'all', drafted }),
      onTriggerFire: () => apiPost('/api/game/fire', {}),
    });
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
      window.PrimordialChronicle.renderTechTree(el, gameState.discoveries, isEn, gameState.techCatalog);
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

window.selectNpc = (id) => { selectedAgentId = id; selectedObjectId = null; renderMap(); renderNpcBottomInspector(); renderTab(); };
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

const drawerPanel = document.getElementById('drawerPanel');
const drawerTitle = document.getElementById('drawerTitle');
let drawerOpen = false;

function syncDrawerUi() {
  if (!drawerPanel) return;
  drawerPanel.classList.toggle('hidden', !drawerOpen);
  drawerPanel.classList.toggle('wide', activeTab === 'codex');
  document.querySelectorAll('.tab-btn').forEach((b) => {
    b.classList.toggle('active', drawerOpen && b.dataset.tab === activeTab);
  });
  if (drawerTitle) {
    const activeBtn = document.querySelector(`.tab-btn[data-tab="${activeTab}"]`);
    drawerTitle.textContent = activeBtn ? activeBtn.textContent : activeTab;
  }
}

document.getElementById('drawerCloseBtn')?.addEventListener('click', () => {
  drawerOpen = false;
  syncDrawerUi();
});

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const nextTab = btn.dataset.tab;
    if (drawerOpen && activeTab === nextTab) {
      drawerOpen = false;
    } else {
      activeTab = nextTab;
      drawerOpen = true;
      renderTab();
    }
    syncDrawerUi();
  });
});

function setZoom(nextZoom) {
  camera.zoom = Math.max(0.75, Math.min(3.5, nextZoom));
  document.getElementById('zoomResetBtn').textContent = `${Math.round(camera.zoom * 100)}%`;
  renderMap();
}
document.getElementById('followNpcBtn')?.addEventListener('click', (e) => {
  followNpc = !followNpc;
  e.currentTarget.classList.toggle('active', followNpc);
  if (followNpc && camera.zoom < 1.5) setZoom(1.6);
});
document.getElementById('zoomInBtn').addEventListener('click', () => setZoom(camera.zoom + 0.25));
document.getElementById('zoomOutBtn').addEventListener('click', () => setZoom(camera.zoom - 0.25));
document.getElementById('zoomResetBtn').addEventListener('click', () => {
  camera.panX = 0;
  camera.panY = 0;
  setZoom(1);
});

const worldCanvas = document.getElementById('worldMap');
function resizeWorldCanvas() {
  const rect = worldCanvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(320, Math.floor(rect.width * dpr));
  const h = Math.max(240, Math.floor(rect.height * dpr));
  if (worldCanvas.width !== w || worldCanvas.height !== h) {
    worldCanvas.width = w;
    worldCanvas.height = h;
    renderMap();
  }
}
window.addEventListener('resize', resizeWorldCanvas);
function screenToCanvasCoords(clientX, clientY) {
  const rect = worldCanvas.getBoundingClientRect();
  const canvasX = ((clientX - rect.left) / rect.width) * worldCanvas.width;
  const canvasY = ((clientY - rect.top) / rect.height) * worldCanvas.height;
  const worldX = (canvasX - worldCanvas.width / 2 - camera.panX) / camera.zoom + worldCanvas.width / 2;
  const worldY = (canvasY - worldCanvas.height / 2 - camera.panY) / camera.zoom + worldCanvas.height / 2;
  return { canvasX, canvasY, worldX, worldY };
}

function handleCanvasTap(clientX, clientY) {
  if (!gameState) return;
  const { canvasX, canvasY, worldX, worldY } = screenToCanvasCoords(clientX, clientY);
  if (leftViewMode === 'camp') {
    const getPos = window.PrimordialCampRenderer?.getCampScreenPos;
    let closestNpc = null;
    let bestD = 38 * Math.max(0.85, camera.zoom);
    for (const a of gameState.alivePopulation || []) {
      const p = window.PrimordialCampPawns?.getSmoothCampCoords(a) || { x: a.campX ?? 50, y: a.campY ?? 50 };
      const sp = getPos ? getPos(p.x, p.y, worldCanvas, camera) : { x: worldX, y: worldY };
      const d = Math.hypot(sp.x - canvasX, sp.y - canvasY);
      if (d < bestD) { bestD = d; closestNpc = a; }
    }
    if (closestNpc) {
      selectedAgentId = closestNpc.id;
      selectedObjectId = null;
      renderMap();
      renderNpcBottomInspector();
      if (drawerOpen && activeTab === 'clan') renderTab();
      return;
    }
    const objId = window.PrimordialCampRenderer?.findCampObjectAt?.(canvasX, canvasY, worldCanvas, camera);
    if (objId) {
      selectedObjectId = objId;
      renderMap();
      renderNpcBottomInspector();
    }
    return;
  }

  if (!gameState.map) return;
  const baseCell = Math.min(worldCanvas.width / gameState.map.width, worldCanvas.height / gameState.map.height);
  const x = Math.floor(worldX / baseCell);
  const y = Math.floor(worldY / baseCell);
  const tile = gameState.map.tiles.find((t) => t.x === x && t.y === y);
  if (!tile) return;
  const settlement = gameState.settlements.find((s) => s.x === x && s.y === y);
  if (settlement) selectedSettlementId = settlement.id;
  const biomeName = gameState.dictionary.biomes[tile.biome] || tile.biome;
  const relList = settlement
    ? Object.entries(settlement.relations || {})
        .map(([id, val]) => `${gameState.settlements.find((o) => o.id === id)?.name || id}: ${val > 0 ? '+' : ''}${val}`)
        .join(', ')
    : '';
  document.getElementById('ecologyInspector').innerHTML =
    `<strong>(${tile.x}, ${tile.y}) ${biomeName}</strong> • ${gameState.locale === 'en' ? 'Fertility' : 'Żyzność'}: ${tile.fertility} • ${gameState.locale === 'en' ? 'Wood' : 'Drewno'}: ${tile.woodDensity} • ${gameState.locale === 'en' ? 'Ore' : 'Ruda'}: ${tile.oreRichness}` +
    (settlement ? `<br/><strong style="color:#e5b853">${settlement.name} (T${settlement.highestTierReached})</strong> • 🐐 ${settlement.livestockCount || 0} • 🌾 ${Math.round((settlement.soilHealth ?? 1) * 100)}%` + (relList ? ` • 🤝 ${relList}` : '') : '');
  renderMap();
  if (activeTab === 'directives') renderTab();
}

let dragState = null;
let pinchStartDist = 0;
let pinchStartZoom = 1;

worldCanvas.addEventListener('mousedown', (e) => {
  dragState = { x: e.clientX, y: e.clientY, panX: camera.panX, panY: camera.panY, moved: false };
});
window.addEventListener('mousemove', (e) => {
  if (!dragState) return;
  const dx = e.clientX - dragState.x;
  const dy = e.clientY - dragState.y;
  if (Math.hypot(dx, dy) > 5) dragState.moved = true;
  if (dragState.moved) {
    const rect = worldCanvas.getBoundingClientRect();
    camera.panX = dragState.panX + dx * (worldCanvas.width / rect.width);
    camera.panY = dragState.panY + dy * (worldCanvas.height / rect.height);
    renderMap();
  }
});
window.addEventListener('mouseup', (e) => {
  if (!dragState) return;
  const wasClick = !dragState.moved;
  dragState = null;
  if (wasClick && e.target === worldCanvas) handleCanvasTap(e.clientX, e.clientY);
});

worldCanvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  setZoom(camera.zoom + (e.deltaY < 0 ? 0.15 : -0.15));
}, { passive: false });

worldCanvas.addEventListener('touchstart', (e) => {
  if (e.touches.length === 1) {
    const t = e.touches[0];
    dragState = { x: t.clientX, y: t.clientY, panX: camera.panX, panY: camera.panY, moved: false };
  } else if (e.touches.length === 2) {
    dragState = null;
    pinchStartDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    pinchStartZoom = camera.zoom;
  }
}, { passive: true });
worldCanvas.addEventListener('touchmove', (e) => {
  if (e.touches.length === 1 && dragState) {
    const t = e.touches[0];
    const dx = t.clientX - dragState.x;
    const dy = t.clientY - dragState.y;
    if (Math.hypot(dx, dy) > 6) dragState.moved = true;
    if (dragState.moved) {
      e.preventDefault();
      const rect = worldCanvas.getBoundingClientRect();
      camera.panX = dragState.panX + dx * (worldCanvas.width / rect.width);
      camera.panY = dragState.panY + dy * (worldCanvas.height / rect.height);
      renderMap();
    }
  } else if (e.touches.length === 2 && pinchStartDist > 0) {
    e.preventDefault();
    const dist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    setZoom(pinchStartZoom * (dist / pinchStartDist));
  }
}, { passive: false });
worldCanvas.addEventListener('touchend', (e) => {
  if (dragState && !dragState.moved && e.changedTouches.length === 1) {
    const t = e.changedTouches[0];
    handleCanvasTap(t.clientX, t.clientY);
  }
  if (e.touches.length === 0) { dragState = null; pinchStartDist = 0; }
});

const mapTooltip = document.getElementById('mapTooltip');
worldCanvas.addEventListener('mousemove', (e) => {
  if (!gameState || leftViewMode === 'camp' || !gameState.map || dragState?.moved) {
    mapTooltip.classList.add('hidden');
    return;
  }
  const { worldX, worldY } = screenToCanvasCoords(e.clientX, e.clientY);
  const baseCell = Math.min(worldCanvas.width / gameState.map.width, worldCanvas.height / gameState.map.height);
  const x = Math.floor(worldX / baseCell);
  const y = Math.floor(worldY / baseCell);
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
worldCanvas.addEventListener('mouseleave', () => {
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
  window.PrimordialColonyWork?.trackWorldPopups(gameState, performance.now());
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

resizeWorldCanvas();
syncDrawerUi();
fetchState();
