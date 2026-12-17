import type {
  Agent,
  ChronicleEventMetadata,
  ChronicleEventType,
  DiscoveryRecord,
  EventImportance,
  ICraftingEngine,
  Item,
  PhysicalAction,
  TechTier,
  WorldState,
} from '../types';
import type { BalanceConfig } from './config';
import type { SeededRNG } from './rng';
import {
  type MaterialCatalog,
  type SummaryTrackers,
  type TickCache,
  type ToolLookup,
  addStock,
  computeCampHeat,
  consumeAnyFireFuel,
  consumeCarbonFuel,
  consumeStock,
  degradeTool,
  ensureStoreBestToolsFresh,
  killAgent,
  propagateKnowledge,
  registerDiscoveryAndLearn,
  removeStoreAt,
  storeCraftedItem,
} from './world';

export type AgentAction =
  | 'eat'
  | 'warm_up'
  | 'rest'
  | 'hunt'
  | 'forage'
  | 'mine'
  | 'craft_known'
  | 'experiment';

export interface SimulationContext {
  state: WorldState;
  config: BalanceConfig;
  rng: SeededRNG;
  craftingEngine: ICraftingEngine;
  catalog: MaterialCatalog;
  trackers: SummaryTrackers;
  cache: TickCache;
  nextInstanceId: () => string;
  emitEvent: (
    type: ChronicleEventType,
    importance: EventImportance,
    involvedAgents: string[],
    involvedAgentNames: string[],
    description: string,
    metadata?: ChronicleEventMetadata,
  ) => void;
}

interface InputOrigin {
  item: Item;
  source: 'inventory' | 'communalStore' | 'stock';
  stockId?: string;
}

interface CraftCandidate {
  record: DiscoveryRecord;
  needScore: number;
  requiredHeat: number;
}

interface ExperimentCandidate {
  action: PhysicalAction;
  origins: InputOrigin[];
}

export interface PlannedDecision {
  action: AgentAction;
  craftRecipeId?: string;
}

function getBestToolCached(
  agent: Agent,
  state: WorldState,
  cache: TickCache,
  role: 'hunting' | 'woodcutting' | 'mining' | 'farming',
): ToolLookup | null {
  if (role === 'farming') {
    let best: ToolLookup | null = null;
    for (let i = 0; i < state.biome.communalStore.length; i++) {
      const item = state.biome.communalStore[i]!;
      const score = item.efficiency.farming ?? 1;
      if (score > 1 && (!best || score > best.score)) {
        best = { item, source: 'communalStore', index: i, score };
      }
    }
    for (let i = 0; i < agent.inventory.length; i++) {
      const item = agent.inventory[i]!;
      const score = item.efficiency.farming ?? 1;
      if (score > 1 && (!best || score > best.score)) {
        best = { item, source: 'inventory', index: i, score };
      }
    }
    return best;
  }
  if (cache.toolsDirty) {
    ensureStoreBestToolsFresh(state, cache);
  }
  let best = cache.storeBestTool[role];
  for (let i = 0; i < agent.inventory.length; i++) {
    const item = agent.inventory[i]!;
    const score = item.efficiency[role];
    if (score > 1 && (!best || score > best.score)) {
      best = { item, source: 'inventory', index: i, score };
    }
  }
  return best;
}

function countToolsAtOrAboveTierCached(cache: TickCache, minTier: TechTier): number {
  let total = 0;
  for (let t = minTier; t <= 5; t++) {
    total += (cache.aliveToolTierCounts[t] ?? 0) + (cache.storeToolTierCounts[t] ?? 0);
  }
  return total;
}

function hasAnyFoodAvailable(agent: Agent, cache: TickCache): boolean {
  if (cache.storeFoodCount > 0 || cache.stockFood > 0) return true;
  for (let i = 0; i < agent.inventory.length; i++) {
    const item = agent.inventory[i]!;
    if (item.efficiency.foodValue > 0 || item.properties.edibility > 0) return true;
  }
  return false;
}

function hasInputsAvailableFast(
  inputIds: string[],
  agent: Agent,
  state: WorldState,
  cache: TickCache,
): boolean {
  let usedStore0 = '';
  let usedStore0Count = 0;
  let usedStore1 = '';
  let usedStore1Count = 0;
  let usedInvMask = 0;
  let usedStock0 = '';
  let usedStock0Count = 0;
  let usedStock1 = '';
  let usedStock1Count = 0;

  for (let idx = 0; idx < inputIds.length; idx++) {
    const neededId = inputIds[idx]!;
    let satisfied = false;

    for (let j = 0; j < agent.inventory.length; j++) {
      if ((usedInvMask & (1 << j)) !== 0) continue;
      const item = agent.inventory[j]!;
      if (item.id === neededId && !item.traits.includes('garment')) {
        usedInvMask |= 1 << j;
        satisfied = true;
        break;
      }
    }
    if (satisfied) continue;

    const storeAvail = cache.storeCountsById.get(neededId) ?? 0;
    const storeUsed =
      (usedStore0 === neededId ? usedStore0Count : 0) +
      (usedStore1 === neededId ? usedStore1Count : 0);
    if (storeAvail - storeUsed > 0) {
      if (usedStore0 === '' || usedStore0 === neededId) {
        usedStore0 = neededId;
        usedStore0Count += 1;
      } else {
        usedStore1 = neededId;
        usedStore1Count += 1;
      }
      continue;
    }

    const stockAvail = state.biome.stocks[neededId] ?? 0;
    const stockUsed =
      (usedStock0 === neededId ? usedStock0Count : 0) +
      (usedStock1 === neededId ? usedStock1Count : 0);
    if (stockAvail - stockUsed > 0) {
      if (usedStock0 === '' || usedStock0 === neededId) {
        usedStock0 = neededId;
        usedStock0Count += 1;
      } else {
        usedStock1 = neededId;
        usedStock1Count += 1;
      }
      continue;
    }

    return false;
  }

  return true;
}

function assembleInputsByIds(
  inputIds: string[],
  agent: Agent,
  ctx: SimulationContext,
): InputOrigin[] | null {
  const { state, catalog, nextInstanceId } = ctx;
  const usedInv = new Set<Item>();
  const usedStore = new Set<Item>();
  const reservedStock = new Map<string, number>();
  const origins: InputOrigin[] = [];

  for (let i = 0; i < inputIds.length; i++) {
    const neededId = inputIds[i]!;
    const invItem = agent.inventory.find(
      (item) => item.id === neededId && !usedInv.has(item) && !item.traits.includes('garment'),
    );
    if (invItem) {
      usedInv.add(invItem);
      origins.push({ item: invItem, source: 'inventory' });
      continue;
    }

    const storeItem = state.biome.communalStore.find(
      (item) => item.id === neededId && !usedStore.has(item),
    );
    if (storeItem) {
      usedStore.add(storeItem);
      origins.push({ item: storeItem, source: 'communalStore' });
      continue;
    }

    const availableStock = (state.biome.stocks[neededId] ?? 0) - (reservedStock.get(neededId) ?? 0);
    if (availableStock > 0) {
      const created = catalog.createStockItem(neededId, nextInstanceId);
      if (created) {
        reservedStock.set(neededId, (reservedStock.get(neededId) ?? 0) + 1);
        origins.push({ item: created, source: 'stock', stockId: neededId });
        continue;
      }
    }

    return null;
  }

  return origins;
}

function consumeOrigins(
  origins: InputOrigin[],
  consumedIndices: number[],
  agent: Agent,
  ctx: SimulationContext,
): void {
  const { state, cache } = ctx;
  let usedMask = 0;
  for (let i = 0; i < consumedIndices.length; i++) {
    const idx = consumedIndices[i]!;
    if ((usedMask & (1 << idx)) !== 0) continue;
    usedMask |= 1 << idx;
    const origin = origins[idx];
    if (!origin) continue;
    if (origin.source === 'inventory') {
      const pos = agent.inventory.indexOf(origin.item);
      if (pos >= 0) agent.inventory.splice(pos, 1);
    } else if (origin.source === 'communalStore') {
      const pos = state.biome.communalStore.indexOf(origin.item);
      if (pos >= 0) removeStoreAt(state, pos, cache);
    } else if (origin.source === 'stock' && origin.stockId) {
      consumeStock(state, origin.stockId, 1);
    }
  }
}

