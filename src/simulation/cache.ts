import type { Agent, CauseOfDeath, DiscoveryRecord, Item, WorldState } from '../types';
import type { MaterialCatalog } from './catalog';

export interface SummaryTrackers {
  peakPopulation: number;
  deathsByCause: Record<CauseOfDeath, number>;
  fireDiscoveredYear?: number;
  ceramicsDiscoveredYear?: number;
  bronzeDiscoveredYear?: number;
  ironDiscoveredYear?: number;
  classicalDiscoveredYear?: number;
  technologiesLostCount: number;
  technologiesRediscoveredCount: number;
  archivedTechnologiesCount: number;
  winterRitualsCount: number;
  schismsCount: number;
  epidemicsCount: number;
  treatiesCount: number;
  conquestsCount: number;
  diffusedTechnologiesCount: number;
  lastSchismTick: number;
  populationMilestonesHit: Set<number>;
  yearMilestonesHit: Set<number>;
  lastCrisisSeasonWeather: string;
  lastCooperationSeasonTick: number;
  discoveryByRecipeId: Map<string, DiscoveryRecord>;
}

export function createSummaryTrackers(initialPop: number): SummaryTrackers {
  return {
    peakPopulation: initialPop,
    deathsByCause: {
      starvation: 0,
      hypothermia: 0,
      old_age: 0,
      conflict: 0,
      accident: 0,
    },
    technologiesLostCount: 0,
    technologiesRediscoveredCount: 0,
    archivedTechnologiesCount: 0,
    winterRitualsCount: 0,
    schismsCount: 0,
    epidemicsCount: 0,
    treatiesCount: 0,
    conquestsCount: 0,
    diffusedTechnologiesCount: 0,
    lastSchismTick: -100,
    populationMilestonesHit: new Set<number>(),
    yearMilestonesHit: new Set<number>(),
    lastCrisisSeasonWeather: '',
    lastCooperationSeasonTick: -10,
    discoveryByRecipeId: new Map<string, DiscoveryRecord>(),
  };
}

export interface ToolLookup {
  item: Item;
  source: 'inventory' | 'communalStore';
  index: number;
  score: number;
}

export interface TickCache {
  storeCountsById: Map<string, number>;
  storeFoodCount: number;
  storeCarbonFuelCount: number;
  storeGarmentCount: number;
  storeBestTool: Record<'hunting' | 'woodcutting' | 'mining', ToolLookup | null>;
  storeToolTierCounts: [number, number, number, number, number, number];
  aliveGarmentCount: number;
  aliveToolTierCounts: [number, number, number, number, number, number];
  stockFood: number;
  stockRawMeat: number;
  stockWood: number;
  stockCoal: number;
  stockVine: number;
  stockStone: number;
  stockHide: number;
  stockClay: number;
  stockOre: number;
  fireKnown: boolean;
  toolsDirty: boolean;
}

export function createTickCache(): TickCache {
  return {
    storeCountsById: new Map<string, number>(),
    storeFoodCount: 0,
    storeCarbonFuelCount: 0,
    storeGarmentCount: 0,
    storeBestTool: { hunting: null, woodcutting: null, mining: null },
    storeToolTierCounts: [0, 0, 0, 0, 0, 0],
    aliveGarmentCount: 0,
    aliveToolTierCounts: [0, 0, 0, 0, 0, 0],
    stockFood: 0,
    stockRawMeat: 0,
    stockWood: 0,
    stockCoal: 0,
    stockVine: 0,
    stockStone: 0,
    stockHide: 0,
    stockClay: 0,
    stockOre: 0,
    fireKnown: false,
    toolsDirty: false,
  };
}

