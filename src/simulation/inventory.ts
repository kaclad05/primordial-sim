import type { Agent, Item, WorldState } from '../types';
import { type TickCache, type ToolLookup, addStoreItemToCache, removeStoreAt } from './cache';
import type { MaterialCatalog } from './catalog';
import type { BalanceConfig } from './config';
import { computeCampHeat } from './ecosystem';
import { buryPendingDead } from './realism';
import type { SeededRNG } from './rng';
import { ensureAgentExperience, updateAgentRole } from './society';

export function storeCraftedItem(
  agent: Agent,
  item: Item,
  state: WorldState,
  catalog: MaterialCatalog,
  config: BalanceConfig,
  cache?: TickCache,
): void {
  const role = catalog.getItemRole(item);

  if (role === 'shelter') {
    state.biome.shelterCount += 1;
    return;
  }

  if (role === 'kiln') {
    state.biome.hasKiln = true;
    state.biome.activeFireTicks = Math.max(
      state.biome.activeFireTicks,
      config.fireDurationPerLight,
    );
    state.biome.campHeatLevel = computeCampHeat(state, catalog, config, cache);
    return;
  }

  if (role === 'campfire') {
    state.biome.activeFireTicks = Math.max(
      state.biome.activeFireTicks,
      config.fireDurationPerLight,
    );
    state.biome.campHeatLevel = computeCampHeat(state, catalog, config, cache);
    return;
  }

  if (item.traits.includes('granary')) {
    state.biome.granaryCount = (state.biome.granaryCount ?? 0) + 1;
    return;
  }

  if (item.traits.includes('masonry')) {
    state.biome.stoneBuildingCount = (state.biome.stoneBuildingCount ?? 0) + 1;
    state.biome.shelterCount += 2;
    return;
  }

  if (item.traits.includes('wheeled_transport')) {
    state.biome.cartCount = (state.biome.cartCount ?? 0) + 1;
    pushToCommunalStore(state, item, config, cache);
    return;
  }

  if (item.traits.includes('written_record')) {
    state.biome.hasWrittenRecords = true;
    pushToCommunalStore(state, item, config, cache);
    return;
  }

  if (item.traits.includes('burial') || item.id === 'burial_mound') {
    buryPendingDead(state);
    return;
  }

  if (role === 'garment') {
    const existingIdx = agent.inventory.findIndex(
      (i) => i.traits.includes('garment') || i.efficiency.winterSurvival > 0,
    );
    if (existingIdx < 0) {
      agent.inventory.push(item);
      if (cache) cache.aliveGarmentCount += 1;
      return;
    }
    const existing = agent.inventory[existingIdx]!;
    if (item.efficiency.winterSurvival > existing.efficiency.winterSurvival) {
      agent.inventory[existingIdx] = item;
      pushToCommunalStore(state, existing, config, cache);
      return;
    }
    pushToCommunalStore(state, item, config, cache);
    return;
  }

  if (role === 'hafted_tool' || role === 'blade_head') {
    let toolCount = 0;
    for (let i = 0; i < agent.inventory.length; i++) {
      const t = agent.inventory[i]!.traits;
      if (t.includes('hafted_tool') || t.includes('blade_head')) {
        toolCount += 1;
      }
    }
    if (toolCount < 2) {
      agent.inventory.push(item);
      if (cache && role === 'hafted_tool') {
        cache.aliveToolTierCounts[item.tier] = (cache.aliveToolTierCounts[item.tier] ?? 0) + 1;
      }
      return;
    }
    pushToCommunalStore(state, item, config, cache);
    return;
  }

  pushToCommunalStore(state, item, config, cache);
}

export function pushToCommunalStore(
  state: WorldState,
  item: Item,
  config: BalanceConfig,
  cache?: TickCache,
): void {
  const store = state.biome.communalStore;
  if (store.length >= config.communalStoreCap) {
    let worstIdx = 0;
    let worstScore = Number.POSITIVE_INFINITY;
    for (let i = 0; i < store.length; i++) {
      const candidate = store[i]!;
      let score = candidate.tier * 10 + candidate.efficiency.foodValue * 0.1;
      if (
        candidate.traits.includes('container') ||
        candidate.traits.includes('refined_metal') ||
        candidate.traits.includes('hafted_tool')
      ) {
        score += 14;
      }
      if (score < worstScore) {
        worstScore = score;
        worstIdx = i;
      }
    }
    removeStoreAt(state, worstIdx, cache);
  }
  store.push(item);
  if (cache) {
    addStoreItemToCache(cache, item);
  }
}

export function getAgentBestGarmentProtection(agent: Agent): number {
  let best = 0;
  for (let i = 0; i < agent.inventory.length; i++) {
    const item = agent.inventory[i]!;
    if (item.traits.includes('garment') || item.efficiency.winterSurvival > 0) {
      if (item.efficiency.winterSurvival > best) {
        best = item.efficiency.winterSurvival;
      }
    }
  }
  return best;
}