function scoreKnownRecipeNeed(
  record: DiscoveryRecord,
  agent: Agent,
  aliveCount: number,
  totalFood: number,
  rawMeatTotal: number,
  woodTotal: number,
  garmentsCount: number,
  hasCarbon: boolean,
  shelterTarget: number,
  ctx: SimulationContext,
): number {
  const { state, catalog, cache } = ctx;
  const role = catalog.getItemRoleById(record.itemId);
  const inStoreCount = cache.storeCountsById.get(record.itemId) ?? 0;

  switch (role) {
    case 'campfire':
      return state.biome.activeFireTicks === 0 ? 90 : 0;
    case 'kiln':
      return !state.biome.hasKiln ? 78 : 0;
    case 'shelter':
      return state.biome.shelterCount < shelterTarget ? 68 : 0;
    case 'cooked_food':
      if (inStoreCount < aliveCount * 2 && (rawMeatTotal > 0 || totalFood < aliveCount * 2.5)) {
        return 58 + (agent.hunger > 45 ? 16 : 0);
      }
      return 0;
    case 'garment':
      if (garmentsCount < aliveCount) {
        return 52 + (state.season === 'winter' || state.season === 'autumn' ? 24 : 0);
      }
      return 0;
    case 'hafted_tool': {
      const toolsAtOrAboveTier = countToolsAtOrAboveTierCached(cache, record.tier);
      return toolsAtOrAboveTier < Math.ceil(aliveCount * 0.7) ? 54 + record.tier * 6 : 0;
    }
    case 'blade_head':
      return inStoreCount < 2 ? 48 + record.tier * 4 : 0;
    case 'refined_metal':
      return inStoreCount < 3 ? 54 + record.tier * 5 : 0;
    case 'carbon_fuel':
      return !hasCarbon || (inStoreCount < 4 && woodTotal > 10) ? 51 : 0;
    case 'container':
      return inStoreCount < 2 ? 49 : 0;
    case 'bound_haft':
      return inStoreCount < 3 ? 44 : 0;
    default:
      if (record.itemId === 'tinder' && state.biome.activeFireTicks === 0 && inStoreCount < 2) {
        return 85;
      }
      if (
        (record.itemId === 'shaped_clay' || record.itemId === 'leather_bellows') &&
        !state.biome.hasKiln &&
        inStoreCount < 1
      ) {
        return 62;
      }
      return inStoreCount < 2 ? 36 + record.tier * 4 : 0;
  }
}

function evaluateBestKnownCraft(
  agent: Agent,
  ctx: SimulationContext,
  aliveCount: number,
  availableHeat: number,
): CraftCandidate | null {
  if (agent.knownRecipes.length === 0) return null;

  const { state, trackers, cache } = ctx;
  const totalFood = cache.stockFood + cache.storeFoodCount;
  const rawMeatTotal = cache.stockRawMeat;
  const woodTotal = cache.stockWood;
  const garmentsCount = cache.aliveGarmentCount + cache.storeGarmentCount;
  const hasCarbon = cache.stockCoal > 0 || cache.storeCarbonFuelCount > 0;
  const shelterTarget = Math.ceil(aliveCount / 3);

  let best: CraftCandidate | null = null;

  for (let i = 0; i < agent.knownRecipes.length; i++) {
    const recipeId = agent.knownRecipes[i]!;
    const record = trackers.discoveryByRecipeId.get(recipeId);
    if (!record) continue;
    const { recipe } = record;
    if (recipe.requiredHeat > availableHeat) continue;

    const needScore = scoreKnownRecipeNeed(
      record,
      agent,
      aliveCount,
      totalFood,
      rawMeatTotal,
      woodTotal,
      garmentsCount,
      hasCarbon,
      shelterTarget,
      ctx,
    );
    if (needScore <= 0 || (best && needScore <= best.needScore)) continue;
    if (!hasInputsAvailableFast(recipe.inputIds, agent, state, cache)) continue;

    best = {
      record,
      needScore,
      requiredHeat: recipe.requiredHeat,
    };
  }

  return best;
}

function computeAvailableHeatForCrafting(
  state: WorldState,
  catalog: MaterialCatalog,
  config: BalanceConfig,
  cache: TickCache,
): number {
  if (state.biome.activeFireTicks <= 0) {
    return 0;
  }
  return computeCampHeat(state, catalog, config, cache);
}

export function planAgentDecision(
  agent: Agent,
  ctx: SimulationContext,
  aliveCount: number,
): PlannedDecision {
  const { state, config, rng, catalog, trackers, cache } = ctx;

  const availableHeat = computeAvailableHeatForCrafting(state, catalog, config, cache);
  const totalFood = cache.stockFood + cache.storeFoodCount;
  const totalFuel = cache.stockWood + cache.stockCoal + cache.storeCarbonFuelCount;
  const isChild = agent.age < 10;

  let eatScore = 0;
  let warmUpScore = 0;
  let restScore = 0;
  let forageScore = 0;
  let huntScore = 0;
  let mineScore = 0;
  let craftScore = 0;
  let experimentScore = 0;

  // 1. EAT (0 = full, 100 = starvation death)
  if (hasAnyFoodAvailable(agent, cache)) {
    if (agent.hunger >= 75) {
      eatScore = 102 + (agent.hunger - 75);
    } else if (agent.hunger >= 50) {
      eatScore = 55 + (agent.hunger - 50) * 1.6;
    } else if (agent.hunger >= 30) {
      eatScore = 22 + (agent.hunger - 30) * 1.2;
    } else {
      eatScore = 4;
    }
  }

  // 2. WARM UP (100 = warm, 0 = hypothermia death)
  let knowsFire = false;
  for (let i = 0; i < agent.knownRecipes.length; i++) {
    const rec = trackers.discoveryByRecipeId.get(agent.knownRecipes[i]!);
    if (rec && catalog.getItemRoleById(rec.itemId) === 'campfire') {
      knowsFire = true;
      break;
    }
  }
  const canRelight = state.biome.activeFireTicks === 0 && knowsFire && totalFuel > 0;
  const fireNeedsTending =
    state.biome.activeFireTicks === 1 && state.temperature < 14 && totalFuel > 0;

  if (agent.warmth < 25) {
    warmUpScore = 96 + (25 - agent.warmth) * 1.5;
  } else if (agent.warmth < 55) {
    warmUpScore = 44 + (55 - agent.warmth) * 1.3;
  } else if (state.temperature < 6 && canRelight) {
    warmUpScore = 72;
  } else if (fireNeedsTending) {
    warmUpScore = 46;
  } else if (agent.warmth < 72 && state.temperature < 0 && state.biome.activeFireTicks > 0) {
    warmUpScore = 32;
  }

  // 3. REST (100 = rested, 0 = exhausted)
  if (agent.energy < 20) {
    restScore = 86 + (20 - agent.energy);
  } else if (agent.energy < 40) {
    restScore = 38 + (40 - agent.energy) * 1.7;
  } else if (agent.health < 45 && agent.hunger < 55 && agent.warmth > 45) {
    restScore = 48;
  } else {
    restScore = 6;
  }

  // 4. FORAGE
  {
    let fs = 24;
    if (totalFood < aliveCount * 2.2) fs += 36;
    if (totalFuel < aliveCount * 2) fs += 24;
    if (cache.stockVine < 4 || cache.stockStone < 4) fs += 14;
    if (state.season === 'spring' || state.season === 'summer') fs += 12;
    if (state.season === 'winter') fs -= 10;
    if (agent.traits.includes('gatherer')) fs += 22;
    if (agent.traits.includes('resilient')) fs += 5;
    const woodTool = getBestToolCached(agent, state, cache, 'woodcutting');
    if (woodTool) fs += (woodTool.score - 1) * 7;
    if (agent.energy < 25) fs -= 24;
    forageScore = Math.max(0, fs);
  }

  // 5. HUNT
  if (!isChild) {
    let hs = 26;
    if (totalFood < aliveCount * 2.4) hs += state.season === 'winter' ? 44 : 32;
    if ((state.season === 'autumn' || state.season === 'winter') && cache.stockHide < 4) {
      hs += 14;
    }
    if (agent.traits.includes('hunter')) hs += 26;
    if (agent.traits.includes('cooperative')) hs += 7;
    const huntTool = getBestToolCached(agent, state, cache, 'hunting');
    if (huntTool) hs += (huntTool.score - 1) * 14;
    if (state.season === 'winter') hs -= 6;
    if (agent.energy < 30 || agent.health < 35) hs -= 28;
    huntScore = Math.max(0, hs);
  }

  // 6. MINE
  if (!isChild) {
    let ms = 14;
    if (totalFood >= aliveCount * 1.2 || agent.hunger < 55) ms += 12;
    if (cache.stockClay < 4) ms += 12;
    if (cache.fireKnown && cache.stockClay < 4) ms += 18;
    if (state.biome.hasKiln && (cache.stockOre < 5 || cache.stockCoal < 3)) ms += 24;
    if (state.discoveries.length >= 2) ms += 10;
    const mineTool = getBestToolCached(agent, state, cache, 'mining');
    if (mineTool) ms += (mineTool.score - 1) * 14;
    if (agent.hunger > 65 || agent.energy < 30) ms -= 28;
    mineScore = Math.max(0, ms);
  }

  // 7. CRAFT KNOWN
  let chosenCraftRecipeId: string | undefined;
  if (!isChild && agent.energy > 18 && agent.knownRecipes.length > 0 && eatScore < 98) {
    const candidate = evaluateBestKnownCraft(agent, ctx, aliveCount, availableHeat);
    if (candidate) {
      chosenCraftRecipeId = candidate.record.recipe.id;
      craftScore =
        candidate.needScore +
        (agent.traits.includes('inventive') ? 8 : 0) +
        (agent.traits.includes('mentor') ? 4 : 0);
    }
  }

  // 8. EXPERIMENT
  if (!isChild && config.experimentBaseChance > 0 && eatScore < 98) {
    const winterDesperation =
      !cache.fireKnown && state.temperature <= config.winterColdDesperationTemp
        ? config.winterColdDesperationBonus
        : 0;

    if ((agent.hunger < 68 && agent.energy > 22 && agent.health > 32) || winterDesperation > 0) {
      let es = config.experimentBaseChance * 100 + agent.curiosity * 2.5 + winterDesperation;
      if (agent.traits.includes('inventive')) es += config.inventiveExperimentBonus;
      if (agent.knownRecipes.length < 2 && state.discoveries.length < 3) es += 2;
      if (agent.hunger < 45 && agent.warmth > 55) es += 5;
      if (state.biome.hasKiln && state.highestTierReached < 5) es += 5;
      if (state.highestTierReached >= 5 && agent.knownRecipes.length >= 5) es -= 14;
      if (
        config.experimentBaseChance < 0.25 &&
        agent.lastDiscoveryTick !== undefined &&
        state.totalTicks - agent.lastDiscoveryTick < 4
      ) {
        es -= 12;
      }
      experimentScore = Math.max(0, es);
    }
  }

  let bestAction: AgentAction = 'forage';
  let bestScore = Number.NEGATIVE_INFINITY;
  if (eatScore > 0) {
    const t = eatScore + rng.range(0, 4.5);
    if (t > bestScore) { bestScore = t; bestAction = 'eat'; }
  }
  if (warmUpScore > 0) {
    const t = warmUpScore + rng.range(0, 4.5);
    if (t > bestScore) { bestScore = t; bestAction = 'warm_up'; }
  }
  if (restScore > 0) {
    const t = restScore + rng.range(0, 4.5);
    if (t > bestScore) { bestScore = t; bestAction = 'rest'; }
  }
  if (huntScore > 0) {
    const t = huntScore + rng.range(0, 4.5);
    if (t > bestScore) { bestScore = t; bestAction = 'hunt'; }
  }
  if (forageScore > 0) {
    const t = forageScore + rng.range(0, 4.5);
    if (t > bestScore) { bestScore = t; bestAction = 'forage'; }
  }
  if (mineScore > 0) {
    const t = mineScore + rng.range(0, 4.5);
    if (t > bestScore) { bestScore = t; bestAction = 'mine'; }
  }
  if (craftScore > 0) {
    const t = craftScore + rng.range(0, 4.5);
    if (t > bestScore) { bestScore = t; bestAction = 'craft_known'; }
  }
  if (experimentScore > 0) {
    const t = experimentScore + rng.range(0, 4.5);
    if (t > bestScore) { bestScore = t; bestAction = 'experiment'; }
  }

  return bestAction === 'craft_known'
    ? { action: bestAction, craftRecipeId: chosenCraftRecipeId }
    : { action: bestAction };
}

