import { DILEMMA_DEFINITIONS, getDilemmaById } from '../gameplay';
import type {
  Agent,
  ChronicleEventMetadata,
  ChronicleEventType,
  DilemmaDefinition,
  DilemmaEffect,
  EventImportance,
  PendingDilemma,
  WorldState,
} from '../types';
import type { NameRegistry } from './names';
import type { SeededRNG } from './rng';
import { DEFAULT_SETTLEMENT_ID } from './directivesSupport';

export type EmitEventFn = (
  type: ChronicleEventType,
  importance: EventImportance,
  involvedAgents: string[],
  involvedAgentNames: string[],
  description: string,
  metadata?: ChronicleEventMetadata,
) => void;

function clamp0100(value: number): number {
  return Math.max(0, Math.min(100, value));
}

export function isDilemmaEligible(
  def: DilemmaDefinition,
  state: WorldState,
  aliveAgents: Agent[],
): boolean {
  const t = def.trigger;
  const aliveCount = aliveAgents.length;
  if (aliveCount === 0) return false;

  if (t.minYear !== undefined && state.year < t.minYear) return false;
  if (t.maxYear !== undefined && state.year > t.maxYear) return false;
  if (t.seasons && !t.seasons.includes(state.season)) return false;
  if (t.minTier !== undefined && state.highestTierReached < t.minTier) return false;
  if (t.maxTier !== undefined && state.highestTierReached > t.maxTier) return false;
  if (t.minPopulation !== undefined && aliveCount < t.minPopulation) return false;
  if (t.maxPopulation !== undefined && aliveCount > t.maxPopulation) return false;

  const lastYear = state.dilemmaCooldowns?.[def.id];
  if (lastYear !== undefined && state.year - lastYear < t.cooldownYears) {
    return false;
  }

  if (t.requiresDisease) {
    const sickCount = aliveAgents.filter((a) => a.isSick).length;
    if (sickCount === 0) return false;
  }

  if (t.requiresLowFuel) {
    const fuel = (state.biome.stocks.wood ?? 0) + (state.biome.stocks.coal ?? 0);
    if (fuel >= aliveCount * 2 && state.biome.activeFireTicks > 0) return false;
  }

  if (t.requiresLowFood) {
    const food =
      (state.biome.stocks.berries ?? 0) +
      (state.biome.stocks.meat ?? 0) +
      (state.biome.stocks.wild_grain ?? 0);
    if (food >= aliveCount * 2.5) return false;
  }

  if (t.requiresNeighbor) {
    const neighbors = state.settlements?.filter((s) => !s.isAbandoned) ?? [];
    if (neighbors.length < 2) return false;
  }

  return true;
}

export function applyDilemmaEffect(
  state: WorldState,
  effect: DilemmaEffect,
  titlePl: string,
  rng: SeededRNG,
  nameRegistry: NameRegistry,
  nextAgentId: () => string,
  emitEvent: EmitEventFn,
): void {
  const aliveAgents = state.population.filter((a) => a.status === 'alive');

  if (effect.stockDelta) {
    for (const [resourceId, delta] of Object.entries(effect.stockDelta)) {
      const current = state.biome.stocks[resourceId] ?? 0;
      state.biome.stocks[resourceId] = Math.max(0, current + delta);
    }
  }

  if (effect.fireTicksDelta) {
    state.biome.activeFireTicks = Math.max(0, state.biome.activeFireTicks + effect.fireTicksDelta);
  }

  if (effect.researchBoostTicks) {
    state.researchBoostTicks = Math.max(
      0,
      (state.researchBoostTicks ?? 0) + effect.researchBoostTicks,
    );
  }

  if (effect.epidemicRiskDelta) {
    state.lastExternalContactEpidemicRisk = Math.max(
      0,
      Math.min(1, (state.lastExternalContactEpidemicRisk ?? 0) + effect.epidemicRiskDelta),
    );
  }

  for (const agent of aliveAgents) {
    if (effect.healthDelta) {
      agent.health = clamp0100(agent.health + effect.healthDelta);
    }
    if (effect.hungerDelta) {
      agent.hunger = clamp0100(agent.hunger + effect.hungerDelta);
    }
    if (effect.warmthDelta) {
      agent.warmth = clamp0100(agent.warmth + effect.warmthDelta);
    }
    if (effect.socialCohesionDelta) {
      for (const otherId of Object.keys(agent.relationships)) {
        agent.relationships[otherId] = Math.max(
          -100,
          Math.min(100, (agent.relationships[otherId] ?? 0) + effect.socialCohesionDelta),
        );
      }
    }
  }

  if (effect.neighborRelationDelta && state.settlements && state.settlements.length > 1) {
    const primary = state.settlements[0]!;
    for (let i = 1; i < state.settlements.length; i++) {
      const other = state.settlements[i]!;
      if (other.isAbandoned) continue;
      const prev = primary.relations[other.id] ?? 0;
      const next = Math.max(-100, Math.min(100, prev + effect.neighborRelationDelta));
      primary.relations[other.id] = next;
      other.relations[primary.id] = next;
    }
  }

  if (effect.newcomersCount && effect.newcomersCount > 0) {
    for (let i = 0; i < effect.newcomersCount; i++) {
      const gender = rng.next() < 0.5 ? 'female' : 'male';
      const name = nameRegistry.generate(gender, rng);
      const newcomer: Agent = {
        id: nextAgentId(),
        name,
        age: Math.floor(rng.range(16, 32)),
        gender,
        health: 75,
        hunger: 35,
        warmth: 65,
        energy: 75,
        curiosity: Math.floor(rng.range(3, 8)),
        knownRecipes: [],
        relationships: {},
        traits: [rng.next() < 0.5 ? 'resilient' : 'cooperative'],
        status: 'alive',
        inventory: [],
        settlementId: state.settlements?.[0]?.id ?? DEFAULT_SETTLEMENT_ID,
      };
      state.population.push(newcomer);
    }
  }

  emitEvent(
    'dilemma',
    4,
    [],
    [],
    `${titlePl}: ${effect.chronicleSummaryPl}`,
    { populationAlive: state.population.filter((a) => a.status === 'alive').length },
  );
}

