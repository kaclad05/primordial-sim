import type {
  Agent,
  CampFireHazard,
  ChronicleEventMetadata,
  ChronicleEventType,
  EventImportance,
  WorldState,
} from '../types';
import { createInjury } from './injuries';
import { addAgentThought } from './mood';
import type { SeededRNG } from './rng';
import { consumeStock } from './world';

type EmitFn = (
  type: ChronicleEventType,
  importance: EventImportance,
  involvedAgents: string[],
  involvedAgentNames: string[],
  description: string,
  metadata?: ChronicleEventMetadata,
) => void;

export function spawnCampFireHazard(
  state: WorldState,
  rng: SeededRNG,
  emitEvent?: EmitFn,
): CampFireHazard | null {
  if (!state.biome.campFires) state.biome.campFires = [];
  if (state.biome.campFires.length >= 4) return null;

  const fire: CampFireHazard = {
    id: `fire-${state.totalTicks}-${rng.int(100, 999)}`,
    campX: Math.round(rng.range(20, 74)),
    campY: Math.round(rng.range(22, 70)),
    intensity: rng.int(40, 75),
    labelPl: 'Pożar',
    labelEn: 'Wildfire',
  };
  state.biome.campFires.push(fire);

  emitEvent?.(
    'weather_crisis',
    4,
    [],
    [],
    'Na skraju obozu wybuchł pożar! Osadnicy muszą go szybko ugasić, zanim zniszczy zapasy.',
    { populationAlive: state.population.filter((a) => a.status === 'alive').length },
  );
  return fire;
}

/**
 * Advances live camp fires: rain dampens them, heatwaves intensify them,
 * fires damage shelter integrity / wood stocks, and nearby colonists fight them.
 */
export function stepCampFires(
  state: WorldState,
  aliveAgents: Agent[],
  rng: SeededRNG,
  emitEvent?: EmitFn,
): { extinguished: number } {
  const fires = state.biome.campFires;
  if (!fires || fires.length === 0) return { extinguished: 0 };

  let extinguished = 0;
  const remaining: CampFireHazard[] = [];

  for (const fire of fires) {
    if (state.weather === 'rain' || state.weather === 'blizzard') {
      fire.intensity -= 9;
    } else if (state.weather === 'heatwave' || state.weather === 'drought') {
      fire.intensity += 2.2;
    } else {
      fire.intensity += 0.6;
    }

    // Closest healthy adult fights the fire
    const fighter = aliveAgents.find(
      (a) => a.status === 'alive' && a.age >= 12 && a.health > 25 && !a.drafted,
    );
    if (fighter) {
      const fx = fighter.campX ?? 50;
      const fy = fighter.campY ?? 50;
      const dist = Math.hypot(fire.campX - fx, fire.campY - fy);
      if (dist > 4) {
        const ratio = Math.min(1, 3.0 / Math.max(0.01, dist));
        fighter.campX = Math.round((fx + (fire.campX - fx) * ratio) * 10) / 10;
        fighter.campY = Math.round((fy + (fire.campY - fy) * ratio) * 10) / 10;
      } else {
        fire.intensity -= 14;
        if (rng.chance(0.06)) {
          createInjury(fighter, 'burn', 'arm', 0.25, state);
        }
      }
      fighter.currentAction = 'firefight';
      fighter.actionLabelPl = `Gasi pożar (${Math.max(0, Math.round(fire.intensity))}%)`;
      fighter.actionLabelEn = `Fighting fire (${Math.max(0, Math.round(fire.intensity))}%)`;
    }

    // Fire damages wood pile / shelter integrity while raging
    if (fire.intensity >= 60 && (state.biome.shelterCount ?? 0) > 0) {
      const cur = state.biome.shelterIntegrity ?? 100;
      state.biome.shelterIntegrity = Math.max(10, Math.round((cur - 0.8) * 10) / 10);
    }

    fire.intensity = Math.min(100, Math.max(0, fire.intensity));
    if (fire.intensity <= 0) {
      extinguished += 1;
      emitEvent?.(
        'milestone',
        2,
        fighter ? [fighter.id] : [],
        fighter ? [fighter.name] : [],
        'Osadnicy ugasili pożar na skraju obozu.',
        { populationAlive: aliveAgents.length },
      );
      continue;
    }
    remaining.push(fire);
  }

  state.biome.campFires = remaining;
  return { extinguished };
}