function eatBestFoodOnce(agent: Agent, ctx: SimulationContext): boolean {
  const { state, config, catalog, cache } = ctx;

  let bestInvIdx = -1;
  let bestInvVal = 0;
  for (let i = 0; i < agent.inventory.length; i++) {
    const val = agent.inventory[i]!.efficiency.foodValue;
    if (val > bestInvVal) {
      bestInvVal = val;
      bestInvIdx = i;
    }
  }

  let bestStoreIdx = -1;
  let bestStoreVal = 0;
  if (cache.storeFoodCount > 0) {
    for (let i = 0; i < state.biome.communalStore.length; i++) {
      const val = state.biome.communalStore[i]!.efficiency.foodValue;
      if (val > bestStoreVal) {
        bestStoreVal = val;
        bestStoreIdx = i;
      }
    }
  }

  let bestStockId: string | null = null;
  let bestStockVal = 0;
  for (let i = 0; i < catalog.plantFoodIds.length; i++) {
    const id = catalog.plantFoodIds[i]!;
    if ((state.biome.stocks[id] ?? 0) <= 0) continue;
    const sample = catalog.getSampleItem(id);
    const val = sample?.efficiency.foodValue ?? config.fallbackBerriesFoodValue;
    if (val > bestStockVal) {
      bestStockVal = val;
      bestStockId = id;
    }
  }
  for (let i = 0; i < catalog.fleshIds.length; i++) {
    const id = catalog.fleshIds[i]!;
    if ((state.biome.stocks[id] ?? 0) <= 0) continue;
    const sample = catalog.getSampleItem(id);
    const val = sample?.efficiency.foodValue ?? 26;
    if (val > bestStockVal) {
      bestStockVal = val;
      bestStockId = id;
    }
  }

  const maxVal = Math.max(bestInvVal, bestStoreVal, bestStockVal);
  if (maxVal <= 0) return false;

  if (bestInvVal >= bestStoreVal && bestInvVal >= bestStockVal && bestInvIdx >= 0) {
    agent.inventory.splice(bestInvIdx, 1);
    agent.hunger = Math.max(0, agent.hunger - bestInvVal);
    return true;
  }

  if (bestStoreVal >= bestStockVal && bestStoreIdx >= 0) {
    removeStoreAt(state, bestStoreIdx, cache);
    agent.hunger = Math.max(0, agent.hunger - bestStoreVal);
    return true;
  }

  if (bestStockId && consumeStock(state, bestStockId, 1)) {
    agent.hunger = Math.max(0, agent.hunger - bestStockVal);
    if (bestStockId === 'meat') {
      agent.health = Math.max(1, agent.health - 3);
    }
    return true;
  }

  return false;
}

function sameMultisetIds(recipeIds: string[], origins: InputOrigin[]): boolean {
  const n = recipeIds.length;
  if (n !== origins.length) return false;
  if (n === 1) return recipeIds[0] === origins[0]!.item.id;
  if (n === 2) {
    const a0 = recipeIds[0]!;
    const a1 = recipeIds[1]!;
    const b0 = origins[0]!.item.id;
    const b1 = origins[1]!.item.id;
    return (a0 === b0 && a1 === b1) || (a0 === b1 && a1 === b0);
  }
  let usedMask = 0;
  for (let i = 0; i < n; i++) {
    const id = recipeIds[i]!;
    let matched = false;
    for (let j = 0; j < n; j++) {
      if ((usedMask & (1 << j)) === 0 && origins[j]!.item.id === id) {
        usedMask |= 1 << j;
        matched = true;
        break;
      }
    }
    if (!matched) return false;
  }
  return true;
}

function agentKnowsCombo(
  agent: Agent,
  action: PhysicalAction,
  origins: InputOrigin[],
  trackers: SummaryTrackers,
): boolean {
  for (let i = 0; i < agent.knownRecipes.length; i++) {
    const rec = trackers.discoveryByRecipeId.get(agent.knownRecipes[i]!);
    if (!rec) continue;
    if (rec.recipe.action !== action || rec.recipe.inputIds.length !== origins.length) continue;
    if (sameMultisetIds(rec.recipe.inputIds, origins)) return true;
  }
  return false;
}

