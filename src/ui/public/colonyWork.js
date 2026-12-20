(function (global) {
  const WORK_COLS = [
    { key: 'forage', icon: '🪵', pl: 'Zbiór', en: 'Forage' },
    { key: 'hunt', icon: '🏹', pl: 'Łowy', en: 'Hunt' },
    { key: 'mine', icon: '⛏', pl: 'Kopalnia', en: 'Mine' },
    { key: 'craft', icon: '🔨', pl: 'Rzemiosło', en: 'Craft' },
    { key: 'research', icon: '💡', pl: 'Badania', en: 'Research' },
  ];

  const PRIORITY_COLORS = {
    0: 'rgba(100, 116, 139, 0.25)',
    1: 'rgba(239, 68, 68, 0.78)',
    2: 'rgba(245, 158, 11, 0.72)',
    3: 'rgba(74, 222, 128, 0.55)',
    4: 'rgba(148, 163, 184, 0.40)',
  };

  let floatingPopups = [];
  let prevStockSnapshot = null;
  let prevDiscCount = 0;

  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function renderWorkTab(el, gameState, onChangePriority) {
    const isEn = gameState.locale === 'en';
    const pop = gameState.alivePopulation || [];
    const headerCells = WORK_COLS.map((c) => `<th title="${isEn ? c.en : c.pl}">${c.icon}<br/><small>${isEn ? c.en : c.pl}</small></th>`).join('');
    const rows = pop.map((a) => {
      const wp = a.workPriorities || {};
      const cells = WORK_COLS.map((c) => {
        const val = wp[c.key] ?? 3;
        const nextVal = val === 0 ? 1 : val === 4 ? 0 : val + 1;
        return `
          <td>
            <button type="button" class="work-prio-btn" style="background:${PRIORITY_COLORS[val]}"
              data-wp-agent="${esc(a.id)}" data-wp-cat="${c.key}" data-wp-next="${nextVal}">
              ${val === 0 ? '—' : val}
            </button>
          </td>
        `;
      }).join('');
      const injBadge = (a.injuries || []).length ? ` <span class="badge lost">🩹${a.injuries.length}</span>` : '';
      return `
        <tr>
          <td><strong>${esc(a.name)}</strong>${injBadge}<br/><small class="muted">${esc(gameState.dictionary.roles[a.role] || a.role)}</small></td>
          ${cells}
        </tr>
      `;
    }).join('');

    const legend = isEn
      ? '1 = Highest • 2 = High • 3 = Normal • 4 = Low • — = Disabled (click cell to cycle)'
      : '1 = Najwyższy • 2 = Wysoki • 3 = Normalny • 4 = Niski • — = Wyłączone (kliknij, aby zmienić)';

    el.innerHTML = `
      <h3 class="serif" style="margin-top:0">📋 ${isEn ? 'Work Priorities (RimWorld Matrix)' : 'Priorytety Pracy (Styl RimWorld)'}</h3>
      <p style="font-size:0.78rem;color:var(--ink-muted);margin:0 0 10px">${legend}</p>
      <div style="overflow-x:auto">
        <table class="work-matrix">
          <thead><tr><th>${isEn ? 'Colonist' : 'Osadnik'}</th>${headerCells}</tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;

    el.querySelectorAll('[data-wp-agent]').forEach((btn) => {
      btn.addEventListener('click', () => {
        onChangePriority(btn.dataset.wpAgent, btn.dataset.wpCat, Number(btn.dataset.wpNext));
      });
    });
  }

  function renderAlertStack(gameState, onSelectTarget) {
    const host = document.getElementById('alertStack');
    if (!host || !gameState) return;
    const isEn = gameState.locale === 'en';
    const b = gameState.biome || {};
    const stocks = b.stocks || {};
    const pop = gameState.alivePopulation || [];
    const alerts = [];

    const totalFood =
      (stocks.berries || 0) + (stocks.meat || 0) + (stocks.wild_grain || 0) +
      (stocks.bread || 0) + (stocks.roasted_meat || 0) + (stocks.smoked_meat || 0) +
      (stocks.dried_berries || 0) + (stocks.cheese || 0) + (b.storedFood || 0);

    if (totalFood <= 0 && pop.length > 0) {
      alerts.push({ sev: 'crit', text: isEn ? 'Starvation: 0 food' : 'Brak żywności (0)', targetType: 'object', targetId: 'berry_bush' });
    } else if (totalFood < pop.length * 2 && pop.length > 0) {
      alerts.push({ sev: 'warn', text: isEn ? `Low food (${totalFood})` : `Mało jedzenia (${totalFood})`, targetType: 'object', targetId: 'berry_bush' });
    }

    if ((b.activeFireTicks || 0) === 0 && (gameState.summary?.temperature ?? 15) <= 6) {
      alerts.push({ sev: 'crit', text: isEn ? `No fire (${gameState.summary.temperature}°C)` : `Brak ognia (${gameState.summary.temperature}°C)`, targetType: 'object', targetId: 'wood_pile' });
    }

    if ((b.shelterCount || 0) === 0 && pop.length > 0) {
      alerts.push({ sev: 'warn', text: isEn ? 'No shelter' : 'Brak schronień', targetType: 'npc', targetId: pop[0].id });
    }

    const unburiedCount = (b.graves || []).filter((g) => g.buried === false).length;
    if (unburiedCount > 0 && pop.length > 0) {
      alerts.push({
        sev: 'warn',
        text: isEn ? `Unburied dead (${unburiedCount})` : `Niepochowani (${unburiedCount}) — odkryj grób`,
        targetType: 'npc',
        targetId: pop[0].id,
      });
    }

    for (const a of pop) {
      if (a.mentalBreak && a.mentalBreak !== 'none') {
        alerts.push({ sev: 'crit', text: `🌀 ${a.name}`, targetType: 'npc', targetId: a.id });
      } else if ((a.injuries || []).some((i) => !i.tended)) {
        alerts.push({ sev: 'warn', text: `🩹 ${a.name}`, targetType: 'npc', targetId: a.id });
      } else if (a.isSick) {
        alerts.push({ sev: 'warn', text: `🤒 ${a.name}`, targetType: 'npc', targetId: a.id });
      }
    }

    host.innerHTML = alerts.slice(0, 6).map((al) =>
      `<button type="button" class="rim-alert ${al.sev}" data-atype="${al.targetType}" data-aid="${esc(al.targetId)}">${esc(al.text)}</button>`,
    ).join('');

    host.querySelectorAll('[data-aid]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelectTarget(btn.dataset.atype, btn.dataset.aid);
      });
    });
  }

  function trackWorldPopups(gameState, timeMs) {
    if (!gameState) return;
    const stocks = gameState.biome?.stocks || {};
    if (prevStockSnapshot) {
      const watch = [
        { k: 'wood', icon: '🪵', x: 66, y: 30, col: '#fde68a' },
        { k: 'stick', icon: '🪵', x: 66, y: 26, col: '#fcd34d' },
        { k: 'berries', icon: '🫐', x: 79, y: 25, col: '#fda4af' },
        { k: 'meat', icon: '🍖', x: 84, y: 45, col: '#fca5a5' },
        { k: 'flint', icon: '🪨', x: 70, y: 72, col: '#cbd5e1' },
        { k: 'clay', icon: '🏺', x: 72, y: 70, col: '#fdba74' },
        { k: 'copper_ore', icon: '⛏', x: 84, y: 72, col: '#fb923c' },
        { k: 'iron_ore', icon: '⛏', x: 84, y: 68, col: '#e2e8f0' },
      ];
      for (const w of watch) {
        const diff = (stocks[w.k] || 0) - (prevStockSnapshot[w.k] || 0);
        if (diff > 0 && floatingPopups.length < 18) {
          floatingPopups.push({ text: `+${diff} ${w.icon}`, x: w.x, y: w.y, color: w.col, born: timeMs });
        }
      }
    }
    prevStockSnapshot = { ...stocks };

    const discCount = gameState.discoveries?.length ?? 0;
    if (prevDiscCount > 0 && discCount > prevDiscCount) {
      const latest = gameState.discoveries[discCount - 1];
      floatingPopups.push({
        text: `💡 ${latest.itemName}`,
        x: 50,
        y: 40,
        color: '#fef08a',
        born: timeMs,
      });
    }
    prevDiscCount = discCount;
  }

  function renderFloatingPopups(ctx, W, H, timeMs) {
    floatingPopups = floatingPopups.filter((p) => timeMs - p.born < 2200);
    ctx.save();
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    for (const p of floatingPopups) {
      const age = (timeMs - p.born) / 2200;
      const x = (p.x / 100) * W;
      const y = (p.y / 100) * H - age * 28;
      ctx.globalAlpha = Math.max(0, 1 - age);
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillText(p.text, x + 1, y + 1);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, x, y);
    }
    ctx.restore();
  }

  global.PrimordialColonyWork = {
    renderWorkTab,
    renderAlertStack,
    trackWorldPopups,
    renderFloatingPopups,
  };
})(window);
