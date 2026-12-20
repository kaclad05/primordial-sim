import type { Agent, CauseOfDeath, GraveRecord, WorkCategory, WorkPriorityLevel, WorldState } from '../types';

/**
 * Returns true if the settlement currently knows how to build graves/burial mounds.
 */
export function hasBurialKnowledge(state: WorldState): boolean {
  return state.discoveries.some(
    (d) => d.itemId === 'burial_mound' && d.isCurrentlyKnown,
  );
}

/**
 * Records a fallen colonist. Only marks the grave as built (buried: true)
 * when the settlement has discovered burial mounds; otherwise remains unburied
 * and no grave magically appears in the clearing.
 */
export function addGraveForAgent(agent: Agent, cause: CauseOfDeath, state: WorldState): GraveRecord {
  if (!state.biome.graves) state.biome.graves = [];
  const idx = state.biome.graves.length;
  const buried = hasBurialKnowledge(state);
  const grave: GraveRecord = {
    agentId: agent.id,
    name: agent.name,
    age: Math.floor(agent.age),
    deathYear: state.year,
    causeOfDeath: cause,
    campX: Math.round((11 + (idx % 4) * 6.5) * 10) / 10,
    campY: Math.round((78 + Math.floor(idx / 4) * 7.5) * 10) / 10,
    buried,
  };
  // Keep up to 16 visible graves/memorials in the clearing (oldest stay in chronicle)
  if (state.biome.graves.length >= 16) {
    state.biome.graves.shift();
  }
  state.biome.graves.push(grave);
  return grave;
}

/**
 * Buries any previously unburied fallen colonists once burial_mound is discovered.
 */
export function buryPendingDead(state: WorldState): number {
  if (!state.biome.graves || state.biome.graves.length === 0) return 0;
  let buriedCount = 0;
  for (const g of state.biome.graves) {
    if (g.buried === false) {
      g.buried = true;
      buriedCount += 1;
    }
  }
  return buriedCount;
}

/**
 * Realistic seasonal food spoilage for raw perishable foods (meat, berries, milk).
 * - Preserved foods (smoked_meat, dried_berries, bread, cheese) do not spoil here.
 * - Heatwave speeds spoilage up drastically; winter frost practically preserves food.
 * - Granaries significantly reduce spoilage loss.
 */
export function applySeasonalFoodSpoilage(state: WorldState): { spoiledTotal: number; details: Record<string, number> } {
  const details: Record<string, number> = {};
  let spoiledTotal = 0;

  let baseRate =
    state.season === 'winter' ? 0.02 :
    state.season === 'summer' ? (state.weather === 'heatwave' ? 0.24 : 0.14) :
    state.season === 'autumn' ? 0.06 :
    0.08;

  if (state.temperature <= 0) {
    baseRate *= 0.2;
  }

  const granaries = state.biome.granaryCount ?? 0;
  if (granaries > 0) {
    baseRate *= Math.max(0.15, 1 - granaries * 0.45);
  }

  const perishables: Array<{ id: string; mult: number }> = [
    { id: 'meat', mult: 1.4 },
    { id: 'milk', mult: 1.6 },
    { id: 'berries', mult: 0.75 },
  ];

  for (const p of perishables) {
    const qty = state.biome.stocks[p.id] ?? 0;
    if (qty <= 3) continue;
    const lost = Math.floor(qty * baseRate * p.mult);
    if (lost > 0) {
      state.biome.stocks[p.id] = Math.max(0, qty - lost);
      details[p.id] = lost;
      spoiledTotal += lost;
    }
  }

  return { spoiledTotal, details };
}

/**
 * Converts a player-set RimWorld work priority (0..4) into a planner score multiplier.
 * - 0 = Disabled (returns 0 so planner skips the task unless emergency)
 * - 1 = Critical / Highest (1.75x)
 * - 2 = High (1.30x)
 * - 3 = Normal (1.0x, default)
 * - 4 = Low (0.65x)
 */
export function getWorkPriorityMultiplier(
  agent: Agent,
  category: WorkCategory,
): number {
  const p: WorkPriorityLevel = agent.workPriorities?.[category] ?? 3;
  switch (p) {
    case 0:
      return 0;
    case 1:
      return 1.75;
    case 2:
      return 1.3;
    case 3:
      return 1.0;
    case 4:
      return 0.65;
  }
}

export function setAgentWorkPriority(
  agent: Agent,
  category: WorkCategory,
  priority: WorkPriorityLevel,
): void {
  if (!agent.workPriorities) {
    agent.workPriorities = {};
  }
  agent.workPriorities[category] = priority;
}
