(function (global) {
  const BIOME_PALETTE = {
    forest: ['#234d36', '#2e6346'],
    plains: ['#6a8745', '#7b9952'],
    hills: ['#856b49', '#997c57'],
    mountains: ['#524e4a', '#68635e'],
    river: ['#245d8f', '#3174ad'],
  };

  function drawTreeCluster(ctx, cx, cy, count, scale) {
    for (let i = 0; i < count; i++) {
      const ox = ((i * 17) % 11 - 5) * 0.14 * scale;
      const oy = ((i * 23) % 11 - 5) * 0.14 * scale;
      ctx.fillStyle = '#163624';
      ctx.beginPath();
      ctx.arc(cx + ox, cy + oy, Math.max(1.5, scale * 0.13), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSettlementIcon(ctx, cx, cy, tier, isSelected, name, scale) {
    const r = Math.max(6, scale * 0.36);
    ctx.save();
    ctx.translate(cx, cy);

    if (isSelected) {
      ctx.strokeStyle = '#ffd56b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r + 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (tier <= 1) {
      // Campfire & tents (Tier 0-1)
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.8);
      ctx.lineTo(r * 0.7, r * 0.6);
      ctx.lineTo(-r * 0.7, r * 0.6);
      ctx.closePath();
      ctx.fill();
    } else if (tier === 2) {
      // Clay huts & kiln (Tier 2)
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(-r * 0.25, -r * 0.25, r * 0.5, r * 0.5);
    } else if (tier <= 4) {
      // Timber/Bronze/Iron fortified hall (Tier 3-4)
      ctx.fillStyle = tier === 4 ? '#475569' : '#92400e';
      ctx.fillRect(-r * 0.75, -r * 0.75, r * 1.5, r * 1.5);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-r * 0.75, -r * 0.75, r * 1.5, r * 1.5);
    } else {
      // Classical stone citadel (Tier 5)
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7);
      ctx.fillStyle = '#c89b3c';
      ctx.fillRect(-r * 0.35, -r * 0.35, r * 0.7, r * 0.7);
    }

    ctx.restore();
    ctx.fillStyle = '#f3e7cf';
    ctx.font = 'bold 11px Georgia, serif';
    ctx.fillText(name, cx + r + 5, cy + 4);
  }

  function drawCaravansAndRaids(ctx, settlements, cellSize, timeMs) {
    if (!settlements || settlements.length < 2) return;
    const t = (timeMs % 4000) / 4000;

    for (let i = 0; i < settlements.length; i++) {
      const a = settlements[i];
      if (a.isAbandoned) continue;
      for (let j = i + 1; j < settlements.length; j++) {
        const b = settlements[j];
        if (b.isAbandoned) continue;
        const rel = a.relations?.[b.id] ?? 0;
        if (rel < 15 && rel > -25) continue;

        const ax = a.x * cellSize + cellSize / 2;
        const ay = a.y * cellSize + cellSize / 2;
        const bx = b.x * cellSize + cellSize / 2;
        const by = b.y * cellSize + cellSize / 2;

        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = rel >= 15 ? 'rgba(229, 184, 83, 0.45)' : 'rgba(220, 38, 38, 0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();

        const cx = ax + (bx - ax) * t;
        const cy = ay + (by - ay) * t;
        ctx.setLineDash([]);
        ctx.fillStyle = rel >= 15 ? '#fde047' : '#ef4444';
        ctx.beginPath();
        ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  function renderWorldMap2D(canvas, gameState, zoomOrCam, selectedSettlementId, timeMs) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    if (!gameState?.map) {
      ctx.fillStyle = '#c9b28a';
      ctx.font = '15px Georgia, serif';
      ctx.fillText(
        gameState?.locale === 'en' ? 'Classic Mode (Single Camp)' : 'Tryb Klasyczny (1 osada)',
        140,
        250,
      );
      return;
    }

    const cam =
      typeof zoomOrCam === 'number'
        ? { zoom: zoomOrCam, panX: 0, panY: 0 }
        : zoomOrCam || { zoom: 1, panX: 0, panY: 0 };

    const { width, height, tiles } = gameState.map;
    const cell = Math.min(W / width, H / height);

    ctx.save();
    ctx.translate(W / 2 + cam.panX, H / 2 + cam.panY);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-W / 2, -H / 2);

    for (const tile of tiles) {
      const palette = BIOME_PALETTE[tile.biome] || ['#333', '#444'];
      const x = tile.x * cell;
      const y = tile.y * cell;

      ctx.fillStyle = (tile.x + tile.y) % 2 === 0 ? palette[0] : palette[1];
      ctx.fillRect(x, y, cell + 0.4, cell + 0.4);

      if (tile.biome === 'forest') {
        const trees = Math.max(0, Math.round((tile.woodDensity ?? 0.5) * 4));
        drawTreeCluster(ctx, x + cell / 2, y + cell / 2, trees, cell);
      } else if (tile.biome === 'mountains' && (tile.oreRichness ?? 0) > 0.4) {
        ctx.fillStyle = 'rgba(229, 184, 83, 0.35)';
        ctx.beginPath();
        ctx.moveTo(x + cell * 0.5, y + cell * 0.2);
        ctx.lineTo(x + cell * 0.8, y + cell * 0.8);
        ctx.lineTo(x + cell * 0.2, y + cell * 0.8);
        ctx.closePath();
        ctx.fill();
      } else if (tile.biome === 'plains' && (tile.soilHealth ?? tile.fertility) > 0.8) {
        ctx.fillStyle = 'rgba(234, 179, 8, 0.16)';
        ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
      }
    }

    drawCaravansAndRaids(ctx, gameState.settlements, cell, timeMs);

    const phase = gameState.summary?.dayPhase || 'day';
    if (phase === 'dawn') {
      ctx.fillStyle = 'rgba(255, 196, 107, 0.10)';
      ctx.fillRect(0, 0, W, H);
    } else if (phase === 'dusk') {
      ctx.fillStyle = 'rgba(217, 119, 6, 0.16)';
      ctx.fillRect(0, 0, W, H);
    } else if (phase === 'night') {
      ctx.fillStyle = 'rgba(8, 12, 30, 0.46)';
      ctx.fillRect(0, 0, W, H);
      const hasFire = (gameState.biome?.activeFireTicks ?? 0) > 0;
      for (const s of gameState.settlements) {
        if (s.isAbandoned) continue;
        const sx = s.x * cell + cell / 2;
        const sy = s.y * cell + cell / 2;
        const radius = cell * (hasFire ? 2.4 : 1.4);
        const grad = ctx.createRadialGradient(sx, sy, 2, sx, sy, radius);
        grad.addColorStop(0, hasFire ? 'rgba(251, 146, 60, 0.55)' : 'rgba(251, 146, 60, 0.25)');
        grad.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(sx, sy, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (const s of gameState.settlements) {
      if (s.isAbandoned) continue;
      drawSettlementIcon(
        ctx,
        s.x * cell + cell / 2,
        s.y * cell + cell / 2,
        s.highestTierReached ?? 0,
        s.id === selectedSettlementId,
        s.name,
        cell,
      );
    }

    ctx.restore();
  }

  global.PrimordialMapRenderer = { renderWorldMap2D };
})(window);