export function addStoreItemToCache(cache: TickCache, item: Item): void {
  cache.storeCountsById.set(item.id, (cache.storeCountsById.get(item.id) ?? 0) + 1);
  if (item.efficiency.foodValue > 0 || item.properties.edibility > 0) {
    cache.storeFoodCount += 1;
  }
  if (item.traits.includes('carbon_fuel')) {
    cache.storeCarbonFuelCount += 1;
  }
  if (item.traits.includes('garment') || item.efficiency.winterSurvival > 0) {
    cache.storeGarmentCount += 1;
  }
  if (item.traits.includes('hafted_tool')) {
    cache.storeToolTierCounts[item.tier] = (cache.storeToolTierCounts[item.tier] ?? 0) + 1;
  }
  const h = item.efficiency.hunting;
  if (h > 1 && (!cache.storeBestTool.hunting || h > cache.storeBestTool.hunting.score)) {
    cache.storeBestTool.hunting = { item, source: 'communalStore', index: -1, score: h };
  }
  const w = item.efficiency.woodcutting;
  if (w > 1 && (!cache.storeBestTool.woodcutting || w > cache.storeBestTool.woodcutting.score)) {
    cache.storeBestTool.woodcutting = { item, source: 'communalStore', index: -1, score: w };
  }
  const m = item.efficiency.mining;
  if (m > 1 && (!cache.storeBestTool.mining || m > cache.storeBestTool.mining.score)) {
    cache.storeBestTool.mining = { item, source: 'communalStore', index: -1, score: m };
  }
}

export function removeStoreItemFromCache(cache: TickCache, item: Item): void {
  const prev = cache.storeCountsById.get(item.id) ?? 0;
  if (prev <= 1) {
    cache.storeCountsById.delete(item.id);
  } else {
    cache.storeCountsById.set(item.id, prev - 1);
  }
  if (item.efficiency.foodValue > 0 || item.properties.edibility > 0) {
    cache.storeFoodCount = Math.max(0, cache.storeFoodCount - 1);
  }
  if (item.traits.includes('carbon_fuel')) {
    cache.storeCarbonFuelCount = Math.max(0, cache.storeCarbonFuelCount - 1);
  }
  if (item.traits.includes('garment') || item.efficiency.winterSurvival > 0) {
    cache.storeGarmentCount = Math.max(0, cache.storeGarmentCount - 1);
  }
  if (item.traits.includes('hafted_tool')) {
    cache.storeToolTierCounts[item.tier] = Math.max(
      0,
      (cache.storeToolTierCounts[item.tier] ?? 0) - 1,
    );
  }
  if (
    cache.storeBestTool.hunting?.item === item ||
    cache.storeBestTool.woodcutting?.item === item ||
    cache.storeBestTool.mining?.item === item
  ) {
    cache.toolsDirty = true;
  }
}

export function removeStoreAt(state: WorldState, idx: number, cache?: TickCache): Item | undefined {
  const [removed] = state.biome.communalStore.splice(idx, 1);
  if (removed && cache) {
    removeStoreItemFromCache(cache, removed);
  }
  return removed;
}

export function ensureStoreBestToolsFresh(state: WorldState, cache: TickCache): void {
  if (!cache.toolsDirty) return;
  cache.storeBestTool.hunting = null;
  cache.storeBestTool.woodcutting = null;
  cache.storeBestTool.mining = null;
  const store = state.biome.communalStore;
  for (let i = 0; i < store.length; i++) {
    const item = store[i]!;
    const h = item.efficiency.hunting;
    if (h > 1 && (!cache.storeBestTool.hunting || h > cache.storeBestTool.hunting.score)) {
      cache.storeBestTool.hunting = { item, source: 'communalStore', index: i, score: h };
    }
    const w = item.efficiency.woodcutting;
    if (w > 1 && (!cache.storeBestTool.woodcutting || w > cache.storeBestTool.woodcutting.score)) {
      cache.storeBestTool.woodcutting = { item, source: 'communalStore', index: i, score: w };
    }
    const m = item.efficiency.mining;
    if (m > 1 && (!cache.storeBestTool.mining || m > cache.storeBestTool.mining.score)) {
      cache.storeBestTool.mining = { item, source: 'communalStore', index: i, score: m };
    }
  }
  cache.toolsDirty = false;
}

