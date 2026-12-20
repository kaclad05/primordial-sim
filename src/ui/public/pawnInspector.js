(function (global) {
  let inspectorSubTab = 'needs';

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function moodColor(m) {
    if (m >= 65) return '#4ade80';
    if (m >= 38) return '#fbbf24';
    return '#ef4444';
  }

  function barRow(label, val, max, color, suffix) {
    const pct = Math.max(0, Math.min(100, Math.round((val / max) * 100)));
    return `
      <div class="rim-bar-row">
        <span class="rim-bar-lbl">${label}</span>
        <div class="rim-bar-track"><div class="rim-bar-fill" style="width:${pct}%;background:${color}"></div></div>
        <span class="rim-bar-val">${suffix ?? `${val}/${max}`}</span>
      </div>
    `;
  }

  function colonistAvatarSvg(a) {
    let h = 0;
    const key = String(a.id || a.name || '');
    for (let i = 0; i < key.length; i++) h = ((h << 5) - h + key.charCodeAt(i)) | 0;
    const idx = Math.abs(h);
    const skins = ['#f1c9a5', '#e4b38b', '#d19a6e', '#b98258', '#f5d6ba'];
    const hairs = ['#2d1e14', '#5c3820', '#8a5a32', '#3a3532', '#704224', '#a67b48'];
    const roleColors = global.PrimordialCampPawns?.ROLE_COLORS || {};
    const tunic = roleColors[a.role] || ['#6b4f35', '#4f6d4a', '#7c4a32', '#4a5f7a'][idx % 4];
    const skin = skins[idx % skins.length];
    const hair = hairs[(idx >> 3) % hairs.length];
    const longHair = a.gender === 'female' || (idx % 5 === 0);
    return `<svg viewBox="0 0 36 36" width="32" height="32" style="border-radius:50%;background:radial-gradient(circle at 30% 25%, rgba(255,235,190,0.22), rgba(20,16,12,0.92));border:1.5px solid ${a.drafted ? '#ef4444' : 'rgba(242,202,104,0.45)'}">
      <ellipse cx="18" cy="33" rx="13" ry="10" fill="${tunic}"/>
      ${longHair ? `<ellipse cx="18" cy="18" rx="9.2" ry="10.5" fill="${hair}"/>` : ''}
      <circle cx="18" cy="16" r="7.5" fill="${skin}"/>
      <path d="M10.5,14.5 C11,8 25,8 25.5,14.5 C23,11 13,11 10.5,14.5 Z" fill="${hair}"/>
      <circle cx="15.3" cy="16.4" r="1.05" fill="#1e150e"/>
      <circle cx="20.7" cy="16.4" r="1.05" fill="#1e150e"/>
      <path d="M16,20 Q18,21.2 20,20" stroke="#7a4c32" stroke-width="1" fill="none" stroke-linecap="round"/>
    </svg>`;
  }

  function renderColonistBar(gameState, selectedAgentId, onSelect) {
    const bar = document.getElementById('colonistBar');
    if (!bar) return;
    const pop = gameState?.alivePopulation || [];
    if (!pop.length) {
      bar.innerHTML = '';
      return;
    }
    const icons = global.PrimordialCampPawns?.ACTION_ICONS || {};

    bar.innerHTML = pop.map((a) => {
      const m = a.mood ?? 62;
      const sel = a.id === selectedAgentId ? 'active' : '';
      const alert = a.isSick || (a.mentalBreak && a.mentalBreak !== 'none') || a.hunger >= 75 || a.warmth <= 25;
      const badge = a.drafted ? '🛡' : a.mentalBreak && a.mentalBreak !== 'none' ? '🌀' : (a.injuries || []).some((i) => !i.tended) ? '🩹' : (icons[a.currentAction] || '');
      return `
        <button type="button" class="colonist-chip ${sel} ${alert ? 'alert' : ''}" data-cid="${esc(a.id)}">
          <span style="position:relative;display:inline-flex">${colonistAvatarSvg(a)}${badge ? `<span style="position:absolute;right:-4px;bottom:-3px;font-size:10px;filter:drop-shadow(0 1px 2px #000)">${badge}</span>` : ''}</span>
          <span class="colonist-name">${esc(a.name)}</span>
          <span class="colonist-mood"><span style="width:${m}%;background:${moodColor(m)}"></span></span>
        </button>
      `;
    }).join('');

    bar.querySelectorAll('[data-cid]').forEach((btn) => {
      btn.addEventListener('click', () => onSelect(btn.dataset.cid));
    });
  }

  function renderPawnInspector(el, agent, gameState) {
    const isEn = gameState.locale === 'en';
    const pct = agent.actionTotalTicks > 0
      ? Math.round(((agent.actionTotalTicks - agent.actionTicksRemaining) / agent.actionTotalTicks) * 100)
      : 0;
    const remMin = agent.actionTicksRemaining || 0;
    const taskText = agent.actionLabel
      ? `${agent.actionLabel} (${pct}% • ~${remMin}m)`
      : (isEn ? 'Deciding next task...' : 'Wybiera kolejną czynność...');
    const mood = agent.mood ?? 62;
    const breakBadge = agent.mentalBreak && agent.mentalBreak !== 'none'
      ? ` <span class="badge lost">⚠ ${agent.mentalBreak === 'tantrum' ? (isEn ? 'Tantrum' : 'Furia') : (isEn ? 'Daze' : 'Otępienie')}</span>`
      : '';

    const tabs = [
      { id: 'needs', label: isEn ? 'Needs' : 'Potrzeby' },
      { id: 'health', label: (agent.injuries || []).length ? `🩹 ${isEn ? 'Health' : 'Zdrowie'} (${agent.injuries.length})` : (isEn ? 'Health' : 'Zdrowie') },
      { id: 'skills', label: isEn ? 'Skills' : 'Umiejętności' },
      { id: 'gear', label: isEn ? 'Gear' : 'Ekwipunek' },
      { id: 'social', label: isEn ? 'Social' : 'Relacje' },
    ];

    let bodyHtml = '';
    if (inspectorSubTab === 'needs') {
      const thoughts = [...(agent.thoughts || [])].sort((a, b) => a.delta - b.delta);
      bodyHtml = `
        <div class="rim-bars-grid">
          ${barRow(isEn ? 'Mood' : 'Nastrój', mood, 100, moodColor(mood), `${mood}%`)}
          ${barRow(isEn ? 'Food' : 'Najedzenie', 100 - agent.hunger, 100, agent.hunger >= 70 ? '#ef4444' : '#f59e0b', `${100 - agent.hunger}%`)}
          ${barRow(isEn ? 'Warmth' : 'Ciepło', agent.warmth, 100, agent.warmth <= 30 ? '#38bdf8' : '#fb923c', `${agent.warmth}%`)}
          ${barRow(isEn ? 'Rest' : 'Sen/Energia', agent.energy, 100, '#a78bfa', `${agent.energy}%`)}
          ${barRow(isEn ? 'Health' : 'Zdrowie', agent.health, 100, agent.health <= 40 ? '#ef4444' : '#4ade80', `${agent.health}%`)}
        </div>
        <div class="rim-thoughts">
          ${thoughts.slice(0, 6).map((t) => `
            <span class="thought-pill ${t.delta >= 0 ? 'pos' : 'neg'}">${esc(t.label)} <strong>${t.delta > 0 ? '+' : ''}${t.delta}</strong></span>
          `).join('') || `<small class="muted">${isEn ? 'Neutral mind.' : 'Neutralny nastrój.'}</small>`}
        </div>
      `;
    } else if (inspectorSubTab === 'health') {
      const injuries = agent.injuries || [];
      bodyHtml = `
        ${barRow(isEn ? 'Overall HP' : 'Zdrowie ogólne', agent.health, 100, agent.health <= 40 ? '#ef4444' : '#4ade80', `${agent.health}%`)}
        <div class="rim-thoughts" style="margin-top:4px">
          ${agent.isSick ? `<span class="thought-pill neg">🤒 ${isEn ? 'Active infection / illness' : 'Aktywna choroba / gorączka'}</span>` : ''}
          ${injuries.length ? injuries.map((inj) => `
            <span class="thought-pill ${inj.tended ? 'pos' : 'neg'}">
              🩹 ${esc(inj.label)} (${inj.severity}%${inj.bleeding > 0 ? `, ${isEn ? 'bleed' : 'krw.'} ${inj.bleeding}` : ''} • ${inj.tended ? (isEn ? 'tended' : 'opatrzona') : (isEn ? 'untended' : 'nieopatrzona')})
            </span>
          `).join('') : `<small class="muted">${isEn ? 'No wounds or frostbite.' : 'Brak ran i odmrożeń.'}</small>`}
        </div>
      `;
    } else if (inspectorSubTab === 'skills') {
      const exp = agent.experience || { hunting: 0, crafting: 0, farming: 0, healing: 0 };
      bodyHtml = `
        <div class="rim-bars-grid">
          ${barRow(isEn ? 'Hunting' : 'Łowiectwo', Math.min(20, exp.hunting), 20, '#4ade80', `lvl ${exp.hunting}`)}
          ${barRow(isEn ? 'Crafting' : 'Rzemiosło', Math.min(20, exp.crafting), 20, '#fbbf24', `lvl ${exp.crafting}`)}
          ${barRow(isEn ? 'Farming' : 'Rolnictwo', Math.min(20, exp.farming), 20, '#a3e635', `lvl ${exp.farming}`)}
          ${barRow(isEn ? 'Healing' : 'Leczenie', Math.min(20, exp.healing), 20, '#38bdf8', `lvl ${exp.healing}`)}
        </div>
        <div class="rim-meta-line">
          <span><strong>${isEn ? 'Traits' : 'Cechy'}:</strong> ${esc((agent.traits || []).join(', ') || '—')}</span>
          <span><strong>${isEn ? 'Curiosity' : 'Ciekawość'}:</strong> ${agent.curiosity ?? 5}/10</span>
          <span><strong>${isEn ? 'Known' : 'Receptury'}:</strong> ${agent.knownRecipesCount ?? 0}</span>
          ${agent.mentorName ? `<span><strong>Mentor:</strong> ${esc(agent.mentorName)}</span>` : ''}
        </div>
      `;
    } else if (inspectorSubTab === 'gear') {
      const items = agent.inventory || [];
      bodyHtml = items.length
        ? `<div class="rim-gear-list">${items.map((it) => {
            const dur = it.maxDurability > 0 ? ` (${it.durability}/${it.maxDurability})` : '';
            return `<span class="thought-pill pos">${esc(it.name)} <small>T${it.tier}${dur}</small></span>`;
          }).join('')}</div>`
        : `<small class="muted">${isEn ? 'Carrying nothing yet.' : 'Brak przedmiotów w ekwipunku.'}</small>`;
    } else {
      const rels = agent.topRelationships || [];
      const log = [...(agent.dailyLog || [])].slice(-4).reverse();
      bodyHtml = `
        <div class="rim-meta-line">
          ${agent.parents?.length ? `<span><strong>${isEn ? 'Parents' : 'Rodzice'}:</strong> ${esc(agent.parents.join(', '))}</span>` : ''}
          ${rels.map((r) => `<span class="thought-pill ${r.score >= 0 ? 'pos' : 'neg'}">${esc(r.name)} ${r.score > 0 ? '+' : ''}${r.score}${r.alive ? '' : ' †'}</span>`).join('') || `<small class="muted">${isEn ? 'No strong bonds yet.' : 'Brak silnych więzi.'}</small>`}
        </div>
        <div class="rim-mini-log">
          ${log.map((e) => `<div><strong>${isEn ? 'D' : 'Dz'}${e.day} ${e.timeStr}</strong> — ${esc(e.label)}</div>`).join('')}
        </div>
      `;
    }

    el.innerHTML = `
      <div class="rim-insp-head">
        <div>
          <strong>👁️ ${esc(agent.name)} (${agent.age} ${isEn ? 'y' : 'l'}, ${esc(gameState.dictionary.roles[agent.role] || agent.role)})</strong>${breakBadge}
        </div>
        <span class="rim-insp-task">${esc(taskText)}</span>
      </div>
      <div class="rim-subtabs">
        ${tabs.map((t) => `<button type="button" class="rim-subtab ${inspectorSubTab === t.id ? 'active' : ''}" data-rimtab="${t.id}">${t.label}</button>`).join('')}
      </div>
      ${bodyHtml}
    `;

    el.querySelectorAll('[data-rimtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        inspectorSubTab = btn.dataset.rimtab;
        renderPawnInspector(el, agent, gameState);
      });
    });
  }

  global.PrimordialPawnInspector = { renderColonistBar, renderPawnInspector };
})(window);
