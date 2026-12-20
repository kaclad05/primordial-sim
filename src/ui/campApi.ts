import type { WorldState } from '../types';
import { spawnCampFireHazard } from '../simulation/hazards';
import { SeededRNG } from '../simulation/rng';

/**
 * Toggles RimWorld-style Draft mobilization for one colonist (or all alive colonists when agentId === 'all').
 */
export function applyDraftToggle(state: WorldState, agentId: string, drafted: boolean): number {
  let updated = 0;
  for (const agent of state.population) {
    if (agent.status !== 'alive') continue;
    if (agentId === 'all' || agent.id === agentId) {
      agent.drafted = drafted;
      updated += 1;
    }
  }
  return updated;
}

/**
 * Spawns a live wildfire hazard on the camp map for sandbox/testing.
 */
export function triggerCampFireHazard(state: WorldState) {
  const rng = new SeededRNG(`fire-${state.seed}-${state.totalTicks}`);
  return spawnCampFireHazard(state, rng);
}
