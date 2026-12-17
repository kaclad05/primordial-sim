import type {
  Agent,
  AgentTrait,
  BiomeResources,
  CauseOfDeath,
  ChronicleEvent,
  ChronicleEventMetadata,
  ChronicleEventType,
  DiscoveryRecord,
  EventImportance,
  Gender,
  ICraftingEngine,
  Item,
  Material,
  MaterialTrait,
  Season,
  TechTier,
  WeatherType,
  WorldState,
} from '../types';
import type { BalanceConfig } from './config';
import type { NameRegistry } from './names';
import type { SeededRNG } from './rng';
import { inheritAgentItems } from './society';

export const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];

const ALL_TRAITS: readonly AgentTrait[] = [
  'inventive',
  'hunter',
  'gatherer',
  'cooperative',
  'greedy',
  'resilient',
  'mentor',
];

export type ItemRole =
  | 'campfire'
  | 'kiln'
  | 'shelter'
  | 'cooked_food'
  | 'garment'
  | 'hafted_tool'
  | 'blade_head'
  | 'refined_metal'
  | 'carbon_fuel'
  | 'container'
  | 'bound_haft'
  | 'other';

export interface MaterialCatalog {
  baseMaterials: Material[];
  baseById: Map<string, Material>;
  sampleItems: Map<string, Item>;
  roleById: Map<string, ItemRole>;
  plantFoodIds: string[];
  woodIds: string[];
  lithicIds: string[];
  fiberIds: string[];
  clayIds: string[];
  coalIds: string[];
  oreIds: string[];
  shallowOreIds: string[];
  deepOreIds: string[];
  fleshIds: string[];
  hideIds: string[];
  getSampleItem(id: string): Item | undefined;
  getItemRole(item: Item): ItemRole;
  getItemRoleById(id: string): ItemRole;
  createStockItem(id: string, nextInstanceId: () => string): Item | undefined;
  resolveStockKey(preferredKey: string): string | null;
}

function hasTrait(mat: Material, trait: MaterialTrait): boolean {
  return mat.traits.includes(trait);
}

export function isKilnItem(item: Item): boolean {
  const idLower = item.id.toLowerCase();
  if (idLower.includes('kiln') || idLower.includes('furnace') || idLower.includes('piec')) {
    return true;
  }
  return (
    item.traits.includes('thermal_source') &&
    !item.traits.includes('carbon_fuel') &&
    item.tier >= 2 &&
    item.efficiency.heatOutput >= 8
  );
}

export function isCampfireItem(item: Item): boolean {
  return (
    item.traits.includes('thermal_source') &&
    !item.traits.includes('carbon_fuel') &&
    !item.traits.includes('container') &&
    !isKilnItem(item)
  );
}

function classifyItemRole(item: Item): ItemRole {
  if (item.traits.includes('shelter')) return 'shelter';
  if (isKilnItem(item)) return 'kiln';
  if (isCampfireItem(item)) return 'campfire';
  if (
    item.traits.includes('garment') ||
    (item.efficiency.winterSurvival > 0 &&
      !item.traits.includes('lighting') &&
      !item.traits.includes('thermal_source'))
  ) {
    return 'garment';
  }
  if (item.traits.includes('hafted_tool')) return 'hafted_tool';
  if (item.traits.includes('blade_head')) return 'blade_head';
  if (item.traits.includes('refined_metal')) return 'refined_metal';
  if (item.traits.includes('carbon_fuel')) return 'carbon_fuel';
  if (item.traits.includes('container') || item.traits.includes('ceramic')) return 'container';
  if (item.traits.includes('bound_haft')) return 'bound_haft';
  if (item.efficiency.foodValue > 25) return 'cooked_food';
  return 'other';
}

