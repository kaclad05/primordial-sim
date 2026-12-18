(() => {
  const ACTION_META = {
    strike: { icon: '🪨', pl: 'Uderzenie', en: 'Strike' },
    rub: { icon: '🌀', pl: 'Tarcie', en: 'Rub' },
    bind: { icon: '🪢', pl: 'Wiązanie', en: 'Bind' },
    heat: { icon: '🔥', pl: 'Ogrzewanie', en: 'Heat' },
    cook: { icon: '🍲', pl: 'Gotowanie', en: 'Cook' },
    smelt: { icon: '⚒️', pl: 'Wytop', en: 'Smelt' },
  };

  const TIER_META = [
    { tier: 0, pl: 'Tier 0 — Surowce', en: 'Tier 0 — Raw' },
    { tier: 1, pl: 'Tier 1 — Ogień i Kamień', en: 'Tier 1 — Fire & Stone' },
    { tier: 2, pl: 'Tier 2 — Ceramika i Osada', en: 'Tier 2 — Pottery & Camp' },
    { tier: 3, pl: 'Tier 3 — Brąz i Pismo', en: 'Tier 3 — Bronze & Script' },
    { tier: 4, pl: 'Tier 4 — Żelazo i Rola', en: 'Tier 4 — Iron & Farming' },
    { tier: 5, pl: 'Tier 5 — Stal i Szkło', en: 'Tier 5 — Steel & Glass' },
  ];

  let chronicleFilter = 'all';
  let chronicleSearch = '';
  let codexView = 'tree';
  let techBranchFilter = 'all';
  let selectedTechId = null;

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function categorizeLine(line) {
    const l = line.toLowerCase();
    if (l.includes('odkry') || l.includes('wytworz') || l.includes('stworzy') || l.includes('odzyska') || l.includes('utracił') || l.includes('discover') || l.includes('craft') || l.includes('lost')) {
      return { cat: 'tech', icon: l.includes('utraci') || l.includes('lost') ? '🕯️' : '💡' };
    }
    if (l.includes('odesz') || l.includes('zmarł') || l.includes('zginą') || l.includes('zdziesiąt') || l.includes('zgasło') || l.includes('died') || l.includes('perish')) {
      return { cat: 'death', icon: '💀' };
    }
    if (l.includes('zamieć') || l.includes('śnieżyc') || l.includes('wichur') || l.includes('susza') || l.includes('upał') || l.includes('zaraza') || l.includes('blizzard') || l.includes('drought') || l.includes('plague')) {
      return { cat: 'climate', icon: l.includes('zaraza') || l.includes('plague') ? '☣️' : '❄️' };
    }
    if (l.includes('narodzi') || l.includes('pakt') || l.includes('sojusz') || l.includes('uczty') || l.includes('rytuał') || l.includes('wysłannicy') || l.includes('born') || l.includes('treaty') || l.includes('feast')) {
      return { cat: 'society', icon: l.includes('narodzi') || l.includes('born') ? '👶' : '🤝' };
    }
    return { cat: 'other', icon: '📜' };
  }

  function renderChronicleEntry(line) {
    const { cat, icon } = categorizeLine(line);
    const match = line.match(/^\[([^\]]+)\]\s*(.*)$/);
    const badge = match ? match[1] : '';
    const body = match ? match[2] : line;
    return `
      <article class="chronicle-card cat-${cat}">
        <div class="chronicle-card-head">
          <span class="chronicle-icon">${icon}</span>
          ${badge ? `<span class="chronicle-date-pill">${escapeHtml(badge)}</span>` : ''}
        </div>
        <div class="chronicle-card-body">${escapeHtml(body)}</div>
      </article>
    `;
  }

  function exportCurrentMarkdown(gameState) {
    const isEn = gameState.locale === 'en';
    const s = gameState.summary;
    const lines = [
      `# ${isEn ? 'Chronicle of Civilization' : 'Kronika Cywilizacji'} — ${s.eraName}`,
      '',
      `- ${isEn ? 'Year' : 'Rok'}: ${s.year}`,
      `- ${isEn ? 'Population' : 'Populacja'}: ${s.finalAlivePopulation} (${isEn ? 'peak' : 'szczyt'}: ${s.peakPopulation})`,
      `- ${isEn ? 'Discoveries' : 'Odkrycia'}: ${gameState.discoveries.length}`,
      `- ${isEn ? 'Drama score' : 'Ocena dramaturgii'}: ${s.dramaScore}`,
      '',
      `## ${isEn ? 'Discoveries' : 'Odkrycia'}`,
      ...gameState.discoveries.map((d) => `- **${d.itemName}** (T${d.tier}, ${isEn ? 'Year' : 'Rok'} ${d.firstDiscoveredYear}, ${d.firstDiscovererName})`),
      '',
      `## ${isEn ? 'Chronicle' : 'Przebieg dziejów'}`,
      ...gameState.chronicleLines.map((l) => `- ${l}`),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kronika-rok-${s.year}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function renderChronicleTab(el, gameState) {
    const isEn = gameState.locale === 'en';
    const dilemmasHtml = gameState.pendingDilemmas.map((dil) => `
      <div class="dilemma-card">
        <h3>⚖️ ${escapeHtml(dil.titlePl)}</h3>
        <p>${escapeHtml(dil.promptPl || dil.descriptionPl || '')}</p>
        <div class="dilemma-choices">
          ${dil.choices.map((c) => `
            <button class="dilemma-choice-btn" onclick="resolveDilemma('${dil.instanceId}', '${c.id}')">
              <strong>${escapeHtml(c.labelPl)}</strong><br/><small>${escapeHtml(c.descriptionPl)}</small>
            </button>
          `).join('')}
        </div>
      </div>
    `).join('');

    const filters = [
      { id: 'all', label: isEn ? 'All' : 'Wszystkie' },
      { id: 'tech', label: isEn ? '💡 Tech' : '💡 Odkrycia' },
      { id: 'society', label: isEn ? '🤝 Society' : '🤝 Ród' },
      { id: 'climate', label: isEn ? '❄️ Climate' : '❄️ Klimat' },
      { id: 'death', label: isEn ? '💀 Deaths' : '💀 Zgony' },
    ];

    const q = chronicleSearch.trim().toLowerCase();
    const filtered = [...gameState.chronicleLines].reverse().filter((line) => {
      if (chronicleFilter !== 'all' && categorizeLine(line).cat !== chronicleFilter) return false;
      if (q && !line.toLowerCase().includes(q)) return false;
      return true;
    });

    el.innerHTML = `
      ${dilemmasHtml}
      <div class="chronicle-toolbar">
        <div class="chronicle-filters">
          ${filters.map((f) => `<button type="button" class="chip-btn ${chronicleFilter === f.id ? 'active' : ''}" data-cfilter="${f.id}">${f.label}</button>`).join('')}
        </div>
        <div class="chronicle-actions">
          <input id="chronicleSearchInput" type="search" value="${escapeHtml(chronicleSearch)}" placeholder="${isEn ? 'Search chronicle...' : 'Szukaj w kronice...'}" />
          <button type="button" id="openBookBtn" class="primary">📖 ${isEn ? 'Chronicle Book' : 'Księga Kroniki'}</button>
          <button type="button" id="exportMdBtn">⬇ .md</button>
        </div>
      </div>
      <div class="chronicle-feed">
        ${filtered.slice(0, 250).map(renderChronicleEntry).join('') || `<p class="muted">${isEn ? 'No matching chronicle entries.' : 'Brak pasujących wpisów w kronice.'}</p>`}
      </div>
    `;

    el.querySelectorAll('[data-cfilter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        chronicleFilter = btn.dataset.cfilter;
        renderChronicleTab(el, gameState);
      });
    });
    const searchEl = document.getElementById('chronicleSearchInput');
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        chronicleSearch = e.target.value;
        renderChronicleTab(el, gameState);
      });
    }
    document.getElementById('openBookBtn')?.addEventListener('click', () => openChronicleBookModal(gameState));
    document.getElementById('exportMdBtn')?.addEventListener('click', () => exportCurrentMarkdown(gameState));
  }

  function buildTechEdges(discoveries) {
    const byId = new Map();
    discoveries.forEach((d) => { if (!byId.has(d.itemId)) byId.set(d.itemId, d); });
    const edges = [];
    for (const d of discoveries) {
      const parents = new Set(d.inputIds || []);
      if (d.requiresFire && byId.has('fire')) parents.add('fire');
      if (d.requiresKiln && byId.has('kiln_furnace')) parents.add('kiln_furnace');
      for (const pid of parents) {
        if (pid !== d.itemId && byId.has(pid)) {
          edges.push({ from: pid, to: d.itemId });
        }
      }
    }
    return { byId, edges };
  }

  const BRANCHES = [
    { id: 'all', pl: 'Wszystkie', en: 'All' },
    { id: 'survival', pl: '🔥 Przetrwanie', en: '🔥 Survival' },
    { id: 'tools', pl: '⚒️ Narzędzia', en: '⚒️ Tools' },
    { id: 'food', pl: '🌾 Żywność', en: '🌾 Food' },
    { id: 'pottery', pl: '🏺 Budowle', en: '🏺 Craft & Stone' },
    { id: 'metallurgy', pl: '⚙️ Metale', en: '⚙️ Metallurgy' },
    { id: 'culture', pl: '📜 Pismo', en: '📜 Culture' },
  ];

  function drawTechConnectors(container, edges, highlightId) {
    const svg = container.querySelector('.tech-tree-svg');
    if (!svg) return;
    const rect = container.getBoundingClientRect();
    svg.setAttribute('width', String(container.scrollWidth));
    svg.setAttribute('height', String(container.scrollHeight));
    const paths = [];
    for (const e of edges) {
      const isActive = highlightId && (e.from === highlightId || e.to === highlightId);
      if (edges.length > 30 && !isActive) continue;
      const fromEl = container.querySelector(`[data-tech-id="${e.from}"]`);
      const toEl = container.querySelector(`[data-tech-id="${e.to}"]`);
      if (!fromEl || !toEl) continue;
      const r1 = fromEl.getBoundingClientRect();
      const r2 = toEl.getBoundingClientRect();
      const x1 = r1.right - rect.left + container.scrollLeft;
      const y1 = r1.top + r1.height / 2 - rect.top + container.scrollTop;
      const x2 = r2.left - rect.left + container.scrollLeft;
      const y2 = r2.top + r2.height / 2 - rect.top + container.scrollTop;
      const cx = (x1 + x2) / 2;
      paths.push(`<path d="M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}" class="tech-edge ${isActive ? 'active' : ''}" />`);
    }
    svg.innerHTML = paths.join('');
  }

  function renderTechTree(el, discoveries, isEn, techCatalog = []) {
    const discById = new Map();
    for (const d of discoveries) {
      if (!discById.has(d.itemId)) discById.set(d.itemId, d);
    }

    const merged = [];
    const seen = new Set();
    for (const cat of techCatalog) {
      seen.add(cat.itemId);
      const disc = discById.get(cat.itemId);
      merged.push(
        disc
          ? { ...cat, ...disc, branch: cat.branch, locked: false }
          : { ...cat, locked: true },
      );
    }
    for (const d of discoveries) {
      if (!seen.has(d.itemId)) {
        seen.add(d.itemId);
        merged.push({ ...d, branch: 'tools', locked: false });
      }
    }

    const discoveredCount = merged.filter((m) => !m.locked).length;
    const branchPills = BRANCHES.map((b) =>
      `<button type="button" class="chip-btn ${techBranchFilter === b.id ? 'active' : ''}" data-tbranch="${b.id}">${isEn ? b.en : b.pl}</button>`,
    ).join('');

    const headerHtml = `
      <div class="codex-header">
        <div class="hud-group">
          <button type="button" class="chip-btn ${codexView === 'tree' ? 'active' : ''}" id="codexTreeBtn">🌳 ${isEn ? 'Tech Tree' : 'Drzewko Technologii'}</button>
          <button type="button" class="chip-btn ${codexView === 'table' ? 'active' : ''}" id="codexTableBtn">📋 ${isEn ? 'Table' : 'Tabela'}</button>
        </div>
        <span class="badge tier">${discoveredCount} / ${merged.length} ${isEn ? 'unlocked' : 'odkrytych'}</span>
      </div>
      <div class="tech-branch-bar">${branchPills}</div>
    `;

    const visibleNodes = merged.filter((m) => techBranchFilter === 'all' || m.branch === techBranchFilter);

    if (codexView === 'table') {
      el.innerHTML = `${headerHtml}
        <table>
          <thead><tr><th>${isEn ? 'Technology' : 'Technologia'}</th><th>Tier</th><th>${isEn ? 'Ingredients' : 'Składniki'}</th><th>Status</th></tr></thead>
          <tbody>
            ${visibleNodes.map((n) => `
              <tr class="${n.locked ? 'muted-row' : ''}">
                <td><strong>${n.locked ? '🔒 ' : ''}${escapeHtml(n.itemName)}</strong></td>
                <td><span class="badge tier">T${n.tier}</span></td>
                <td><small>${escapeHtml((n.inputNames || []).join(' + '))}</small></td>
                <td>${n.locked
                  ? `<span class="badge">${isEn ? 'Locked' : 'Zablokowana'}</span>`
                  : n.isCurrentlyKnown
                    ? `<span class="badge ok">${isEn ? 'Known' : 'Znana'} (${isEn ? 'Yr' : 'R'}${n.firstDiscoveredYear})</span>`
                    : `<span class="badge lost">${isEn ? 'Lost' : 'Utracona'}</span>`}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    } else {
      const { edges } = buildTechEdges(visibleNodes);
      const selectedNode = merged.find((m) => m.itemId === selectedTechId) || null;
      const unlocks = selectedNode
        ? merged.filter((m) => (m.inputIds || []).includes(selectedNode.itemId)).map((m) => m.itemName)
        : [];
      const detailCardHtml = selectedNode ? `
        <div class="tech-detail-card">
          <div class="tech-detail-top">
            <strong>${selectedNode.locked ? '🔒 ' : '✅ '}${escapeHtml(selectedNode.itemName)} (Tier ${selectedNode.tier})</strong>
            <span>${(ACTION_META[selectedNode.action]?.icon || '⚙️')} ${isEn ? (ACTION_META[selectedNode.action]?.en || selectedNode.action) : (ACTION_META[selectedNode.action]?.pl || selectedNode.action)}${selectedNode.requiresKiln ? ' • 🏺 Piec' : selectedNode.requiresFire ? ' • 🔥 Ogień' : ''}</span>
          </div>
          <div class="tech-detail-body">
            <div><strong>${isEn ? 'Requires' : 'Składniki'}:</strong> ${escapeHtml((selectedNode.inputNames || []).join(' + ') || '—')}</div>
            ${unlocks.length ? `<div><strong>${isEn ? 'Enables' : 'Odblokowuje'}:</strong> ${escapeHtml(unlocks.join(', '))}</div>` : ''}
            <div>${selectedNode.locked
              ? `<em>${isEn ? 'Not yet discovered — villagers must experiment with these materials.' : 'Jeszcze nieodkryte — osadnicy muszą poeksperymentować z tymi materiałami.'}</em>`
              : `${isEn ? 'Discovered in Year' : 'Odkryto w roku'} ${selectedNode.firstDiscoveredYear} — ${escapeHtml(selectedNode.firstDiscovererName)}`}</div>
          </div>
        </div>
      ` : '';

      const columnsHtml = TIER_META.filter((t) => t.tier >= 1 && t.tier <= 5).map((t) => {
        const nodes = visibleNodes.filter((d) => d.tier === t.tier);
        return `
          <div class="tech-tier-col">
            <div class="tech-tier-title">${isEn ? t.en : t.pl} (${nodes.filter((n) => !n.locked).length}/${nodes.length})</div>
            <div class="tech-tier-nodes">
              ${nodes.map((d) => {
                const act = ACTION_META[d.action] || { icon: '⚙️', pl: d.action || '', en: d.action || '' };
                const inputsText = (d.inputNames || []).join(' + ');
                const heatBadge = d.requiresKiln ? ' 🏺' : d.requiresFire ? ' 🔥' : '';
                const selected = selectedTechId === d.itemId ? 'selected' : '';
                const isRelated = selectedTechId && ((d.inputIds || []).includes(selectedTechId) || (selectedNode?.inputIds || []).includes(d.itemId));
                const statusCls = d.locked ? 'locked' : d.isCurrentlyKnown ? 'known' : 'lost';
                return `
                  <div class="tech-node ${statusCls} ${selected} ${isRelated ? 'related' : ''}" data-tech-id="${escapeHtml(d.itemId)}">
                    <div class="tech-node-top">
                      <span class="tech-node-name">${d.locked ? '🔒 ' : ''}${escapeHtml(d.itemName)}</span>
                      <span class="tech-node-act" title="${isEn ? act.en : act.pl}">${act.icon}${heatBadge}</span>
                    </div>
                    ${inputsText ? `<div class="tech-node-inputs">${escapeHtml(inputsText)}</div>` : ''}
                    <div class="tech-node-meta">
                      ${d.locked
                        ? `<span>${isEn ? 'Locked' : 'Zablokowana'}</span><span>T${d.tier}</span>`
                        : `<span>${isEn ? 'Yr' : 'Rok'} ${d.firstDiscoveredYear}</span><span>${escapeHtml(d.firstDiscovererName)}</span>`}
                    </div>
                  </div>
                `;
              }).join('') || `<div class="tech-empty">—</div>`}
            </div>
          </div>
        `;
      }).join('');

      el.innerHTML = `${headerHtml}${detailCardHtml}
        <div class="tech-tree-wrap" id="techTreeWrap">
          <svg class="tech-tree-svg"></svg>
          <div class="tech-tree-cols">${columnsHtml}</div>
        </div>
      `;

      const wrap = document.getElementById('techTreeWrap');
      if (wrap) {
        requestAnimationFrame(() => drawTechConnectors(wrap, edges, selectedTechId));
        wrap.querySelectorAll('.tech-node').forEach((node) => {
          node.addEventListener('click', () => {
            selectedTechId = selectedTechId === node.dataset.techId ? null : node.dataset.techId;
            renderTechTree(el, discoveries, isEn, techCatalog);
          });
        });
      }
    }

    el.querySelectorAll('[data-tbranch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        techBranchFilter = btn.dataset.tbranch;
        renderTechTree(el, discoveries, isEn, techCatalog);
      });
    });
    document.getElementById('codexTreeBtn')?.addEventListener('click', () => { codexView = 'tree'; renderTechTree(el, discoveries, isEn, techCatalog); });
    document.getElementById('codexTableBtn')?.addEventListener('click', () => { codexView = 'table'; renderTechTree(el, discoveries, isEn, techCatalog); });
  }

  function renderMarkdownBookHtml(mdText) {
    const lines = mdText.split(/\r?\n/);
    let html = '';
    let inTable = false;
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) {
        if (inTable) { html += '</tbody></table>'; inTable = false; }
        continue;
      }
      if (line.startsWith('|')) {
        if (line.includes('---')) continue;
        const cells = line.split('|').slice(1, -1).map((c) => escapeHtml(c.trim()));
        if (!inTable) {
          inTable = true;
          html += `<table><thead><tr>${cells.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>`;
        } else {
          html += `<tr>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`;
        }
        continue;
      }
      if (inTable) { html += '</tbody></table>'; inTable = false; }
      if (line.startsWith('# ')) html += `<h2 class="serif">${escapeHtml(line.slice(2))}</h2>`;
      else if (line.startsWith('## ')) html += `<h3 class="serif">${escapeHtml(line.slice(3))}</h3>`;
      else if (line.startsWith('### ')) html += `<h4>${escapeHtml(line.slice(4))}</h4>`;
      else if (line.startsWith('- ')) html += renderChronicleEntry(line.slice(2).replace(/\*\*/g, ''));
      else html += `<p>${escapeHtml(line.replace(/\*\*/g, ''))}</p>`;
    }
    if (inTable) html += '</tbody></table>';
    return html;
  }

  function renderSimDataAsBook(data, isEn) {
    const s = data.summary;
    const kpis = `
      <div class="book-kpis">
        <div class="book-kpi"><span>${isEn ? 'Years' : 'Lata'}</span><strong>${s.yearsSimulated ?? data.years ?? s.year}</strong></div>
        <div class="book-kpi"><span>${isEn ? 'Era' : 'Epoka'}</span><strong>${escapeHtml(s.eraName)}</strong></div>
        <div class="book-kpi"><span>${isEn ? 'Pop (Peak/End)' : 'Pop (Szczyt/Koniec)'}</span><strong>${s.peakPopulation} / ${s.finalAlivePopulation}</strong></div>
        <div class="book-kpi"><span>${isEn ? 'Discoveries' : 'Odkrycia'}</span><strong>${data.discoveries.length}</strong></div>
        <div class="book-kpi"><span>${isEn ? 'Drama' : 'Dramaturgia'}</span><strong>${s.dramaScore} pkt</strong></div>
      </div>
    `;
    const timeline = [...data.chronicleLines].reverse().slice(0, 400).map(renderChronicleEntry).join('');
    return `
      ${kpis}
      <div id="bookTechTreeHost"></div>
      <h3 class="serif" style="margin-top:16px">${isEn ? 'Chronicle Timeline' : 'Przebieg dziejów'} (${data.chronicleLines.length})</h3>
      <div class="chronicle-feed">${timeline}</div>
    `;
  }

  function openChronicleBookModal(gameState) {
    const isEn = gameState.locale === 'en';
    const backdrop = document.getElementById('modalBackdrop');
    const box = document.getElementById('modalBox');
    box.classList.add('modal-wide');
    box.innerHTML = `
      <div class="book-modal-header">
        <h2>📖 ${isEn ? 'Illuminated Chronicle & Tech Tree' : 'Księga Kroniki i Drzewko Technologii'}</h2>
        <button type="button" id="closeBookBtn">✕</button>
      </div>
      <div class="book-controls">
        <label class="chip-btn" style="cursor:pointer">
          📂 ${isEn ? 'Open .md file' : 'Wczytaj plik .md'}
          <input type="file" id="loadMdFile" accept=".md,.txt" style="display:none" />
        </label>
        <input id="simSeedInput" value="sim-80" placeholder="Seed" style="width:110px" />
        <input id="simYearsInput" type="number" min="10" max="1000" value="1000" style="width:90px" />
        <button type="button" id="runBookSimBtn" class="primary">✨ ${isEn ? 'Simulate 1000 yrs' : 'Symuluj (do 1000 lat)'}</button>
      </div>
      <div class="parchment-book-body" id="bookBody"></div>
    `;
    backdrop.classList.remove('hidden');

    const bodyEl = document.getElementById('bookBody');
    bodyEl.innerHTML = renderSimDataAsBook(gameState, isEn);
    const treeHost = document.getElementById('bookTechTreeHost');
    if (treeHost) renderTechTree(treeHost, gameState.discoveries, isEn, gameState.techCatalog);

    const closeModal = () => {
      box.classList.remove('modal-wide');
      backdrop.classList.add('hidden');
    };
    document.getElementById('closeBookBtn').addEventListener('click', closeModal);

    document.getElementById('loadMdFile').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        bodyEl.innerHTML = renderMarkdownBookHtml(String(reader.result || ''));
      };
      reader.readAsText(file);
    });

    document.getElementById('runBookSimBtn').addEventListener('click', async () => {
      const seed = document.getElementById('simSeedInput').value.trim() || 'sim-80';
      const years = document.getElementById('simYearsInput').value || '1000';
      bodyEl.innerHTML = `<p>⏳ ${isEn ? 'Simulating...' : 'Symulowanie dziejów cywilizacji...'}</p>`;
      const res = await fetch(`/api/simulate?seed=${encodeURIComponent(seed)}&years=${encodeURIComponent(years)}&lang=${gameState.locale}`);
      const data = await res.json();
      bodyEl.innerHTML = renderSimDataAsBook(data, isEn);
      const host = document.getElementById('bookTechTreeHost');
      if (host) renderTechTree(host, data.discoveries, isEn, data.techCatalog);
    });
  }

  window.PrimordialChronicle = {
    renderChronicleTab,
    renderTechTree,
    openChronicleBookModal,
  };
})();
