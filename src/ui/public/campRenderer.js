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
    if (m >= 300 && m < 450) return 'rgba(255, 185, 100, 0.14)'; // Dawn
    if (m >= 450 && m < 1080) return null; // Day
    if (m >= 1080 && m < 1230) return 'rgba(217, 110, 20, 0.20)'; // Dusk
    return 'rgba(10, 14, 36, 0.50)'; // Night
  }

  function drawDirtPath(ctx, x1, y1, x2, y2, width) {
    ctx.save();
    ctx.strokeStyle = 'rgba(118, 92, 62, 0.38)';
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) / 2 + 10, (y1 + y2) / 2 - 8, x2, y2);
    ctx.stroke();
    ctx.restore();
  }

  function drawZoneBase(ctx, x, y, w, h, fill, label) {
    ctx.save();
    ctx.fillStyle = fill;
    ctx.strokeStyle = 'rgba(200, 155, 60, 0.32)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(243, 231, 207, 0.85)';
    ctx.font = 'bold 11px Georgia, serif';
    ctx.fillText(label, x + 10, y + 17);
    ctx.restore();
  }

  function drawHut(ctx, x, y, scale, isStone) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(3, 12, 18, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    if (isStone) {
      ctx.fillStyle = '#78716c';
      ctx.strokeStyle = '#292524';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-15, -8, 30, 20, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#a8a29e';
      ctx.beginPath();
      ctx.moveTo(-18, -8);
      ctx.lineTo(0, -21);
      ctx.lineTo(18, -8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Conical hide/thatch tent
      ctx.fillStyle = '#8b5e34';
      ctx.strokeStyle = '#2a1b0e';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-17, 10);
      ctx.quadraticCurveTo(0, -24, 17, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Ridge poles
      ctx.strokeStyle = '#4a3018';
      ctx.beginPath();
      ctx.moveTo(-3, -15);
      ctx.lineTo(4, -20);
      ctx.moveTo(3, -15);
      ctx.lineTo(-4, -20);
      ctx.stroke();
    }
    // Doorway
    ctx.fillStyle = '#1c120a';
    ctx.beginPath();
    ctx.arc(0, 10, 5, Math.PI, 0);
    ctx.fill();
    ctx.restore();
  }

  function drawTree(ctx, x, y, season, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(0,0,0,0.26)';
    ctx.beginPath();
    ctx.ellipse(3, 12, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Trunk
    ctx.fillStyle = '#5c3d24';
    ctx.fillRect(-3, 2, 6, 11);
    // Canopy
    const c1 = season === 'winter' ? '#365548' : season === 'autumn' ? '#9a5b1e' : '#1f5a32';
    const c2 = season === 'winter' ? '#cfd8dc' : season === 'autumn' ? '#c27a28' : '#2e7d45';
    ctx.fillStyle = c1;
    ctx.strokeStyle = '#122618';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, -5, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = c2;
    ctx.beginPath();
    ctx.arc(-3, -8, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawHearth(ctx, hx, hy, hasFire, timeMs, label) {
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

    // Ring of stones
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const sx = hx + Math.cos(ang) * 14;
      const sy = hy + Math.sin(ang) * 12;
      ctx.fillStyle = i % 2 === 0 ? '#78716c' : '#57534e';
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(sx, sy, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Logs & embers
    ctx.fillStyle = hasFire ? '#451a03' : '#292524';
    ctx.beginPath();
    ctx.arc(hx, hy, 10, 0, Math.PI * 2);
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
    }

    ctx.fillStyle = '#f3e7cf';
    ctx.font = 'bold 11px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, hx, hy + 26);
    ctx.textAlign = 'left';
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
      // Bow
      ctx.strokeStyle = '#a16207';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(-2, 0, 8, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
    } else if (action === 'mine' || action === 'forage' || action === 'craft_known') {
      // Haft + stone head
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

    // Selection brackets (RimWorld style)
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

    // Progress ring
    if (a.actionTotalTicks > 0) {
      const doneRatio = Math.max(0, Math.min(1, 1 - (a.actionTicksRemaining / a.actionTotalTicks)));
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * doneRatio);
      ctx.stroke();
    }

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.beginPath();
    ctx.ellipse(0, 11 * pawnScale, 9.5 * pawnScale, 4.2 * pawnScale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(0, -bob);
    ctx.scale(pawnScale, pawnScale);

    // RimWorld Pawn Body (rounded capsule torso)
    ctx.fillStyle = a.isSick ? '#b91c1c' : tunic;
    ctx.strokeStyle = '#18130e';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-7.5, -1, 15, 13, [5, 5, 4, 4]);
    ctx.fill();
    ctx.stroke();

    // Belt / tunic strap detail
    ctx.fillStyle = 'rgba(24, 19, 14, 0.35)';
    ctx.fillRect(-6.5, 6.5, 13, 2);

    // Held tool
    drawHeldTool(ctx, a.currentAction, !isMoving, timeMs + h);

    // RimWorld Pawn Head
    ctx.fillStyle = skin;
    ctx.strokeStyle = '#18130e';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -6.5, 8.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Hair / Hood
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

    // Role hat / circlet accent
    if (a.role === 'elder') {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-6.5, -10.5);
      ctx.lineTo(6.5, -10.5);
      ctx.stroke();
    }

    // Eyes (blinking / sleeping / alert)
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

    // Action icon / warning badge above head
    const icon = ACTION_ICONS[a.currentAction] || '';
    if (icon) {
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(icon, 0, -21);
    }
    if ((a.hunger ?? 0) >= 75 || (a.warmth ?? 100) <= 25) {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(11, -15, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Nameplate pill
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

  function renderCampView(canvas, gameState, selectedAgentId, timeMs) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    if (!gameState) return;

    const isEn = gameState.locale === 'en';
    const season = gameState.summary?.season || 'spring';
    const weather = gameState.summary?.weather || 'clear';
    const bgGround = season === 'winter' ? '#36414a' : season === 'autumn' ? '#403624' : '#2b4229';
    ctx.fillStyle = bgGround;
    ctx.fillRect(0, 0, W, H);

    // Subtle terrain tufts/pebbles
    for (let i = 0; i < 36; i++) {
      const gx = ((i * 173 + 41) % 94 + 3) * (W / 100);
      const gy = ((i * 257 + 19) % 92 + 4) * (H / 100);
      ctx.fillStyle = season === 'winter' ? 'rgba(255,255,255,0.08)' : 'rgba(20, 35, 18, 0.28)';
      ctx.beginPath();
      ctx.arc(gx, gy, 2 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }

    // Footpaths radiating from central hearth
    const hx = W * 0.50;
    const hy = H * 0.48;
    drawDirtPath(ctx, hx, hy, W * 0.22, H * 0.25, 14);
    drawDirtPath(ctx, hx, hy, W * 0.44, H * 0.66, 12);
    drawDirtPath(ctx, hx, hy, W * 0.80, H * 0.26, 11);
    drawDirtPath(ctx, hx, hy, W * 0.80, H * 0.76, 10);

    // Zones
    drawZoneBase(ctx, W * 0.06, H * 0.09, W * 0.29, H * 0.29, 'rgba(92, 68, 44, 0.55)', isEn ? '⛺ Shelters' : '⛺ Schronienia');
    drawZoneBase(ctx, W * 0.32, H * 0.56, W * 0.29, H * 0.28, 'rgba(78, 66, 54, 0.58)', isEn ? '🔨 Workshop' : '🔨 Warsztat');
    drawZoneBase(ctx, W * 0.67, H * 0.08, W * 0.28, H * 0.36, 'rgba(22, 62, 39, 0.64)', isEn ? '🌲 Forest & Wilds' : '🌲 Las i Łowisko');
    drawZoneBase(ctx, W * 0.67, H * 0.62, W * 0.28, H * 0.30, 'rgba(74, 70, 66, 0.68)', isEn ? '⛏ Quarry & Hills' : '⛏ Kopalnia');

    // Huts & Stone Buildings
    const shelters = Math.min(4, Math.max(1, gameState.biome?.shelterCount ?? 1));
    const stones = Math.min(2, gameState.biome?.stoneBuildingCount ?? 0);
    for (let i = 0; i < shelters; i++) {
      drawHut(ctx, W * (0.12 + (i % 2) * 0.12), H * (0.21 + Math.floor(i / 2) * 0.11), 0.9, i < stones);
    }

    // Workshop props (bench + kiln)
    ctx.fillStyle = '#78512d';
    ctx.strokeStyle = '#1f140a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(W * 0.37, H * 0.67, 26, 12, 3);
    ctx.fill();
    ctx.stroke();
    if (gameState.biome?.hasKiln) {
      ctx.fillStyle = '#9a3412';
      ctx.beginPath();
      ctx.arc(W * 0.54, H * 0.71, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(W * 0.54, H * 0.71, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Trees in Forest zone
    drawTree(ctx, W * 0.74, H * 0.21, season, 0.95);
    drawTree(ctx, W * 0.85, H * 0.19, season, 1.05);
    drawTree(ctx, W * 0.79, H * 0.32, season, 0.88);
    drawTree(ctx, W * 0.89, H * 0.35, season, 0.92);

    // Quarry rocks
    ctx.fillStyle = '#78716c';
    ctx.strokeStyle = '#292524';
    ctx.lineWidth = 1.5;
    for (const [rx, ry, rr] of [[0.75, 0.75, 11], [0.84, 0.73, 14], [0.80, 0.84, 10]]) {
      ctx.beginPath();
      ctx.arc(W * rx, H * ry, rr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Central Hearth
    const hasFire = (gameState.biome?.activeFireTicks ?? 0) > 0;
    drawHearth(ctx, hx, hy, hasFire, timeMs, hasFire ? (isEn ? '🔥 Hearth' : '🔥 Ognisko') : (isEn ? 'Ash Pit' : 'Palenisko'));

    // Day/Night overlay
    const overlay = getLightingOverlay(gameState.summary?.minuteOfDay);
    if (overlay) {
      ctx.fillStyle = overlay;
      ctx.fillRect(0, 0, W, H);
    }

    // Living RimWorld-style Pawns (sorted by Y for proper overlap)
    const pop = [...(gameState.alivePopulation || [])].sort((a, b) => (a.campY ?? 50) - (b.campY ?? 50));
    for (const a of pop) {
      const px = ((a.campX ?? 50) / 100) * W;
      const py = ((a.campY ?? 50) / 100) * H;
      drawRimWorldPawn(ctx, a, px, py, timeMs, a.id === selectedAgentId);
    }

    // Weather particles
    renderWeatherParticles(ctx, W, H, season, weather, timeMs);
  }

  global.PrimordialCampRenderer = { renderCampView };
})(window);
