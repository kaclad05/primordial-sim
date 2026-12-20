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
    const key = season === 'winter' ? 'tree_pine' : season === 'autumn' ? 'tree_autumn' : 'tree_oak';
    if (S && S.drawGroundedSprite(ctx, key, x, y + 22 * scale, 118 * scale, sunX || 8, sunY || 5, sway)) {
      return;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(4, 13, 14, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5c3d24';
    ctx.fillRect(-3.2, 1, 6.4, 12);
    ctx.fillStyle = season === 'winter' ? '#365548' : season === 'autumn' ? '#9a5b1e' : '#1b4f2b';
    ctx.beginPath();
    ctx.arc(0, -5, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBerryBushes(ctx, x, y, season, berryCount, herbCount, selected) {
    drawSelectionRing(ctx, x, y, 42, selected);
    const S = global.PrimordialSprites;
    if (S && S.drawCenteredSprite(ctx, 'berry_bush', x, y, 86, 0.95)) {
      if (season === 'winter') {
        ctx.save();
        ctx.fillStyle = 'rgba(226, 238, 248, 0.44)';
        ctx.beginPath();
        ctx.ellipse(x, y - 6, 32, 16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (berryCount <= 0) {
        // Depleted bush stage: dim green overlay masking red berries
        ctx.save();
        ctx.fillStyle = 'rgba(34, 52, 28, 0.56)';
        ctx.beginPath();
        ctx.ellipse(x, y, 36, 24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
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
    const w = total <= 0 ? 54 : Math.min(92, 62 + Math.ceil(total / 12) * 6);
    if (S && S.drawCenteredSprite(ctx, 'wood_pile', x, y, w, 0.9)) {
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
    if (S && S.drawCenteredSprite(ctx, 'boulder_ore', x, y, 108, 1.05)) {
      drawObjectLabel(ctx, x, y + 34, `${label} (${oreTotal})`);
      return;
    }
    drawObjectLabel(ctx, x, y + 18, `${label} (${oreTotal})`);
  }

  function drawHut(ctx, x, y, isStone, selected, sunX, sunY, integrityPct) {
    drawSelectionRing(ctx, x, y, isStone ? 52 : 48, selected);
    const S = global.PrimordialSprites;
    const key = isStone ? 'stone_house' : 'hut';
    const w = isStone ? 124 : 108;
    const integrity = integrityPct === undefined ? 100 : integrityPct;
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
      // Visible weathering / damage overlay driven by real shelterIntegrity (0–100%)
      if (integrity < 80) {
        ctx.save();
        ctx.strokeStyle = 'rgba(28, 19, 12, 0.72)';
        ctx.lineWidth = integrity < 45 ? 2.4 : 1.5;
        ctx.beginPath();
        ctx.moveTo(x - 16, y - 8); ctx.lineTo(x - 6, y + 2); ctx.lineTo(x - 12, y + 14);
        if (integrity < 55) {
          ctx.moveTo(x + 10, y - 16); ctx.lineTo(x + 4, y - 2); ctx.lineTo(x + 15, y + 10);
        }
        ctx.stroke();
        if (integrity < 45) {
          ctx.fillStyle = 'rgba(18, 12, 8, 0.45)';
          ctx.beginPath();
          ctx.ellipse(x + 2, y - 4, 22, 14, 0.2, 0, Math.PI * 2);
          ctx.fill();
          drawObjectLabel(ctx, x, y - 34, `⚠ ${Math.round(integrity)}%`);
        }
        ctx.restore();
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

  function drawGranary(ctx, x, y, granaryCount, storedFood, selected, label, sunX, sunY) {
    drawSelectionRing(ctx, x, y, 50, selected);
    const S = global.PrimordialSprites;
    if (S && S.drawGroundedSprite(ctx, 'granary', x, y + 32, 120, sunX || 12, sunY || 7, 0)) {
      drawObjectLabel(ctx, x, y + 38, `${label} ×${granaryCount} (${storedFood})`);
      return;
    }
    drawObjectLabel(ctx, x, y + 18, `${label} ×${granaryCount} (${storedFood})`);
  }

  function drawArchiveShrine(ctx, x, y, count, selected, label) {
    drawSelectionRing(ctx, x, y, 20, selected);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(-11, -9, 22, 18, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d97706';
    ctx.fillRect(-7, -5, 6, 8);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(2, -5, 6, 8);
    ctx.restore();
    drawObjectLabel(ctx, x, y + 14, `${label} (${count})`);
  }

  function drawWildAnimal(ctx, x, y, kind, timeMs, idx, selected) {
    drawSelectionRing(ctx, x, y, 14, selected);
    const hop = Math.abs(Math.sin(timeMs / 420 + idx * 1.7)) * 1.5;
    ctx.save();
    ctx.translate(x, y - hop);
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 6, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = kind === 'deer' ? '#9a6b3d' : '#574238';
    ctx.strokeStyle = '#1f160f';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(0, 1, 6.5, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Head
    ctx.beginPath();
    ctx.arc(6.5, -2.5, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (kind === 'deer') {
      ctx.strokeStyle = '#d6c7b2';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(6.5, -5);
      ctx.lineTo(8.5, -9);
      ctx.moveTo(6.5, -5);
      ctx.lineTo(4.5, -8.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGrave(ctx, x, y, season, selected) {
    drawSelectionRing(ctx, x, y, 13, selected);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 5, 8, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Stone cairn mound
    ctx.fillStyle = '#57534e';
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(0, 2, 6.5, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Upright wooden/stone marker
    ctx.fillStyle = season === 'winter' ? '#cbd5e1' : '#78716c';
    ctx.fillRect(-2.5, -8, 5, 9);
    ctx.strokeRect(-2.5, -8, 5, 9);
    if (season !== 'winter') {
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.arc(4, 2, 1.5, 0, Math.PI * 2);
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