export function buildMaterialCatalog(craftingEngine: ICraftingEngine): MaterialCatalog {
  const baseMaterials = craftingEngine.getBaseMaterials();
  const baseById = new Map<string, Material>();
  const sampleItems = new Map<string, Item>();
  const roleById = new Map<string, ItemRole>();

  for (const mat of baseMaterials) {
    baseById.set(mat.id, mat);
    const existing = craftingEngine.getMaterialById(mat.id);
    if (existing) {
      sampleItems.set(mat.id, existing);
      roleById.set(mat.id, classifyItemRole(existing));
    } else {
      try {
        const created = craftingEngine.createBaseItem(mat.id);
        sampleItems.set(mat.id, created);
        roleById.set(mat.id, classifyItemRole(created));
      } catch {
        // Ignore if engine cannot instantiate yet
      }
    }
  }

  const filterIds = (pred: (m: Material) => boolean, fallback: string[]): string[] => {
    if (baseMaterials.length === 0) {
      return fallback;
    }
    const matched = baseMaterials.filter(pred).map((m) => m.id);
    return matched.length > 0 ? matched : fallback.filter((id) => baseById.has(id));
  };

  const plantFoodIds = filterIds(
    (m) => hasTrait(m, 'organic_plant') && m.properties.edibility > 0,
    ['berries'],
  );
  const woodIds = filterIds((m) => hasTrait(m, 'ligneous'), ['wood', 'stick']);
  const lithicIds = filterIds((m) => hasTrait(m, 'lithic'), ['sharp_stone', 'flint']);
  const fiberIds = filterIds((m) => hasTrait(m, 'fibrous'), ['vine']);
  const clayIds = filterIds((m) => hasTrait(m, 'mineral_clay'), ['clay']);
  const coalIds = filterIds((m) => hasTrait(m, 'carbon_fuel') && m.tier === 0, ['coal']);
  const oreIds = filterIds((m) => hasTrait(m, 'metallic_ore'), ['copper_ore', 'tin_ore', 'iron_ore']);
  const shallowOreIds = filterIds(
    (m) => hasTrait(m, 'metallic_ore') && (hasTrait(m, 'cupreous') || hasTrait(m, 'stannic')),
    ['copper_ore', 'tin_ore'],
  );
  const deepOreIds = filterIds(
    (m) => hasTrait(m, 'metallic_ore') && hasTrait(m, 'ferrous'),
    ['iron_ore'],
  );
  const fleshIds = filterIds((m) => hasTrait(m, 'organic_flesh'), ['meat']);
  const hideIds = filterIds((m) => hasTrait(m, 'hide'), ['hide']);

  const getSampleItem = (id: string): Item | undefined => {
    const cached = sampleItems.get(id);
    if (cached) {
      return cached;
    }
    const lookedUp = craftingEngine.getMaterialById(id);
    if (lookedUp) {
      sampleItems.set(id, lookedUp);
      if (!roleById.has(id)) {
        roleById.set(id, classifyItemRole(lookedUp));
      }
      return lookedUp;
    }
    return undefined;
  };

  const getItemRole = (item: Item): ItemRole => {
    let role = roleById.get(item.id);
    if (!role) {
      role = classifyItemRole(item);
      roleById.set(item.id, role);
      if (!sampleItems.has(item.id)) {
        sampleItems.set(item.id, item);
      }
    }
    return role;
  };

  const getItemRoleById = (id: string): ItemRole => {
    const cached = roleById.get(id);
    if (cached) return cached;
    const sample = getSampleItem(id);
    if (sample) return getItemRole(sample);
    return 'other';
  };

  const createStockItem = (id: string, nextInstanceId: () => string): Item | undefined => {
    if (baseMaterials.length > 0 && !baseById.has(id) && !craftingEngine.getMaterialById(id)) {
      return undefined;
    }
    try {
      return craftingEngine.createBaseItem(id, nextInstanceId());
    } catch {
      return undefined;
    }
  };

  const resolveStockKey = (preferredKey: string): string | null => {
    if (baseMaterials.length === 0) {
      return preferredKey;
    }
    if (baseById.has(preferredKey)) {
      return preferredKey;
    }
    if (preferredKey === 'berries' && plantFoodIds.length > 0) return plantFoodIds[0] ?? null;
    if (preferredKey === 'stick') {
      const stickLike = baseMaterials.find(
        (m) => hasTrait(m, 'ligneous') && (hasTrait(m, 'shaft') || m.properties.weight <= 4),
      );
      return stickLike?.id ?? woodIds[0] ?? null;
    }
    if (preferredKey === 'wood') {
      const logLike = baseMaterials.find(
        (m) => hasTrait(m, 'ligneous') && m.properties.weight > 4,
      );
      return logLike?.id ?? woodIds[0] ?? null;
    }
    if (preferredKey === 'sharp_stone' || preferredKey === 'flint') {
      if (preferredKey === 'flint') {
        const flintLike = baseMaterials.find(
          (m) => hasTrait(m, 'lithic') && m.properties.sharpness >= 3,
        );
        return flintLike?.id ?? lithicIds[0] ?? null;
      }
      return lithicIds[0] ?? null;
    }
    if (preferredKey === 'vine' && fiberIds.length > 0) return fiberIds[0] ?? null;
    if (preferredKey === 'clay' && clayIds.length > 0) return clayIds[0] ?? null;
    if (preferredKey === 'coal' && coalIds.length > 0) return coalIds[0] ?? null;
    if (preferredKey === 'copper_ore') {
      const cu = baseMaterials.find((m) => hasTrait(m, 'metallic_ore') && hasTrait(m, 'cupreous'));
      return cu?.id ?? null;
    }
    if (preferredKey === 'tin_ore') {
      const sn = baseMaterials.find((m) => hasTrait(m, 'metallic_ore') && hasTrait(m, 'stannic'));
      return sn?.id ?? null;
    }
    if (preferredKey === 'iron_ore') {
      const fe = baseMaterials.find((m) => hasTrait(m, 'metallic_ore') && hasTrait(m, 'ferrous'));
      return fe?.id ?? null;
    }
    if (preferredKey === 'meat' && fleshIds.length > 0) return fleshIds[0] ?? null;
    if (preferredKey === 'hide' && hideIds.length > 0) return hideIds[0] ?? null;
    return null;
  };

  return {
    baseMaterials,
    baseById,
    sampleItems,
    roleById,
    plantFoodIds,
    woodIds,
    lithicIds,
    fiberIds,
    clayIds,
    coalIds,
    oreIds,
    shallowOreIds,
    deepOreIds,
    fleshIds,
    hideIds,
    getSampleItem,
    getItemRole,
    getItemRoleById,
    createStockItem,
    resolveStockKey,
  };
}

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

