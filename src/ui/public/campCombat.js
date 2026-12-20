// 2D Canvas layers for RimWorld-style stockpile zones, blueprint drafting silhouettes, live raiders & wildfires.
(function () {
  function campProject(W, H) {
    const cw = Math.min(W, H * 1.48);
    const ch = Math.min(H, W * 0.82);
    const ox = (W - cw) / 2;
    const oy = (H - ch) / 2;
    return {
      cw, ch,
      px: (nx) => ox + (nx / 100) * cw,
      py: (ny) => oy + (ny / 100) * ch,
    };
  }

  function drawStockpileZones(ctx, W, H, zones, isEn) {
    if (!zones || zones.length === 0) return;
    const { cw, ch, px, py } = campProject(W, H);
    const colors = {
      food: 'rgba(134, 239, 172, 0.34)',
      fuel: 'rgba(251, 191, 36, 0.34)',
      materials: 'rgba(203, 213, 225, 0.30)',
      gear: 'rgba(147, 197, 253, 0.32)',
    };
    ctx.save();
    for (const z of zones) {
      if (!z.enabled) continue;
      const x = px(z.campX);
      const y = py(z.campY);
      const r = (z.radius / 100) * Math.min(cw, ch) * 1.1;
      ctx.strokeStyle = colors[z.category] || 'rgba(203, 213, 225, 0.3)';
      ctx.fillStyle = (colors[z.category] || 'rgba(203, 213, 225, 0.3)').replace(/0\.\d+\)$/, '0.07)');
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.roundRect(x - r, y - r * 0.68, r * 2, r * 1.36, 7);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '600 9.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(248, 240, 222, 0.72)';
      ctx.fillText(isEn ? z.labelEn : z.labelPl, x, y + r * 0.68 + 12);
    }
    ctx.restore();
  }

  function drawBlueprints(ctx, W, H, blueprints, isEn, hitObjects) {
    if (!blueprints || blueprints.length === 0) return;
    const { px, py } = campProject(W, H);
    const S = window.PrimordialSprites;
    const KIND_SPRITE = {
      shelter_structure: 'hut',
      stone_building: 'stone_house',
      granary_structure: 'granary',
      kiln_furnace: 'workshop',
      stone_hearth: 'hearth',
    };
    ctx.save();
    for (const bp of blueprints) {
      const x = px(bp.campX);
      const y = py(bp.campY);
      const pct = bp.workRequired > 0 ? Math.max(0, Math.min(1, bp.progress / bp.workRequired)) : 0;
      const spriteKey = KIND_SPRITE[bp.kind];
      const sprite = spriteKey && S ? S.getSprite(spriteKey) : null;

      // Stage 0: staked ground clearing & rope perimeter
      ctx.fillStyle = 'rgba(84, 62, 38, 0.34)';
      ctx.beginPath();
      ctx.ellipse(x, y + 18, 42, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = bp.status === 'building' ? 'rgba(56, 189, 248, 0.85)' : 'rgba(250, 204, 21, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.roundRect(x - 36, y - 24, 72, 48, 7);
      ctx.stroke();
      ctx.setLineDash([]);

      // Corner wooden stakes
      ctx.fillStyle = '#8b5e34';
      for (const [sx, sy] of [[-34, -22], [32, -22], [-34, 20], [32, 20]]) {
        ctx.fillRect(x + sx, y + sy, 4, 9);
      }

      if (bp.status === 'needs_materials') {
        // Show delivered material pile growing inside the blueprint!
        const deliveredTotal = Object.values(bp.deliveredMaterials || {}).reduce((s, v) => s + v, 0);
        if (deliveredTotal > 0) {
          ctx.fillStyle = '#a16207';
          for (let i = 0; i < Math.min(6, deliveredTotal); i++) {
            ctx.fillRect(x - 18 + (i % 3) * 12, y + 4 - Math.floor(i / 3) * 7, 10, 5);
          }
        }
      } else {
        // Stage 1 (0–35%): stone/timber foundation beams
        ctx.fillStyle = bp.kind === 'stone_building' ? '#78716c' : '#6f4e37';
        ctx.fillRect(x - 30, y + 10, 60, 10);

        // Stage 2–3 (15–99%): bottom-up progressive reveal of the actual painted structure!
        if (sprite && sprite.naturalWidth) {
          const drawW = bp.kind === 'stone_building' || bp.kind === 'granary_structure' ? 114 : 96;
          const drawH = drawW * (sprite.naturalHeight / sprite.naturalWidth);
          const revealH = Math.max(8, drawH * Math.min(1, pct));
          ctx.save();
          ctx.beginPath();
          ctx.rect(x - drawW / 2, y + 26 - revealH, drawW, revealH);
          ctx.clip();
          ctx.globalAlpha = 0.72 + pct * 0.28;
          ctx.drawImage(sprite, x - drawW / 2, y + 26 - drawH, drawW, drawH);
          ctx.restore();
        }

        // Timber scaffolding poles while under construction
        if (pct < 0.96) {
          ctx.strokeStyle = 'rgba(217, 169, 98, 0.85)';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(x - 30, y + 20); ctx.lineTo(x - 30, y - 22);
          ctx.moveTo(x + 30, y + 20); ctx.lineTo(x + 30, y - 22);
          ctx.moveTo(x - 32, y - 4); ctx.lineTo(x + 32, y - 4);
          if (pct > 0.4) {
            ctx.moveTo(x - 32, y - 16); ctx.lineTo(x + 32, y - 16);
          }
          ctx.stroke();
        }
      }

      // Crisp progress bar & stage label
      ctx.fillStyle = 'rgba(12, 10, 8, 0.84)';
      ctx.fillRect(x - 28, y + 30, 56, 5);
      ctx.fillStyle = bp.status === 'building' ? '#38bdf8' : '#facc15';
      ctx.fillRect(x - 28, y + 30, 56 * pct, 5);

      const stageTag =
        bp.status === 'needs_materials'
          ? (isEn ? 'Mats' : 'Mat.')
          : pct < 0.35 ? (isEn ? 'Foundation' : 'Fundament')
          : pct < 0.75 ? (isEn ? 'Framing' : 'Ściany')
          : (isEn ? 'Roofing' : 'Dach');
      ctx.font = '700 9.5px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fef9c3';
      ctx.fillText(`📐 ${isEn ? bp.labelEn : bp.labelPl} • ${stageTag} ${Math.round(pct * 100)}%`, x, y - 29);

      hitObjects?.push({ id: `blueprint:${bp.id}`, x: bp.campX, y: bp.campY, r: 8, blueprint: bp });
    }
    ctx.restore();
  }

  function drawRaiders(ctx, W, H, raiders, timeMs, isEn, hitObjects) {
    if (!raiders || raiders.length === 0) return;
    const { px, py } = campProject(W, H);
    ctx.save();
    for (const r of raiders) {
      const x = px(r.campX);
      const y = py(r.campY);
      const bob = Math.sin(timeMs / 150 + r.campX) * 1.8;

      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath();
      ctx.ellipse(x, y + 12, 10, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#991b1b';
      ctx.strokeStyle = '#fecaca';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(x - 7, y - 4 + bob, 14, 15, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#e2b89b';
      ctx.beginPath();
      ctx.arc(x, y - 9 + bob, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#450a0a';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      ctx.strokeStyle = '#fca5a5';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x + 7, y + 3 + bob);
      ctx.lineTo(x + 16, y - 10 + bob);
      ctx.stroke();

      const hpPct = r.maxHealth > 0 ? Math.max(0, Math.min(1, r.health / r.maxHealth)) : 0;
      ctx.fillStyle = 'rgba(0,0,0,0.78)';
      ctx.fillRect(x - 14, y - 22 + bob, 28, 4);
      ctx.fillStyle = hpPct > 0.4 ? '#ef4444' : '#f97316';
      ctx.fillRect(x - 14, y - 22 + bob, 28 * hpPct, 4);

      ctx.font = '700 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fecaca';
      const statusTag = r.state === 'fleeing' ? (isEn ? ' (flee)' : ' (ucieka)') : '';
      ctx.fillText(`⚔ ${r.name}${statusTag}`, x, y + 25);

      hitObjects?.push({ id: `raider:${r.id}`, x: r.campX, y: r.campY, r: 7, raider: r });
    }
    ctx.restore();
  }

  function drawCampFires(ctx, W, H, fires, timeMs, isEn, hitObjects) {
    if (!fires || fires.length === 0) return;
    const { px, py } = campProject(W, H);
    ctx.save();
    for (const f of fires) {
      const x = px(f.campX);
      const y = py(f.campY);
      const pulse = 0.85 + Math.sin(timeMs / 95 + f.campX) * 0.2;
      const r = (14 + (f.intensity / 100) * 18) * pulse;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const grad = ctx.createRadialGradient(x, y, 2, x, y, r * 2.2);
      grad.addColorStop(0, 'rgba(254, 240, 138, 0.92)');
      grad.addColorStop(0.45, 'rgba(249, 115, 22, 0.65)');
      grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r * 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.moveTo(x - r * 0.55, y + 6);
      ctx.quadraticCurveTo(x, y - r * 1.25, x + r * 0.55, y + 6);
      ctx.closePath();
      ctx.fill();

      ctx.font = '700 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fed7aa';
      ctx.fillText(`🔥 ${isEn ? 'Fire' : 'Pożar'} ${Math.round(f.intensity)}%`, x, y + 20);

      hitObjects?.push({ id: `fire:${f.id}`, x: f.campX, y: f.campY, r: 8, fire: f });
    }
    ctx.restore();
  }

  window.CampCombat = { drawStockpileZones, drawBlueprints, drawRaiders, drawCampFires };
})();
