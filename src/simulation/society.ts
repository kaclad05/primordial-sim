import type {
  Agent,
  AgentRole,
  ChronicleEventMetadata,
  ChronicleEventType,
  EventImportance,
  WorldState,
} from '../types';
import type { BalanceConfig } from './config';
import type { SeededRNG } from './rng';
import type { TickCache } from './world';

export function ensureAgentExperience(agent: Agent): NonNullable<Agent['experience']> {
  if (!agent.experience) {
    agent.experience = { hunting: 0, crafting: 0, farming: 0, healing: 0 };
  }
  return agent.experience;
}

export function updateAgentRole(agent: Agent): AgentRole {
  if (agent.age >= 48 && agent.knownRecipes.length >= 3) {
    agent.role = 'elder';
    return 'elder';
  }
  const exp = ensureAgentExperience(agent);
  let bestRole: AgentRole = 'generalist';
  let bestVal = 3; // minimum threshold to specialize
  if (exp.hunting > bestVal) {
    bestVal = exp.hunting;
    bestRole = 'hunter';
  }
  if (exp.crafting > bestVal) {
    bestVal = exp.crafting;
    bestRole = 'smith';
  }
  if (exp.farming > bestVal) {
    bestVal = exp.farming;
    bestRole = 'farmer';
  }
  if (exp.healing > bestVal) {
    bestVal = exp.healing;
    bestRole = 'herbalist';
  }
  agent.role = bestRole;
  return bestRole;
}

/**
 * Przekazuje najlepsze narzędzie/okrycie zmarłego jego dzieciom lub bliskim towarzyszom.
 */
export function inheritAgentItems(
  deceased: Agent,
  aliveAgents: Agent[],
): void {
  if (deceased.inventory.length === 0 || aliveAgents.length === 0) return;

  const children = aliveAgents.filter(
    (a) => a.parentIds?.includes(deceased.id),
  );
  const allies = aliveAgents
    .filter((a) => (deceased.relationships[a.id] ?? 0) >= 25)
    .sort((a, b) => (deceased.relationships[b.id] ?? 0) - (deceased.relationships[a.id] ?? 0));

  const heir = children[0] ?? allies[0];
  if (!heir || heir.inventory.length >= 4) return;

  // Znajdź najcenniejszy przedmiot (narzędzie lub okrycie)
  let bestIdx = -1;
  let bestTier = -1;
  for (let i = 0; i < deceased.inventory.length; i++) {
    const item = deceased.inventory[i]!;
    if (item.traits.includes('hafted_tool') || item.traits.includes('garment') || item.traits.includes('ranged_weapon')) {
      if (item.tier > bestTier) {
        bestTier = item.tier;
        bestIdx = i;
      }
    }
  }

  if (bestIdx >= 0) {
    const [inherited] = deceased.inventory.splice(bestIdx, 1);
    if (inherited) {
      heir.inventory.push(inherited);
    }
  }
}

/**
 * Obsługuje sezonowe wybuchy chorób, ich przebieg oraz leczenie ziołami przez zielarzy.
 */
export function processHealthAndDiseases(
  state: WorldState,
  aliveAgents: Agent[],
  rng: SeededRNG,
  _config: BalanceConfig,
  _cache: TickCache,
  emitEvent: (
    type: ChronicleEventType,
    importance: EventImportance,
    involvedAgents: string[],
    involvedAgentNames: string[],
    description: string,
    metadata?: ChronicleEventMetadata,
  ) => void,
): void {
  if (aliveAgents.length === 0) return;

  // Zbieranie dzikich ziół w ciepłych porach roku
  if (state.season !== 'winter' && state.tickInSeason === 1 && rng.chance(0.45)) {
    state.biome.stocks['herbs'] = Math.min(20, (state.biome.stocks['herbs'] ?? 0) + rng.int(1, 2));
  }

  // Ryzyko choroby (od 3. roku, wyższe zimą i w zatłoczeniu, niższe przy kamiennych budowlach i zielarzach)
  const stoneMitigation = Math.min(0.5, (state.biome.stoneBuildingCount ?? 0) * 0.15);
  const crowdFactor = aliveAgents.length > 14 ? 1.4 : 1.0;
  const winterFactor = state.season === 'winter' || state.weather === 'rain' ? 1.4 : 0.7;
  const outbreakChance =
    state.year >= 3 ? 0.008 * crowdFactor * winterFactor * (1 - stoneMitigation) : 0;

  if (outbreakChance > 0 && state.tickInSeason === 1 && rng.chance(outbreakChance)) {
    const healthy = aliveAgents.filter((a) => !a.isSick);
    if (healthy.length > 0) {
      const patient = rng.pick(healthy);
      patient.isSick = true;
      patient.diseaseTicks = 1;
      emitEvent(
        'disease',
        3,
        [patient.id],
        [patient.name],
        `${patient.name} zapadł na gorączkę w osadzie.`,
        { populationAlive: aliveAgents.length },
      );
    }
  }

  const sickAgents = aliveAgents.filter((a) => a.isSick);
  if (sickAgents.length === 0) return;

  // Próba leczenia przez zielarza lub mentora przy użyciu ziół
  const herbsAvailable = state.biome.stocks['herbs'] ?? 0;
  const healer =
    aliveAgents.find((a) => !a.isSick && a.role === 'herbalist') ??
    aliveAgents.find((a) => !a.isSick && (a.traits.includes('mentor') || a.traits.includes('cooperative')));

  for (const patient of sickAgents) {
    patient.diseaseTicks = (patient.diseaseTicks ?? 0) + 1;

    if (healer && herbsAvailable > 0 && rng.chance(0.65)) {
      state.biome.stocks['herbs'] = Math.max(0, (state.biome.stocks['herbs'] ?? 0) - 1);
      patient.isSick = false;
      patient.diseaseTicks = 0;
      patient.health = Math.min(100, patient.health + 15);
      const exp = ensureAgentExperience(healer);
      exp.healing += 2;
      updateAgentRole(healer);

      emitEvent(
        'healing',
        2,
        [healer.id, patient.id],
        [healer.name, patient.name],
        `${healer.name} sporządził napar z ziół i wyleczył ${patient.name} z choroby.`,
        { populationAlive: aliveAgents.length },
      );
      continue;
    }

    // Przebieg choroby: spadek zdrowia i energii, z szansą na naturalne wyzdrowienie
    patient.health = Math.max(1, patient.health - (patient.traits.includes('resilient') ? 3 : 6));
    patient.energy = Math.max(0, patient.energy - 8);

    const recoveryChance = patient.traits.includes('resilient') ? 0.35 : 0.22;
    if ((patient.diseaseTicks ?? 0) >= 4 || rng.chance(recoveryChance)) {
      patient.isSick = false;
      patient.diseaseTicks = 0;
    }
  }
}
