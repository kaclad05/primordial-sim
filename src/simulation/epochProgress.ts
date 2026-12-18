import type { GameModeDefinition, GameModeId, WorldState } from '../types';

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
