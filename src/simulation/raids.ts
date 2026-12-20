import type {
  Agent,
  CampRaider,
  ChronicleEventMetadata,
  ChronicleEventType,
  EventImportance,
  WorldState,
} from '../types';
import { inflictRandomAccidentInjury } from './injuries';
import type { SeededRNG } from './rng';
import { addStock, consumeStock } from './world';
import type { BalanceConfig } from './config';

const RAIDER_NAMES = [
  'Kruk', 'Wilk', 'Szrama', 'Boruta', 'Gryf', 'Mrok', 'Żmij', 'Kłak', 'Wicher', 'Cień',
];

type EmitFn = (
  type: ChronicleEventType,
  importance: EventImportance,
  involvedAgents: string[],
  involvedAgentNames: string[],
  description: string,
  metadata?: ChronicleEventMetadata,
) => void;

/**
 * Spawns 1–3 hostile raiders on the camp edge scaled by settlement progression.
 */
export function spawnCampRaid(
  state: WorldState,
  rng: SeededRNG,
  emitEvent?: EmitFn,
): CampRaider[] {
  if (!state.biome.raiders) state.biome.raiders = [];
  if (state.biome.raiders.length >= 6) return [];

  const tier = Math.max(1, state.highestTierReached);
  const count = Math.min(3, Math.max(1, tier >= 3 ? rng.int(2, 3) : rng.int(1, 2)));
  const weaponLabelPl =
    tier >= 4 ? 'żelazna włócznia' :
    tier >= 3 ? 'topór z brązu' :
    tier >= 2 ? 'kamienna włócznia' :
    'maczuga';
  const weaponLabelEn =
    tier >= 4 ? 'iron spear' :
    tier >= 3 ? 'bronze axe' :
    tier >= 2 ? 'stone spear' :
    'club';
  const damage = 6 + tier * 2;
  const maxHealth = 55 + tier * 12;

  const spawned: CampRaider[] = [];
  for (let i = 0; i < count; i++) {
    const edgeLeft = rng.chance(0.5);
    const raider: CampRaider = {
      id: `raider-${state.totalTicks}-${i}-${rng.int(100, 999)}`,
      name: rng.pick(RAIDER_NAMES),
      campX: edgeLeft ? 4 : 96,
      campY: Math.round(rng.range(24, 76)),
      targetX: 50,
      targetY: 48,
      health: maxHealth,
      maxHealth,
      weaponLabelPl,
      weaponLabelEn,
      damage,
      morale: 100,
      state: 'approaching',
    };
    state.biome.raiders.push(raider);
    spawned.push(raider);
  }

  emitEvent?.(
    'raid',
    4,
    [],
    spawned.map((r) => r.name),
    `Najazd na obóz! ${spawned.length} ${spawned.length === 1 ? 'najeźdźca' : 'najeźdźców'} (${weaponLabelPl}) zbliża się od skraju lasu.`,
    { populationAlive: state.population.filter((a) => a.status === 'alive').length },
  );

  return spawned;
}

function getColonistCombatPower(agent: Agent, state: WorldState): number {
  let best = 6;
  const checkItem = (id: string) => {
    if (id.includes('steel')) best = Math.max(best, 18);
    else if (id.includes('iron')) best = Math.max(best, 15);
    else if (id.includes('bronze')) best = Math.max(best, 12);
    else if (id.includes('copper')) best = Math.max(best, 10);
    else if (id.includes('spear') || id.includes('bow')) best = Math.max(best, 9);
    else if (id.includes('axe')) best = Math.max(best, 8);
  };
  for (const item of agent.inventory) checkItem(item.id);
  for (const item of state.biome.communalStore) checkItem(item.id);
  const expBonus = Math.min(4, (agent.experience?.hunting ?? 0) * 0.4);
  return Math.round(best + expBonus);
}

/**
 * Advances live raiders and colonist defense directly on the camp map.
 * Raiders can wound colonists (real body-part injuries), steal food, flee when broken, or fall and drop loot.
 */
