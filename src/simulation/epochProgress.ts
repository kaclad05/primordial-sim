import type {
  GameModeDefinition,
  GameModeId,
  GameSpeed,
  PendingDilemma,
  SimulationSummary,
  WorldState,
} from '../types';
import type { SummaryTrackers } from './cache';

export const SPEED_TICK_INTERVAL_MS: Record<Exclude<GameSpeed, 'paused'>, number> = {
  '1x': 1250,
  '2x': 625,
  '4x': 312,
  '8x': 156,
  '16x': 78,
};

export interface TickStepResult {
  advanced: boolean;
  seasonEnded: boolean;
  triggeredDilemma: PendingDilemma | null;
  isExtinct: boolean;
  isVictoryReached: boolean;
}

export interface EpochProgressReport {
  modeId: GameModeId;
  completedGoalIds: string[];
  totalGoalsCount: number;
  allGoalsCompleted: boolean;
  targetYearsReached: boolean;
  isVictoryReached: boolean;
}

export function evaluateEpochProgress(
  state: WorldState,
  modeDef: GameModeDefinition,
  completedGoalIds: Set<string>,
): EpochProgressReport {
  const aliveCount = state.population.filter((a) => a.status === 'alive').length;
  const archivedCount = state.biome.archive?.length ?? 0;

  for (const goal of modeDef.epochGoals) {
    if (completedGoalIds.has(goal.id)) continue;

    let met = true;
    if (goal.requiredTier !== undefined && state.highestTierReached < goal.requiredTier) {
      met = false;
    }
    if (goal.minPopulation !== undefined && aliveCount < goal.minPopulation) {
      met = false;
    }
    if (goal.minYear !== undefined && state.year < goal.minYear) {
      met = false;
    }
    if (goal.minArchivedTechs !== undefined && archivedCount < goal.minArchivedTechs) {
      met = false;
    }
    if (goal.requiredItems && goal.requiredItems.length > 0) {
      const knownOrStored = new Set<string>([
        ...state.discoveries.filter((d) => d.isCurrentlyKnown).map((d) => d.itemId),
        ...state.biome.communalStore.map((i) => i.id),
      ]);
      for (const reqItem of goal.requiredItems) {
        if (reqItem === 'fire' && state.biome.activeFireTicks > 0) continue;
        if (reqItem === 'kiln_furnace' && state.biome.hasKiln) continue;
        if (!knownOrStored.has(reqItem)) {
          met = false;
          break;
        }
      }
    }

    if (met) {
      completedGoalIds.add(goal.id);
    }
  }

  const allGoalsCompleted =
    modeDef.epochGoals.length > 0 && completedGoalIds.size >= modeDef.epochGoals.length;
  const targetYearsReached =
    modeDef.targetYears !== undefined && state.year >= modeDef.targetYears;

  let isVictoryReached = false;
  if (modeDef.id === 'epochs') {
    isVictoryReached = allGoalsCompleted;
  } else if (modeDef.id === 'survival_challenge') {
    isVictoryReached = targetYearsReached && !state.isExtinct;
  }

  return {
    modeId: modeDef.id,
    completedGoalIds: [...completedGoalIds],
    totalGoalsCount: modeDef.epochGoals.length,
    allGoalsCompleted,
    targetYearsReached,
    isVictoryReached,
  };
}

export function buildSimulationSummary(
  runtime: { seedStr: string; state: WorldState; trackers: SummaryTrackers },
  yearsSimulated: number,
): SimulationSummary {
  const { seedStr, state, trackers } = runtime;
  const finalAlivePopulation = state.population.filter((a) => a.status === 'alive').length;

  return {
    seed: seedStr,
    yearsSimulated: state.isExtinct ? (state.extinctionYear ?? state.year) : yearsSimulated,
    survived: !state.isExtinct,
    extinctionYear: state.isExtinct ? state.extinctionYear : undefined,
    peakPopulation: trackers.peakPopulation,
    finalAlivePopulation,
    highestTier: state.highestTierReached,
    fireDiscoveredYear: trackers.fireDiscoveredYear,
    ceramicsDiscoveredYear: trackers.ceramicsDiscoveredYear,
    bronzeDiscoveredYear: trackers.bronzeDiscoveredYear,
    ironDiscoveredYear: trackers.ironDiscoveredYear,
    classicalDiscoveredYear: trackers.classicalDiscoveredYear,
    deathsByCause: { ...trackers.deathsByCause },
    technologiesLostCount: trackers.technologiesLostCount,
    technologiesRediscoveredCount: trackers.technologiesRediscoveredCount,
    archivedTechnologiesCount: trackers.archivedTechnologiesCount,
    winterRitualsCount: trackers.winterRitualsCount,
    schismsCount: trackers.schismsCount,
    epidemicsCount: trackers.epidemicsCount,
    treatiesCount: trackers.treatiesCount,
    conquestsCount: trackers.conquestsCount,
    diffusedTechnologiesCount: trackers.diffusedTechnologiesCount,
    settlementsFoundedCount: state.settlements ? state.settlements.length : undefined,
    activeSettlementsCount: state.settlements
      ? state.settlements.filter((s) => !s.isAbandoned).length
      : undefined,
  };
}
