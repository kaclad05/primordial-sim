// RimWorld-style Build Queue, Stockpile Zones, Thermal Insulation & Raids tab.
(function () {
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderBuildTab(container, gameState, locale, handlers) {
    if (!container || !gameState) return;
    const isEn = locale === 'en';
    const b = gameState.biome || {};
    const thermal = b.thermal || { outdoorTemp: gameState.summary?.temperature ?? 15, indoorTemp: gameState.summary?.temperature ?? 15, insulation: 0, shelterTier: 'none', heatBonus: 0 };
    const unlocked = b.unlockedBlueprints || [];
    const queue = b.blueprints || [];
    const zones = b.stockpileZones || [];
    const raiders = b.raiders || [];

    const tierLabel =
      thermal.shelterTier === 'stone'
        ? (isEn ? 'Stone masonry' : 'Kamienna budowla')
        : thermal.shelterTier === 'basic'
          ? (isEn ? 'Basic shelter' : 'Schronienie')
          : (isEn ? 'Open air' : 'Gołe niebo');

    const thermalHtml = `
      <div class="card">
        <div class="card-title">🌡 ${isEn ? 'Thermal Insulation' : 'Izolacja cieplna wnętrz'}</div>
        <div class="grid-stats">
          <div><span class="muted">${isEn ? 'Outdoor' : 'Na zewnątrz'}:</span> <b>${thermal.outdoorTemp}°C</b></div>
          <div><span class="muted">${isEn ? 'Indoor' : 'Wewnątrz'}:</span> <b>${thermal.indoorTemp}°C</b></div>
          <div><span class="muted">${isEn ? 'Insulation' : 'Izolacja'}:</span> <b>${Math.round((thermal.insulation || 0) * 100)}%</b></div>
          <div><span class="muted">${isEn ? 'Shelter' : 'Zabudowa'}:</span> <b>${esc(tierLabel)}</b></div>
        </div>
      </div>`;

    const unlockedHtml = unlocked.length === 0
      ? `<p class="muted">${isEn ? 'No buildable structures discovered yet. Colonists must discover shelters, hearths, kilns, etc. first.' : 'Nie odkryto jeszcze żadnych budowli. Koloniści muszą najpierw wynaleźć schronienie, palenisko, piec lub kopiec grobowy.'}</p>`
      : `<div class="build-grid">${unlocked.map((spec) => {
          const cost = Object.entries(spec.requiredMaterials || {}).map(([k, v]) => `${k}: ${v}`).join(', ');
          return `<button type="button" class="btn-small" data-bp-kind="${esc(spec.kind)}">📐 ${esc(spec.label)}<div class="muted" style="font-size:10px">${esc(cost)}</div></button>`;
        }).join('')}</div>`;

    const queueHtml = queue.length === 0
      ? `<p class="muted">${isEn ? 'Build queue is empty.' : 'Kolejka budowy jest pusta.'}</p>`
      : queue.map((bp) => {
          const pct = bp.workRequired > 0 ? Math.round((bp.progress / bp.workRequired) * 100) : 0;
          const mats = Object.entries(bp.requiredMaterials || {})
            .map(([k, req]) => `${k} ${bp.deliveredMaterials?.[k] || 0}/${req}`)
            .join(', ');
          return `<div class="queue-row">
            <div>
              <b>📐 ${esc(isEn ? bp.labelEn : bp.labelPl)}</b>
              <div class="muted" style="font-size:11px">${bp.status === 'building' ? (isEn ? `Building ${pct}%` : `Budowa ${pct}%`) : (isEn ? 'Waiting for materials' : 'Czeka na materiały')}: ${esc(mats)}</div>
            </div>
            <button type="button" class="btn-small" data-cancel-bp="${esc(bp.id)}">✕</button>
          </div>`;
        }).join('');

    const zonesHtml = zones.map((z) => `
      <label class="zone-toggle">
        <input type="checkbox" data-zone-id="${esc(z.id)}" ${z.enabled ? 'checked' : ''} />
        <span>${esc(isEn ? z.labelEn : z.labelPl)}</span>
      </label>`).join('');

    const raidHtml = raiders.length > 0
      ? `<div class="muted" style="color:#fca5a5;margin-bottom:6px">${isEn ? `${raiders.length} active raiders on camp map!` : `Aktywny najazd: ${raiders.length} wrogów na mapie obozu!`}</div>`
      : '';
    const fires = b.campFires || [];
    const integrity = Math.round(b.shelterIntegrity ?? 100);
    const anyDrafted = (gameState.alivePopulation || []).some((a) => a.drafted);

    container.innerHTML = `
      ${thermalHtml}
      <div class="card">
        <div class="card-title">📐 ${isEn ? 'Blueprints (discovered only)' : 'Plany budowy (tylko odkryte)'}</div>
        ${unlockedHtml}
      </div>
      <div class="card">
        <div class="card-title">🏗 ${isEn ? 'Active Build Queue' : 'Kolejka budowy'} (${queue.length})</div>
        ${queueHtml}
      </div>
      <div class="card">
        <div class="card-title">📦 ${isEn ? 'Stockpile Zones' : 'Strefy magazynowe'}</div>
        <div class="zone-list">${zonesHtml}</div>
      </div>
      <div class="card">
        <div class="card-title">⚔ ${isEn ? 'Camp Defense, Integrity & Hazards' : 'Obrona obozu, stan i zagrożenia'}</div>
        <div class="muted" style="font-size:11px;margin-bottom:6px">${isEn ? 'Shelter integrity' : 'Stan schronień'}: <b>${(b.shelterCount || 0) > 0 ? `${integrity}%` : '—'}</b> • ${isEn ? 'Fires' : 'Pożary'}: <b>${fires.length}</b></div>
        ${raidHtml}
        <div style="display:flex;flex-wrap:wrap;gap:6px">
          <button type="button" class="btn-small" data-draft-all="${anyDrafted ? '0' : '1'}">${anyDrafted ? (isEn ? '🏳 Stand Down' : '🏳 Odwołaj alarm') : (isEn ? '🛡 Draft All' : '🛡 Mobilizuj wszystkich')}</button>
          <button type="button" class="btn-small" data-trigger-raid="1">⚔ ${isEn ? 'Test raid' : 'Najazd testowy'}</button>
          <button type="button" class="btn-small" data-trigger-fire="1">🔥 ${isEn ? 'Test fire' : 'Pożar testowy'}</button>
        </div>
      </div>`;

    container.querySelectorAll('[data-bp-kind]').forEach((btn) => {
      btn.addEventListener('click', () => handlers.onQueueBlueprint(btn.dataset.bpKind));
    });
    container.querySelectorAll('[data-cancel-bp]').forEach((btn) => {
      btn.addEventListener('click', () => handlers.onCancelBlueprint(btn.dataset.cancelBp));
    });
    container.querySelectorAll('[data-zone-id]').forEach((chk) => {
      chk.addEventListener('change', () => handlers.onToggleZone(chk.dataset.zoneId, chk.checked));
    });
    container.querySelectorAll('[data-trigger-raid]').forEach((btn) => {
      btn.addEventListener('click', () => handlers.onTriggerRaid());
    });
    container.querySelectorAll('[data-draft-all]').forEach((btn) => {
      btn.addEventListener('click', () => handlers.onDraftAll?.(btn.dataset.draftAll === '1'));
    });
    container.querySelectorAll('[data-trigger-fire]').forEach((btn) => {
      btn.addEventListener('click', () => handlers.onTriggerFire?.());
    });
  }

  window.ColonyBuild = { renderBuildTab };
})();