export function stepCampRaids(
  state: WorldState,
  aliveAgents: Agent[],
  rng: SeededRNG,
  config: BalanceConfig,
  emitEvent?: EmitFn,
): { defeated: number; fled: number; stolenFood: number } {
  const raiders = state.biome.raiders;
  if (!raiders || raiders.length === 0) {
    return { defeated: 0, fled: 0, stolenFood: 0 };
  }

  let defeated = 0;
  let fled = 0;
  let stolenFood = 0;
  const remaining: CampRaider[] = [];

  for (const r of raiders) {
    if (r.health <= 0) {
      defeated += 1;
      addStock(state, 'bone', 1, config);
      addStock(state, 'hide', 1, config);
      continue;
    }

    if (r.morale <= 25 || r.health <= r.maxHealth * 0.25) {
      r.state = 'fleeing';
    }

    if (r.state === 'fleeing') {
      const exitX = r.campX < 50 ? -2 : 102;
      const dx = exitX - r.campX;
      r.campX = Math.round((r.campX + Math.sign(dx) * 3.2) * 10) / 10;
      if (r.campX <= 0 || r.campX >= 100) {
        fled += 1;
        continue;
      }
      remaining.push(r);
      continue;
    }

    // Find closest alive defender
    const defenders = aliveAgents.filter((a) => a.status === 'alive' && a.age >= 12);
    if (defenders.length === 0) {
      r.state = 'looting';
      if ((state.biome.stocks['berries'] ?? 0) > 0) {
        consumeStock(state, 'berries', 1);
        stolenFood += 1;
      } else if ((state.biome.stocks['meat'] ?? 0) > 0) {
        consumeStock(state, 'meat', 1);
        stolenFood += 1;
      }
      r.state = 'fleeing';
      remaining.push(r);
      continue;
    }

    let closest = defenders[0]!;
    let closestDist = Math.hypot((closest.campX ?? 50) - r.campX, (closest.campY ?? 50) - r.campY);
    for (let i = 1; i < defenders.length; i++) {
      const d = defenders[i]!;
      const dist = Math.hypot((d.campX ?? 50) - r.campX, (d.campY ?? 50) - r.campY);
      if (dist < closestDist) {
        closest = d;
        closestDist = dist;
      }
    }

    r.targetX = closest.campX ?? 50;
    r.targetY = closest.campY ?? 50;

    if (closestDist > 5.5) {
      r.state = 'approaching';
      const ratio = Math.min(1, 2.2 / Math.max(0.01, closestDist));
      r.campX = Math.round((r.campX + (r.targetX - r.campX) * ratio) * 10) / 10;
      r.campY = Math.round((r.campY + (r.targetY - r.campY) * ratio) * 10) / 10;
      remaining.push(r);
      continue;
    }

    // Real melee exchange!
    r.state = 'fighting';
    const defPower = getColonistCombatPower(closest, state);
    r.health = Math.max(0, r.health - Math.round(defPower * rng.range(0.7, 1.2)));
    r.morale = Math.max(0, r.morale - rng.int(8, 16));

    closest.currentAction = 'combat';
    closest.actionLabelPl = `Walczy z: ${r.name}`;
    closest.actionLabelEn = `Fighting: ${r.name}`;

    if (r.health > 0 && rng.chance(0.55)) {
      const hitDmg = Math.max(2, Math.round(r.damage * rng.range(0.4, 0.85)));
      closest.health = Math.max(1, closest.health - hitDmg);
      inflictRandomAccidentInjury(closest, 'conflict', rng, state);
    }

    if (r.health <= 0) {
      defeated += 1;
      addStock(state, 'bone', 1, config);
      addStock(state, 'hide', 1, config);
      emitEvent?.(
        'raid',
        3,
        [closest.id],
        [closest.name],
        `${closest.name} odparł i pokonał najeźdźcę (${r.name}) na skraju obozu!`,
        { populationAlive: aliveAgents.length },
      );
      continue;
    }

    remaining.push(r);
  }

  state.biome.raiders = remaining;
  return { defeated, fled, stolenFood };
}