/**
 * Gradual weather wear on shelters and realistic repairs consuming wood.
 */
export function stepShelterMaintenance(
  state: WorldState,
  aliveAgents: Agent[],
): void {
  if ((state.biome.shelterCount ?? 0) <= 0) {
    state.biome.shelterIntegrity = 0;
    return;
  }
  if (state.biome.shelterIntegrity === undefined) {
    state.biome.shelterIntegrity = 100;
  }

  const wear =
    state.weather === 'blizzard' ? 0.14 :
    state.weather === 'rain' ? 0.04 :
    state.weather === 'frost' ? 0.03 :
    0.01;
  state.biome.shelterIntegrity = Math.max(15, Math.round((state.biome.shelterIntegrity - wear) * 100) / 100);

  if (state.biome.shelterIntegrity < 85 && (state.biome.stocks['wood'] ?? 0) >= 1) {
    const repairer = aliveAgents.find(
      (a) => a.status === 'alive' && a.age >= 12 && !a.drafted && !a.hauling && a.energy > 30,
    );
    if (repairer && repairer.currentAction === 'craft_known') {
      consumeStock(state, 'wood', 1);
      state.biome.shelterIntegrity = Math.min(100, Math.round((state.biome.shelterIntegrity + 12) * 10) / 10);
      repairer.actionLabelPl = 'Naprawia schronienie';
      repairer.actionLabelEn = 'Repairing shelter';
    }
  }
}

/**
 * Directs drafted colonists toward the nearest active raider on the camp clearing.
 */
export function stepDraftedAgents(state: WorldState, aliveAgents: Agent[]): void {
  const raiders = state.biome.raiders ?? [];
  if (raiders.length === 0) return;

  for (const agent of aliveAgents) {
    if (!agent.drafted || agent.status !== 'alive') continue;
    let closest = raiders[0]!;
    let bestDist = Math.hypot(closest.campX - (agent.campX ?? 50), closest.campY - (agent.campY ?? 50));
    for (let i = 1; i < raiders.length; i++) {
      const r = raiders[i]!;
      const d = Math.hypot(r.campX - (agent.campX ?? 50), r.campY - (agent.campY ?? 50));
      if (d < bestDist) {
        closest = r;
        bestDist = d;
      }
    }
    if (bestDist > 4) {
      const ax = agent.campX ?? 50;
      const ay = agent.campY ?? 50;
      const ratio = Math.min(1, 3.0 / Math.max(0.01, bestDist));
      agent.campX = Math.round((ax + (closest.campX - ax) * ratio) * 10) / 10;
      agent.campY = Math.round((ay + (closest.campY - ay) * ratio) * 10) / 10;
    }
    agent.currentAction = 'combat';
    agent.actionLabelPl = `W pogotowiu → ${closest.name}`;
    agent.actionLabelEn = `Intercepting → ${closest.name}`;
  }
}

/**
 * Returns rest recovery multiplier based on real shelter comfort and bedding.
 * Adds negative mood thought if sleeping on bare cold ground.
 */
export function applyRestComfort(agent: Agent, state: WorldState): number {
  const hasShelter = (state.biome.shelterCount ?? 0) > 0;
  const hasStone = (state.biome.stoneBuildingCount ?? 0) > 0;
  const hasBedding = agent.inventory.some(
    (i) => i.id === 'fur_cloak' || i.id === 'hide_garment',
  );

  if (hasStone) {
    return hasBedding ? 1.45 : 1.3;
  }
  if (hasShelter) {
    return hasBedding ? 1.25 : 1.12;
  }

  // Sleeping on bare ground slows recovery and hurts mood
  if (state.temperature < 10) {
    addAgentThought(
      agent,
      {
        id: 'slept_on_ground',
        labelPl: 'Sen na zimnej ziemi',
        labelEn: 'Slept on cold ground',
        delta: -5,
      },
      state,
      state.dayInSeason !== undefined ? 480 : 2,
    );
  }
  return hasBedding ? 0.95 : 0.78;
}
