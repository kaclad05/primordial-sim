(function (global) {
  function drawSelectionRing(ctx, x, y, r, selected) {
    if (!selected) return;
    ctx.save();
    ctx.strokeStyle = '#ffd56b';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawObjectLabel(ctx, x, y, text) {
    ctx.save();
    ctx.font = 'bold 9.5px sans-serif';
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = 'rgba(20, 15, 10, 0.72)';
    ctx.beginPath();
    ctx.roundRect(x - tw / 2 - 4, y, tw + 8, 13, 3);
    ctx.fill();
    ctx.fillStyle = '#f3e7cf';
    ctx.textAlign = 'center';
    ctx.fillText(text, x, y + 9.5);
    ctx.restore();
  }

  function drawDirtPath(ctx, x1, y1, x2, y2, width) {
    ctx.save();
    ctx.strokeStyle = 'rgba(128, 100, 68, 0.34)';
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) / 2 + 8, (y1 + y2) / 2 - 6, x2, y2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(84, 64, 42, 0.18)';
    ctx.lineWidth = Math.max(2, width - 6);
    ctx.stroke();
    ctx.restore();
  }

  function drawRiverBank(ctx, W, H, timeMs, season) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, H * 0.87);
    ctx.bezierCurveTo(W * 0.28, H * 0.82, W * 0.62, H * 0.94, W, H * 0.86);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fillStyle = season === 'winter' ? '#7aa0b8' : '#2563eb';
    ctx.fill();
    ctx.strokeStyle = 'rgba(191, 219, 254, 0.45)';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Animated water ripples
    ctx.strokeStyle = 'rgba(219, 234, 254, 0.38)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 6; i++) {
      const rx = ((i * 95 + timeMs * 0.018) % (W + 60)) - 30;
      const ry = H * (0.91 + (i % 3) * 0.025);
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.quadraticCurveTo(rx + 12, ry - 2, rx + 24, ry);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawWildTree(ctx, x, y, season, scale, timeMs, phase, sunX, sunY) {
    const sway = Math.sin(timeMs / 1100 + phase) * 0.022;
    const S = global.PrimordialSprites;
    const isPineSlot = Math.round(phase * 10) % 3 === 0;
    const key =
      season === 'winter' ? 'tree_pine' :
      season === 'autumn' ? (isPineSlot ? 'tree_pine_green' : 'tree_autumn') :
      season === 'spring' ? (isPineSlot ? 'tree_pine_green' : 'tree_oak_spring') :
      (isPineSlot ? 'tree_pine_green' : 'tree_oak');
    if (S && S.drawGroundedSprite(ctx, key, x, y + 22 * scale, 118 * scale, sunX || 8, sunY || 5, sway)) {
      return;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = season === 'winter' ? '#365548' : season === 'autumn' ? '#9a5b1e' : '#1b4f2b';
    ctx.beginPath();
    ctx.arc(0, -5, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBerryBushes(ctx, x, y, season, berryCount, herbCount, selected) {
    drawSelectionRing(ctx, x, y, 42, selected);
    const S = global.PrimordialSprites;
    const bushKey =
      season === 'winter' ? 'berry_bush_winter' :
      berryCount <= 0 ? 'berry_bush_empty' :
      'berry_bush';
    if (S && S.drawCenteredSprite(ctx, bushKey, x, y, 86, 0.95)) {
      const stage = season === 'winter' ? '❄' : berryCount >= 12 ? '●' : berryCount > 0 ? '◐' : '○';
      drawObjectLabel(ctx, x, y + 30, `🫐 ${berryCount} ${stage}${herbCount > 0 ? `  🌿 ${herbCount}` : ''}`);
      return;
    }
    drawObjectLabel(ctx, x, y + 18, `🫐 ${berryCount}`);
  }

  function drawWoodPile(ctx, x, y, stickCount, woodCount, selected) {
    drawSelectionRing(ctx, x, y, 40, selected);
    const total = stickCount + woodCount;
    const S = global.PrimordialSprites;
    const key = total < 12 ? 'wood_pile_small' : 'wood_pile';
    const w = total <= 0 ? 50 : total < 12 ? 66 : Math.min(96, 74 + Math.ceil(total / 16) * 5);
    if (S && S.drawCenteredSprite(ctx, key, x, y, w, 0.9)) {
      drawObjectLabel(ctx, x, y + 28, `🪵 ${total}`);
      return;
    }
    drawObjectLabel(ctx, x, y + 14, `🪵 ${total}`);
  }

  function drawStoneOutcrop(ctx, x, y, stoneCount, flintCount, clayCount, selected) {
    drawSelectionRing(ctx, x, y, 44, selected);
    const S = global.PrimordialSprites;
    if (S && S.drawCenteredSprite(ctx, 'boulder_ore', x, y, 98, 1.0)) {
      drawObjectLabel(ctx, x, y + 32, `🪨 ${stoneCount + flintCount}${clayCount > 0 ? `  🧱 ${clayCount}` : ''}`);
      return;
    }
    drawObjectLabel(ctx, x, y + 16, `🪨 ${stoneCount + flintCount}`);
  }

  function drawOreMine(ctx, x, y, oreTotal, coalCount, selected, label) {
    drawSelectionRing(ctx, x, y, 48, selected);
    const S = global.PrimordialSprites;
    if (S && S.drawCenteredSprite(ctx, 'boulder_mine', x, y, 112, 1.05)) {
      drawObjectLabel(ctx, x, y + 34, `${label} (${oreTotal})`);
      return;
    }
    drawObjectLabel(ctx, x, y + 18, `${label} (${oreTotal})`);
  }

  function drawHut(ctx, x, y, isStone, selected, sunX, sunY, integrityPct, season) {
    drawSelectionRing(ctx, x, y, isStone ? 52 : 48, selected);
    const S = global.PrimordialSprites;
    const integrity = integrityPct === undefined ? 100 : integrityPct;
    const base = isStone ? 'stone_house' : 'hut';
    const key =
      integrity < 60 ? `${base}_damaged` :
      season === 'winter' ? `${base}_winter` :
      base;
    const w = isStone ? 124 : 108;
    if (S && S.drawGroundedSprite(ctx, key, x, y + 32, w, sunX || 12, sunY || 7, 0)) {
      if (isStone && integrity >= 35) {
        const glow = ctx.createRadialGradient(x + 26, y + 6, 2, x + 26, y + 6, 36);
        glow.addColorStop(0, 'rgba(255, 200, 95, 0.36)');
        glow.addColorStop(1, 'rgba(255, 160, 40, 0)');
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x + 26, y + 6, 36, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      if (integrity < 45) {
        drawObjectLabel(ctx, x, y - 34, `⚠ ${Math.round(integrity)}%`);
      }
      return;
    }
    ctx.fillStyle = isStone ? '#78716c' : '#8b5e34';
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSmokePlume(ctx, x, y, timeMs, count, maxRise) {
    for (let i = 0; i < count; i++) {
      const p = (timeMs / 2900 + i / count) % 1;
      const sx = x + Math.sin(timeMs / 680 + i * 2.1) * (10 * p + 3);
      const sy = y - p * maxRise;
      const sr = 5 + p * 14;
      ctx.fillStyle = `rgba(214, 208, 198, ${(1 - p) * 0.20})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHearth(ctx, hx, hy, hasFire, hasStoneHearth, timeMs, label, selected) {
    drawSelectionRing(ctx, hx, hy, 40, selected);
    const S = global.PrimordialSprites;

    // Warm additive firelight illuminating the surrounding camp clearing
    if (hasFire) {
      const flicker = 125 + Math.sin(timeMs / 150) * 14 + Math.cos(timeMs / 95) * 6;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const grad = ctx.createRadialGradient(hx, hy, 6, hx, hy, flicker);
      grad.addColorStop(0, 'rgba(255, 168, 68, 0.42)');
      grad.addColorStop(0.45, 'rgba(234, 98, 22, 0.16)');
      grad.addColorStop(1, 'rgba(234, 88, 12, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(hx, hy, flicker, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (!S || !S.drawCenteredSprite(ctx, 'hearth', hx, hy, hasStoneHearth ? 78 : 66, 0.85)) {
      ctx.fillStyle = hasFire ? '#451a03' : '#292524';
      ctx.beginPath();
      ctx.arc(hx, hy, 12, 0, Math.PI * 2);
      ctx.fill();
    }

    if (hasFire) {
      drawSmokePlume(ctx, hx, hy - 14, timeMs, 6, 58);
      const sway = Math.sin(timeMs / 115) * 3.5;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(249, 115, 22, 0.90)';
      ctx.beginPath();
      ctx.moveTo(hx - 11, hy + 2);
      ctx.quadraticCurveTo(hx + sway, hy - 28, hx + 11, hy + 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(254, 240, 138, 0.92)';
      ctx.beginPath();
      ctx.moveTo(hx - 6, hy + 2);
      ctx.quadraticCurveTo(hx - sway * 0.7, hy - 17, hx + 6, hy + 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      for (let i = 0; i < 6; i++) {
        const p = (timeMs / 820 + i * 0.17) % 1;
        ctx.fillStyle = `rgba(254, 215, 102, ${(1 - p) * 0.95})`;
        ctx.beginPath();
        ctx.arc(hx + Math.sin(timeMs / 220 + i * 2.3) * 9, hy - 12 - p * 38, 1.8 - p * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    drawObjectLabel(ctx, hx, hy + 28, label);
  }

  function drawWorkshopBench(ctx, x, y, storeCount, hasKiln, timeMs, selected, label) {
    drawSelectionRing(ctx, x, y, 50, selected);
    const S = global.PrimordialSprites;
    if (S && S.drawCenteredSprite(ctx, 'workshop', x, y, 126, 0.95)) {
      if (hasKiln) drawSmokePlume(ctx, x + 30, y - 6, timeMs + 400, 5, 42);
      drawObjectLabel(ctx, x, y + 40, `${label} (${storeCount})`);
      return;
    }
    drawObjectLabel(ctx, x, y + 18, `${label} (${storeCount})`);
  }

  function drawFarmPlot(ctx, x, y, soilPct, plantedCrops, selected, label, season, weather, dayInSeason, timeMs) {
    drawSelectionRing(ctx, x, y, 42, selected);
    const isDrought = weather === 'drought';
    // Real growth stage 0..4 derived from season & day
    const growth =
      plantedCrops <= 0 ? 0 :
      season === 'spring' ? ((dayInSeason || 1) >= 3 ? 2 : 1) :
      season === 'summer' ? ((dayInSeason || 1) >= 3 ? 3 : 2) :
      season === 'autumn' ? 4 :
      0;

    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = isDrought ? '#6b5338' : '#4e3620';
    ctx.strokeStyle = '#2d1e10';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-44, -28, 88, 56, 6);
    ctx.fill();
    ctx.stroke();

    const sway = Math.sin((timeMs || 0) / 550) * (growth >= 2 ? 1.8 : 0.4);
    for (let r = -18; r <= 18; r += 12) {
      ctx.strokeStyle = '#362313';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-37, r);
      ctx.lineTo(37, r);
      ctx.stroke();

      for (let c = -32; c <= 32; c += 10) {
        if (growth === 0 && plantedCrops > 0) {
          ctx.fillStyle = '#c8a96e';
          ctx.fillRect(c, r - 1, 2, 2);
        } else if (growth === 1) {
          ctx.fillStyle = isDrought ? '#9ca352' : '#84cc16';
          ctx.fillRect(c, r - 4, 2, 5);
        } else if (growth === 2) {
          ctx.strokeStyle = isDrought ? '#b3a355' : '#65a30d';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(c, r + 1);
          ctx.lineTo(c + sway, r - 8);
          ctx.stroke();
        } else if (growth === 3) {
          ctx.strokeStyle = isDrought ? '#927848' : '#ca8a04';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(c, r + 1);
          ctx.lineTo(c + sway, r - 11);
          ctx.stroke();
          ctx.fillStyle = isDrought ? '#a18655' : '#eab308';
          ctx.fillRect(c + sway - 1.5, r - 12, 3, 4);
        } else if (growth === 4) {
          ctx.strokeStyle = isDrought ? '#786238' : '#f59e0b';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(c, r + 1);
          ctx.lineTo(c + sway * 1.2, r - 13);
          ctx.stroke();
          ctx.fillStyle = isDrought ? '#8f7245' : '#fde047';
          ctx.fillRect(c + sway * 1.2 - 1.8, r - 15, 3.6, 5);
        }
      }
    }
    ctx.restore();
    const stageNames = ['', '🌱', '🌿', '🌾', '✨'];
    drawObjectLabel(ctx, x, y + 34, `${stageNames[growth] || ''} ${label} ${soilPct}%`);
  }

  function drawLivestockPen(ctx, x, y, count, timeMs, selected, label) {
    drawSelectionRing(ctx, x, y, 42, selected);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(72, 58, 36, 0.45)';
    ctx.beginPath();
    ctx.roundRect(-38, -24, 76, 48, 6);
    ctx.fill();
    ctx.strokeStyle = '#7c4a1d';
    ctx.lineWidth = 3;
    ctx.strokeRect(-38, -24, 76, 48);
    const animals = Math.min(5, count);
    for (let i = 0; i < animals; i++) {
      const ax = -22 + (i % 3) * 20 + Math.sin(timeMs / 900 + i * 2) * 3;
      const ay = -8 + Math.floor(i / 3) * 16;
      ctx.fillStyle = '#e7e5e4';
      ctx.strokeStyle = '#292524';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(ax, ay, 7.5, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#44403c';
      ctx.beginPath();
      ctx.arc(ax + 6, ay - 2, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    drawObjectLabel(ctx, x, y + 30, `${label} (${count})`);
  }

  function drawGranary(ctx, x, y, granaryCount, storedFood, selected, label, sunX, sunY, season, integrityPct) {
    drawSelectionRing(ctx, x, y, 50, selected);
    const S = global.PrimordialSprites;
    const integrity = integrityPct === undefined ? 100 : integrityPct;
    const key = integrity < 60 ? 'granary_damaged' : season === 'winter' ? 'granary_winter' : 'granary';
    if (S && S.drawGroundedSprite(ctx, key, x, y + 32, 120, sunX || 12, sunY || 7, 0)) {
      drawObjectLabel(ctx, x, y + 38, `${label} ×${granaryCount} (${storedFood})`);
      return;
    }
    drawObjectLabel(ctx, x, y + 18, `${label} ×${granaryCount} (${storedFood})`);
  }

  function drawArchiveShrine(ctx, x, y, count, selected, label) {
    drawSelectionRing(ctx, x, y, 34, selected);
    ctx.save();
    ctx.translate(x, y);
    // Shadow
    ctx.fillStyle = 'rgba(10,12,10,0.34)';
    ctx.beginPath();
    ctx.ellipse(2, 16, 26, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    // Stone plinth
    ctx.fillStyle = '#78716c';
    ctx.strokeStyle = '#292524';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-22, 2, 44, 15, 4);
    ctx.fill();
    ctx.stroke();
    // Timber lectern posts
    ctx.fillStyle = '#6f4e37';
    ctx.fillRect(-18, -14, 4, 20);
    ctx.fillRect(14, -14, 4, 20);
    // Clay tablet & leather scrolls
    ctx.fillStyle = '#c27a46';
    ctx.fillRect(-12, -5, 10, 12);
    ctx.strokeStyle = '#5c3317';
    ctx.lineWidth = 1;
    ctx.strokeRect(-12, -5, 10, 12);
    ctx.fillStyle = '#f1dfbe';
    ctx.beginPath();
    ctx.roundRect(2, -6, 10, 13, 2);
    ctx.fill();
    ctx.strokeStyle = '#8b5e34';
    ctx.stroke();
    // Sloped bark awning roof
    ctx.fillStyle = '#543b24';
    ctx.strokeStyle = '#24180d';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-25, -11);
    ctx.lineTo(0, -24);
    ctx.lineTo(25, -11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    drawObjectLabel(ctx, x, y + 24, `${label} (${count})`);
  }

  function drawWildAnimal(ctx, x, y, kind, timeMs, idx, selected) {
    drawSelectionRing(ctx, x, y, 22, selected);
    const hop = Math.abs(Math.sin(timeMs / 460 + idx * 1.7)) * 2.2;
    const face = Math.cos(timeMs / 2900 + idx * 2.1) >= 0 ? 1 : -1;
    ctx.save();
    ctx.translate(x, y - hop);
    ctx.scale(face, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 11 + hop * 0.4, 12, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    // Legs
    ctx.strokeStyle = kind === 'deer' ? '#4a311e' : '#2e221d';
    ctx.lineWidth = 2;
    const stride = Math.sin(timeMs / 260 + idx) * 2.2;
    ctx.beginPath();
    ctx.moveTo(-6, 3); ctx.lineTo(-6 + stride, 11);
    ctx.moveTo(5, 3); ctx.lineTo(5 - stride, 11);
    ctx.stroke();
    // Body
    ctx.fillStyle = kind === 'deer' ? '#a47144' : '#574036';
    ctx.strokeStyle = '#21160e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 1, 11.5, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Neck & head
    ctx.beginPath();
    ctx.ellipse(10.5, -4, 4.6, 3.6, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (kind === 'deer') {
      // Soft cream belly & branching antlers
      ctx.fillStyle = '#e6cfb1';
      ctx.beginPath();
      ctx.arc(-10, -1, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d6c3a5';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(10, -7); ctx.lineTo(14, -14);
      ctx.moveTo(12, -11); ctx.lineTo(15, -10);
      ctx.moveTo(9, -7); ctx.lineTo(6, -13);
      ctx.stroke();
    } else {
      // Boar tusk
      ctx.strokeStyle = '#f5f0e6';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(14, -2.5); ctx.lineTo(17, -4.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGrave(ctx, x, y, season, selected) {
    drawSelectionRing(ctx, x, y, 22, selected);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(2, 8, 15, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Layered stone cairn mound
    for (const [ox, oy, rx, ry, col] of [[-5, 3, 7, 4.2, '#57534e'], [5, 3, 6.5, 4, '#44403c'], [0, 1, 7.5, 4.8, '#78716c']]) {
      ctx.fillStyle = season === 'winter' ? '#94a3b8' : col;
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(ox, oy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // Carved standing memorial stone
    ctx.fillStyle = season === 'winter' ? '#cbd5e1' : '#94a3b8';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-4, 2);
    ctx.lineTo(-3.5, -13);
    ctx.quadraticCurveTo(0, -17, 3.5, -13);
    ctx.lineTo(4, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (season !== 'winter') {
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.arc(7, 4, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(9.5, 6, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFireRadiusRing(ctx, hx, hy, heatLevel) {
    const r = 46 + Math.min(10, heatLevel || 5) * 7;
    ctx.save();
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(hx, hy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  global.PrimordialCampAssets = {
    drawSelectionRing,
    drawObjectLabel,
    drawDirtPath,
    drawRiverBank,
    drawWildTree,
    drawBerryBushes,
    drawWoodPile,
    drawStoneOutcrop,
    drawOreMine,
    drawHut,
    drawHearth,
    drawWorkshopBench,
    drawFarmPlot,
    drawLivestockPen,
    drawGranary,
    drawArchiveShrine,
    drawWildAnimal,
    drawGrave,
    drawFireRadiusRing,
  };
})(window);