export function pickTraits(rng: SeededRNG, count: number): AgentTrait[] {
  const picked: AgentTrait[] = [];
  const shuffled = rng.shuffle(ALL_TRAITS);
  for (const trait of shuffled) {
    if (picked.length >= count) break;
    if (trait === 'greedy' && picked.includes('cooperative')) continue;
    if (trait === 'cooperative' && picked.includes('greedy')) continue;
    picked.push(trait);
  }
  return picked;
}

export function createInitialWorldState(
  seed: string,
  initialPopulation: number,
  config: BalanceConfig,
  catalog: MaterialCatalog,
  rng: SeededRNG,
  nameRegistry: NameRegistry,
  nextAgentId: () => string,
): WorldState {
  const stocks: Record<string, number> = {};
  for (const [key, amount] of Object.entries(config.startingStocks)) {
    const resolved = catalog.resolveStockKey(key);
    if (resolved) {
      stocks[resolved] = (stocks[resolved] ?? 0) + amount;
    }
  }

  const biome: BiomeResources = {
    stocks,
    communalStore: [],
    activeFireTicks: 0,
    campHeatLevel: 0,
    shelterCount: 0,
    hasKiln: false,
  };

  const population: Agent[] = [];
  for (let i = 0; i < initialPopulation; i++) {
    const gender: Gender = i % 2 === 0 ? 'female' : 'male';
    const name = nameRegistry.generate(gender, rng);
    const traitCount = rng.chance(0.45) ? 2 : 1;
    population.push({
      id: nextAgentId(),
      name,
      age: rng.int(config.startingAgeMin, config.startingAgeMax),
      gender,
      health: 100,
      hunger: rng.int(10, 24),
      warmth: 100,
      energy: rng.int(80, 100),
      curiosity: rng.int(config.startingCuriosityMin, config.startingCuriosityMax),
      knownRecipes: [],
      relationships: {},
      traits: pickTraits(rng, traitCount),
      status: 'alive',
      inventory: [],
    });
  }

  for (let i = 0; i < population.length; i++) {
    const a = population[i]!;
    for (let j = i + 1; j < population.length; j++) {
      const b = population[j]!;
      const affinity = rng.int(0, 28);
      a.relationships[b.id] = affinity;
      b.relationships[a.id] = affinity;
    }
  }

  return {
    seed,
    year: 1,
    season: 'spring',
    tickInSeason: 1,
    totalTicks: 0,
    weather: 'clear',
    temperature: config.seasonBaseTemperatures.spring,
    biome,
    population,
    discoveries: [],
    events: [],
    highestTierReached: 0,
    isExtinct: false,
  };
}

export function createChronicleEvent(
  state: WorldState,
  eventId: string,
  type: ChronicleEventType,
  importance: EventImportance,
  involvedAgents: string[],
  involvedAgentNames: string[],
  description: string,
  metadata?: ChronicleEventMetadata,
): ChronicleEvent {
  return {
    id: eventId,
    timestamp: {
      year: state.year,
      season: state.season,
      tickInSeason: state.tickInSeason,
      totalTicks: state.totalTicks,
    },
    type,
    importance,
    involvedAgents,
    involvedAgentNames,
    description,
    metadata,
  };
}

export function addStock(
  state: WorldState,
  id: string,
  amount: number,
  config: BalanceConfig,
): void {
  if (amount <= 0) return;
  const cap = config.stockCaps[id] ?? config.defaultStockCap;
  const current = state.biome.stocks[id] ?? 0;
  state.biome.stocks[id] = Math.min(cap, current + amount);
}

export function consumeStock(state: WorldState, id: string, amount = 1): boolean {
  const current = state.biome.stocks[id] ?? 0;
  if (current < amount) {
    return false;
  }
  state.biome.stocks[id] = current - amount;
  return true;
}

export function countFoodAvailable(
  state: WorldState,
  catalog: MaterialCatalog,
  cache?: TickCache,
): number {
  let total = cache ? cache.storeFoodCount : 0;
  for (const id of catalog.plantFoodIds) {
    total += state.biome.stocks[id] ?? 0;
  }
  for (const id of catalog.fleshIds) {
    total += state.biome.stocks[id] ?? 0;
  }
  if (!cache) {
    for (const item of state.biome.communalStore) {
      if (item.efficiency.foodValue > 0 || item.properties.edibility > 0) {
        total += 1;
      }
    }
  }
  return total;
}

export function hasCarbonFuel(
  state: WorldState,
  catalog: MaterialCatalog,
  cache?: TickCache,
): boolean {
  for (const id of catalog.coalIds) {
    if ((state.biome.stocks[id] ?? 0) > 0) {
      return true;
    }
  }
  if (cache) {
    return cache.storeCarbonFuelCount > 0;
  }
  for (const item of state.biome.communalStore) {
    if (item.traits.includes('carbon_fuel')) {
      return true;
    }
  }
  return false;
}

