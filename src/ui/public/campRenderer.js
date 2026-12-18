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

  const ROLE_COLORS = {
    generalist: '#8c6239',
    hunter: '#3f6234',
    smith: '#7c3f26',
    farmer: '#a16207',
    herbalist: '#2d6a4f',
    elder: '#6d3b8e',
  };

  const SKIN_TONES = ['#f5cba7', '#ecc098', '#dfa878', '#c68856'];
  const HAIR_COLORS = ['#2c1b10', '#4a2c18', '#7c4722', '#1f1f24', '#9a5b25'];

  let lastHitObjects = [];

  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function getLightingOverlay(minuteOfDay) {
    const m = ((minuteOfDay ?? 720) % 1440 + 1440) % 1440;
    if (m >= 300 && m < 450) return 'rgba(255, 185, 100, 0.14)';
    if (m >= 450 && m < 1080) return null;
    if (m >= 1080 && m < 1230) return 'rgba(217, 110, 20, 0.20)';
    return 'rgba(10, 14, 36, 0.50)';
  }

  function drawDirtPath(ctx, x1, y1, x2, y2, width) {
    ctx.save();
    ctx.strokeStyle = 'rgba(118, 92, 62, 0.36)';
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) / 2 + 8, (y1 + y2) / 2 - 6, x2, y2);
    ctx.stroke();
    ctx.restore();
  }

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
    ctx.fillStyle = 'rgba(20, 15, 10, 0.70)';
    ctx.beginPath();
    ctx.roundRect(x - tw / 2 - 4, y, tw + 8, 13, 3);
    ctx.fill();
    ctx.fillStyle = '#f3e7cf';
    ctx.textAlign = 'center';
    ctx.fillText(text, x, y + 9.5);
    ctx.restore();
  }

  function drawWildTree(ctx, x, y, season, scale, timeMs, phase) {
    const sway = Math.sin(timeMs / 900 + phase) * 1.4;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(3, 12, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5c3d24';
    ctx.fillRect(-3, 2, 6, 11);
    const c1 = season === 'winter' ? '#365548' : season === 'autumn' ? '#9a5b1e' : '#1f5a32';
    const c2 = season === 'winter' ? '#cfd8dc' : season === 'autumn' ? '#c27a28' : '#2e7d45';
    ctx.fillStyle = c1;
    ctx.strokeStyle = '#122618';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(sway * 0.4, -5, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = c2;
    ctx.beginPath();
    ctx.arc(-3 + sway * 0.6, -8, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBerryBushes(ctx, x, y, season, berryCount, herbCount, selected) {
    drawSelectionRing(ctx, x, y, 22, selected);
    const spots = [[-9, 3], [8, 4], [0, -5]];
    for (const [ox, oy] of spots) {
      ctx.fillStyle = season === 'winter' ? '#475569' : '#22543d';
      ctx.strokeStyle = '#102a1d';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(x + ox, y + oy, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (berryCount > 0 && season !== 'winter') {
        ctx.fillStyle = '#e11d48';
        ctx.beginPath();
        ctx.arc(x + ox - 3, y + oy - 2, 1.7, 0, Math.PI * 2);
        ctx.arc(x + ox + 3, y + oy + 1, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
      if (herbCount > 0) {
        ctx.fillStyle = '#86efac';
        ctx.beginPath();
        ctx.arc(x + ox + 1, y + oy - 3, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    drawObjectLabel(ctx, x, y + 14, `🫐 ${berryCount}`);
  }

  function drawWoodPile(ctx, x, y, stickCount, woodCount, selected) {
    drawSelectionRing(ctx, x, y, 22, selected);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Stacked logs/sticks
    const logs = Math.min(6, Math.max(2, Math.ceil((stickCount + woodCount) / 8)));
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
    }
    ctx.restore();
    drawObjectLabel(ctx, x, y + 13, `🪵 ${stickCount + woodCount}`);
  }

  function drawStoneOutcrop(ctx, x, y, stoneCount, flintCount, clayCount, selected) {
    drawSelectionRing(ctx, x, y, 22, selected);
    ctx.save();
    ctx.translate(x, y);
    const rocks = [[-7, 3, 8, '#78716c'], [7, 4, 7, '#57534e'], [0, -4, 6.5, '#44403c']];
    for (const [rx, ry, rr, col] of rocks) {
      ctx.fillStyle = col;
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(rx, ry, rr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    if (clayCount > 0) {
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.ellipse(-8, -5, 5, 3, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    drawObjectLabel(ctx, x, y + 14, `🪨 ${stoneCount + flintCount}`);
  }

  function drawOreMine(ctx, x, y, oreTotal, coalCount, selected, label) {
    drawSelectionRing(ctx, x, y, 25, selected);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#44403c';
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-16, 10);
    ctx.lineTo(-10, -10);
    ctx.lineTo(4, -14);
    ctx.lineTo(16, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Copper/Iron/Coal sparkles
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(-6, -4, 4, 4);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(3, -1, 4, 4);
    if (coalCount > 0) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-1, 4, 5, 4);
    }
    ctx.restore();
    drawObjectLabel(ctx, x, y + 14, `${label} (${oreTotal})`);
  }

  function drawHut(ctx, x, y, isStone, selected) {
    drawSelectionRing(ctx, x, y, 21, selected);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(2, 11, 17, 6, 0, 0, Math.PI * 2);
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
      ctx.moveTo(-17, -7);
      ctx.lineTo(0, -19);
      ctx.lineTo(17, -7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = '#8b5e34';
      ctx.strokeStyle = '#2a1b0e';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-16, 9);
      ctx.quadraticCurveTo(0, -22, 16, 9);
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

  function drawHearth(ctx, hx, hy, hasFire, hasStoneHearth, timeMs, label, selected) {
    drawSelectionRing(ctx, hx, hy, 22, selected);
    if (hasFire) {
      const flicker = 42 + Math.sin(timeMs / 160) * 6;
      const grad = ctx.createRadialGradient(hx, hy, 4, hx, hy, flicker * 2.4);
      grad.addColorStop(0, 'rgba(251, 146, 60, 0.72)');
      grad.addColorStop(0.5, 'rgba(234, 88, 12, 0.25)');
      grad.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(hx, hy, flicker * 2.4, 0, Math.PI * 2);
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
      // Rising sparks
      for (let i = 0; i < 3; i++) {
        const p = ((timeMs / 700 + i * 0.33) % 1);
        ctx.fillStyle = `rgba(253, 224, 71, ${1 - p})`;
        ctx.beginPath();
        ctx.arc(hx + Math.sin(timeMs / 250 + i * 2) * 5, hy - 10 - p * 22, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    drawObjectLabel(ctx, hx, hy + 16, label);
  }

  function drawWorkshopBench(ctx, x, y, storeCount, hasKiln, selected, label) {
    drawSelectionRing(ctx, x, y, 25, selected);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#78512d';
    ctx.strokeStyle = '#1f140a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-16, -6, 32, 13, 3);
    ctx.fill();
    ctx.stroke();
    // Crate
    ctx.fillStyle = '#92400e';
    ctx.fillRect(-13, -12, 9, 8);
    ctx.strokeRect(-13, -12, 9, 8);
    if (hasKiln) {
      ctx.fillStyle = '#9a3412';
      ctx.beginPath();
      ctx.arc(20, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(20, 0, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    drawObjectLabel(ctx, x, y + 12, `${label} (${storeCount})`);
  }

  function drawFarmPlot(ctx, x, y, soilPct, grainCount, selected, label) {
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
      if (grainCount > 0) {
        ctx.fillStyle = '#eab308';
        for (let c = -10; c <= 10; c += 7) {
          ctx.fillRect(c, r - 3, 2, 4);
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

  function drawHeldTool(ctx, action, isWorking, timeMs) {
    if (!action || action === 'rest' || action === 'warm_up') return;
    const swing = isWorking ? Math.sin(timeMs / 150) * 0.45 : 0;
    ctx.save();
    ctx.translate(10, 2);
    ctx.rotate(swing);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = '#18130e';

    if (action === 'hunt') {
      ctx.strokeStyle = '#a16207';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(-2, 0, 8, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
    } else if (action === 'mine' || action === 'forage' || action === 'craft_known') {
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-1.5, -8, 3, 14);
      ctx.fillStyle = '#9ca3af';
      ctx.beginPath();
      ctx.roundRect(-5, -10, 10, 4, 1.5);
      ctx.fill();
      ctx.stroke();
    } else if (action === 'eat') {
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.arc(0, -1, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (action === 'experiment' || action === 'sharpen_tool') {
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(0, -2, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawRimWorldPawn(ctx, a, px, py, timeMs, isSelected) {
    const h = hashStr(String(a.id || a.name));
    const skin = SKIN_TONES[h % SKIN_TONES.length];
    const hairBase = a.age >= 55 ? '#d1d5db' : HAIR_COLORS[(h >> 3) % HAIR_COLORS.length];
    const tunic = ROLE_COLORS[a.role] || ROLE_COLORS.generalist;
    const isChild = (a.age ?? 20) < 13;
    const pawnScale = isChild ? 0.78 : 1.0;

    const dx = (a.campTargetX ?? a.campX ?? 50) - (a.campX ?? 50);
    const dy = (a.campTargetY ?? a.campY ?? 50) - (a.campY ?? 50);
    const isMoving = Math.hypot(dx, dy) > 0.6;
    const isSleeping = a.currentAction === 'rest';
    const bob = isMoving ? Math.abs(Math.sin(timeMs / 130 + h)) * 2.5 : 0;
    const lookX = isMoving ? Math.sign(dx) * 1.4 : 0;

    ctx.save();
    ctx.translate(px, py);

    if (isSelected) {
      const r = 19;
      ctx.strokeStyle = '#ffd56b';
      ctx.lineWidth = 2.2;
      const b = 6;
      ctx.beginPath();
      ctx.moveTo(-r, -r + b); ctx.lineTo(-r, -r); ctx.lineTo(-r + b, -r);
      ctx.moveTo(r - b, -r); ctx.lineTo(r, -r); ctx.lineTo(r, -r + b);
      ctx.moveTo(-r, r - b); ctx.lineTo(-r, r); ctx.lineTo(-r + b, r);
      ctx.moveTo(r - b, r); ctx.lineTo(r, r); ctx.lineTo(r, r - b);
      ctx.stroke();
    }

    if (a.actionTotalTicks > 0) {
      const doneRatio = Math.max(0, Math.min(1, 1 - (a.actionTicksRemaining / a.actionTotalTicks)));
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * doneRatio);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.beginPath();
    ctx.ellipse(0, 11 * pawnScale, 9.5 * pawnScale, 4.2 * pawnScale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(0, -bob);
    ctx.scale(pawnScale, pawnScale);

    ctx.fillStyle = a.isSick ? '#b91c1c' : tunic;
    ctx.strokeStyle = '#18130e';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-7.5, -1, 15, 13, [5, 5, 4, 4]);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(24, 19, 14, 0.35)';
    ctx.fillRect(-6.5, 6.5, 13, 2);

    drawHeldTool(ctx, a.currentAction, !isMoving, timeMs + h);

    ctx.fillStyle = skin;
    ctx.strokeStyle = '#18130e';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -6.5, 8.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = hairBase;
    ctx.beginPath();
    if (a.gender === 'female') {
      ctx.arc(0, -7.8, 8.5, Math.PI * 0.9, Math.PI * 2.1);
      ctx.lineTo(8.5, -1);
      ctx.quadraticCurveTo(6, -5, 4.5, -4);
      ctx.arc(0, -6.5, 8.2, -0.1, Math.PI + 0.1, true);
      ctx.lineTo(-8.5, -1);
    } else {
      ctx.arc(0, -8.2, 8.4, Math.PI * 0.95, Math.PI * 2.05);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (a.role === 'elder') {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-6.5, -10.5);
      ctx.lineTo(6.5, -10.5);
      ctx.stroke();
    }

    const blink = (Math.floor(timeMs / 250 + h) % 23) === 0;
    ctx.fillStyle = '#18130e';
    if (isSleeping || blink) {
      ctx.strokeStyle = '#18130e';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-4.2 + lookX, -6); ctx.lineTo(-1.5 + lookX, -6);
      ctx.moveTo(1.5 + lookX, -6); ctx.lineTo(4.2 + lookX, -6);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(-2.8 + lookX, -6, 1.25, 0, Math.PI * 2);
      ctx.arc(2.8 + lookX, -6, 1.25, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    const moodIcon =
      a.isSick ? '🤒' :
      (a.hunger ?? 0) >= 70 ? '🍖' :
      (a.warmth ?? 100) <= 30 ? '🥶' :
      ACTION_ICONS[a.currentAction] || '';
    if (moodIcon) {
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(moodIcon, 0, -21);
    }

    ctx.font = 'bold 10px sans-serif';
    const tw = ctx.measureText(a.name).width;
    ctx.fillStyle = isSelected ? 'rgba(200, 155, 60, 0.92)' : 'rgba(20, 15, 10, 0.78)';
    ctx.beginPath();
    ctx.roundRect(-tw / 2 - 5, 14, tw + 10, 14, 4);
    ctx.fill();
    ctx.fillStyle = isSelected ? '#18130e' : '#f3e7cf';
    ctx.textAlign = 'center';
    ctx.fillText(a.name, 0, 24);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  function renderWeatherParticles(ctx, W, H, season, weather, timeMs) {
    const isSnow = season === 'winter' || weather === 'blizzard';
    const isRain = weather === 'rain' || weather === 'storm';
    if (!isSnow && !isRain) return;
    ctx.save();
    const count = isSnow ? 42 : 55;
    for (let i = 0; i < count; i++) {
      const seed = (i * 7919) % 1000;
      const speed = isSnow ? 0.035 : 0.18;
      const x = ((seed * 1.3 + timeMs * (isSnow ? 0.015 : 0.04)) % (W + 20)) - 10;
      const y = ((seed * 0.9 + timeMs * speed) % (H + 20)) - 10;
      if (isSnow) {
        ctx.fillStyle = 'rgba(240, 248, 255, 0.65)';
        ctx.beginPath();
        ctx.arc(x, y, 1.8 + (i % 2), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(147, 197, 253, 0.45)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 3, y + 9);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function renderCampView(canvas, gameState, selectedAgentId, selectedObjectId, timeMs, camera) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    if (!gameState) return;

    const cam = camera || { zoom: 1, panX: 0, panY: 0 };
    const isEn = gameState.locale === 'en';
    const season = gameState.summary?.season || 'spring';
    const weather = gameState.summary?.weather || 'clear';
    const bgGround = season === 'winter' ? '#36414a' : season === 'autumn' ? '#403624' : '#2b4229';
    ctx.fillStyle = bgGround;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(W / 2 + cam.panX, H / 2 + cam.panY);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-W / 2, -H / 2);

    // Natural clearing ground grass & wildflowers
    for (let i = 0; i < 42; i++) {
      const gx = ((i * 173 + 41) % 94 + 3) * (W / 100);
      const gy = ((i * 257 + 19) % 92 + 4) * (H / 100);
      ctx.fillStyle = season === 'winter' ? 'rgba(255,255,255,0.08)' : 'rgba(20, 35, 18, 0.28)';
      ctx.beginPath();
      ctx.arc(gx, gy, 2 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }

    const b = gameState.biome || {};
    const stocks = b.stocks || {};
    const discIds = new Set((gameState.discoveries || []).map((d) => d.itemId));
    const hasFire = (b.activeFireTicks ?? 0) > 0;
    const fireDiscovered = hasFire || discIds.has('fire') || discIds.has('stone_hearth');
    const hasStoneHearth = discIds.has('stone_hearth');
    const shelters = Math.min(5, b.shelterCount ?? 0);
    const stones = Math.min(3, b.stoneBuildingCount ?? 0);
    const storeCount = (b.communalStoreSummary || []).reduce((s, it) => s + it.count, 0);
    const hasWorkshop = storeCount > 0 || b.hasKiln || (gameState.discoveries || []).length >= 3;
    const oreTotal = (stocks.copper_ore || 0) + (stocks.tin_ore || 0) + (stocks.iron_ore || 0);
    const hasMine = oreTotal > 0 || (stocks.coal || 0) > 0 || discIds.has('stone_pickaxe') || discIds.has('bronze_pickaxe') || discIds.has('iron_pickaxe');
    const hasFarm = (stocks.wild_grain || 0) > 0 || discIds.has('wooden_hoe') || discIds.has('flour') || discIds.has('stone_quern');

    const hitObjects = [];

    // Footpaths only appear to built structures
    if (fireDiscovered) {
      if (shelters > 0) drawDirtPath(ctx, W * 0.50, H * 0.48, W * 0.22, H * 0.25, 12);
      if (hasWorkshop) drawDirtPath(ctx, W * 0.50, H * 0.48, W * 0.42, H * 0.68, 11);
      if (hasMine) drawDirtPath(ctx, W * 0.50, H * 0.48, W * 0.80, H * 0.78, 10);
    }

    // Always present natural foraging nodes (clickable!)
    drawWildTree(ctx, W * 0.73, H * 0.17, season, 0.95, timeMs, 0.2);
    drawWildTree(ctx, W * 0.86, H * 0.16, season, 1.05, timeMs, 1.7);
    drawWildTree(ctx, W * 0.89, H * 0.30, season, 0.88, timeMs, 3.1);
    drawBerryBushes(ctx, W * 0.79, H * 0.27, season, stocks.berries || 0, stocks.herbs || 0, selectedObjectId === 'berry_bush');
    hitObjects.push({ id: 'berry_bush', x: 79, y: 27, r: 7 });

    drawWoodPile(ctx, W * 0.66, H * 0.32, stocks.stick || 0, stocks.wood || 0, selectedObjectId === 'wood_pile');
    hitObjects.push({ id: 'wood_pile', x: 66, y: 32, r: 7 });

    drawStoneOutcrop(ctx, W * 0.70, H * 0.76, stocks.sharp_stone || 0, stocks.flint || 0, stocks.clay || 0, selectedObjectId === 'stone_outcrop');
    hitObjects.push({ id: 'stone_outcrop', x: 70, y: 76, r: 7 });

    // Emergent Hearth (only once fire discovered or lit)
    if (fireDiscovered) {
      drawHearth(ctx, W * 0.50, H * 0.48, hasFire, hasStoneHearth, timeMs, hasFire ? (isEn ? '🔥 Hearth' : '🔥 Ognisko') : (isEn ? 'Ash Pit' : 'Palenisko'), selectedObjectId === 'hearth');
      hitObjects.push({ id: 'hearth', x: 50, y: 48, r: 7 });
    }

    // Emergent Shelters (0 at game start!)
    if (shelters > 0) {
      for (let i = 0; i < shelters; i++) {
        const sx = 14 + (i % 2) * 14;
        const sy = 19 + Math.floor(i / 2) * 12;
        drawHut(ctx, W * (sx / 100), H * (sy / 100), i < stones, selectedObjectId === 'shelters');
      }
      hitObjects.push({ id: 'shelters', x: 20, y: 22, r: 10 });
    }

    // Emergent Workshop & Communal Store
    if (hasWorkshop) {
      drawWorkshopBench(ctx, W * 0.40, H * 0.68, storeCount, Boolean(b.hasKiln), selectedObjectId === 'workshop', isEn ? '🔨 Workshop' : '🔨 Warsztat');
      hitObjects.push({ id: 'workshop', x: 40, y: 68, r: 8 });
    }

    // Emergent Ore Seam / Mine
    if (hasMine) {
      drawOreMine(ctx, W * 0.84, H * 0.76, oreTotal, stocks.coal || 0, selectedObjectId === 'mine', isEn ? '⛏ Ore' : '⛏ Złoża');
      hitObjects.push({ id: 'mine', x: 84, y: 76, r: 8 });
    }

    // Emergent Farm Plot
    if (hasFarm) {
      drawFarmPlot(ctx, W * 0.22, H * 0.68, b.soilHealth ?? 100, stocks.wild_grain || 0, selectedObjectId === 'farm', isEn ? '🌾 Soil' : '🌾 Pole');
      hitObjects.push({ id: 'farm', x: 22, y: 68, r: 8 });
    }

    // Emergent Livestock Pen
    if ((b.livestockCount ?? 0) > 0) {
      drawLivestockPen(ctx, W * 0.19, H * 0.47, b.livestockCount, timeMs, selectedObjectId === 'livestock', isEn ? '🐐 Herd' : '🐐 Stado');
      hitObjects.push({ id: 'livestock', x: 19, y: 47, r: 8 });
    }

    // Emergent Granary
    if ((b.granaryCount ?? 0) > 0) {
      drawGranary(ctx, W * 0.38, H * 0.20, b.granaryCount, b.storedFood ?? 0, selectedObjectId === 'granary', isEn ? '🏚 Granary' : '🏚 Spichlerz');
      hitObjects.push({ id: 'granary', x: 38, y: 20, r: 7 });
    }

    // Emergent Archive Shrine
    if (b.hasWrittenRecords || (b.archiveCount ?? 0) > 0) {
      drawArchiveShrine(ctx, W * 0.56, H * 0.22, b.archiveCount ?? 0, selectedObjectId === 'archive', isEn ? '📜 Archive' : '📜 Archiwum');
      hitObjects.push({ id: 'archive', x: 56, y: 22, r: 7 });
    }

    // Living RimWorld-style Pawns
    const pop = [...(gameState.alivePopulation || [])].sort((a, b) => (a.campY ?? 50) - (b.campY ?? 50));
    for (const a of pop) {
      drawRimWorldPawn(ctx, a, ((a.campX ?? 50) / 100) * W, ((a.campY ?? 50) / 100) * H, timeMs, a.id === selectedAgentId);
    }

    ctx.restore();

    // Soft drifting cloud shadow in daytime
    const overlay = getLightingOverlay(gameState.summary?.minuteOfDay);
    if (!overlay) {
      const cx = ((timeMs * 0.012) % (W + 200)) - 100;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.07)';
      ctx.beginPath();
      ctx.ellipse(cx, H * 0.32, 95, 42, 0.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = overlay;
      ctx.fillRect(0, 0, W, H);
    }

    renderWeatherParticles(ctx, W, H, season, weather, timeMs);
    lastHitObjects = hitObjects;
  }

  function getInteractiveObjects() {
    return lastHitObjects;
  }

  global.PrimordialCampRenderer = { renderCampView, getInteractiveObjects };
})(window);