function hasEnoughStocksForOrigins(origins: InputOrigin[], state: WorldState): boolean {
  if (origins.length <= 1) return true;
  for (let i = 0; i < origins.length; i++) {
    const oi = origins[i]!;
    if (oi.source === 'stock' && oi.stockId) {
      let needed = 1;
      for (let j = i + 1; j < origins.length; j++) {
        if (origins[j]!.stockId === oi.stockId) needed += 1;
      }
      if (needed > (state.biome.stocks[oi.stockId] ?? 0)) return false;
    }
  }
  return true;
}

function pickExperimentCandidate(
  agent: Agent,
  ctx: SimulationContext,
  availableHeat: number,
): ExperimentCandidate | null {
  const { state, rng, catalog, trackers, cache, nextInstanceId } = ctx;

  const seenIds = new Set<string>();
  const availableItems: InputOrigin[] = [];
  const lithics: InputOrigin[] = [];
  const woods: InputOrigin[] = [];
  const fibers: InputOrigin[] = [];
  const rawFibers: InputOrigin[] = [];
  const clays: InputOrigin[] = [];
  const fleshes: InputOrigin[] = [];
  const plants: InputOrigin[] = [];
  const hides: InputOrigin[] = [];
  const ores: InputOrigin[] = [];
  const cupreousOres: InputOrigin[] = [];
  const stannicOres: InputOrigin[] = [];
  const metals: InputOrigin[] = [];
  const cupreousMetals: InputOrigin[] = [];
  const stannicMetals: InputOrigin[] = [];
  const bladeHeads: InputOrigin[] = [];
  const shafts: InputOrigin[] = [];
  const containers: InputOrigin[] = [];
  const fuels: InputOrigin[] = [];
  const bones: InputOrigin[] = [];
  const grains: InputOrigin[] = [];
  const sands: InputOrigin[] = [];
  const flours: InputOrigin[] = [];
  const herbsPool: InputOrigin[] = [];
  const tinders: InputOrigin[] = [];
  const shapedClays: InputOrigin[] = [];
  const bellowsPool: InputOrigin[] = [];
  const curedHides: InputOrigin[] = [];
  const doughs: InputOrigin[] = [];
  const dressedStones: InputOrigin[] = [];
  const mortars: InputOrigin[] = [];
  const wheels: InputOrigin[] = [];
  const whetstones: InputOrigin[] = [];
  const styluses: InputOrigin[] = [];
  const tablets: InputOrigin[] = [];
  const ironBlooms: InputOrigin[] = [];
  const milks: InputOrigin[] = [];

  const registerOrigin = (origin: InputOrigin): void => {
    availableItems.push(origin);
    const { traits, properties, id } = origin.item;
    if (traits.includes('lithic')) lithics.push(origin);
    if (traits.includes('ligneous')) woods.push(origin);
    if (traits.includes('fibrous') || traits.includes('bound_haft')) fibers.push(origin);
    if (traits.includes('fibrous')) rawFibers.push(origin);
    if (traits.includes('mineral_clay')) clays.push(origin);
    if (traits.includes('organic_flesh')) fleshes.push(origin);
    if (traits.includes('organic_plant')) plants.push(origin);
    if (traits.includes('hide')) hides.push(origin);
    if (traits.includes('osseous') && !traits.includes('blade_head')) bones.push(origin);
    if (traits.includes('grain') && !traits.includes('preserved_food')) grains.push(origin);
    if (id === 'flour') flours.push(origin);
    if (id === 'bread_dough') doughs.push(origin);
    if (id === 'shaped_clay') shapedClays.push(origin);
    if (id === 'cured_hide') curedHides.push(origin);
    if (id === 'dressed_stone') dressedStones.push(origin);
    if (id === 'lime_mortar') mortars.push(origin);
    if (id === 'wooden_wheel') wheels.push(origin);
    if (id === 'whetstone') whetstones.push(origin);
    if (id === 'stylus') styluses.push(origin);
    if (id === 'clay_tablet') tablets.push(origin);
    if (id === 'iron_bloom') ironBlooms.push(origin);
    if (id === 'milk') milks.push(origin);
    if (traits.includes('bellows')) bellowsPool.push(origin);
    if (properties.flammability >= 8.5 && !traits.includes('thermal_source')) tinders.push(origin);
    if (traits.includes('siliceous')) sands.push(origin);
    if (traits.includes('medicinal') && id === 'herbs') herbsPool.push(origin);
    if (traits.includes('metallic_ore')) {
      ores.push(origin);
      if (traits.includes('cupreous')) cupreousOres.push(origin);
      if (traits.includes('stannic')) stannicOres.push(origin);
    }
    if (traits.includes('refined_metal')) {
      metals.push(origin);
      if (!traits.includes('blade_head')) {
        if (traits.includes('cupreous')) cupreousMetals.push(origin);
        if (traits.includes('stannic')) stannicMetals.push(origin);
      }
    }
    if (traits.includes('blade_head') || (traits.includes('lithic') && properties.sharpness >= 3)) {
      bladeHeads.push(origin);
    }
    if (traits.includes('shaft') || traits.includes('ligneous')) shafts.push(origin);
    if (traits.includes('container')) containers.push(origin);
    if (traits.includes('carbon_fuel')) fuels.push(origin);
  };

  for (const stockId in state.biome.stocks) {
    if ((state.biome.stocks[stockId] ?? 0) <= 0 || seenIds.has(stockId)) continue;
    const sample = catalog.getSampleItem(stockId);
    if (sample) {
      seenIds.add(stockId);
      registerOrigin({ item: sample, source: 'stock', stockId });
    }
  }
  for (let i = 0; i < state.biome.communalStore.length; i++) {
    const item = state.biome.communalStore[i]!;
    if (!seenIds.has(item.id)) {
      seenIds.add(item.id);
      registerOrigin({ item, source: 'communalStore' });
    }
  }
  for (let i = 0; i < agent.inventory.length; i++) {
    const item = agent.inventory[i]!;
    if (!item.traits.includes('garment') && !seenIds.has(item.id)) {
      seenIds.add(item.id);
      registerOrigin({ item, source: 'inventory' });
    }
  }

  if (availableItems.length === 0) return null;

  const tryAccept = (
    action: PhysicalAction,
    rawOrigins: InputOrigin[],
  ): ExperimentCandidate | null => {
    if (!hasEnoughStocksForOrigins(rawOrigins, state)) return null;
    if (agentKnowsCombo(agent, action, rawOrigins, trackers)) return null;

    const materialized: InputOrigin[] = [];
    for (let i = 0; i < rawOrigins.length; i++) {
      const o = rawOrigins[i]!;
      if (o.source === 'stock' && o.stockId) {
        const realItem = catalog.createStockItem(o.stockId, nextInstanceId);
        if (!realItem) return null;
        materialized.push({ item: realItem, source: 'stock', stockId: o.stockId });
      } else {
        materialized.push(o);
      }
    }
    return { action, origins: materialized };
  };

  // Try up to 2 attempts so already-known recipes don't stall, while avoiding multi-roll Year-1 fire guarantees
  for (let attempt = 0; attempt < 2; attempt++) {
    // Gradual fire discovery when unknown (scales with experimentBaseChance and winter cold desperation)
    const isColdDesperate = state.temperature <= ctx.config.winterColdDesperationTemp;
    const fireTryChance = Math.min(
      0.92,
      ctx.config.experimentBaseChance * 1.35 + (isColdDesperate ? 0.22 : 0),
    );
    const isLegacyMock = !catalog.baseById.has('herbs');
    if (!cache.fireKnown && rng.chance(fireTryChance)) {
      if (tinders.length > 0) {
        if (lithics.length > 0 && (woods.length === 0 || rng.chance(0.55))) {
          const res = tryAccept('strike', [rng.pick(lithics), rng.pick(tinders)]);
          if (res) return res;
        }
        if (woods.length > 0) {
          const res = tryAccept('rub', [rng.pick(tinders), rng.pick(woods)]);
          if (res) return res;
        }
      }
      if (isLegacyMock) {
        if (woods.length > 0 && (lithics.length === 0 || rng.chance(0.55))) {
          const res = tryAccept('rub', [rng.pick(woods), rng.pick(woods)]);
          if (res) return res;
        }
        if (lithics.length > 0 && woods.length > 0) {
          const res = tryAccept('strike', [rng.pick(lithics), rng.pick(woods)]);
          if (res) return res;
        }
      }
      const lightWoods = woods.filter((w) => w.item.properties.weight <= 3);
      if (lightWoods.length > 0 && rawFibers.length > 0) {
        const res = tryAccept('rub', [rng.pick(lightWoods), rng.pick(rawFibers)]);
        if (res) return res;
      }
      if (woods.length > 0 && rawFibers.length > 0) {
        const res = tryAccept('rub', [rng.pick(woods), rng.pick(rawFibers)]);
        if (res) return res;
      }
    }

    // High-heat metallurgy (smelting & alloying & forging & Tier 5 glass/masonry/cart/writing)
    if (state.biome.hasKiln && availableHeat >= 6.5 && rng.chance(0.55)) {
      const hasBronze = ctx.trackers.bronzeDiscoveredYear !== undefined;
      if (ironBlooms.length > 0 && fuels.length > 0 && rng.chance(0.65)) {
        const res = tryAccept('smelt', [rng.pick(ironBlooms), rng.pick(fuels)]);
        if (res) return res;
      }
      if (hasBronze && sands.length > 0 && rng.chance(0.3)) {
        const sand = rng.pick(sands);
        const res =
          availableHeat < 9 && fuels.length > 0
            ? tryAccept('smelt', [sand, rng.pick(fuels)])
            : tryAccept('smelt', [sand]);
        if (res) return res;
      }
      if (cupreousMetals.length > 0 && stannicMetals.length > 0 && rng.chance(0.75)) {
        const res = tryAccept('smelt', [rng.pick(cupreousMetals), rng.pick(stannicMetals)]);
        if (res) return res;
      }
      if (isLegacyMock && cupreousOres.length > 0 && stannicOres.length > 0 && rng.chance(hasBronze ? 0.65 : 0.95)) {
        const res = tryAccept('smelt', [rng.pick(cupreousOres), rng.pick(stannicOres)]);
        if (res) return res;
      }
      const preBronzeOres = [...cupreousOres, ...stannicOres];
      const deepOres = ores.filter((o) => o.item.traits.includes('ferrous'));
      const orePool =
        hasBronze && deepOres.length > 0 && rng.chance(0.65)
          ? deepOres
          : !hasBronze && preBronzeOres.length > 0 && rng.chance(0.75)
            ? preBronzeOres
            : state.highestTierReached >= 3 || preBronzeOres.length === 0
              ? ores
              : preBronzeOres;
      if (orePool.length > 0) {
        const oreA = rng.pick(orePool);
        if (availableHeat < 9 && fuels.length > 0) {
          const res = tryAccept('smelt', [oreA, rng.pick(fuels)]);
          if (res) return res;
        }
        const res = tryAccept('smelt', [oreA]);
        if (res) return res;
      }
    }

    if (metals.length > 0 && rng.chance(0.45)) {
      const m = rng.pick(metals);
      const metalBlades = metals.filter((item) => item.item.traits.includes('blade_head'));
      const blade = metalBlades.length > 0 ? rng.pick(metalBlades) : m;
      if (ctx.trackers.bronzeDiscoveredYear !== undefined && catalog.baseById.has('quartz_sand')) {
        if (wheels.length > 0 && rng.chance(0.45)) {
          const w = rng.pick(wheels);
          const res = tryAccept('bind', [w, w, m]);
          if (res) return res;
        }
        if (woods.length > 0 && rng.chance(0.35)) {
          const heavyWoods = woods.filter((w) => w.item.properties.weight >= 4);
          if (heavyWoods.length > 0) {
            const res = tryAccept('strike', [rng.pick(heavyWoods), blade]);
            if (res) return res;
          }
        }
        if (lithics.length > 0 && rng.chance(0.35)) {
          const res = tryAccept('strike', [rng.pick(lithics), blade]);
          if (res) return res;
        }
        if (whetstones.length > 0 && rng.chance(0.35)) {
          const res = tryAccept('strike', [m, rng.pick(whetstones)]);
          if (res) return res;
        }
      }
      const res =
        lithics.length > 0 && rng.chance(0.6)
          ? tryAccept('strike', [m, rng.pick(lithics)])
          : tryAccept('strike', [m]);
      if (res) return res;
    }

    // Medium-heat pyrolysis, ceramics, kiln, cooking, food preservation, granary
    if (availableHeat > 0 && rng.chance(0.6)) {
      if (!state.biome.hasKiln && isLegacyMock && lithics.length > 0 && rng.chance(0.6)) {
        if (containers.length > 0 && rng.chance(0.65)) {
          const res = tryAccept('heat', [rng.pick(containers), rng.pick(lithics)]);
          if (res) return res;
        }
        if (clays.length > 0) {
          const res = tryAccept('heat', [rng.pick(clays), rng.pick(lithics)]);
          if (res) return res;
        }
      } else if (!state.biome.hasKiln && !isLegacyMock && rng.chance(0.7)) {
        if (containers.length > 0 && bellowsPool.length > 0) {
          const res = tryAccept('heat', [rng.pick(containers), rng.pick(bellowsPool)]);
          if (res) return res;
        }
        if (shapedClays.length > 0) {
          const res = tryAccept('heat', [rng.pick(shapedClays)]);
          if (res) return res;
        }
        if (clays.length > 0 && woods.length > 0 && containers.length === 0) {
          const res = tryAccept('rub', [rng.pick(clays), rng.pick(woods)]);
          if (res) return res;
        }
        if (curedHides.length > 0 && woods.length > 0 && bellowsPool.length === 0) {
          const heavyWoods = woods.filter((w) => w.item.properties.weight >= 4);
          if (heavyWoods.length > 0) {
            const res = tryAccept('bind', [rng.pick(curedHides), rng.pick(heavyWoods)]);
            if (res) return res;
          }
        }
        if (hides.length > 0 && lithics.length > 0 && curedHides.length === 0) {
          const res = tryAccept('rub', [rng.pick(hides), rng.pick(lithics)]);
          if (res) return res;
        }
      }
      if (
        catalog.baseById.has('wild_grain') &&
        containers.length > 0 &&
        woods.length > 0 &&
        rng.chance(0.35)
      ) {
        const heavyWoods = woods.filter((w) => w.item.properties.weight >= 4);
        if (heavyWoods.length > 0) {
          const res = tryAccept('bind', [rng.pick(containers), rng.pick(heavyWoods)]);
          if (res) return res;
        }
      }
      const hasPreservation = catalog.baseById.has('wild_grain');
      const maxBranch = doughs.length > 0 ? 5 : hasPreservation ? 4 : 3;
      const branch = rng.int(0, maxBranch);
      if (branch === 0 && (isLegacyMock ? clays.length > 0 : shapedClays.length > 0)) {
        const res = tryAccept('heat', [rng.pick(isLegacyMock ? clays : shapedClays)]);
        if (res) return res;
      } else if (branch === 1 && woods.length > 0) {
        const res = tryAccept('heat', [rng.pick(woods)]);
        if (res) return res;
      } else if (branch === 2 && fleshes.length > 0) {
        if (hasPreservation && rng.chance(0.45)) {
          const res = tryAccept('heat', [rng.pick(fleshes)]);
          if (res) return res;
        }
        if (containers.length > 0 && plants.length > 0 && rng.chance(0.5)) {
          const res = tryAccept('cook', [rng.pick(fleshes), rng.pick(plants), rng.pick(containers)]);
          if (res) return res;
        }
        const res =
          plants.length > 0 && rng.chance(0.4)
            ? tryAccept('cook', [rng.pick(fleshes), rng.pick(plants)])
            : tryAccept('cook', [rng.pick(fleshes)]);
        if (res) return res;
      } else if (branch === 5 && doughs.length > 0) {
        const res = tryAccept('cook', [rng.pick(doughs)]);
        if (res) return res;
      } else if (branch === 4 && plants.length > 0) {
        if (herbsPool.length > 0 && containers.length > 0 && rng.chance(0.45)) {
          const res = tryAccept('cook', [rng.pick(herbsPool), rng.pick(containers)]);
          if (res) return res;
        }
        const res = tryAccept('heat', [rng.pick(plants)]);
        if (res) return res;
      } else if (clays.length > 0 && state.biome.hasKiln && rng.chance(0.35)) {
        const res = tryAccept('heat', [rng.pick(clays)]);
        if (res) return res;
      } else if (sands.length > 0 && state.biome.hasKiln && rng.chance(0.25)) {
        const res = tryAccept('heat', [rng.pick(sands)]);
        if (res) return res;
      }
    }

    // Cold / mechanical crafting (stone/bone tools, bow, flour, masonry, cordage, garments, shelter)
    const hasExtraMech =
      !isLegacyMock &&
      (grains.length > 0 ||
        bones.length > 0 ||
        clays.length > 0 ||
        flours.length > 0 ||
        (state.highestTierReached >= 3 && catalog.baseById.has('quartz_sand')));
    const mech = rng.int(0, hasExtraMech ? 12 : 5);
    if (mech === 0 && bladeHeads.length > 0 && shafts.length > 0 && fibers.length > 0) {
      const res = tryAccept('bind', [rng.pick(bladeHeads), rng.pick(shafts), rng.pick(fibers)]);
      if (res) return res;
    } else if (mech === 1 && hides.length > 0 && fibers.length > 0) {
      const res = tryAccept('bind', [rng.pick(hides), rng.pick(fibers)]);
      if (res) return res;
    } else if (mech === 2 && woods.length > 0 && fibers.length > 0) {
      const res = tryAccept('bind', [rng.pick(woods), rng.pick(woods), rng.pick(fibers)]);
      if (res) return res;
    } else if (mech === 3 && rawFibers.length > 0) {
      const res = tryAccept('rub', [rng.pick(rawFibers), rng.pick(rawFibers)]);
      if (res) return res;
    } else if (mech === 4 && lithics.length > 0) {
      const res = rng.chance(0.75)
        ? tryAccept('strike', [rng.pick(lithics), rng.pick(lithics)])
        : tryAccept('strike', [rng.pick(lithics)]);
      if (res) return res;
    } else if (mech === 5 && woods.length > 0) {
      if (isLegacyMock) {
        if (rng.chance(0.28 + ctx.config.experimentBaseChance * 0.7)) {
          const res = tryAccept('rub', [rng.pick(woods), rng.pick(woods)]);
          if (res) return res;
        }
      } else if (rawFibers.length > 0) {
        const res = tryAccept('rub', [rng.pick(woods), rng.pick(rawFibers)]);
        if (res) return res;
      }
    } else if (mech === 6 && grains.length > 0 && lithics.length > 0) {
      const res = tryAccept('rub', [rng.pick(grains), rng.pick(lithics)]);
      if (res) return res;
    } else if (mech === 7 && bones.length > 0 && lithics.length > 0) {
      const heavyWoods = woods.filter((w) => w.item.properties.weight >= 4);
      if (heavyWoods.length > 0 && rng.chance(0.35)) {
        const res = tryAccept('bind', [rng.pick(heavyWoods), rng.pick(bones)]);
        if (res) return res;
      }
      if (bladeHeads.length > 0 && fibers.length > 0 && rng.chance(0.45)) {
        const res = tryAccept('bind', [rng.pick(bladeHeads), rng.pick(bones), rng.pick(fibers)]);
        if (res) return res;
      }
      const res = tryAccept('strike', [rng.pick(bones), rng.pick(lithics)]);
      if (res) return res;
    } else if (mech === 8) {
      if (clays.length > 0 && woods.length > 0 && rng.chance(0.5)) {
        const res = tryAccept('rub', [rng.pick(clays), rng.pick(woods)]);
        if (res) return res;
      }
      if (curedHides.length > 0 && woods.length > 0) {
        const res = tryAccept('bind', [rng.pick(curedHides), rng.pick(woods)]);
        if (res) return res;
      }
      if (lithics.length >= 1 && woods.length > 0) {
        const l = rng.pick(lithics);
        const res = tryAccept('bind', [l, l, rng.pick(woods)]);
        if (res) return res;
      }
    } else if (mech === 9 && flours.length > 0 && plants.length > 0) {
      const res = tryAccept('rub', [rng.pick(flours), rng.pick(plants)]);
      if (res) return res;
    } else if (mech === 10 && (plants.length > 0 || milks.length > 0)) {
      if (milks.length > 0 && containers.length > 0 && rng.chance(0.65)) {
        const res = tryAccept('rub', [rng.pick(milks), rng.pick(containers)]);
        if (res) return res;
      }
      if (plants.length > 0 && containers.length > 0 && rng.chance(0.5)) {
        const res = tryAccept('rub', [rng.pick(plants), rng.pick(containers)]);
        if (res) return res;
      }
      if (plants.length > 0) {
        const res = tryAccept('rub', [rng.pick(plants), rng.pick(plants)]);
        if (res) return res;
      }
    } else if (mech === 11 && sands.length > 0) {
      if (clays.length > 0 && rng.chance(0.5)) {
        const res = tryAccept('rub', [rng.pick(clays), rng.pick(sands)]);
        if (res) return res;
      }
      if (lithics.length > 0) {
        const res = tryAccept('rub', [rng.pick(lithics), rng.pick(sands)]);
        if (res) return res;
      }
    } else if (mech === 12) {
      if (dressedStones.length > 0 && mortars.length > 0 && rng.chance(0.5)) {
        const ds = rng.pick(dressedStones);
        const res = tryAccept('bind', [ds, ds, rng.pick(mortars)]);
        if (res) return res;
      }
      if (clays.length > 0 && styluses.length > 0 && rng.chance(0.5)) {
        const res = tryAccept('strike', [rng.pick(clays), rng.pick(styluses)]);
        if (res) return res;
      }
      if (curedHides.length > 0 && tablets.length > 0) {
        const res = tryAccept('bind', [rng.pick(curedHides), rng.pick(tablets)]);
        if (res) return res;
      }
    }
  }

  // Wildcard exploratory fallback
  const actions: PhysicalAction[] = state.biome.hasKiln
    ? ['strike', 'rub', 'bind', 'heat', 'cook', 'smelt']
    : availableHeat > 0
      ? ['strike', 'rub', 'bind', 'heat', 'cook']
      : ['strike', 'rub', 'bind'];
  const act = rng.pick(actions);
  const count = rng.int(1, Math.min(3, availableItems.length));
  const picked: InputOrigin[] = [];
  for (let i = 0; i < count; i++) {
    picked.push(rng.pick(availableItems));
  }
  return tryAccept(act, picked);
}

