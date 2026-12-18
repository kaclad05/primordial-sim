(function (global) {
  const ACTION_ICONS = {
    rest: '💤',
    eat: '🍖',
    warm_up: '🔥',
    forage: '🪵',
    hunt: '🏹',
    mine: '⛏️',
    craft_known: '🔨',
    sharpen_tool: '🪨',
    experiment: '💡',
  };

  function getLightingOverlay(minuteOfDay) {
    const m = ((minuteOfDay ?? 720) % 1440 + 1440) % 1440;
    if (m >= 300 && m < 480) return 'rgba(255, 196, 107, 0.12)'; // Dawn
    if (m >= 480 && m < 1080) return null; // Day
    if (m >= 1080 && m < 1260) return 'rgba(217, 119, 6, 0.18)'; // Dusk
    return 'rgba(10, 14, 34, 0.48)'; // Night
  }

  function drawZone(ctx, x, y, w, h, fill, label) {
    ctx.save();
    ctx.fillStyle = fill;
    ctx.strokeStyle = 'rgba(200, 155, 60, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(243, 231, 207, 0.78)';
    ctx.font = 'bold 11px Georgia, serif';
    ctx.fillText(label, x + 8, y + 16);
    ctx.restore();
  }

  function renderCampView(canvas, gameState, selectedAgentId, timeMs) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    if (!gameState) return;

    const isEn = gameState.locale === 'en';
    const season = gameState.summary?.season || 'spring';
    const bgGround = season === 'winter' ? '#394149' : season === 'autumn' ? '#3f3827' : '#2f452d';
    ctx.fillStyle = bgGround;
    ctx.fillRect(0, 0, W, H);

    // Zones (normalized 0..100 -> pixel coords)
    drawZone(ctx, W * 0.08, H * 0.10, W * 0.28, H * 0.28, 'rgba(92, 68, 44, 0.65)', isEn ? '⛺ Shelters' : '⛺ Schronienia');
    drawZone(ctx, W * 0.34, H * 0.56, W * 0.28, H * 0.26, 'rgba(78, 66, 54, 0.65)', isEn ? '🔨 Workshop' : '🔨 Warsztat');
    drawZone(ctx, W * 0.68, H * 0.08, W * 0.26, H * 0.36, 'rgba(22, 62, 39, 0.72)', isEn ? '🌲 Forest & Wilds' : '🌲 Las i Łowisko');
    drawZone(ctx, W * 0.68, H * 0.64, W * 0.26, H * 0.28, 'rgba(74, 70, 66, 0.75)', isEn ? '⛏ Quarry & Hills' : '⛏ Kopalnia');

    // Central Hearth
    const hx = W * 0.50;
    const hy = H * 0.48;
    const hasFire = (gameState.biome?.activeFireTicks ?? 0) > 0;
    if (hasFire) {
      const flicker = 34 + Math.sin(timeMs / 180) * 5;
      const grad = ctx.createRadialGradient(hx, hy, 4, hx, hy, flicker * 2.2);
      grad.addColorStop(0, 'rgba(251, 146, 60, 0.7)');
      grad.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(hx, hy, flicker * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = hasFire ? '#f97316' : '#57534e';
    ctx.beginPath();
    ctx.arc(hx, hy, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f3e7cf';
    ctx.font = 'bold 11px Georgia, serif';
    ctx.fillText(hasFire ? (isEn ? '🔥 Hearth' : '🔥 Ognisko') : (isEn ? 'Ash Pit' : 'Palenisko'), hx - 22, hy + 24);

    // Day/Night overlay
    const overlay = getLightingOverlay(gameState.summary?.minuteOfDay);
    if (overlay) {
      ctx.fillStyle = overlay;
      ctx.fillRect(0, 0, W, H);
    }

    // Living NPCs
    const pop = gameState.alivePopulation || [];
    for (const a of pop) {
      const px = ((a.campX ?? 50) / 100) * W;
      const py = ((a.campY ?? 50) / 100) * H;
      const isSelected = a.id === selectedAgentId;

      if (isSelected) {
        ctx.strokeStyle = '#ffd56b';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(px, py, 16, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Progress ring
      if (a.actionTotalTicks > 0) {
        const doneRatio = Math.max(0, Math.min(1, 1 - (a.actionTicksRemaining / a.actionTotalTicks)));
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(px, py, 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * doneRatio);
        ctx.stroke();
      }

      ctx.fillStyle = a.isSick ? '#ef4444' : a.gender === 'female' ? '#e879f9' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(px, py, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#18130e';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const icon = ACTION_ICONS[a.currentAction] || '🧑';
      ctx.font = '12px sans-serif';
      ctx.fillText(icon, px - 6, py - 14);

      ctx.fillStyle = '#f3e7cf';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(a.name, px - 18, py + 22);
    }
  }

  global.PrimordialCampRenderer = { renderCampView };
})(window);