export interface EvaluateDilemmasOptions {
  pauseOnDilemma: boolean;
  nextDilemmaId: () => string;
  rng: SeededRNG;
  nameRegistry: NameRegistry;
  nextAgentId: () => string;
  emitEvent: EmitEventFn;
}

export function evaluateSeasonDilemma(
  state: WorldState,
  opts: EvaluateDilemmasOptions,
): PendingDilemma | null {
  const aliveAgents = state.population.filter((a) => a.status === 'alive');
  const eligible = DILEMMA_DEFINITIONS.filter((def) =>
    isDilemmaEligible(def, state, aliveAgents),
  );
  if (eligible.length === 0) return null;

  // ~35% chance per season if at least one dilemma is eligible
  if (opts.rng.next() >= 0.35) return null;

  const chosen = eligible[Math.floor(opts.rng.next() * eligible.length)]!;
  if (!state.dilemmaCooldowns) {
    state.dilemmaCooldowns = {};
  }
  state.dilemmaCooldowns[chosen.id] = state.year;

  const settlementId = state.settlements?.[0]?.id ?? DEFAULT_SETTLEMENT_ID;

  if (!opts.pauseOnDilemma) {
    const defaultChoice =
      chosen.choices.find((c) => c.id === chosen.defaultChoiceId) ?? chosen.choices[0]!;
    applyDilemmaEffect(
      state,
      defaultChoice.effect,
      chosen.titlePl,
      opts.rng,
      opts.nameRegistry,
      opts.nextAgentId,
      opts.emitEvent,
    );
    return null;
  }

  const pending: PendingDilemma = {
    instanceId: opts.nextDilemmaId(),
    definitionId: chosen.id,
    settlementId,
    triggeredYear: state.year,
    triggeredSeason: state.season,
    titlePl: chosen.titlePl,
    promptPl: chosen.promptPl,
    choices: chosen.choices,
    defaultChoiceId: chosen.defaultChoiceId,
  };

  if (!state.pendingDilemmas) {
    state.pendingDilemmas = [];
  }
  state.pendingDilemmas.push(pending);
  return pending;
}

export function resolvePendingDilemma(
  state: WorldState,
  instanceId: string,
  choiceId: string,
  rng: SeededRNG,
  nameRegistry: NameRegistry,
  nextAgentId: () => string,
  emitEvent: EmitEventFn,
): boolean {
  const queue = state.pendingDilemmas;
  if (!queue || queue.length === 0) return false;

  const index = queue.findIndex((d) => d.instanceId === instanceId);
  if (index === -1) return false;

  const pending = queue[index]!;
  const def = getDilemmaById(pending.definitionId);
  const choice =
    pending.choices.find((c) => c.id === choiceId) ??
    pending.choices.find((c) => c.id === pending.defaultChoiceId) ??
    pending.choices[0];
  if (!choice) return false;

  queue.splice(index, 1);
  applyDilemmaEffect(
    state,
    choice.effect,
    def?.titlePl ?? pending.titlePl,
    rng,
    nameRegistry,
    nextAgentId,
    emitEvent,
  );
  return true;
}
