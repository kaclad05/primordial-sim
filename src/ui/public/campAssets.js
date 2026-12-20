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

  function drawWildTree(ctx, x, y, season, scale, timeMs, phase) {
    const sway = Math.sin(timeMs / 950 + phase) * 1.4;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(4, 13, 14, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5c3d24';
    ctx.fillRect(-3.2, 1, 6.4, 12);
    const c1 = season === 'winter' ? '#365548' : season === 'autumn' ? '#9a5b1e' : '#1b4f2b';
    const c2 = season === 'winter' ? '#d4dee3' : season === 'autumn' ? '#ca8a24' : '#2d7a43';
    const c3 = season === 'winter' ? '#eff6ff' : season === 'autumn' ? '#e6a83a' : '#409c5a';
    ctx.fillStyle = c1;
    ctx.strokeStyle = '#102116';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(sway * 0.4, -5, 13.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = c2;
    ctx.beginPath();
    ctx.arc(-3 + sway * 0.6, -8, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c3;
    ctx.beginPath();
    ctx.arc(-5 + sway * 0.7, -10.5, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBerryBushes(ctx, x, y, season, berryCount, herbCount, selected) {
    drawSelectionRing(ctx, x, y, 22, selected);
    const spots = [[-10, 3], [9, 4], [0, -6]];
    for (const [ox, oy] of spots) {
      ctx.fillStyle = season === 'winter' ? '#475569' : '#1e4d36';
      ctx.strokeStyle = '#0f2419';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(x + ox, y + oy, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (berryCount > 0 && season !== 'winter') {
        ctx.fillStyle = '#e11d48';
        ctx.beginPath();
        ctx.arc(x + ox - 3, y + oy - 2, 1.8, 0, Math.PI * 2);
        ctx.arc(x + ox + 3, y + oy + 1, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      if (herbCount > 0) {
        ctx.fillStyle = '#86efac';
        ctx.beginPath();
        ctx.arc(x + ox + 1, y + oy - 3.5, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    drawObjectLabel(ctx, x, y + 14, `🫐 ${berryCount}`);
  }

  function drawWoodPile(ctx, x, y, stickCount, woodCount, selected) {
    drawSelectionRing(ctx, x, y, 22, selected);
    const total = stickCount + woodCount;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    const logs = total <= 0 ? 0 : Math.min(6, Math.max(1, Math.ceil(total / 8)));
    for (let i = 0; i < logs; i++) {
      const lx = -10 + (i % 3) * 7;
      const ly = 3 - Math.floor(i / 3) * 5;
      ctx.fillStyle = i % 2 === 0 ? '#78350f' : '#92400e';
      ctx.strokeStyle = '#291507';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(lx, ly, 12, 4.5, 2);
      ctx.fill();
      ctx.stroke();
      // Cut end ring
      ctx.fillStyle = '#d9b38c';
      ctx.beginPath();
      ctx.arc(lx + 11, ly + 2.2, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    drawObjectLabel(ctx, x, y + 13, `🪵 ${total}`);
  }

  function drawStoneOutcrop(ctx, x, y, stoneCount, flintCount, clayCount, selected) {
    drawSelectionRing(ctx, x, y, 22, selected);
    ctx.save();
    ctx.translate(x, y);
    const rocks = [[-8, 3, 8.5, '#78716c'], [7, 4, 7.5, '#57534e'], [0, -5, 7, '#44403c']];
    for (const [rx, ry, rr, col] of rocks) {
      ctx.fillStyle = col;
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(rx, ry, rr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.arc(rx - 2, ry - 2, rr * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    if (clayCount > 0) {
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.ellipse(-9, -6, 5.5, 3.2, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    drawObjectLabel(ctx, x, y + 14, `🪨 ${stoneCount + flintCount}`);
  }

  function drawOreMine(ctx, x, y, oreTotal, coalCount, selected, label) {
    drawSelectionRing(ctx, x, y, 25, selected);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#3f3b37';
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-17, 11);
    ctx.lineTo(-11, -11);
    ctx.lineTo(5, -15);
    ctx.lineTo(17, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1c1917';
    ctx.beginPath();
    ctx.arc(0, 7, 5.5, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(-7, -5, 4, 4);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(4, -2, 4, 4);
    if (coalCount > 0) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-2, -9, 5, 4);
    }
    ctx.restore();
    drawObjectLabel(ctx, x, y + 14, `${label} (${oreTotal})`);
  }

  function drawHut(ctx, x, y, isStone, selected) {
    drawSelectionRing(ctx, x, y, 21, selected);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(2, 11, 18, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (isStone) {
      ctx.fillStyle = '#78716c';
      ctx.strokeStyle = '#292524';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-14, -7, 28, 18, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#a8a29e';
      ctx.beginPath();
      ctx.moveTo(-18, -7);
      ctx.lineTo(0, -20);
      ctx.lineTo(18, -7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Warm window glow
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(-10, -2, 4.5, 4.5);
      ctx.fillRect(5.5, -2, 4.5, 4.5);
    } else {
      ctx.fillStyle = '#8b5e34';
      ctx.strokeStyle = '#2a1b0e';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-16, 9);
      ctx.quadraticCurveTo(0, -23, 16, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#4a3018';
      ctx.beginPath();
      ctx.moveTo(-3, -13);
      ctx.lineTo(4, -18);
      ctx.moveTo(3, -13);
      ctx.lineTo(-4, -18);
      ctx.stroke();
    }
    ctx.fillStyle = '#1c120a';
    ctx.beginPath();
    ctx.arc(0, 9, 4.5, Math.PI, 0);
    ctx.fill();
    ctx.restore();
  }

  function drawSmokePlume(ctx, x, y, timeMs, count, maxRise) {
    for (let i = 0; i < count; i++) {
      const p = (timeMs / 2400 + i / count) % 1;
      const sx = x + Math.sin(timeMs / 550 + i * 1.9) * (6 * p + 2);
      const sy = y - p * maxRise;
      const sr = 3.5 + p * 8.5;
      ctx.fillStyle = `rgba(214, 211, 209, ${(1 - p) * 0.24})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHearth(ctx, hx, hy, hasFire, hasStoneHearth, timeMs, label, selected) {
    drawSelectionRing(ctx, hx, hy, 22, selected);
    if (hasFire) {
      drawSmokePlume(ctx, hx, hy - 8, timeMs, 5, 36);
      const flicker = 42 + Math.sin(timeMs / 160) * 6;
      const grad = ctx.createRadialGradient(hx, hy, 4, hx, hy, flicker * 2.5);
      grad.addColorStop(0, 'rgba(251, 146, 60, 0.72)');
      grad.addColorStop(0.5, 'rgba(234, 88, 12, 0.25)');
      grad.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(hx, hy, flicker * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    if (hasStoneHearth) {
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        ctx.fillStyle = i % 2 === 0 ? '#78716c' : '#57534e';
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(hx + Math.cos(ang) * 14, hy + Math.sin(ang) * 12, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.fillStyle = hasFire ? '#451a03' : '#292524';
    ctx.beginPath();
    ctx.arc(hx, hy, 9.5, 0, Math.PI * 2);
    ctx.fill();

    if (hasFire) {
      const sway = Math.sin(timeMs / 120) * 2.5;
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(hx - 7, hy + 4);
      ctx.quadraticCurveTo(hx + sway, hy - 18, hx + 7, hy + 4);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(hx - 4, hy + 4);
      ctx.quadraticCurveTo(hx - sway * 0.7, hy - 11, hx + 4, hy + 4);
      ctx.fill();
      for (let i = 0; i < 3; i++) {
        const p = (timeMs / 700 + i * 0.33) % 1;
        ctx.fillStyle = `rgba(253, 224, 71, ${1 - p})`;
        ctx.beginPath();
        ctx.arc(hx + Math.sin(timeMs / 250 + i * 2) * 5, hy - 10 - p * 22, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    drawObjectLabel(ctx, hx, hy + 16, label);
  }

  function drawWorkshopBench(ctx, x, y, storeCount, hasKiln, timeMs, selected, label) {
    drawSelectionRing(ctx, x, y, 26, selected);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#78512d';
    ctx.strokeStyle = '#1f140a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-17, -6, 34, 13, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#92400e';
    ctx.fillRect(-14, -12, 9, 8);
    ctx.strokeRect(-14, -12, 9, 8);
    // Anvil / craft tool silhouette
    ctx.fillStyle = '#64748b';
    ctx.fillRect(3, -10, 8, 5);
    if (hasKiln) {
      drawSmokePlume(ctx, 21, -8, timeMs + 400, 4, 28);
      ctx.fillStyle = '#9a3412';
      ctx.beginPath();
      ctx.arc(21, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(21, 0, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    drawObjectLabel(ctx, x, y + 12, `${label} (${storeCount})`);
  }

  function drawFarmPlot(ctx, x, y, soilPct, plantedCrops, selected, label) {
    drawSelectionRing(ctx, x, y, 24, selected);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#4a3520';
    ctx.strokeStyle = '#291c0e';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(-18, -11, 36, 22, 4);
    ctx.fill();
    ctx.stroke();
    for (let r = -6; r <= 6; r += 6) {
      ctx.strokeStyle = '#78512d';
      ctx.beginPath();
      ctx.moveTo(-14, r);
      ctx.lineTo(14, r);
      ctx.stroke();
      if (plantedCrops > 0) {
        ctx.fillStyle = '#eab308';
        for (let c = -10; c <= 10; c += 7) {
          ctx.fillRect(c, r - 3, 2.2, 4.5);
        }
      }
    }
    ctx.restore();
    drawObjectLabel(ctx, x, y + 15, `${label} ${soilPct}%`);
  }

  function drawLivestockPen(ctx, x, y, count, timeMs, selected, label) {
    drawSelectionRing(ctx, x, y, 24, selected);
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = '#854d0e';
    ctx.lineWidth = 2;
    ctx.strokeRect(-18, -12, 36, 24);
    const animals = Math.min(4, count);
    for (let i = 0; i < animals; i++) {
      const ax = -9 + (i % 2) * 16 + Math.sin(timeMs / 900 + i * 2) * 2;
      const ay = -4 + Math.floor(i / 2) * 10;
      ctx.fillStyle = '#f5f5f4';
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(ax, ay, 4.5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#44403c';
      ctx.beginPath();
      ctx.arc(ax + 4, ay - 1, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    drawObjectLabel(ctx, x, y + 16, `${label} (${count})`);
  }

  function drawGranary(ctx, x, y, granaryCount, storedFood, selected, label) {
    drawSelectionRing(ctx, x, y, 22, selected);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#a16207';
    ctx.strokeStyle = '#291507';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-13, -6, 26, 17, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ca8a04';
    ctx.beginPath();
    ctx.moveTo(-16, -6);
    ctx.lineTo(0, -17);
    ctx.lineTo(16, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    drawObjectLabel(ctx, x, y + 15, `${label} ×${granaryCount} (${storedFood})`);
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
