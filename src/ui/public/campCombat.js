// 2D Canvas layers for RimWorld-style stockpile zones, blueprint drafting silhouettes, and live hostile raiders.
(function () {
  function drawStockpileZones(ctx, W, H, zones, isEn) {
    if (!zones || zones.length === 0) return;
    const colors = {
      food: 'rgba(134, 239, 172, 0.45)',
      fuel: 'rgba(251, 191, 36, 0.45)',
      materials: 'rgba(148, 163, 184, 0.45)',
      gear: 'rgba(147, 197, 253, 0.45)',
    };
    ctx.save();
    for (const z of zones) {
      if (!z.enabled) continue;
      const x = (z.campX / 100) * W;
      const y = (z.campY / 100) * H;
      const r = (z.radius / 100) * Math.min(W, H) * 1.15;
      ctx.strokeStyle = colors[z.category] || 'rgba(203, 213, 225, 0.4)';
      ctx.fillStyle = (colors[z.category] || 'rgba(203, 213, 225, 0.4)').replace('0.45', '0.07');
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.roundRect(x - r, y - r * 0.72, r * 2, r * 1.44, 5);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '600 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(241, 245, 249, 0.65)';
      ctx.fillText(isEn ? z.labelEn : z.labelPl, x, y + r * 0.72 + 9);
    }
    ctx.restore();
  }

  function drawBlueprints(ctx, W, H, blueprints, isEn, hitObjects) {
    if (!blueprints || blueprints.length === 0) return;
    ctx.save();
    for (const bp of blueprints) {
      const x = (bp.campX / 100) * W;
      const y = (bp.campY / 100) * H;
      const pct = bp.workRequired > 0 ? Math.min(1, bp.progress / bp.workRequired) : 0;

      ctx.strokeStyle = bp.status === 'building' ? '#38bdf8' : '#facc15';
      ctx.fillStyle = bp.status === 'building' ? 'rgba(56, 189, 248, 0.14)' : 'rgba(250, 204, 21, 0.10)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.roundRect(x - 20, y - 15, 40, 30, 5);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      // Progress bar
      ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
      ctx.fillRect(x - 16, y + 17, 32, 4);
      ctx.fillStyle = bp.status === 'building' ? '#38bdf8' : '#facc15';
      ctx.fillRect(x - 16, y + 17, 32 * pct, 4);

      ctx.font = '600 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fef9c3';
      ctx.fillText(`📐 ${isEn ? bp.labelEn : bp.labelPl}`, x, y - 18);

      hitObjects?.push({ id: `blueprint:${bp.id}`, x: bp.campX, y: bp.campY, r: 7, blueprint: bp });
    }
    ctx.restore();
  }

  function drawRaiders(ctx, W, H, raiders, timeMs, isEn, hitObjects) {
    if (!raiders || raiders.length === 0) return;
    ctx.save();
    for (const r of raiders) {
      const x = (r.campX / 100) * W;
      const y = (r.campY / 100) * H;
      const bob = Math.sin(timeMs / 150 + r.campX) * 1.6;

      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(x, y + 10, 8, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Hostile pawn torso (dark crimson cloak)
      ctx.fillStyle = '#991b1b';
      ctx.strokeStyle = '#fecaca';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(x - 6, y - 4 + bob, 12, 13, 4);
      ctx.fill();
      ctx.stroke();

      // Head
      ctx.fillStyle = '#e2b89b';
      ctx.beginPath();
      ctx.arc(x, y - 8 + bob, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#450a0a';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Weapon slash indicator
      ctx.strokeStyle = '#f87171';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 6, y + 2 + bob);
      ctx.lineTo(x + 13, y - 8 + bob);
      ctx.stroke();

      // HP bar
      const hpPct = r.maxHealth > 0 ? Math.max(0, Math.min(1, r.health / r.maxHealth)) : 0;
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillRect(x - 11, y - 19 + bob, 22, 3.5);
      ctx.fillStyle = hpPct > 0.4 ? '#ef4444' : '#f97316';
      ctx.fillRect(x - 11, y - 19 + bob, 22 * hpPct, 3.5);

      // Label
      ctx.font = '700 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fecaca';
      const statusTag = r.state === 'fleeing' ? (isEn ? ' (flee)' : ' (ucieka)') : '';
      ctx.fillText(`⚔ ${r.name}${statusTag}`, x, y + 21);

      hitObjects?.push({ id: `raider:${r.id}`, x: r.campX, y: r.campY, r: 6, raider: r });
    }
    ctx.restore();
  }

  function drawCampFires(ctx, W, H, fires, timeMs, isEn, hitObjects) {
    if (!fires || fires.length === 0) return;
    ctx.save();
    for (const f of fires) {
      const x = (f.campX / 100) * W;
      const y = (f.campY / 100) * H;
      const pulse = 0.85 + Math.sin(timeMs / 95 + f.campX) * 0.2;
      const r = (9 + (f.intensity / 100) * 14) * pulse;

      const grad = ctx.createRadialGradient(x, y, 2, x, y, r * 1.9);
      grad.addColorStop(0, 'rgba(254, 240, 138, 0.9)');
      grad.addColorStop(0.45, 'rgba(249, 115, 22, 0.6)');
      grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r * 1.9, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.moveTo(x - r * 0.5, y + 4);
      ctx.quadraticCurveTo(x, y - r * 1.15, x + r * 0.5, y + 4);
      ctx.closePath();
      ctx.fill();

      ctx.font = '700 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fed7aa';
      ctx.fillText(`🔥 ${isEn ? 'Fire' : 'Pożar'} ${Math.round(f.intensity)}%`, x, y + 16);

      hitObjects?.push({ id: `fire:${f.id}`, x: f.campX, y: f.campY, r: 7, fire: f });
    }
    ctx.restore();
  }

  window.CampCombat = { drawStockpileZones, drawBlueprints, drawRaiders, drawCampFires };
})();