export function consumeCarbonFuel(
  state: WorldState,
  catalog: MaterialCatalog,
  cache?: TickCache,
): boolean {
  if (!cache || cache.storeCarbonFuelCount > 0) {
    const storeIdx = state.biome.communalStore.findIndex((i) => i.traits.includes('carbon_fuel'));
    if (storeIdx >= 0) {
      removeStoreAt(state, storeIdx, cache);
      return true;
    }
  }
  for (const id of catalog.coalIds) {
    if (consumeStock(state, id, 1)) {
      return true;
    }
  }
  return false;
}

export function consumeAnyFireFuel(
  state: WorldState,
  catalog: MaterialCatalog,
  cache?: TickCache,
): boolean {
  for (const id of catalog.woodIds) {
    if (consumeStock(state, id, 1)) {
      return true;
    }
  }
  return consumeCarbonFuel(state, catalog, cache);
}

export function computeCampHeat(
  state: WorldState,
  catalog: MaterialCatalog,
  config: BalanceConfig,
  cache?: TickCache,
): number {
  if (state.biome.activeFireTicks <= 0) {
    return 0;
  }
  const hasCarbon = hasCarbonFuel(state, catalog, cache);
  if (state.biome.hasKiln) {
    return hasCarbon ? config.kilnCarbonHeat : config.kilnWoodHeat;
  }
  return hasCarbon ? config.fueledCampfireHeat : config.baseCampfireHeat;
}