export function degradeTool(
  agent: Agent,
  state: WorldState,
  tool: ToolLookup | null,
  cache?: TickCache,
): void {
  if (!tool) return;
  if (!Number.isFinite(tool.item.durability) || tool.item.maxDurability <= 0) {
    return;
  }
  tool.item.durability -= 1;
  if (tool.item.durability <= 0) {
    if (tool.source === 'inventory') {
      const idx = agent.inventory.indexOf(tool.item);
      if (idx >= 0) agent.inventory.splice(idx, 1);
    } else {
      const idx = state.biome.communalStore.indexOf(tool.item);
      if (idx >= 0) removeStoreAt(state, idx, cache);
    }
  }
}

export function hasWhetstoneAvailable(
  agent: Agent,
  state: WorldState,
  cache?: TickCache,
): boolean {
  if (agent.inventory.some((i) => i.id === 'whetstone' && i.durability > 0)) {
    return true;
  }
  if (cache && (cache.storeCountsById.get('whetstone') ?? 0) > 0) {
    return true;
  }
  return state.biome.communalStore.some((i) => i.id === 'whetstone' && i.durability > 0);
}

export function findDamagedToolForSharpening(
  agent: Agent,
  state: WorldState,
): Item | undefined {
  const isSharpenable = (item: Item): boolean =>
    item.maxDurability > 0 &&
    item.durability < Math.ceil(item.maxDurability * 0.6) &&
    (item.tier >= 2 || item.traits.includes('refined_metal')) &&
    (item.traits.includes('hafted_tool') ||
      item.traits.includes('blade_head') ||
      item.traits.includes('ranged_weapon'));

  let worst: Item | undefined;
  let worstRatio = 1;
  for (const item of agent.inventory) {
    if (!isSharpenable(item)) continue;
    const ratio = item.durability / item.maxDurability;
    if (ratio < worstRatio) {
      worstRatio = ratio;
      worst = item;
    }
  }
  for (const item of state.biome.communalStore) {
    if (!isSharpenable(item)) continue;
    const ratio = item.durability / item.maxDurability;
    if (ratio < worstRatio) {
      worstRatio = ratio;
      worst = item;
    }
  }
  return worst;
}

export function sharpenToolWithWhetstone(
  agent: Agent,
  state: WorldState,
  cache?: TickCache,
): boolean {
  const tool = findDamagedToolForSharpening(agent, state);
  if (!tool) return false;

  let whetstone: Item | undefined;
  let whetstoneInInv = false;
  whetstone = agent.inventory.find((i) => i.id === 'whetstone' && i.durability > 0);
  if (whetstone) {
    whetstoneInInv = true;
  } else {
    whetstone = state.biome.communalStore.find((i) => i.id === 'whetstone' && i.durability > 0);
  }
  if (!whetstone) return false;

  const restoreAmt = Math.max(10, Math.round(tool.maxDurability * 0.5));
  tool.durability = Math.min(tool.maxDurability, tool.durability + restoreAmt);

  whetstone.durability -= 1;
  if (whetstone.durability <= 0) {
    if (whetstoneInInv) {
      const idx = agent.inventory.indexOf(whetstone);
      if (idx >= 0) agent.inventory.splice(idx, 1);
    } else {
      const idx = state.biome.communalStore.indexOf(whetstone);
      if (idx >= 0) removeStoreAt(state, idx, cache);
    }
  }

  const exp = ensureAgentExperience(agent);
  exp.crafting += 1;
  updateAgentRole(agent);
  return true;
}

export function applyCraftingQuality(
  agent: Agent,
  item: Item,
  rng: SeededRNG,
): void {
  if (item.tier < 1 || item.maxDurability < 15) return;
  if (
    !item.traits.includes('hafted_tool') &&
    !item.traits.includes('blade_head') &&
    !item.traits.includes('ranged_weapon') &&
    !item.traits.includes('garment') &&
    !item.traits.includes('container')
  ) {
    return;
  }

  const craftingExp = agent.experience?.crafting ?? 0;
  const threshold = agent.role === 'smith' ? 4 : 6;
  if (craftingExp < threshold) {
    item.quality = 'standard';
    return;
  }

  const masterworkChance = Math.min(
    0.45,
    0.1 + (craftingExp - threshold) * 0.03 + (agent.traits.includes('inventive') ? 0.06 : 0),
  );
  if (!rng.chance(masterworkChance)) {
    item.quality = 'standard';
    return;
  }

  item.quality = 'masterwork';
  item.maxDurability = Math.round(item.maxDurability * 1.35);
  item.durability = item.maxDurability;
  if (item.efficiency.hunting > 1) item.efficiency.hunting = Math.round((item.efficiency.hunting + 0.15) * 100) / 100;
  if (item.efficiency.woodcutting > 1) item.efficiency.woodcutting = Math.round((item.efficiency.woodcutting + 0.15) * 100) / 100;
  if (item.efficiency.mining > 1) item.efficiency.mining = Math.round((item.efficiency.mining + 0.15) * 100) / 100;
  if ((item.efficiency.farming ?? 1) > 1) {
    item.efficiency.farming = Math.round(((item.efficiency.farming ?? 1) + 0.15) * 100) / 100;
  }
  if (item.efficiency.winterSurvival > 0) {
    item.efficiency.winterSurvival = Math.min(45, item.efficiency.winterSurvival + 4);
  }
}

