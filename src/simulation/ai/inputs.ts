import type { Agent, Item, TechTier, WorldState } from '../../types';
import { type TickCache, consumeStock, removeStoreAt } from '../world';
import type { InputOrigin, SimulationContext } from './types';

export function countToolsAtOrAboveTierCached(cache: TickCache, minTier: TechTier): number {
  let total = 0;
  for (let t = minTier; t <= 5; t++) {
    total += (cache.aliveToolTierCounts[t] ?? 0) + (cache.storeToolTierCounts[t] ?? 0);
  }
  return total;
}

export function hasAnyFoodAvailable(agent: Agent, cache: TickCache): boolean {
  if (cache.storeFoodCount > 0 || cache.stockFood > 0) return true;
  for (let i = 0; i < agent.inventory.length; i++) {
    const item = agent.inventory[i]!;
    if (item.efficiency.foodValue > 0 || item.properties.edibility > 0) return true;
  }
  return false;
}

export function hasInputsAvailableFast(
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

export function assembleInputsByIds(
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

export function consumeOrigins(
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


export function eatBestFoodOnce(agent: Agent, ctx: SimulationContext): boolean {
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