export function advanceWeatherAndEcosystem(
  state: WorldState,
  catalog: MaterialCatalog,
  config: BalanceConfig,
  rng: SeededRNG,
  trackers: SummaryTrackers,
  emitEvent: (
    type: ChronicleEventType,
    importance: EventImportance,
    involvedAgents: string[],
    involvedAgentNames: string[],
    description: string,
    metadata?: ChronicleEventMetadata,
  ) => void,
  aliveAgents: Agent[],
  cache?: TickCache,
): void {
  const distributions = config.weatherBySeason[state.season];
  const isSeasonStart = state.tickInSeason === 1;

  let chosen = distributions.find((d) => d.weather === state.weather);
  if (isSeasonStart || !chosen || rng.chance(0.4)) {
    const totalWeight = distributions.reduce((acc, d) => acc + d.weight, 0);
    let roll = rng.range(0, totalWeight);
    chosen = distributions[0]!;
    for (const entry of distributions) {
      roll -= entry.weight;
      if (roll <= 0) {
        chosen = entry;
        break;
      }
    }
  }

  state.weather = chosen.weather;
  const baseTemp = config.seasonBaseTemperatures[state.season];
  const jitter = rng.int(-config.temperatureJitter, config.temperatureJitter);
  state.temperature = baseTemp + chosen.tempDelta + jitter;

  const crisisKey = `${state.year}-${state.season}-${state.weather}`;
  const isCrisis =
    state.weather === 'blizzard' ||
    (state.weather === 'frost' && state.temperature <= -11) ||
    (state.weather === 'drought' && state.season === 'summer') ||
    (state.weather === 'heatwave' && state.temperature >= 32);

  if (isCrisis && trackers.lastCrisisSeasonWeather !== crisisKey) {
    trackers.lastCrisisSeasonWeather = crisisKey;
    const weatherPl: Record<WeatherType, string> = {
      clear: 'bezchmurne niebo',
      rain: 'ulewy',
      heatwave: 'skwar i fale upałów',
      frost: 'tęgi mróz',
      blizzard: 'gwałtowna zamieć śnieżna',
      drought: 'dotkliwa susza',
    };
    const importance: EventImportance = state.weather === 'blizzard' ? 4 : 3;
    emitEvent(
      'weather_crisis',
      importance,
      [],
      [],
      `Nad osadą zapanowała ${weatherPl[state.weather]} (${state.temperature}°C).`,
      {
        temperature: state.temperature,
        populationAlive: aliveAgents.length,
      },
    );
  }

  const droughtMult = state.weather === 'drought' ? 0.3 : 1;
  const blizzardMult = state.weather === 'blizzard' ? 0.45 : 1;

  if (state.season === 'spring') {
    for (const id of catalog.plantFoodIds) {
      const bonus = state.weather === 'frost' ? 1 : rng.int(2, 4);
      addStock(state, id, bonus, config);
    }
    for (const id of catalog.fiberIds) addStock(state, id, rng.int(2, 4), config);
    for (const id of catalog.woodIds) addStock(state, id, rng.int(2, 4), config);
  } else if (state.season === 'summer') {
    for (const id of catalog.plantFoodIds) {
      addStock(state, id, Math.max(0, Math.round(rng.int(3, 6) * droughtMult)), config);
    }
    for (const id of catalog.fiberIds) addStock(state, id, rng.int(2, 3), config);
    for (const id of catalog.woodIds) addStock(state, id, rng.int(2, 4), config);
  } else if (state.season === 'autumn') {
    for (const id of catalog.plantFoodIds) {
      const gain = state.weather === 'frost' ? 0 : rng.int(1, 3);
      addStock(state, id, gain, config);
    }
    for (const id of catalog.woodIds) addStock(state, id, rng.int(2, 4), config);
  } else {
    for (const id of catalog.woodIds) {
      addStock(state, id, Math.max(1, Math.round(rng.int(1, 2) * blizzardMult)), config);
    }
  }

  if (state.tickInSeason === 1) {
    for (const id of catalog.lithicIds) addStock(state, id, 1, config);
    for (const id of catalog.clayIds) addStock(state, id, 1, config);
  }

  if (state.biome.activeFireTicks > 0) {
    let fireDecay = 1;
    if (state.biome.shelterCount === 0 && state.weather === 'blizzard') {
      fireDecay = 2;
    }
    state.biome.activeFireTicks = Math.max(0, state.biome.activeFireTicks - fireDecay);
  }

  // Ekologia kafelka głównej osady (regeneracja zwierzyny, lasu i gleby na początku pory roku)
  const mainTile =
    state.map && state.settlements && state.settlements[0]
      ? state.map.tiles[state.settlements[0].y * state.map.width + state.settlements[0].x]
      : undefined;

  if (state.tickInSeason === 1 && mainTile) {
    const maxWildlifeByBiome: Record<string, number> = {
      forest: 1.35,
      river: 1.2,
      plains: 1.1,
      hills: 0.95,
      mountains: 0.65,
    };
    const maxWildlife = maxWildlifeByBiome[mainTile.biome] ?? 1.1;
    if (
      (state.season === 'spring' || state.season === 'summer') &&
      state.weather !== 'drought' &&
      state.weather !== 'blizzard'
    ) {
      const reg = state.season === 'spring' ? 0.06 : 0.04;
      mainTile.wildlifeDensity = Math.min(
        maxWildlife,
        Math.round(((mainTile.wildlifeDensity ?? 0.9) + reg) * 100) / 100,
      );
      mainTile.woodDensity = Math.min(
        1.35,
        Math.round((mainTile.woodDensity + 0.03) * 100) / 100,
      );
    }

    const livestock = state.biome.livestockCount ?? 0;
    const isFallow = (state.biome.plantedCrops ?? 0) === 0;
    if (isFallow || livestock > 0) {
      const soilGain = (isFallow ? 0.04 : 0) + (livestock >= 2 ? 0.04 : 0);
      mainTile.soilHealth = Math.min(
        Math.min(1.5, mainTile.fertility * 1.15),
        Math.round(((mainTile.soilHealth ?? mainTile.fertility) + soilGain) * 100) / 100,
      );
    }
  }

  // Letnia pielęgnacja upraw i wpływ suszy
  if (
    state.season === 'summer' &&
    state.tickInSeason === 1 &&
    (state.biome.plantedCrops ?? 0) > 0
  ) {
    if (state.weather === 'rain') {
      state.biome.cropCareBonus = (state.biome.cropCareBonus ?? 0) + 1;
    } else if (state.weather === 'drought' && mainTile?.biome !== 'river') {
      const lostPlots = Math.max(1, Math.floor((state.biome.plantedCrops ?? 0) * 0.35));
      state.biome.plantedCrops = Math.max(0, (state.biome.plantedCrops ?? 0) - lostPlots);
    }
  }

  // Cykl pasterstwa i udomowionego stada na początku pory roku
  if (state.tickInSeason === 1 && (state.biome.livestockCount ?? 0) > 0) {
    const herd = state.biome.livestockCount ?? 0;
    const maxHerd = Math.max(6, (state.biome.shelterCount + 1) * 4);
    if (state.season === 'winter') {
      const fodderNeeded = Math.max(1, Math.ceil(herd / 3));
      const grainAvail = state.biome.stocks['wild_grain'] ?? 0;
      const berriesAvail = state.biome.stocks['berries'] ?? 0;
      if (grainAvail >= fodderNeeded) {
        consumeStock(state, 'wild_grain', fodderNeeded);
      } else if (berriesAvail >= fodderNeeded) {
        consumeStock(state, 'berries', fodderNeeded);
      } else {
        const lost = Math.max(1, Math.ceil(herd * 0.35));
        state.biome.livestockCount = Math.max(0, herd - lost);
        addStock(state, 'meat', lost * 2, config);
        addStock(state, 'hide', lost, config);
      }
    } else {
      if (catalog.baseById.has('milk')) {
        const milkYield = Math.max(1, Math.floor(herd / 2));
        addStock(state, 'milk', milkYield, config);
      }
      if (
        herd >= 2 &&
        herd < maxHerd &&
        (state.season === 'spring' || state.season === 'summer') &&
        rng.chance(0.35)
      ) {
        state.biome.livestockCount = herd + 1;
      } else if (herd > maxHerd) {
        const culled = herd - maxHerd;
        state.biome.livestockCount = maxHerd;
        addStock(state, 'meat', culled * 2, config);
        addStock(state, 'hide', culled, config);
      }
    }
  }

  // Jesienne żniwa zasianego zboża (zależne od żyzności gleby, narzędzi rolniczych, nawozu i wozów)
  if (
    state.season === 'autumn' &&
    state.tickInSeason === 1 &&
    (state.biome.plantedCrops ?? 0) > 0
  ) {
    const plots = state.biome.plantedCrops ?? 0;
    const cartBonus = Math.min(2, state.biome.cartCount ?? 0);
    let bestFarming = 1.0;
    for (let i = 0; i < state.biome.communalStore.length; i++) {
      const f = state.biome.communalStore[i]!.efficiency.farming ?? 1.0;
      if (f > bestFarming) bestFarming = f;
    }
    for (let i = 0; i < aliveAgents.length; i++) {
      const inv = aliveAgents[i]!.inventory;
      for (let j = 0; j < inv.length; j++) {
        const f = inv[j]!.efficiency.farming ?? 1.0;
        if (f > bestFarming) bestFarming = f;
      }
    }
    const toolBonus = bestFarming >= 2.0 ? 2 : bestFarming >= 1.45 ? 1 : 0;
    const manureBonus = (state.biome.livestockCount ?? 0) >= 2 ? 1 : 0;
    const careBonus = Math.min(2, state.biome.cropCareBonus ?? 0);
    const soilMult = mainTile
      ? Math.max(0.55, Math.min(1.4, mainTile.soilHealth ?? mainTile.fertility))
      : 1.0;

    const rawYieldPerPlot =
      (state.weather === 'drought' ? 2 : 3) + cartBonus + toolBonus + manureBonus + careBonus;
    const yieldPerPlot = Math.max(1, Math.round(rawYieldPerPlot * soilMult));
    const harvested = plots * yieldPerPlot;
    addStock(state, 'wild_grain', harvested, config);
    state.biome.plantedCrops = 0;
    state.biome.cropCareBonus = 0;

    if (mainTile) {
      const depletion = Math.min(0.14, plots * 0.018) * (manureBonus > 0 ? 0.5 : 1);
      mainTile.soilHealth = Math.max(
        0.2,
        Math.round(((mainTile.soilHealth ?? mainTile.fertility) - depletion) * 100) / 100,
      );
    }

    emitEvent(
      'harvest',
      3,
      [],
      [],
      `Jesienne żniwa przyniosły ${harvested} jedn. ziarna z ${plots} obsianych pól.`,
      {
        itemId: 'wild_grain',
        itemNamePl: 'dzikie ziarno',
      },
    );
  }

  // Sezonowe psucie się niekonserwowanej żywności (ograniczone przez spichlerze)
  const hasGranary = (state.biome.granaryCount ?? 0) > 0;
  if (state.tickInSeason === 1) {
    const summerMult = state.season === 'summer' || state.weather === 'heatwave' ? 1.4 : 1.0;
    const granaryMult = hasGranary ? 0.35 : 1.0;

    const rawMeat = state.biome.stocks['meat'] ?? 0;
    if (rawMeat > 5) {
      const spoiledMeat = Math.floor(rawMeat * 0.15 * summerMult * granaryMult);
      if (spoiledMeat > 0) {
        state.biome.stocks['meat'] = Math.max(0, rawMeat - spoiledMeat);
      }
    }

    const rawMilk = state.biome.stocks['milk'] ?? 0;
    if (rawMilk > 3) {
      const spoiledMilk = Math.floor(rawMilk * 0.25 * summerMult * granaryMult);
      if (spoiledMilk > 0) {
        state.biome.stocks['milk'] = Math.max(0, rawMilk - spoiledMilk);
      }
    }

    const rawBerries = state.biome.stocks['berries'] ?? 0;
    if (rawBerries > 8) {
      const spoiledBerries = Math.floor(rawBerries * 0.12 * summerMult * granaryMult);
      if (spoiledBerries > 0) {
        state.biome.stocks['berries'] = Math.max(0, rawBerries - spoiledBerries);
      }
    }
  }

  // Psucie się nietrwałych potraw w wspólnym magazynie (konserwowane jedzenie nie psuje się)
  const maxFreshTicks = hasGranary ? 18 : 9;
  for (let i = state.biome.communalStore.length - 1; i >= 0; i--) {
    const item = state.biome.communalStore[i]!;
    const isPerishableFood =
      (item.efficiency.foodValue > 0 || item.properties.edibility > 0) &&
      !item.traits.includes('preserved_food') &&
      !item.traits.includes('grain');
    if (isPerishableFood) {
      item.ageTicks = (item.ageTicks ?? 0) + 1;
      if (item.ageTicks >= maxFreshTicks) {
        removeStoreAt(state, i, cache);
      }
    }
  }

  if (state.biome.activeFireTicks === 0) {
    state.biome.campHeatLevel = 0;
  } else {
    state.biome.campHeatLevel = computeCampHeat(state, catalog, config, cache);
  }
}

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

