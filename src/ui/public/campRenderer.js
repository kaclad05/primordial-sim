(function (global) {
  let lastHitObjects = [];
  let cachedTerrainKey = '';
  let terrainCanvas = null;

  const BIOME_GROUND = {
    forest: { spring: '#2d4726', summer: '#2e4a24', autumn: '#4c3b20', winter: '#c7d6e2' },
    plains: { spring: '#3b572b', summer: '#42602c', autumn: '#5a4927', winter: '#d0dee8' },
    hills: { spring: '#434d30', summer: '#495232', autumn: '#5c4627', winter: '#c8d5de' },
    mountains: { spring: '#4c504f', summer: '#525654', autumn: '#564d42', winter: '#c5d0d9' },
    river: { spring: '#314f2d', summer: '#35542f', autumn: '#4f4228', winter: '#cad9e4' },
  };

  function getLightingState(minuteOfDay) {
    const m = ((minuteOfDay ?? 720) % 1440 + 1440) % 1440;
    // Dynamic sun angle for grounded directional shadows
    const sunProg = Math.max(0, Math.min(1, (m - 360) / 840));
    const sunX = (sunProg - 0.5) * -28;
    const sunY = 4 + Math.abs(sunProg - 0.5) * 14;
    if (m >= 300 && m < 450) {
      return { color: 'rgba(255, 165, 92, 0.16)', mode: 'source-over', night: false, sunX, sunY };
    }
    if (m >= 450 && m < 1050) {
      return { color: null, mode: 'source-over', night: false, sunX, sunY };
    }
    if (m >= 1050 && m < 1210) {
      return { color: 'rgba(205, 88, 22, 0.24)', mode: 'source-over', night: false, sunX, sunY };
    }
    return { color: 'rgba(8, 14, 34, 0.52)', mode: 'source-over', night: true, sunX: 4, sunY: 6 };
  }

  function getFallbackTerrain(W, H, biome, season) {
    const key = `${W}x${H}-${biome}-${season}`;
    if (terrainCanvas && cachedTerrainKey === key) return terrainCanvas;
    cachedTerrainKey = key;
    const off = document.createElement('canvas');
    off.width = Math.max(1, W);
    off.height = Math.max(1, H);
    const ctx = off.getContext('2d');
    const base = (BIOME_GROUND[biome] || BIOME_GROUND.plains)[season] || '#3b572b';
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, off.width, off.height);
    terrainCanvas = off;
    return off;
  }

  function drawTerrain(ctx, W, H, cam, biome, season) {
    const S = global.PrimordialSprites;
    const pat = S && S.getTerrainPattern(ctx, season, biome);
    if (pat) {
      ctx.save();
      ctx.translate(W / 2 + cam.panX, H / 2 + cam.panY);
      ctx.scale(cam.zoom * 0.55, cam.zoom * 0.55);
      const ext = Math.max(W, H) * 4;
      ctx.fillStyle = pat;
      ctx.fillRect(-ext, -ext, ext * 2, ext * 2);
      ctx.restore();
      return;
    }
    ctx.drawImage(getFallbackTerrain(W, H, biome, season), 0, 0);
  }

  function renderAtmosphereParticles(ctx, W, H, season, weather, isNight, timeMs) {
    const isSnow = season === 'winter' || weather === 'blizzard';
    const isRain = weather === 'rain' || weather === 'storm';

    if (isSnow || isRain) {
      ctx.save();
      const count = isSnow ? 78 : 96;
      for (let i = 0; i < count; i++) {
        const seed = (i * 7919) % 1000;
        const speed = isSnow ? 0.042 : 0.28;
        const x = ((seed * 2.1 + timeMs * (isSnow ? 0.02 : 0.06)) % (W + 40)) - 20;
        const y = ((seed * 1.4 + timeMs * speed) % (H + 40)) - 20;
        if (isSnow) {
          ctx.fillStyle = 'rgba(244, 248, 255, 0.72)';
          ctx.beginPath();
          ctx.arc(x, y, 1.5 + (i % 3) * 0.65, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = 'rgba(186, 220, 255, 0.42)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - 4, y + 13);
          ctx.stroke();
        }
      }
      ctx.restore();
    } else if (season === 'autumn') {
      ctx.save();
      for (let i = 0; i < 20; i++) {
        const seed = (i * 3571) % 1000;
        const x = ((seed * 1.7 + timeMs * 0.022 + Math.sin(timeMs / 820 + i) * 26) % (W + 40)) - 20;
        const y = ((seed * 1.1 + timeMs * 0.02) % (H + 40)) - 20;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(217, 119, 6, 0.68)' : 'rgba(180, 72, 12, 0.58)';
        ctx.beginPath();
        ctx.ellipse(x, y, 4.2, 2.2, timeMs / 460 + i, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (!isNight) {
      // Soft floating spring/summer pollen motes
      ctx.save();
      for (let i = 0; i < 22; i++) {
        const fx = ((i * 233 + timeMs * 0.008) % (W + 30)) - 15;
        const fy = ((i * 157 + Math.sin(timeMs / 1600 + i) * 28) % (H + 30)) - 15;
        const a = 0.16 + 0.18 * Math.sin(timeMs / 900 + i * 1.7);
        ctx.fillStyle = `rgba(255, 250, 210, ${a})`;
        ctx.beginPath();
        ctx.arc(fx, fy, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (isNight && season === 'summer' && !isRain) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 20; i++) {
        const fx = ((i * 193 + 40) % 92 + 4) * (W / 100) + Math.sin(timeMs / 1100 + i) * 22;
        const fy = ((i * 257 + 30) % 86 + 7) * (H / 100) + Math.cos(timeMs / 950 + i * 2) * 16;
        const a = 0.25 + 0.55 * Math.abs(Math.sin(timeMs / 420 + i * 1.3));
        ctx.fillStyle = `rgba(254, 240, 138, ${a})`;
        ctx.beginPath();
        ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawVignette(ctx, W, H, isNight) {
    const grad = ctx.createRadialGradient(
      W / 2, H / 2, Math.min(W, H) * 0.36,
      W / 2, H / 2, Math.max(W, H) * 0.72,
    );
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, isNight ? 'rgba(4, 8, 22, 0.58)' : 'rgba(14, 12, 8, 0.38)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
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
    const lighting = getLightingState(gameState.summary?.minuteOfDay);

    // Seamless infinite painted terrain filling the entire viewport
    drawTerrain(ctx, W, H, cam, eco.biome, season);

    // Camp coordinate space: centered cleanly inside viewport with generous room to breathe
    const cw = Math.min(W, H * 1.48);
    const ch = Math.min(H, W * 0.82);
    const ox = (W - cw) / 2;
    const oy = (H - ch) / 2;
    const px = (nx) => ox + (nx / 100) * cw;
    const py = (ny) => oy + (ny / 100) * ch;

    ctx.save();
    ctx.translate(W / 2 + cam.panX, H / 2 + cam.panY);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-W / 2, -H / 2);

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

    // Subtle worn clearing earth ring in camp center
    ctx.save();
    const clearGrad = ctx.createRadialGradient(px(50), py(49), 18, px(50), py(49), Math.min(cw, ch) * 0.34);
    clearGrad.addColorStop(0, season === 'winter' ? 'rgba(130, 118, 98, 0.22)' : 'rgba(128, 98, 62, 0.32)');
    clearGrad.addColorStop(0.65, season === 'winter' ? 'rgba(120, 112, 98, 0.08)' : 'rgba(110, 86, 54, 0.14)');
    clearGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = clearGrad;
    ctx.beginPath();
    ctx.arc(px(50), py(49), Math.min(cw, ch) * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Footpaths only appear to built structures
    if (fireDiscovered) {
      if (shelters > 0) A.drawDirtPath(ctx, px(50), py(48), px(22), py(25), 18);
      if (hasWorkshop) A.drawDirtPath(ctx, px(50), py(48), px(40), py(68), 16);
      if (hasMine) A.drawDirtPath(ctx, px(50), py(48), px(84), py(76), 14);
      if (hasFarm) A.drawDirtPath(ctx, px(50), py(48), px(22), py(68), 14);
    }

    // Stockpile zones drawn neatly under props & pawns
    if (global.CampCombat) {
      global.CampCombat.drawStockpileZones(ctx, W, H, b.stockpileZones, isEn);
    }

    // Collect drawable entities for crisp painter's-algorithm Y depth sorting!
    const drawList = [];

    // Lush framing forest around camp clearing perimeter
    const treeSlots = [
      [5, 16, 1.15], [14, 7, 1.05], [27, 4, 1.10], [72, 6, 1.08], [86, 10, 1.22], [95, 22, 1.06],
      [94, 42, 1.12], [92, 64, 1.05], [89, 86, 1.16], [4, 44, 1.08], [6, 68, 1.14], [10, 89, 1.02],
      [75, 17, 0.96], [86, 28, 0.94], [62, 7, 0.90], [38, 4, 0.88],
    ];
    const densityBoost = Math.max(0.55, Math.min(1, eco.woodDensity ?? 0.8));
    const treeCount = Math.round(treeSlots.length * densityBoost);
    for (let i = 0; i < treeCount; i++) {
      const [tx, ty, ts] = treeSlots[i];
      drawList.push({
        y: py(ty) + 22 * ts,
        fn: () => A.drawWildTree(ctx, px(tx), py(ty), season, ts, timeMs, i * 1.4, lighting.sunX, lighting.sunY),
      });
    }

    // Natural foraging nodes (painted sprites!)
    drawList.push({
      y: py(27) + 20,
      fn: () => A.drawBerryBushes(ctx, px(79), py(27), season, stocks.berries || 0, stocks.herbs || 0, selectedObjectId === 'berry_bush'),
    });
    hitObjects.push({ id: 'berry_bush', x: 79, y: 27, r: 8 });

    drawList.push({
      y: py(33) + 18,
      fn: () => A.drawWoodPile(ctx, px(66), py(33), stocks.stick || 0, stocks.wood || 0, selectedObjectId === 'wood_pile'),
    });
    hitObjects.push({ id: 'wood_pile', x: 66, y: 33, r: 8 });

    drawList.push({
      y: py(76) + 22,
      fn: () => A.drawStoneOutcrop(ctx, px(70), py(76), stocks.sharp_stone || 0, stocks.flint || 0, stocks.clay || 0, selectedObjectId === 'stone_outcrop'),
    });
    hitObjects.push({ id: 'stone_outcrop', x: 70, y: 76, r: 8 });

    // Roaming wildlife
    const wildCount = Math.min(4, Math.floor((eco.wildlifeDensity ?? 0) * 3));
    for (let i = 0; i < wildCount; i++) {
      const wx = 82 + Math.sin(timeMs / 2900 + i * 2.1) * 7;
      const wy = 42 + i * 7 + Math.cos(timeMs / 3400 + i * 1.7) * 4;
      drawList.push({
        y: py(wy),
        fn: () => A.drawWildAnimal(ctx, px(wx), py(wy), i % 2 === 0 ? 'deer' : 'boar', timeMs, i, selectedObjectId === 'wildlife'),
      });
    }
    if (wildCount > 0) hitObjects.push({ id: 'wildlife', x: 84, y: 49, r: 10 });

    // Emergent Hearth
    if (fireDiscovered) {
      drawList.push({
        y: py(48) + 12,
        fn: () => {
          if (hasFire && selectedObjectId === 'hearth' && A.drawFireRadiusRing) {
            A.drawFireRadiusRing(ctx, px(50), py(48), b.campHeatLevel ?? 5);
          }
          A.drawHearth(ctx, px(50), py(48), hasFire, hasStoneHearth, timeMs, hasFire ? (isEn ? '🔥 Hearth' : '🔥 Ognisko') : (isEn ? 'Ash Pit' : 'Palenisko'), selectedObjectId === 'hearth');
        },
      });
      hitObjects.push({ id: 'hearth', x: 50, y: 48, r: 8 });
    }

    // Real buried graves (only drawn after burial_mound is discovered)
    for (const g of (b.graves || []).filter((gr) => gr.buried !== false)) {
      const gid = `grave:${g.agentId}`;
      drawList.push({
        y: py(g.campY),
        fn: () => A.drawGrave(ctx, px(g.campX), py(g.campY), season, selectedObjectId === gid),
      });
      hitObjects.push({ id: gid, x: g.campX, y: g.campY, r: 5, grave: g });
    }

    // Emergent Shelters (painted huts & Neolithic stone cottages)
    if (shelters > 0) {
      for (let i = 0; i < shelters; i++) {
        const sx = 16 + (i % 2) * 14;
        const sy = 20 + Math.floor(i / 2) * 15;
        drawList.push({
          y: py(sy) + 32,
          fn: () => A.drawHut(ctx, px(sx), py(sy), i < stones, selectedObjectId === 'shelters', lighting.sunX, lighting.sunY, b.shelterIntegrity ?? 100, season),
        });
      }
      hitObjects.push({ id: 'shelters', x: 22, y: 24, r: 10 });
    }

    if (hasWorkshop) {
      drawList.push({
        y: py(68) + 26,
        fn: () => A.drawWorkshopBench(ctx, px(40), py(68), storeCount, Boolean(b.hasKiln), timeMs, selectedObjectId === 'workshop', isEn ? 'Workshop' : 'Warsztat'),
      });
      hitObjects.push({ id: 'workshop', x: 40, y: 68, r: 9 });
    }
    if (hasMine) {
      const hasPickaxe = discIds.has('stone_pickaxe') || discIds.has('bronze_pickaxe') || discIds.has('iron_pickaxe') || discIds.has('steel_pickaxe');
      const oreLabel = hasPickaxe ? (isEn ? 'Mine' : 'Kopalnia') : (isEn ? 'Ore outcrop' : 'Wychodnia rudy');
      drawList.push({
        y: py(76) + 24,
        fn: () => A.drawOreMine(ctx, px(84), py(76), oreTotal, stocks.coal || 0, selectedObjectId === 'mine', oreLabel),
      });
      hitObjects.push({ id: 'mine', x: 84, y: 76, r: 9 });
    }
    if (hasFarm) {
      drawList.push({
        y: py(68) + 18,
        fn: () => A.drawFarmPlot(ctx, px(22), py(68), b.soilHealth ?? 100, b.plantedCrops ?? 0, selectedObjectId === 'farm', isEn ? 'Field' : 'Pole', season, weather, gameState.summary?.dayInSeason ?? 1, timeMs),
      });
      hitObjects.push({ id: 'farm', x: 22, y: 68, r: 9 });
    }
    if ((b.livestockCount ?? 0) > 0) {
      drawList.push({
        y: py(47) + 18,
        fn: () => A.drawLivestockPen(ctx, px(19), py(47), b.livestockCount, timeMs, selectedObjectId === 'livestock', isEn ? 'Herd' : 'Stado'),
      });
      hitObjects.push({ id: 'livestock', x: 19, y: 47, r: 9 });
    }
    if ((b.granaryCount ?? 0) > 0) {
      drawList.push({
        y: py(20) + 32,
        fn: () => A.drawGranary(ctx, px(38), py(20), b.granaryCount, b.storedFood ?? 0, selectedObjectId === 'granary', isEn ? 'Granary' : 'Spichlerz', lighting.sunX, lighting.sunY, season, b.shelterIntegrity ?? 100),
      });
      hitObjects.push({ id: 'granary', x: 38, y: 20, r: 9 });
    }
    if (b.hasWrittenRecords || (b.archiveCount ?? 0) > 0) {
      drawList.push({
        y: py(22) + 18,
        fn: () => A.drawArchiveShrine(ctx, px(56), py(22), b.archiveCount ?? 0, selectedObjectId === 'archive', isEn ? 'Archive' : 'Archiwum'),
      });
      hitObjects.push({ id: 'archive', x: 56, y: 22, r: 8 });
    }

    // Living RimWorld-style Pawns depth-sorted with trees & huts
    for (const a of (gameState.alivePopulation || [])) {
      const pos = P.getSmoothCampCoords(a);
      drawList.push({
        y: py(pos.y) + 12,
        fn: () => P.drawRimWorldPawn(ctx, a, px(pos.x), py(pos.y), cw, ch, timeMs, a.id === selectedAgentId, lighting.night),
      });
    }

    drawList.sort((itemA, itemB) => itemA.y - itemB.y);
    for (const item of drawList) item.fn();

    // Blueprints, raiders & active wildfires on top for crystal-clear tactical readability
    if (global.CampCombat) {
      global.CampCombat.drawBlueprints(ctx, W, H, b.blueprints, isEn, hitObjects);
      global.CampCombat.drawRaiders(ctx, W, H, b.raiders, timeMs, isEn, hitObjects);
      global.CampCombat.drawCampFires?.(ctx, W, H, b.campFires, timeMs, isEn, hitObjects);
    }

    ctx.restore();

    // Cinematic drifting cloud shadow during daytime
    if (!lighting.night) {
      ctx.save();
      const cx = ((timeMs * 0.015) % (W + 460)) - 230;
      ctx.fillStyle = 'rgba(10, 18, 12, 0.075)';
      ctx.beginPath();
      ctx.ellipse(cx, H * 0.34, 210, 88, 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (lighting.color) {
      ctx.fillStyle = lighting.color;
      ctx.fillRect(0, 0, W, H);
    }
    if (!lighting.night && lighting.color) {
      ctx.fillStyle = lighting.color;
      ctx.fillRect(0, 0, W, H);
    }

    renderAtmosphereParticles(ctx, W, H, season, weather, lighting.night, timeMs);
    drawVignette(ctx, W, H, lighting.night);

    // Floating in-world popups (discoveries, deaths)
    if (global.PrimordialColonyWork?.renderFloatingPopups) {
      global.PrimordialColonyWork.renderFloatingPopups(ctx, W, H, timeMs);
    }

    // Store normalized mapping so pointer clicks stay 100% accurate at ANY window aspect ratio!
    lastHitObjects = hitObjects.map((o) => ({
      ...o,
      screenX: W / 2 + cam.panX + (px(o.x) - W / 2) * cam.zoom,
      screenY: H / 2 + cam.panY + (py(o.y) - H / 2) * cam.zoom,
    }));
  }

  function findCampObjectAt(canvasX, canvasY, canvas, camera) {
    const W = canvas.width;
    const H = canvas.height;
    const cam = camera || { zoom: 1, panX: 0, panY: 0 };
    const hitR = 34 * Math.max(0.8, cam.zoom);
    for (let i = lastHitObjects.length - 1; i >= 0; i--) {
      const o = lastHitObjects[i];
      if (o.screenX !== undefined && Math.hypot(canvasX - o.screenX, canvasY - o.screenY) <= hitR) {
        return o.id;
      }
    }
    return null;
  }

  function getCampScreenPos(nx, ny, canvas, camera) {
    const W = canvas.width;
    const H = canvas.height;
    const cam = camera || { zoom: 1, panX: 0, panY: 0 };
    const cw = Math.min(W, H * 1.48);
    const ch = Math.min(H, W * 0.82);
    const ox = (W - cw) / 2;
    const oy = (H - ch) / 2;
    const wx = ox + (nx / 100) * cw;
    const wy = oy + (ny / 100) * ch;
    return {
      x: W / 2 + cam.panX + (wx - W / 2) * cam.zoom,
      y: H / 2 + cam.panY + (wy - H / 2) * cam.zoom,
    };
  }

  global.PrimordialCampRenderer = { renderCampView, findCampObjectAt, getCampScreenPos };
})(window);