export function executeAgentDecision(
  agent: Agent,
  decision: PlannedDecision,
  ctx: SimulationContext,
  aliveAgents: Agent[],
  huntingBandCount: number,
  huntingBandAgents: Agent[],
): void {
  const { state, config, rng, craftingEngine, catalog, trackers, cache, emitEvent, nextInstanceId } = ctx;
  const availableHeat = computeAvailableHeatForCrafting(state, catalog, config, cache);

  switch (decision.action) {
    case 'eat': {
      const ate = eatBestFoodOnce(agent, ctx);
      if (ate && agent.hunger > 38) {
        eatBestFoodOnce(agent, ctx);
      }
      agent.energy = Math.min(100, agent.energy + 2);
      break;
    }

    case 'warm_up': {
      const hasGarment = agent.inventory.some(
        (i) => i.traits.includes('garment') || i.efficiency.winterSurvival > 0,
      );
      if (!hasGarment && cache.storeGarmentCount > 0) {
        const gIdx = state.biome.communalStore.findIndex(
          (i) => i.traits.includes('garment') || i.efficiency.winterSurvival > 0,
        );
        if (gIdx >= 0) {
          const garment = removeStoreAt(state, gIdx, cache);
          if (garment) {
            agent.inventory.push(garment);
            cache.aliveGarmentCount += 1;
          }
        }
      }

      if (state.biome.activeFireTicks === 0) {
        const craft = evaluateBestKnownCraft(agent, ctx, aliveAgents.length, 0);
        if (craft && catalog.getItemRoleById(craft.record.itemId) === 'campfire') {
          const origins = assembleInputsByIds(craft.record.recipe.inputIds, agent, ctx);
          if (origins) {
            const res = craftingEngine.performAction(
              craft.record.recipe.action,
              origins.map((o) => o.item),
              { availableHeat: 0, nextInstanceId },
            );
            if (res.success && res.item) {
              consumeOrigins(origins, res.consumedInputIndices, agent, ctx);
              storeCraftedItem(agent, res.item, state, catalog, config, cache);
            }
          }
        }
      } else if (state.biome.activeFireTicks <= 2) {
        if (consumeAnyFireFuel(state, catalog, cache)) {
          state.biome.activeFireTicks += config.fireDurationPerFuel;
          state.biome.campHeatLevel = computeCampHeat(state, catalog, config, cache);
        }
      }

      const warmthGain =
        state.biome.activeFireTicks > 0
          ? config.fireWarmUpRecovery
          : state.biome.shelterCount > 0
            ? state.temperature < 0
              ? 7
              : 12
            : state.temperature < 0
              ? 2
              : 6;
      agent.warmth = Math.min(100, agent.warmth + warmthGain);
      agent.energy = Math.min(100, agent.energy + 10);
      break;
    }

    case 'rest': {
      agent.energy = Math.min(100, agent.energy + config.restEnergyRecovery);
      if (agent.hunger < 65 && agent.warmth > 35) {
        agent.health = Math.min(100, agent.health + config.restHealthRecovery);
      }
      break;
    }

    case 'forage': {
      agent.energy = Math.max(0, agent.energy - (agent.age < 10 ? 5 : 10));
      const tool = getBestToolCached(agent, state, cache, 'woodcutting');
      const toolEff = tool ? tool.score : 1;
      const traitBonus = agent.traits.includes('gatherer') ? 1 : 0;
      const toolBonus = Math.floor((toolEff - 1) * 1.6);
      const childScale = agent.age < 10 ? 0.5 : 1;
      const baseAmount = Math.max(
        1,
        Math.round((config.forageBaseYield + traitBonus + toolBonus) * childScale),
      );

      if (state.season === 'winter') {
        const totalOptions =
          catalog.woodIds.length * 2 + catalog.lithicIds.length + catalog.fiberIds.length;
        if (totalOptions > 0) {
          let idx = rng.int(0, totalOptions - 1);
          let picked: string | undefined;
          if (idx < catalog.woodIds.length * 2) {
            picked = catalog.woodIds[idx % catalog.woodIds.length];
          } else {
            idx -= catalog.woodIds.length * 2;
            if (idx < catalog.lithicIds.length) {
              picked = catalog.lithicIds[idx];
            } else {
              picked = catalog.fiberIds[idx - catalog.lithicIds.length];
            }
          }
          if (picked) addStock(state, picked, Math.max(1, baseAmount - 1), config);
        }
      } else {
        const totalFood = cache.stockFood + cache.storeFoodCount;
        const foodMult = totalFood < aliveAgents.length * 2 ? 3 : 1;
        const plantW =
          state.weather === 'drought' ? 0 : catalog.plantFoodIds.length * foodMult;
        const woodW = catalog.woodIds.length * 2;
        const fiberW = catalog.fiberIds.length;
        const lithicW = catalog.lithicIds.length;
        const totalW = plantW + woodW + fiberW + lithicW;

        if (totalW > 0) {
          const pickFromPool = (r: number): string => {
            if (r < plantW) return catalog.plantFoodIds[r % catalog.plantFoodIds.length]!;
            r -= plantW;
            if (r < woodW) return catalog.woodIds[r % catalog.woodIds.length]!;
            r -= woodW;
            if (r < fiberW) return catalog.fiberIds[r]!;
            return catalog.lithicIds[r - fiberW]!;
          };

          const pickedId = pickFromPool(rng.int(0, totalW - 1));
          addStock(state, pickedId, baseAmount, config);
          if (totalW > 1 && rng.chance(0.5)) {
            addStock(
              state,
              pickFromPool(rng.int(0, totalW - 1)),
              Math.max(1, Math.floor(baseAmount / 2)),
              config,
            );
          }

          if (catalog.woodIds.includes(pickedId) && state.map && state.settlements?.[0]) {
            const s0 = state.settlements[0]!;
            const tile = state.map.tiles[s0.y * state.map.width + s0.x];
            if (tile) {
              tile.woodDensity = Math.max(
                0.15,
                Math.round((tile.woodDensity - 0.015) * 100) / 100,
              );
            }
          }
        }
      }

      const farmTool = getBestToolCached(agent, state, cache, 'farming');
      const farmEff = farmTool ? farmTool.score : 1.0;

      if (
        state.season === 'spring' &&
        (state.biome.stocks['wild_grain'] ?? 0) >= 2 &&
        (state.biome.plantedCrops ?? 0) < Math.max(4, aliveAgents.length)
      ) {
        const plotsToSow =
          farmEff >= 1.45 && (state.biome.stocks['wild_grain'] ?? 0) >= 3 ? 2 : 1;
        consumeStock(state, 'wild_grain', plotsToSow);
        state.biome.plantedCrops = (state.biome.plantedCrops ?? 0) + plotsToSow;
      } else if (
        state.season === 'summer' &&
        (state.biome.plantedCrops ?? 0) > 0 &&
        farmEff >= 1.45 &&
        (state.biome.cropCareBonus ?? 0) < 2 &&
        rng.chance(0.35)
      ) {
        state.biome.cropCareBonus = (state.biome.cropCareBonus ?? 0) + 1;
      }

      if (tool && rng.chance(0.45)) {
        degradeTool(agent, state, tool, cache);
      }
      break;
    }

    case 'hunt': {
      agent.energy = Math.max(0, agent.energy - 16);
      const tool = getBestToolCached(agent, state, cache, 'hunting');
      const huntEff = tool ? tool.score : 1;
      const isCooperativeBand = huntingBandCount >= 2;
      const mainTile =
        state.map && state.settlements?.[0]
          ? state.map.tiles[state.settlements[0].y * state.map.width + state.settlements[0].x]
          : undefined;
      const wildlifeFactor = mainTile ? mainTile.wildlifeDensity ?? 1.0 : 1.0;

      let successChance = config.huntBaseSuccessChance;
      if (agent.traits.includes('hunter')) successChance += 0.2;
      successChance += (huntEff - 1) * 0.2;
      if (isCooperativeBand) successChance += config.huntCooperationBonus;
      if (state.season === 'winter') successChance *= config.huntWinterMultiplier;
      if (wildlifeFactor < 0.65) {
        successChance *= Math.max(0.4, wildlifeFactor + 0.3);
      }
      if (agent.energy < 20) successChance *= 0.7;
      successChance = Math.min(0.95, Math.max(0.1, successChance));

      if (rng.chance(successChance)) {
        const meatYield =
          rng.int(1, 2) +
          (huntEff >= 1.8 ? 1 : 0) +
          (isCooperativeBand && rng.chance(0.5) ? 1 : 0);
        const fleshId = catalog.fleshIds[0];
        const hideId = catalog.hideIds[0];
        if (fleshId) addStock(state, fleshId, meatYield, config);
        if (hideId) addStock(state, hideId, 1, config);
        if (catalog.baseById.has('bone')) addStock(state, 'bone', 1, config);

        if (mainTile) {
          mainTile.wildlifeDensity = Math.max(
            0.1,
            Math.round(((mainTile.wildlifeDensity ?? 1.0) - 0.04) * 100) / 100,
          );
        }

        // Rzadka szansa na schwytanie i udomowienie młodych zwierząt (pasterstwo)
        const maxHerd = Math.max(6, (state.biome.shelterCount + 1) * 4);
        const currentHerd = state.biome.livestockCount ?? 0;
        const hasSnare =
          (cache.storeCountsById.get('snare_trap') ?? 0) > 0 ||
          agent.inventory.some((i) => i.id === 'snare_trap');
        const tameChance = hasSnare ? 0.06 : 0.025;
        if (
          state.season !== 'winter' &&
          currentHerd < maxHerd &&
          catalog.baseById.has('milk') &&
          rng.chance(tameChance)
        ) {
          const grainFeed = state.biome.stocks['wild_grain'] ?? 0;
          const berryFeed = state.biome.stocks['berries'] ?? 0;
          if (grainFeed >= 2 || berryFeed >= 2) {
            if (grainFeed >= 2) consumeStock(state, 'wild_grain', 2);
            else consumeStock(state, 'berries', 2);
            state.biome.livestockCount = currentHerd + 1;
            emitEvent(
              'domestication',
              3,
              [agent.id],
              [agent.name],
              `${agent.name} schwytał podczas łowów młode zwierzę i oswoił je w zagrodzie (stado: ${state.biome.livestockCount} szt.).`,
              { populationAlive: aliveAgents.length },
            );
          }
        }

        if (isCooperativeBand) {
          const partners = huntingBandAgents.filter((p) => p.id !== agent.id);
          for (let i = 0; i < partners.length; i++) {
            const partner = partners[i]!;
            agent.relationships[partner.id] = Math.min(
              100,
              (agent.relationships[partner.id] ?? 0) + 5,
            );
          }
          if (
            partners.length > 0 &&
            state.totalTicks - trackers.lastCooperationSeasonTick >= 4 &&
            rng.chance(0.28)
          ) {
            trackers.lastCooperationSeasonTick = state.totalTicks;
            const partner = rng.pick(partners);
            emitEvent(
              'cooperation',
              2,
              [agent.id, partner.id],
              [agent.name, partner.name],
              `${agent.name} i ${partner.name} połączyli siły podczas łowów, przynosząc mięso i skóry do osady.`,
              { populationAlive: aliveAgents.length },
            );
          }
        }
      }

      if (tool) {
        degradeTool(agent, state, tool, cache);
      }

      const accidentProb =
        config.huntAccidentChance * (agent.traits.includes('resilient') ? 0.5 : 1);
      if (rng.chance(accidentProb)) {
        const dmg = rng.int(34, 72);
        agent.health = Math.max(0, agent.health - dmg);
        if (agent.health <= 0) {
          killAgent(agent, 'accident', state, catalog, trackers, config, emitEvent, cache);
        }
      }
      break;
    }

    case 'mine': {
      agent.energy = Math.max(0, agent.energy - 15);
      const tool = getBestToolCached(agent, state, cache, 'mining');
      const mineEff = tool ? tool.score : 1;
      const yieldAmt = config.mineBaseYield + Math.floor((mineEff - 1) * 1.4);

      const clayW = catalog.clayIds.length * 36;
      const coalW = catalog.coalIds.length * 24;
      const sandW = catalog.baseById.has('quartz_sand') && (state.biome.hasKiln || mineEff >= 1.25) ? 14 : 0;
      const shallowUnit = state.biome.hasKiln ? Math.round(18 * mineEff) : mineEff >= 1.25 ? Math.round(12 * mineEff) : 6;
      const shallowW = catalog.shallowOreIds.length * shallowUnit;
      const deepUnlocked =
        state.highestTierReached >= 3 || mineEff >= config.deepOreMiningEfficiencyThreshold;
      const deepUnit = deepUnlocked ? Math.round(16 * mineEff) : 0;
      const deepW = catalog.deepOreIds.length * deepUnit;
      const totalW = clayW + coalW + sandW + shallowW + deepW;

      if (totalW > 0) {
        let roll = rng.range(0, totalW);
        let picked: string;
        if (roll < clayW) {
          picked = catalog.clayIds[Math.floor(roll / 36)]!;
        } else {
          roll -= clayW;
          if (roll < coalW) {
            picked = catalog.coalIds[Math.floor(roll / 24)]!;
          } else {
            roll -= coalW;
            if (roll < sandW) {
              picked = 'quartz_sand';
            } else {
              roll -= sandW;
              if (roll < shallowW) {
                picked = catalog.shallowOreIds[Math.floor(roll / shallowUnit)]!;
              } else {
                roll -= shallowW;
                picked = catalog.deepOreIds[Math.min(catalog.deepOreIds.length - 1, Math.floor(roll / deepUnit))]!;
              }
            }
          }
        }
        addStock(state, picked, yieldAmt, config);
      }

      if (tool && rng.chance(0.55)) {
        degradeTool(agent, state, tool, cache);
      }

      const accidentProb =
        config.mineAccidentChance * (agent.traits.includes('resilient') ? 0.5 : 1);
      if (rng.chance(accidentProb)) {
        const dmg = rng.int(32, 66);
        agent.health = Math.max(0, agent.health - dmg);
        if (agent.health <= 0) {
          killAgent(agent, 'accident', state, catalog, trackers, config, emitEvent, cache);
        }
      }
      break;
    }

    case 'craft_known': {
      agent.energy = Math.max(0, agent.energy - 10);

      // Naprawa zużytego narzędzia w ekwipunku lub magazynie (jeśli mamy patyk/drewno)
      const repairTarget =
        agent.inventory.find(
          (item) =>
            (item.traits.includes('hafted_tool') || item.traits.includes('ranged_weapon')) &&
            item.maxDurability > 0 &&
            item.durability <= item.maxDurability * 0.35,
        ) ??
        state.biome.communalStore.find(
          (item) =>
            (item.traits.includes('hafted_tool') || item.traits.includes('ranged_weapon')) &&
            item.maxDurability > 0 &&
            item.durability <= item.maxDurability * 0.35,
        );
      if (repairTarget && ((state.biome.stocks['stick'] ?? 0) > 0 || (state.biome.stocks['wood'] ?? 0) > 0)) {
        if ((state.biome.stocks['stick'] ?? 0) > 0) {
          consumeStock(state, 'stick', 1);
        } else {
          consumeStock(state, 'wood', 1);
        }
        repairTarget.durability = repairTarget.maxDurability;
      }

      let record = decision.craftRecipeId
        ? trackers.discoveryByRecipeId.get(decision.craftRecipeId)
        : undefined;
      if (
        !record ||
        record.recipe.requiredHeat > availableHeat ||
        !hasInputsAvailableFast(record.recipe.inputIds, agent, state, cache)
      ) {
        const fallback = evaluateBestKnownCraft(agent, ctx, aliveAgents.length, availableHeat);
        record = fallback?.record;
      }
      if (!record) break;

      const origins = assembleInputsByIds(record.recipe.inputIds, agent, ctx);
      if (!origins) break;

      const inputs = origins.map((o) => o.item);
      const result = craftingEngine.performAction(record.recipe.action, inputs, {
        availableHeat,
        nextInstanceId,
      });

      if (result.success && result.item && result.recipe) {
        consumeOrigins(origins, result.consumedInputIndices, agent, ctx);
        if (result.recipe.requiredHeat >= config.highHeatFuelThreshold) {
          consumeCarbonFuel(state, catalog, cache);
        }
        catalog.getItemRole(result.item);
        storeCraftedItem(agent, result.item, state, catalog, config, cache);
        registerDiscoveryAndLearn(
          agent,
          result.item,
          result.recipe,
          inputs,
          state,
          catalog,
          trackers,
          emitEvent,
          cache,
        );
        propagateKnowledge(
          agent,
          result.recipe.id,
          result.recipe.outputTier,
          aliveAgents,
          config,
          rng,
        );
      }
      break;
    }

    case 'experiment': {
      agent.energy = Math.max(0, agent.energy - 12);
      const candidate = pickExperimentCandidate(agent, ctx, availableHeat);
      if (!candidate) break;

      const inputs = candidate.origins.map((o) => o.item);
      const result = craftingEngine.performAction(candidate.action, inputs, {
        availableHeat,
        nextInstanceId,
      });

      if (result.success && result.item && result.recipe) {
        const existingRec = trackers.discoveryByRecipeId.get(result.recipe.id);
        const isNewBreakthrough = !existingRec || !existingRec.isCurrentlyKnown;
        if (isNewBreakthrough && config.experimentBaseChance < 0.25) {
          const role = catalog.getItemRole(result.item);
          let breakthroughChance = 0.60 + agent.curiosity * 0.015;
          if (role === 'campfire') {
            breakthroughChance =
              0.18 +
              agent.curiosity * 0.015 +
              (state.temperature <= config.winterColdDesperationTemp ? 0.16 : 0);
          } else if (result.recipe.outputTier === 2) {
            breakthroughChance = 0.52 + agent.curiosity * 0.015;
          } else if (result.recipe.outputTier === 3) {
            breakthroughChance = 0.45 + agent.curiosity * 0.015;
          } else if (result.recipe.outputTier === 4) {
            breakthroughChance = 0.32 + agent.curiosity * 0.015;
          } else if (result.recipe.outputTier >= 5) {
            breakthroughChance = 0.24 + agent.curiosity * 0.015;
          }
          if (!rng.chance(Math.min(0.95, breakthroughChance))) {
            break;
          }
        }

        consumeOrigins(candidate.origins, result.consumedInputIndices, agent, ctx);
        if (result.recipe.requiredHeat >= config.highHeatFuelThreshold) {
          consumeCarbonFuel(state, catalog, cache);
        }
        catalog.getItemRole(result.item);
        storeCraftedItem(agent, result.item, state, catalog, config, cache);
        if (isNewBreakthrough) {
          agent.lastDiscoveryTick = state.totalTicks;
        }
        registerDiscoveryAndLearn(
          agent,
          result.item,
          result.recipe,
          inputs,
          state,
          catalog,
          trackers,
          emitEvent,
          cache,
        );
        propagateKnowledge(
          agent,
          result.recipe.id,
          result.recipe.outputTier,
          aliveAgents,
          config,
          rng,
        );
      }
      break;
    }
  }
}