function pushToCommunalStore(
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

export function registerDiscoveryAndLearn(
  agent: Agent,
  item: Item,
  recipe: NonNullable<import('../types').CraftingResult['recipe']>,
  inputs: Item[],
  state: WorldState,
  catalog: MaterialCatalog,
  trackers: SummaryTrackers,
  emitEvent: (
    type: ChronicleEventType,
    importance: EventImportance,
    involvedAgents: string[],
    involvedAgentNames: string[],
    description: string,
    metadata?: ChronicleEventMetadata,
  ) => void,
  cache?: TickCache,
): DiscoveryRecord {
  let record = trackers.discoveryByRecipeId.get(recipe.id);
  const inputNamesPl = inputs.map((i) => i.namePl);
  const role = catalog.getItemRole(item);

  if (cache && role === 'campfire') {
    cache.fireKnown = true;
  }

  if (!record) {
    record = {
      recipe,
      itemId: item.id,
      itemNamePl: item.namePl,
      tier: recipe.outputTier,
      firstDiscoveredYear: state.year,
      firstDiscoveredSeason: state.season,
      firstDiscovererName: agent.name,
      isCurrentlyKnown: true,
      lostCount: 0,
      rediscoveredCount: 0,
    };
    state.discoveries.push(record);
    trackers.discoveryByRecipeId.set(recipe.id, record);
    if (!agent.knownRecipes.includes(recipe.id)) {
      agent.knownRecipes.push(recipe.id);
    }

    const idLower = item.id.toLowerCase();
    if (
      trackers.fireDiscoveredYear === undefined &&
      (role === 'campfire' || idLower.includes('fire') || idLower.includes('ogien'))
    ) {
      trackers.fireDiscoveredYear = state.year;
    }
    if (
      trackers.ceramicsDiscoveredYear === undefined &&
      (item.traits.includes('ceramic') ||
        idLower.includes('ceramic') ||
        idLower.includes('vessel') ||
        idLower.includes('pot'))
    ) {
      trackers.ceramicsDiscoveredYear = state.year;
    }
    if (
      trackers.bronzeDiscoveredYear === undefined &&
      (idLower.includes('bronze') ||
        idLower.includes('braz') ||
        (item.traits.includes('cupreous') && item.traits.includes('stannic')))
    ) {
      trackers.bronzeDiscoveredYear = state.year;
    }
    if (
      trackers.ironDiscoveredYear === undefined &&
      ((item.traits.includes('ferrous') && item.traits.includes('refined_metal')) ||
        (item.tier === 4 && (idLower.includes('iron') || idLower.includes('zelaz'))))
    ) {
      trackers.ironDiscoveredYear = state.year;
    }
    if (trackers.classicalDiscoveredYear === undefined && item.tier === 5) {
      trackers.classicalDiscoveredYear = state.year;
    }

    const importance: EventImportance = recipe.outputTier >= 2 ? 5 : 4;
    emitEvent(
      'discovery',
      importance,
      [agent.id],
      [agent.name],
      `${agent.name} dokonuje przełomowego odkrycia: ${item.namePl}.`,
      {
        itemId: item.id,
        itemNamePl: item.namePl,
        recipeId: recipe.id,
        action: recipe.action,
        inputNamesPl,
        tier: recipe.outputTier,
      },
    );

    if (recipe.outputTier > state.highestTierReached) {
      state.highestTierReached = recipe.outputTier as TechTier;
      if (recipe.outputTier >= 2) {
        const eraLabels: Record<number, string> = {
          2: 'era ceramiki i pieca',
          3: 'epoka brązu',
          4: 'epoka żelaza',
          5: 'epoka klasyczna (szkło, koło, pismo)',
        };
        const label = eraLabels[recipe.outputTier] ?? `poziom ${recipe.outputTier}`;
        emitEvent(
          'era_dawn',
          5,
          [agent.id],
          [agent.name],
          `Nastała ${label} — ${agent.name} otwiera nowy rozdział dziejów osady (${item.namePl}).`,
          {
            itemId: item.id,
            itemNamePl: item.namePl,
            recipeId: recipe.id,
            tier: recipe.outputTier,
          },
        );
      }
    }
    return record;
  }

  if (!record.isCurrentlyKnown) {
    record.isCurrentlyKnown = true;
    record.rediscoveredCount += 1;
    trackers.technologiesRediscoveredCount += 1;
    if (!agent.knownRecipes.includes(recipe.id)) {
      agent.knownRecipes.push(recipe.id);
    }
    emitEvent(
      'rediscovery',
      4,
      [agent.id],
      [agent.name],
      `${agent.name} przywraca osadzie zapomnianą sztukę: ${item.namePl}.`,
      {
        itemId: item.id,
        itemNamePl: item.namePl,
        recipeId: recipe.id,
        action: recipe.action,
        inputNamesPl,
        tier: recipe.outputTier,
      },
    );
    return record;
  }

  if (!agent.knownRecipes.includes(recipe.id)) {
    agent.knownRecipes.push(recipe.id);
  }
  return record;
}

export function propagateKnowledge(
  teacher: Agent,
  recipeId: string,
  tier: TechTier,
  aliveAgents: Agent[],
  config: BalanceConfig,
  rng: SeededRNG,
): void {
  const n = aliveAgents.length;
  if (n <= 1) return;

  const tierFactor = 1 / (1 + config.knowledgeTierDecay * tier);
  const mentorBonus = teacher.traits.includes('mentor') ? config.mentorTransmissionBonus : 0;
  const maxObs = Math.min(config.maxObserversPerCraft, n - 1);
  const maxAttempts = Math.min(n, maxObs + 3);
  const startIdx = rng.int(0, n - 1);
  let checked = 0;

  // Sample up to maxObs nearby observers deterministically without full-population scan
  for (let step = 0; step < maxAttempts && checked < maxObs; step++) {
    const idx = (startIdx + step * 3) % n;
    const observer = aliveAgents[idx]!;
    if (observer.status !== 'alive' || observer.id === teacher.id) continue;
    if (observer.knownRecipes.includes(recipeId)) continue;

    checked += 1;
    const rel = observer.relationships[teacher.id] ?? 0;
    const relBonus = Math.max(-0.08, (rel / 100) * 0.12);
    const curiosityFactor = 0.5 + (observer.curiosity / 10) * 0.8;
    const coopBonus = observer.traits.includes('cooperative') ? 0.06 : 0;
    const prob = Math.min(
      0.85,
      Math.max(
        0.01,
        (config.knowledgeTransmissionBase + mentorBonus + relBonus + coopBonus) *
          curiosityFactor *
          tierFactor,
      ),
    );
    if (rng.chance(prob)) {
      observer.knownRecipes.push(recipeId);
      observer.relationships[teacher.id] = Math.min(100, rel + 6);
      teacher.relationships[observer.id] = Math.min(
        100,
        (teacher.relationships[observer.id] ?? 0) + 4,
      );
    }
  }
}

export function killAgent(
  agent: Agent,
  cause: CauseOfDeath,
  state: WorldState,
  catalog: MaterialCatalog,
  trackers: SummaryTrackers,
  config: BalanceConfig,
  emitEvent: (
    type: ChronicleEventType,
    importance: EventImportance,
    involvedAgents: string[],
    involvedAgentNames: string[],
    description: string,
    metadata?: ChronicleEventMetadata,
  ) => void,
  cache?: TickCache,
): void {
  if (agent.status === 'dead') {
    return;
  }

  agent.status = 'dead';
  agent.health = 0;
  agent.causeOfDeath = cause;
  agent.deathYear = state.year;
  trackers.deathsByCause[cause] += 1;

  const aliveAfterDeath = state.population.filter((a) => a.status === 'alive');
  inheritAgentItems(agent, aliveAfterDeath);

  for (const item of agent.inventory) {
    pushToCommunalStore(state, item, config, cache);
  }
  agent.inventory = [];
  const causeLabelPl: Record<CauseOfDeath, string> = {
    starvation: 'głodu',
    hypothermia: 'wychłodzenia',
    old_age: 'podeszłego wieku',
    conflict: 'walki w osadzie',
    accident: 'nieszczęśliwego wypadku',
  };

  emitEvent(
    'death',
    cause === 'conflict' ? 4 : 3,
    [agent.id],
    [agent.name],
    `${agent.name} umiera w wieku ${Math.floor(agent.age)} lat z powodu ${causeLabelPl[cause]}.`,
    {
      causeOfDeath: cause,
      victimName: agent.name,
      populationAlive: aliveAfterDeath.length,
    },
  );

  for (const recipeId of agent.knownRecipes) {
    let someoneElseKnows = false;
    for (let i = 0; i < aliveAfterDeath.length; i++) {
      if (aliveAfterDeath[i]!.knownRecipes.includes(recipeId)) {
        someoneElseKnows = true;
        break;
      }
    }
    if (!someoneElseKnows) {
      if (state.biome.hasWrittenRecords && aliveAfterDeath.length > 0) {
        // Zapisane tabliczki chronią wiedzę przed utratą — ocalały może ją odczytać
        let archivist = aliveAfterDeath[0]!;
        for (let i = 1; i < aliveAfterDeath.length; i++) {
          if (aliveAfterDeath[i]!.curiosity > archivist.curiosity) {
            archivist = aliveAfterDeath[i]!;
          }
        }
        archivist.knownRecipes.push(recipeId);
        continue;
      }

      const record = trackers.discoveryByRecipeId.get(recipeId);
      if (record && record.isCurrentlyKnown) {
        record.isCurrentlyKnown = false;
        record.lostCount += 1;
        trackers.technologiesLostCount += 1;

        if (cache && catalog.getItemRoleById(record.itemId) === 'campfire') {
          cache.fireKnown = false;
          for (const d of state.discoveries) {
            if (d.isCurrentlyKnown && catalog.getItemRoleById(d.itemId) === 'campfire') {
              cache.fireKnown = true;
              break;
            }
          }
        }

        emitEvent(
          'knowledge_lost',
          record.tier >= 2 ? 5 : 4,
          [agent.id],
          [agent.name],
          `Wraz ze śmiercią ${agent.name} osada bezpowrotnie utraciła wiedzę o: ${record.itemNamePl}.`,
          {
            recipeId: record.recipe.id,
            itemId: record.itemId,
            itemNamePl: record.itemNamePl,
            tier: record.tier,
          },
        );
      }
    }
  }
}
