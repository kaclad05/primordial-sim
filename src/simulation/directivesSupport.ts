import {
  applyDirectivePreset,
  clampPriorityWeight,
  createDefaultDirectives,
} from '../gameplay';
import type {
  Agent,
  AgentRole,
  DirectivePresetId,
  SettlementDirectives,
  SettlementPriorityWeights,
  WorldState,
} from '../types';

export const DEFAULT_SETTLEMENT_ID = 'settlement-0';

export function getAgentSettlementId(agent: Agent): string {
  return agent.settlementId ?? DEFAULT_SETTLEMENT_ID;
}

export function getEffectiveDirectives(
  state: WorldState,
  settlementId: string = DEFAULT_SETTLEMENT_ID,
): SettlementDirectives | undefined {
  return state.directivesBySettlement?.[settlementId];
}

export function setSettlementDirectives(
  state: WorldState,
  settlementId: string,
  update: Partial<SettlementDirectives> & { preset?: DirectivePresetId },
): SettlementDirectives {
  if (!state.directivesBySettlement) {
    state.directivesBySettlement = {};
  }

  let current =
    state.directivesBySettlement[settlementId] ?? createDefaultDirectives(settlementId);

  if (update.preset && update.preset !== current.preset && !update.weights) {
    current = applyDirectivePreset(current, update.preset);
  } else if (update.preset) {
    current = { ...current, preset: update.preset };
  }

  if (update.weights) {
    const nextWeights: SettlementPriorityWeights = {
      food: clampPriorityWeight(update.weights.food ?? current.weights.food),
      fuel: clampPriorityWeight(update.weights.fuel ?? current.weights.fuel),
      crafting: clampPriorityWeight(update.weights.crafting ?? current.weights.crafting),
      research: clampPriorityWeight(update.weights.research ?? current.weights.research),
      building: clampPriorityWeight(update.weights.building ?? current.weights.building),
      diplomacyAndTrade: clampPriorityWeight(
        update.weights.diplomacyAndTrade ?? current.weights.diplomacyAndTrade,
      ),
    };
    current = { ...current, weights: nextWeights };
  }

  if (update.allowExpansion !== undefined) {
    current = { ...current, allowExpansion: update.allowExpansion };
  }

  if (update.roleOverrides) {
    current = {
      ...current,
      roleOverrides: { ...current.roleOverrides, ...update.roleOverrides },
    };
  }

  state.directivesBySettlement[settlementId] = current;
  return current;
}

export function assignAgentRoleOverride(
  state: WorldState,
  settlementId: string,
  agentId: string,
  role: AgentRole | null,
): boolean {
  const agent = state.population.find((a) => a.id === agentId && a.status === 'alive');
  if (!agent) return false;

  if (!state.directivesBySettlement) {
    state.directivesBySettlement = {};
  }
  const current =
    state.directivesBySettlement[settlementId] ?? createDefaultDirectives(settlementId);
  const nextOverrides = { ...current.roleOverrides };
  if (role === null) {
    delete nextOverrides[agentId];
  } else {
    nextOverrides[agentId] = role;
    agent.role = role;
  }

  state.directivesBySettlement[settlementId] = {
    ...current,
    roleOverrides: nextOverrides,
  };
  return true;
}

export function applyDirectivesToScores(
  state: WorldState,
  agent: Agent,
  scores: {
    forageScore: number;
    huntScore: number;
    mineScore: number;
    craftScore: number;
    experimentScore: number;
  },
): void {
  const directives = getEffectiveDirectives(state, getAgentSettlementId(agent));
  const boostMultiplier = state.researchBoostTicks && state.researchBoostTicks > 0 ? 1.25 : 1.0;

  if (!directives) {
    if (boostMultiplier > 1) {
      scores.experimentScore *= boostMultiplier;
    }
    return;
  }

  const w = directives.weights;
  scores.forageScore *= (w.food * 0.55 + w.fuel * 0.45);
  scores.huntScore *= w.food;
  scores.mineScore *= (w.crafting * 0.6 + w.building * 0.4);
  scores.craftScore *= w.crafting;
  scores.experimentScore *= w.research * boostMultiplier;
}

export function applyDirectivesToCraftNeedScore(
  needScore: number,
  role: string,
  state: WorldState,
  agent: Agent,
): number {
  const directives = getEffectiveDirectives(state, getAgentSettlementId(agent));
  if (!directives || needScore <= 0) return needScore;

  const w = directives.weights;
  switch (role) {
    case 'cooked_food':
      return needScore * w.food;
    case 'campfire':
    case 'carbon_fuel':
      return needScore * w.fuel;
    case 'shelter':
    case 'kiln':
    case 'granary':
    case 'masonry':
      return needScore * w.building;
    case 'written_record':
      return needScore * w.research;
    default:
      return needScore * w.crafting;
  }
}
