(function (global) {
  let lastHitObjects = [];
  let cachedTerrainKey = '';
  let terrainCanvas = null;

  const BIOME_GROUND = {
    forest: { spring: '#243c24', summer: '#264026', autumn: '#3b3320', winter: '#344149' },
    plains: { spring: '#314c2a', summer: '#39552c', autumn: '#4a3d24', winter: '#3b4852' },
    hills: { spring: '#3b422b', summer: '#42472d', autumn: '#4c3a25', winter: '#3e474f' },
    mountains: { spring: '#3c3d3f', summer: '#424346', autumn: '#46423d', winter: '#4a535c' },
    river: { spring: '#2a452d', summer: '#2c4a30', autumn: '#413a27', winter: '#364550' },
  };

  function getLightingOverlay(minuteOfDay) {
    const m = ((minuteOfDay ?? 720) % 1440 + 1440) % 1440;
    if (m >= 300 && m < 450) return { color: 'rgba(255, 185, 100, 0.14)', night: false };
    if (m >= 450 && m < 1080) return { color: null, night: false };
    if (m >= 1080 && m < 1230) return { color: 'rgba(217, 110, 20, 0.22)', night: false };
    return { color: 'rgba(10, 14, 36, 0.50)', night: true };
  }

  function getTerrainCanvas(W, H, biome, season) {
    const key = `${W}x${H}-${biome}-${season}`;
    if (terrainCanvas && cachedTerrainKey === key) return terrainCanvas;
    cachedTerrainKey = key;
    const off = document.createElement('canvas');
    off.width = W;
    off.height = H;
    const ctx = off.getContext('2d');
    const base = (BIOME_GROUND[biome] || BIOME_GROUND.plains)[season] || '#2b4229';
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, W, H);

    // Deterministic tactile RimWorld-style terrain patches
    for (let i = 0; i < 65; i++) {
      const px = ((i * 197 + 31) % 98 + 1) * (W / 100);
      const py = ((i * 283 + 17) % 96 + 2) * (H / 100);
      const rx = 14 + (i % 5) * 9;
      const ry = 8 + (i % 4) * 6;
      ctx.fillStyle =
        season === 'winter'
          ? i % 2 === 0 ? 'rgba(241, 245, 249, 0.08)' : 'rgba(15, 23, 42, 0.08)'
          : i % 2 === 0 ? 'rgba(255, 255, 200, 0.045)' : 'rgba(12, 24, 12, 0.09)';
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, (i % 7) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Small pebbles & grass tufts
    for (let i = 0; i < 54; i++) {
      const gx = ((i * 173 + 41) % 94 + 3) * (W / 100);
      const gy = ((i * 257 + 19) % 92 + 4) * (H / 100);
      if (season !== 'winter' && i % 5 === 0) {
        ctx.fillStyle = i % 10 === 0 ? 'rgba(253, 224, 71, 0.42)' : 'rgba(244, 114, 182, 0.35)';
        ctx.beginPath();
        ctx.arc(gx, gy, 1.8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = season === 'winter' ? 'rgba(255,255,255,0.12)' : 'rgba(16, 30, 14, 0.32)';
        ctx.beginPath();
        ctx.arc(gx, gy, 1.5 + (i % 3) * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    terrainCanvas = off;
    return off;
  }

  function renderAtmosphereParticles(ctx, W, H, season, weather, isNight, timeMs) {
    const isSnow = season === 'winter' || weather === 'blizzard';
    const isRain = weather === 'rain' || weather === 'storm';

    if (isSnow || isRain) {
      ctx.save();
      const count = isSnow ? 48 : 60;
      for (let i = 0; i < count; i++) {
        const seed = (i * 7919) % 1000;
        const speed = isSnow ? 0.036 : 0.2;
        const x = ((seed * 1.3 + timeMs * (isSnow ? 0.016 : 0.04)) % (W + 20)) - 10;
        const y = ((seed * 0.9 + timeMs * speed) % (H + 20)) - 10;
        if (isSnow) {
          ctx.fillStyle = 'rgba(240, 248, 255, 0.68)';
          ctx.beginPath();
          ctx.arc(x, y, 1.6 + (i % 2), 0, Math.PI * 2);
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
    } else if (season === 'autumn') {
      ctx.save();
      for (let i = 0; i < 14; i++) {
        const seed = (i * 3571) % 1000;
        const x = ((seed + timeMs * 0.02 + Math.sin(timeMs / 800 + i) * 18) % (W + 20)) - 10;
        const y = (seed * 0.7 + timeMs * 0.018) % (H + 20) - 10;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(217, 119, 6, 0.65)' : 'rgba(180, 83, 9, 0.55)';
        ctx.beginPath();
        ctx.ellipse(x, y, 3, 1.6, timeMs / 500 + i, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (isNight) {
      // Twinkling stars
      for (let i = 0; i < 20; i++) {
        const sx = ((i * 193 + 23) % 94 + 3) * (W / 100);
        const sy = ((i * 71 + 11) % 34 + 2) * (H / 100);
        const a = 0.25 + 0.35 * Math.abs(Math.sin(timeMs / 700 + i * 2.1));
        ctx.fillStyle = `rgba(255, 250, 220, ${a})`;
        ctx.beginPath();
        ctx.arc(sx, sy, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
      // Summer fireflies
      if (season === 'summer' && !isRain) {
        for (let i = 0; i < 12; i++) {
          const fx = ((i * 131 + 40) % 90 + 5) * (W / 100) + Math.sin(timeMs / 1100 + i) * 14;
          const fy = ((i * 211 + 30) % 85 + 8) * (H / 100) + Math.cos(timeMs / 950 + i * 2) * 10;
          const a = 0.3 + 0.6 * Math.abs(Math.sin(timeMs / 400 + i * 1.3));
          ctx.fillStyle = `rgba(254, 240, 138, ${a})`;
          ctx.beginPath();
          ctx.arc(fx, fy, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  function renderCampView(canvas, gameState, selectedAgentId, selectedObjectId, timeMs, camera) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    if (!gameState) return;

    const A = global.PrimordialCampAssets;
    const P = global.PrimordialCampPawns;
    if (!A || !P) return;

    const cam = camera || { zoom: 1, panX: 0, panY: 0 };
    const isEn = gameState.locale === 'en';
    const season = gameState.summary?.season || 'spring';
    const weather = gameState.summary?.weather || 'clear';
    const eco = gameState.mainCampEcology || { biome: 'plains', wildlifeDensity: 0.8, woodDensity: 0.8 };
    const lighting = getLightingOverlay(gameState.summary?.minuteOfDay);

    ctx.drawImage(getTerrainCanvas(W, H, eco.biome, season), 0, 0);

    ctx.save();
    ctx.translate(W / 2 + cam.panX, H / 2 + cam.panY);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-W / 2, -H / 2);

    // Biome riverbank (only if settlement sits on a river tile!)
    const hitObjects = [];
    if (eco.biome === 'river') {
      A.drawRiverBank(ctx, W, H, timeMs, season);
      hitObjects.push({ id: 'river', x: 50, y: 92, r: 10 });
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
    const hasWorkshop = storeCount > 0 || Boolean(b.hasKiln);
    const oreTotal = (stocks.copper_ore || 0) + (stocks.tin_ore || 0) + (stocks.iron_ore || 0);
    const hasMine = oreTotal > 0 || (stocks.coal || 0) > 0;
    const hasFarm = (b.plantedCrops ?? 0) > 0;

    // Footpaths only appear to built structures
    if (fireDiscovered) {
      if (shelters > 0) A.drawDirtPath(ctx, W * 0.50, H * 0.48, W * 0.22, H * 0.25, 12);
      if (hasWorkshop) A.drawDirtPath(ctx, W * 0.50, H * 0.48, W * 0.40, H * 0.68, 11);
      if (hasMine) A.drawDirtPath(ctx, W * 0.50, H * 0.48, W * 0.84, H * 0.76, 10);
      if (hasFarm) A.drawDirtPath(ctx, W * 0.50, H * 0.48, W * 0.22, H * 0.68, 10);
    }

    // Dynamic trees proportional to woodDensity
    const treeSlots = [
      [0.73, 0.17, 0.95], [0.86, 0.16, 1.05], [0.89, 0.30, 0.88],
      [0.09, 0.42, 0.85], [0.92, 0.52, 0.90],
    ];
    const treeCount = Math.max(1, Math.min(5, Math.round((eco.woodDensity ?? 0.8) * 4)));
    for (let i = 0; i < treeCount; i++) {
      const [tx, ty, ts] = treeSlots[i];
      A.drawWildTree(ctx, W * tx, H * ty, season, ts, timeMs, i * 1.4);
    }

    // Natural foraging nodes (clickable!)
    A.drawBerryBushes(ctx, W * 0.79, H * 0.27, season, stocks.berries || 0, stocks.herbs || 0, selectedObjectId === 'berry_bush');
    hitObjects.push({ id: 'berry_bush', x: 79, y: 27, r: 7 });

    A.drawWoodPile(ctx, W * 0.66, H * 0.32, stocks.stick || 0, stocks.wood || 0, selectedObjectId === 'wood_pile');
    hitObjects.push({ id: 'wood_pile', x: 66, y: 32, r: 7 });

    A.drawStoneOutcrop(ctx, W * 0.70, H * 0.76, stocks.sharp_stone || 0, stocks.flint || 0, stocks.clay || 0, selectedObjectId === 'stone_outcrop');
    hitObjects.push({ id: 'stone_outcrop', x: 70, y: 76, r: 7 });

    // Roaming wild animals proportional to wildlifeDensity
    const wildCount = Math.min(4, Math.floor((eco.wildlifeDensity ?? 0) * 3));
    for (let i = 0; i < wildCount; i++) {
      const wx = 82 + Math.sin(timeMs / 2900 + i * 2.1) * 7;
      const wy = 42 + i * 7 + Math.cos(timeMs / 3400 + i * 1.7) * 4;
      A.drawWildAnimal(ctx, W * (wx / 100), H * (wy / 100), i % 2 === 0 ? 'deer' : 'boar', timeMs, i, selectedObjectId === 'wildlife');
    }
    if (wildCount > 0) hitObjects.push({ id: 'wildlife', x: 84, y: 49, r: 10 });

    // Emergent Hearth
    if (fireDiscovered) {
      if (hasFire && selectedObjectId === 'hearth' && A.drawFireRadiusRing) {
        A.drawFireRadiusRing(ctx, W * 0.50, H * 0.48, b.campHeatLevel ?? 5);
      }
      A.drawHearth(ctx, W * 0.50, H * 0.48, hasFire, hasStoneHearth, timeMs, hasFire ? (isEn ? '🔥 Hearth' : '🔥 Ognisko') : (isEn ? 'Ash Pit' : 'Palenisko'), selectedObjectId === 'hearth');
      hitObjects.push({ id: 'hearth', x: 50, y: 48, r: 7 });
    }

    // Real graves/memorials (only drawn after burial_mound is discovered and built)
    const graves = (b.graves || []).filter((g) => g.buried !== false);
    for (const g of graves) {
      const gid = `grave:${g.agentId}`;
      A.drawGrave(ctx, W * (g.campX / 100), H * (g.campY / 100), season, selectedObjectId === gid);
      hitObjects.push({ id: gid, x: g.campX, y: g.campY, r: 5, grave: g });
    }

    // Emergent Shelters
    if (shelters > 0) {
      for (let i = 0; i < shelters; i++) {
        const sx = 14 + (i % 2) * 14;
        const sy = 19 + Math.floor(i / 2) * 12;
        A.drawHut(ctx, W * (sx / 100), H * (sy / 100), i < stones, selectedObjectId === 'shelters');
      }
      hitObjects.push({ id: 'shelters', x: 20, y: 22, r: 10 });
    }

    if (hasWorkshop) {
      A.drawWorkshopBench(ctx, W * 0.40, H * 0.68, storeCount, Boolean(b.hasKiln), timeMs, selectedObjectId === 'workshop', isEn ? '🔨 Workshop' : '🔨 Warsztat');
      hitObjects.push({ id: 'workshop', x: 40, y: 68, r: 8 });
    }
    if (hasMine) {
      const hasPickaxe =
        discIds.has('stone_pickaxe') ||
        discIds.has('bronze_pickaxe') ||
        discIds.has('iron_pickaxe') ||
        discIds.has('steel_pickaxe');
      const oreLabel = hasPickaxe
        ? (isEn ? '⛏ Mine' : '⛏ Kopalnia')
        : (isEn ? '🪨 Ore outcrop' : '🪨 Wychodnia rudy');
      A.drawOreMine(ctx, W * 0.84, H * 0.76, oreTotal, stocks.coal || 0, selectedObjectId === 'mine', oreLabel);
      hitObjects.push({ id: 'mine', x: 84, y: 76, r: 8 });
    }
    if (hasFarm) {
      A.drawFarmPlot(ctx, W * 0.22, H * 0.68, b.soilHealth ?? 100, b.plantedCrops ?? 0, selectedObjectId === 'farm', isEn ? '🌾 Soil' : '🌾 Pole');
      hitObjects.push({ id: 'farm', x: 22, y: 68, r: 8 });
    }
    if ((b.livestockCount ?? 0) > 0) {
      A.drawLivestockPen(ctx, W * 0.19, H * 0.47, b.livestockCount, timeMs, selectedObjectId === 'livestock', isEn ? '🐐 Herd' : '🐐 Stado');
      hitObjects.push({ id: 'livestock', x: 19, y: 47, r: 8 });
    }
    if ((b.granaryCount ?? 0) > 0) {
      A.drawGranary(ctx, W * 0.38, H * 0.20, b.granaryCount, b.storedFood ?? 0, selectedObjectId === 'granary', isEn ? '🏚 Granary' : '🏚 Spichlerz');
      hitObjects.push({ id: 'granary', x: 38, y: 20, r: 7 });
    }
    if (b.hasWrittenRecords || (b.archiveCount ?? 0) > 0) {
      A.drawArchiveShrine(ctx, W * 0.56, H * 0.22, b.archiveCount ?? 0, selectedObjectId === 'archive', isEn ? '📜 Archive' : '📜 Archiwum');
      hitObjects.push({ id: 'archive', x: 56, y: 22, r: 7 });
    }

    if (window.CampCombat) {
      window.CampCombat.drawStockpileZones(ctx, W, H, b.stockpileZones, isEn);
      window.CampCombat.drawBlueprints(ctx, W, H, b.blueprints, isEn, hitObjects);
    }

    // Living RimWorld-style Pawns with smooth 60 FPS lerp
    const pop = [...(gameState.alivePopulation || [])].sort((a, b) => (a.campY ?? 50) - (b.campY ?? 50));
    for (const a of pop) {
      const pos = P.getSmoothCampCoords(a);
      P.drawRimWorldPawn(ctx, a, (pos.x / 100) * W, (pos.y / 100) * H, W, H, timeMs, a.id === selectedAgentId, lighting.night);
    }

    if (window.CampCombat) {
      window.CampCombat.drawRaiders(ctx, W, H, b.raiders, timeMs, isEn, hitObjects);
      window.CampCombat.drawCampFires?.(ctx, W, H, b.campFires, timeMs, isEn, hitObjects);
    }

    ctx.restore();

    // Lighting / Cloud shadows / Stars / Fireflies / Weather
    if (!lighting.color) {
      const cx = ((timeMs * 0.012) % (W + 240)) - 120;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.065)';
      ctx.beginPath();
      ctx.ellipse(cx, H * 0.32, 100, 44, 0.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = lighting.color;
      ctx.fillRect(0, 0, W, H);
    }

    renderAtmosphereParticles(ctx, W, H, season, weather, lighting.night, timeMs);
    global.PrimordialColonyWork?.renderFloatingPopups(ctx, W, H, timeMs);
    lastHitObjects = hitObjects;
  }

  function getInteractiveObjects() {
    return lastHitObjects;
  }

  global.PrimordialCampRenderer = { renderCampView, getInteractiveObjects };
})(window);
