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
import { processEpidemicsAndHealth } from './epidemics';
import type { SummaryTrackers } from './cache';

export function getPhysicalAgeMultiplier(age: number): number {
  if (age < 48) return 1.0;
  return Math.max(0.55, 1.0 - (age - 48) * 0.025);
}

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
  trackers?: SummaryTrackers,
): void {
  processEpidemicsAndHealth(state, aliveAgents, rng, emitEvent, trackers);
}

/**
 * System Mistrz–Uczeń: starszyzna i doświadczeni rzemieślnicy szkolą młodszych osadników,
 * przekazując im rzadkie receptury i podnosząc doświadczenie.
 */
export function processMasterApprenticeSystem(
  state: WorldState,
  aliveAgents: Agent[],
  rng: SeededRNG,
  emitEvent: (
    type: ChronicleEventType,
    importance: EventImportance,
    involvedAgents: string[],
    involvedAgentNames: string[],
    description: string,
    metadata?: ChronicleEventMetadata,
  ) => void,
  knowledgeTransmissionBase = 0.28,
): void {
  if (aliveAgents.length < 2 || knowledgeTransmissionBase <= 0) return;

  const masters = aliveAgents.filter(
    (a) =>
      a.knownRecipes.length >= 1 &&
      (a.age >= 30 ||
        a.role === 'elder' ||
        a.traits.includes('mentor') ||
        (a.experience?.crafting ?? 0) >= 5),
  );
  if (masters.length === 0) return;

  masters.sort((a, b) => {
    const aScore =
      (a.age >= 48 ? 8 : 0) +
      (a.role === 'elder' ? 10 : 0) +
      (a.traits.includes('mentor') ? 6 : 0) +
      a.knownRecipes.length;
    const bScore =
      (b.age >= 48 ? 8 : 0) +
      (b.role === 'elder' ? 10 : 0) +
      (b.traits.includes('mentor') ? 6 : 0) +
      b.knownRecipes.length;
    return bScore - aScore;
  });

  const aliveById = new Map(aliveAgents.map((a) => [a.id, a]));
  const apprentices = aliveAgents.filter((a) => a.age >= 10 && a.age <= 34);
  const transmissionScale = Math.min(1.4, knowledgeTransmissionBase / 0.22);

  let mentoredThisSeason = 0;
  for (const apprentice of rng.shuffle(apprentices)) {
    if (mentoredThisSeason >= 3) break;

    let master = apprentice.mentorId ? aliveById.get(apprentice.mentorId) : undefined;
    if (!master || master.id === apprentice.id) {
      master = masters.find(
        (m) =>
          m.id !== apprentice.id &&
          m.knownRecipes.some((r) => !apprentice.knownRecipes.includes(r)),
      );
      if (!master) continue;
      apprentice.mentorId = master.id;
    }

    const teachable = master.knownRecipes.filter((r) => !apprentice.knownRecipes.includes(r));
    if (teachable.length === 0) continue;

    const elderBonus = master.age >= 48 ? 0.15 : 0;
    const baseTeach =
      (master.traits.includes('mentor') || master.role === 'elder' ? 0.65 : 0.45) + elderBonus;
    const teachChance = Math.min(0.9, baseTeach * transmissionScale);
    if (!rng.chance(teachChance)) continue;

    // Prefer teaching rarer / higher-tier recipes known by fewest villagers
    teachable.sort((ra, rb) => {
      const ca = aliveAgents.filter((x) => x.knownRecipes.includes(ra)).length;
      const cb = aliveAgents.filter((x) => x.knownRecipes.includes(rb)).length;
      return ca - cb;
    });

    const taughtRecipeId = teachable[0]!;
    apprentice.knownRecipes.push(taughtRecipeId);
    const exp = ensureAgentExperience(apprentice);
    exp.crafting += master.age >= 48 ? 2 : 1;
    updateAgentRole(apprentice);

    master.relationships[apprentice.id] = Math.min(100, (master.relationships[apprentice.id] ?? 0) + 5);
    apprentice.relationships[master.id] = Math.min(100, (apprentice.relationships[master.id] ?? 0) + 6);
    mentoredThisSeason += 1;

    const rec = state.discoveries.find((d) => d.recipe.id === taughtRecipeId);
    if (rec && rec.tier >= 3 && rng.chance(0.45)) {
      emitEvent(
        'cooperation',
        2,
        [master.id, apprentice.id],
        [master.name, apprentice.name],
        `${master.name} przyjął ${apprentice.name} na termin i przekazał tajniki rzemiosła (${rec.itemNamePl}).`,
        { populationAlive: aliveAgents.length, itemId: rec.itemId, itemNamePl: rec.itemNamePl, tier: rec.tier },
      );
    }
  }
}
