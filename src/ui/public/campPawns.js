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
  const TIER_METAL = ['#9ca3af', '#94a3b8', '#b45309', '#d97706', '#cbd5e1', '#e0f2fe'];

  const visualCoords = new Map();

  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function getSmoothCampCoords(agent) {
    const tx = agent.campX ?? 50;
    const ty = agent.campY ?? 50;
    const cur = visualCoords.get(agent.id);
    if (!cur || Math.hypot(tx - cur.x, ty - cur.y) > 25) {
      const next = { x: tx, y: ty };
      visualCoords.set(agent.id, next);
      return next;
    }
    cur.x += (tx - cur.x) * 0.14;
    cur.y += (ty - cur.y) * 0.14;
    return cur;
  }

  function drawHeldTool(ctx, action, isWorking, timeMs, bestToolTier, hasLighting, isNight) {
    if (hasLighting && isNight) {
      ctx.save();
      ctx.translate(10, 1);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-1.5, -9, 3, 13);
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(0, -10, 3.8 + Math.sin(timeMs / 110) * 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(0, -10, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    if (!action || action === 'rest' || action === 'warm_up') return;
    const swing = isWorking ? Math.sin(timeMs / 150) * 0.45 : 0;
    const bladeColor = TIER_METAL[Math.min(5, Math.max(0, bestToolTier || 0))];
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
      ctx.strokeStyle = '#e7d6b5';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-2, -8);
      ctx.lineTo(-2, 8);
      ctx.stroke();
    } else if (action === 'mine' || action === 'forage' || action === 'craft_known') {
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-1.5, -8, 3, 14);
      ctx.fillStyle = bladeColor;
      ctx.beginPath();
      ctx.roundRect(-5, -10, 10, 4.2, 1.5);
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

  function drawRimWorldPawn(ctx, a, px, py, W, H, timeMs, isSelected, isNight) {
    const h = hashStr(String(a.id || a.name));
    const skin = SKIN_TONES[h % SKIN_TONES.length];
    const hairBase = a.age >= 55 ? '#d1d5db' : HAIR_COLORS[(h >> 3) % HAIR_COLORS.length];
    const tunic = a.hasGarment ? '#6b4c35' : ROLE_COLORS[a.role] || ROLE_COLORS.generalist;
    const isChild = (a.age ?? 20) < 13;
    const pawnScale = isChild ? 0.78 : 1.0;

    const dx = (a.campTargetX ?? a.campX ?? 50) - (a.campX ?? 50);
    const dy = (a.campTargetY ?? a.campY ?? 50) - (a.campY ?? 50);
    const isMoving = Math.hypot(dx, dy) > 0.6;
    const isSleeping = a.currentAction === 'rest';
    const bob = isMoving ? Math.abs(Math.sin(timeMs / 130 + h)) * 2.5 : 0;
    const lookX = isMoving ? Math.sign(dx) * 1.4 : 0;

    // Target path line when selected
    if (isSelected && isMoving) {
      const tx = ((a.campTargetX ?? 50) / 100) * W;
      const ty = ((a.campTargetY ?? 50) / 100) * H;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 213, 107, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(px, py);

    // Night torch warm pool
    if (isNight && a.hasLighting) {
      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 38);
      grad.addColorStop(0, 'rgba(251, 191, 36, 0.42)');
      grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 38, 0, Math.PI * 2);
      ctx.fill();
    }

    // Red-gold RimWorld Draft ring when mobilized for combat
    if (a.drafted) {
      ctx.save();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 2]);
      ctx.beginPath();
      ctx.arc(0, 1, 17, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // RimWorld selection brackets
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
      const doneRatio = Math.max(0, Math.min(1, 1 - a.actionTicksRemaining / a.actionTotalTicks));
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

    // Body (capsule torso + optional fur cloak trim)
    ctx.fillStyle = a.isSick ? '#b91c1c' : tunic;
    ctx.strokeStyle = '#18130e';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-7.5, -1, 15, 13, [5, 5, 4, 4]);
    ctx.fill();
    ctx.stroke();

    if (a.hasGarment) {
      ctx.fillStyle = '#d6c7b2';
      ctx.fillRect(-7, -0.5, 14, 3);
    } else {
      ctx.fillStyle = 'rgba(24, 19, 14, 0.35)';
      ctx.fillRect(-6.5, 6.5, 13, 2);
    }

    drawHeldTool(ctx, a.currentAction, !isMoving, timeMs + h, a.bestToolTier, a.hasLighting, isNight);

    // Head
    ctx.fillStyle = skin;
    ctx.strokeStyle = '#18130e';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -6.5, 8.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Hair / Beard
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

    if (a.gender === 'male' && a.age >= 32) {
      ctx.fillStyle = hairBase;
      ctx.beginPath();
      ctx.arc(0, -3.5, 5.5, 0.15, Math.PI - 0.15);
      ctx.fill();
    }

    if (a.role === 'elder') {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-6.5, -10.5);
      ctx.lineTo(6.5, -10.5);
      ctx.stroke();
    }

    const blink = Math.floor(timeMs / 250 + h) % 23 === 0;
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

    // Carried hauling bundle when gathering/hunting/mining
    if (a.currentAction === 'forage' || a.currentAction === 'hunt' || a.currentAction === 'mine') {
      const bundleCol =
        a.currentAction === 'forage' ? '#92400e' :
        a.currentAction === 'hunt' ? '#b91c1c' :
        '#64748b';
      ctx.fillStyle = bundleCol;
      ctx.strokeStyle = '#18130e';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-12, 2, 6, 7, 2);
      ctx.fill();
      ctx.stroke();
    }

    // RimWorld Mood / Mental Break / Need Bubble
    const mood = a.mood ?? 62;
    const hasUntended = (a.injuries || []).some((i) => !i.tended);
    const moodIcon =
      a.mentalBreak && a.mentalBreak !== 'none' ? '🌀' :
      hasUntended ? '🩹' :
      a.isSick ? '🤒' :
      (a.hunger ?? 0) >= 70 ? '🍖' :
      (a.warmth ?? 100) <= 30 ? '🥶' :
      ACTION_ICONS[a.currentAction] || '';
    if (moodIcon) {
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(moodIcon, 0, -21);
    }

    // Mini mood bar under nameplate when selected or low mood
    if (isSelected || mood < 45) {
      const barCol = mood >= 65 ? '#4ade80' : mood >= 35 ? '#fbbf24' : '#ef4444';
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(-14, 29, 28, 3.5);
      ctx.fillStyle = barCol;
      ctx.fillRect(-14, 29, Math.round(28 * (mood / 100)), 3.5);
    }

    // Nameplate pill
    ctx.font = 'bold 10px sans-serif';
    const tw = ctx.measureText(a.name).width;
    ctx.fillStyle = isSelected ? 'rgba(200, 155, 60, 0.94)' : 'rgba(20, 15, 10, 0.78)';
    ctx.beginPath();
    ctx.roundRect(-tw / 2 - 5, 14, tw + 10, 14, 4);
    ctx.fill();
    ctx.fillStyle = isSelected ? '#18130e' : '#f3e7cf';
    ctx.textAlign = 'center';
    ctx.fillText(a.name, 0, 24);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  global.PrimordialCampPawns = {
    ACTION_ICONS,
    ROLE_COLORS,
    getSmoothCampCoords,
    drawRimWorldPawn,
  };
})(window);
