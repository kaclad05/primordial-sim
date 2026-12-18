import type {
  Agent,
  AgentTrait,
  BiomeResources,
  ChronicleEvent,
  ChronicleEventMetadata,
  ChronicleEventType,
  EventImportance,
  Gender,
  Season,
  WorldState,
} from '../types';
import { type TickCache, removeStoreAt } from './cache';
import type { MaterialCatalog } from './catalog';
import type { BalanceConfig } from './config';
import type { NameRegistry } from './names';
import type { SeededRNG } from './rng';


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
    archive: [],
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