export function refreshAliveAgentCounts(
  state: WorldState,
  catalog: MaterialCatalog,
  aliveAgents: Agent[],
  cache: TickCache,
): void {
  cache.aliveGarmentCount = 0;
  cache.aliveToolTierCounts.fill(0);
  for (let i = 0; i < aliveAgents.length; i++) {
    const agent = aliveAgents[i]!;
    let countedGarment = false;
    for (let j = 0; j < agent.inventory.length; j++) {
      const item = agent.inventory[j]!;
      if (!countedGarment && (item.traits.includes('garment') || item.efficiency.winterSurvival > 0)) {
        cache.aliveGarmentCount += 1;
        countedGarment = true;
      }
      if (item.traits.includes('hafted_tool')) {
        cache.aliveToolTierCounts[item.tier] = (cache.aliveToolTierCounts[item.tier] ?? 0) + 1;
      }
    }
  }

  const stocks = state.biome.stocks;
  let plant = 0;
  for (let i = 0; i < catalog.plantFoodIds.length; i++) plant += stocks[catalog.plantFoodIds[i]!] ?? 0;
  let meat = 0;
  for (let i = 0; i < catalog.fleshIds.length; i++) meat += stocks[catalog.fleshIds[i]!] ?? 0;
  cache.stockRawMeat = meat;
  cache.stockFood = plant + meat;

  let wood = 0;
  for (let i = 0; i < catalog.woodIds.length; i++) wood += stocks[catalog.woodIds[i]!] ?? 0;
  cache.stockWood = wood;

  let coal = 0;
  for (let i = 0; i < catalog.coalIds.length; i++) coal += stocks[catalog.coalIds[i]!] ?? 0;
  cache.stockCoal = coal;

  let vine = 0;
  for (let i = 0; i < catalog.fiberIds.length; i++) vine += stocks[catalog.fiberIds[i]!] ?? 0;
  cache.stockVine = vine;

  let stone = 0;
  for (let i = 0; i < catalog.lithicIds.length; i++) stone += stocks[catalog.lithicIds[i]!] ?? 0;
  cache.stockStone = stone;

  let hide = 0;
  for (let i = 0; i < catalog.hideIds.length; i++) hide += stocks[catalog.hideIds[i]!] ?? 0;
  cache.stockHide = hide;

  let clay = 0;
  for (let i = 0; i < catalog.clayIds.length; i++) clay += stocks[catalog.clayIds[i]!] ?? 0;
  cache.stockClay = clay;

  let ore = 0;
  for (let i = 0; i < catalog.oreIds.length; i++) ore += stocks[catalog.oreIds[i]!] ?? 0;
  cache.stockOre = ore;
}

export function rebuildTickCacheFromState(
  state: WorldState,
  catalog: MaterialCatalog,
): TickCache {
  const cache = createTickCache();
  for (let i = 0; i < state.biome.communalStore.length; i++) {
    const item = state.biome.communalStore[i]!;
    catalog.getItemRole(item);
    addStoreItemToCache(cache, item);
  }
  for (let i = 0; i < state.population.length; i++) {
    const inv = state.population[i]!.inventory;
    for (let j = 0; j < inv.length; j++) {
      catalog.getItemRole(inv[j]!);
    }
  }
  if (state.settlements) {
    for (let i = 0; i < state.settlements.length; i++) {
      const store = state.settlements[i]!.biome.communalStore;
      for (let j = 0; j < store.length; j++) {
        catalog.getItemRole(store[j]!);
      }
    }
  }
  cache.fireKnown = state.discoveries.some(
    (d) =>
      d.isCurrentlyKnown &&
      (d.itemId === 'fire' ||
        d.itemId === 'campfire' ||
        catalog.getItemRoleById(d.itemId) === 'campfire'),
  );
  return cache;
}


