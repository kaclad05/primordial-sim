// Preloads hand-painted 2D seamless terrain textures and transparent game sprites.
(function (global) {
  const ASSET_URLS = {
    terrain_spring: '/assets/terrain_meadow.jpg',
    terrain_summer: '/assets/terrain_summer.jpg',
    terrain_autumn: '/assets/terrain_autumn.jpg',
    terrain_winter: '/assets/terrain_winter.jpg',
    tree_oak: '/assets/tree_oak.png',
    tree_autumn: '/assets/tree_autumn.png',
    tree_pine: '/assets/tree_pine.png',
    hut: '/assets/hut.png',
    stone_house: '/assets/stone_house.png',
    berry_bush: '/assets/berry_bush.png',
    boulder_ore: '/assets/boulder_ore.png',
    hearth: '/assets/hearth.png',
    wood_pile: '/assets/wood_pile.png',
    workshop: '/assets/workshop.png',
    granary: '/assets/granary.png',
  };

  const images = {};
  const loaded = {};
  const patterns = new WeakMap();

  for (const [key, url] of Object.entries(ASSET_URLS)) {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      loaded[key] = true;
    };
    img.src = url;
    images[key] = img;
  }

  function getSprite(key) {
    return loaded[key] ? images[key] : null;
  }

  function getTerrainPattern(ctx, season) {
    const key = `terrain_${season || 'spring'}`;
    const img = getSprite(key) || getSprite('terrain_spring');
    if (!img) return null;
    let map = patterns.get(ctx);
    if (!map) {
      map = {};
      patterns.set(ctx, map);
    }
    if (!map[key]) {
      map[key] = ctx.createPattern(img, 'repeat');
    }
    return map[key];
  }

  /** Draws a painted sprite anchored bottom-center with soft directional sun shadow. */
  function drawGroundedSprite(ctx, key, x, y, drawW, sunOffsetX, sunOffsetY, swayRad, alpha) {
    const img = getSprite(key);
    if (!img || !img.naturalWidth) return false;
    const drawH = drawW * (img.naturalHeight / img.naturalWidth);
    ctx.save();
    if (alpha !== undefined) ctx.globalAlpha = alpha;

    // Grounded ambient occlusion + directional sun shadow
    ctx.fillStyle = 'rgba(10, 14, 10, 0.34)';
    ctx.beginPath();
    ctx.ellipse(x + sunOffsetX * 0.5, y - drawH * 0.04 + sunOffsetY * 0.35, drawW * 0.38, drawH * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(x, y);
    if (swayRad) ctx.rotate(swayRad);
    ctx.drawImage(img, -drawW / 2, -drawH, drawW, drawH);
    ctx.restore();
    return true;
  }

  /** Draws a painted sprite centered around (x, y). */
  function drawCenteredSprite(ctx, key, x, y, drawW, shadowScale) {
    const img = getSprite(key);
    if (!img || !img.naturalWidth) return false;
    const drawH = drawW * (img.naturalHeight / img.naturalWidth);
    ctx.save();
    if (shadowScale !== 0) {
      ctx.fillStyle = 'rgba(10, 14, 10, 0.30)';
      ctx.beginPath();
      ctx.ellipse(x + 3, y + drawH * 0.18, drawW * 0.42 * (shadowScale || 1), drawH * 0.24 * (shadowScale || 1), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.drawImage(img, x - drawW / 2, y - drawH / 2, drawW, drawH);
    ctx.restore();
    return true;
  }

  global.PrimordialSprites = { getSprite, getTerrainPattern, drawGroundedSprite, drawCenteredSprite };
})(window);
