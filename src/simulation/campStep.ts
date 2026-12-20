import type {
  Agent,
  ChronicleEventMetadata,
  ChronicleEventType,
  EventImportance,
  WorldState,
} from '../types';
import { stepBlueprintConstruction } from './blueprints';
import type { BalanceConfig } from './config';
import { assignHaulingTask, ensureStockpileZones, stepAgentHauling } from './hauling';
import { stepCampFires, stepDraftedAgents, stepShelterMaintenance } from './hazards';
import { stepCampRaids } from './raids';
import type { SeededRNG } from './rng';
import { computeShelterThermalReport } from './thermal';

type EmitFn = (
  type: ChronicleEventType,
  importance: EventImportance,
  involvedAgents: string[],
  involvedAgentNames: string[],
  description: string,
  metadata?: ChronicleEventMetadata,
) => void;

/**
 * Advances live camp-map systems every realtime micro-tick:
 * - Dynamic indoor/outdoor thermal insulation
 * - Default stockpile zone initialization
 * - Active raids and colonist defense on the camp clearing
 * - Hauling of blueprint materials & loose resources
 * - Blueprint construction progress
 */
export function stepRealtimeCampSystems(
  state: WorldState,
  aliveAgents: Agent[],
  rng: SeededRNG,
  config: BalanceConfig,
  emitEvent?: EmitFn,
): void {
  ensureStockpileZones(state);
  computeShelterThermalReport(state);
  stepCampRaids(state, aliveAgents, rng, config, emitEvent);
  stepCampFires(state, aliveAgents, rng, emitEvent);
  stepShelterMaintenance(state, aliveAgents);
  stepDraftedAgents(state, aliveAgents);

  const hasShelter = (state.biome.shelterCount ?? 0) > 0;
  const hasBlueprintNeedingMats = Boolean(
    state.biome.blueprints?.some((b) => b.status === 'needs_materials'),
  );
  const hasBlueprintReady = Boolean(
    state.biome.blueprints?.some((b) => b.status === 'building'),
  );

  for (const agent of aliveAgents) {
    if (agent.status !== 'alive') continue;
    agent.inShelter =
      hasShelter &&
      (agent.currentAction === 'rest' ||
        (agent.campX !== undefined && agent.campX < 32 && (agent.campY ?? 50) < 38));

    if (agent.hauling) {
      stepAgentHauling(agent, state);
      continue;
    }

    if (agent.age < 10 || agent.energy < 22 || agent.hunger > 75 || agent.warmth < 25) {
      continue;
    }

    if (hasBlueprintNeedingMats && (agent.currentAction === 'forage' || agent.currentAction === 'mine')) {
      assignHaulingTask(agent, state);
      continue;
    }

    if (hasBlueprintReady && (agent.currentAction === 'craft_known' || agent.currentAction === 'build')) {
      const done = stepBlueprintConstruction(agent, state, 1.4);
      if (done) {
        emitEvent?.(
          'milestone',
          3,
          [agent.id],
          [agent.name],
          `${agent.name} ukończył budowę: ${done.labelPl}.`,
          { populationAlive: aliveAgents.length },
        );
      }
      continue;
    }
  }
}
