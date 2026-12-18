import type {
  Agent,
  ChronicleEventMetadata,
  ChronicleEventType,
  DiscoveryRecord,
  EventImportance,
  ICraftingEngine,
  Item,
  PhysicalAction,
  WorldState,
} from '../../types';
import type { BalanceConfig } from '../config';
import type { SeededRNG } from '../rng';
import {
  type MaterialCatalog,
  type SummaryTrackers,
  type TickCache,
  type ToolLookup,
  computeCampHeat,
  ensureStoreBestToolsFresh,
} from '../world';

export type AgentAction =
  | 'eat'
  | 'warm_up'
  | 'rest'
  | 'hunt'
  | 'forage'
  | 'mine'
  | 'craft_known'
  | 'sharpen_tool'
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

export interface InputOrigin {
  item: Item;
  source: 'inventory' | 'communalStore' | 'stock';
  stockId?: string;
}

export interface CraftCandidate {
  record: DiscoveryRecord;
  needScore: number;
  requiredHeat: number;
}

export interface ExperimentCandidate {
  action: PhysicalAction;
  origins: InputOrigin[];
}

export interface PlannedDecision {
  action: AgentAction;
  craftRecipeId?: string;
}

export function getBestToolCached(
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


export function computeAvailableHeatForCrafting(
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

