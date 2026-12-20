import type {
  Agent,
  CauseOfDeath,
  ChronicleEventMetadata,
  ChronicleEventType,
  DiscoveryRecord,
  EventImportance,
  Item,
  TechTier,
  WorldState,
} from '../types';
import { hasIntactArchiveForRecipe } from './archive';
import type { SummaryTrackers, TickCache } from './cache';
import type { MaterialCatalog } from './catalog';
import type { BalanceConfig } from './config';
import { pushToCommunalStore } from './inventory';
import { applyGriefOnDeath } from './mood';
import { addGraveForAgent } from './realism';
import type { SeededRNG } from './rng';
import { inheritAgentItems } from './society';

export function registerDiscoveryAndLearn(
  agent: Agent,
  item: Item,
  recipe: NonNullable<import('../types').CraftingResult['recipe']>,
  inputs: Item[],
  state: WorldState,
  catalog: MaterialCatalog,
  trackers: SummaryTrackers,
  emitEvent: (
    type: ChronicleEventType,
    importance: EventImportance,
    involvedAgents: string[],
    involvedAgentNames: string[],
    description: string,
    metadata?: ChronicleEventMetadata,
  ) => void,
  cache?: TickCache,
): DiscoveryRecord {
  let record = trackers.discoveryByRecipeId.get(recipe.id);
  const inputNamesPl = inputs.map((i) => i.namePl);
  const role = catalog.getItemRole(item);

  if (cache && role === 'campfire') {
    cache.fireKnown = true;
  }

  if (!record) {
    record = {
      recipe,
      itemId: item.id,
      itemNamePl: item.namePl,
      tier: recipe.outputTier,
      firstDiscoveredYear: state.year,
      firstDiscoveredSeason: state.season,
      firstDiscovererName: agent.name,
      isCurrentlyKnown: true,
      lostCount: 0,
      rediscoveredCount: 0,
    };
    state.discoveries.push(record);
    trackers.discoveryByRecipeId.set(recipe.id, record);
    if (!agent.knownRecipes.includes(recipe.id)) {
      agent.knownRecipes.push(recipe.id);
    }

    const idLower = item.id.toLowerCase();
    if (
      trackers.fireDiscoveredYear === undefined &&
      (role === 'campfire' || idLower.includes('fire') || idLower.includes('ogien'))
    ) {
      trackers.fireDiscoveredYear = state.year;
    }
    if (
      trackers.ceramicsDiscoveredYear === undefined &&
      (item.traits.includes('ceramic') ||
        idLower.includes('ceramic') ||
        idLower.includes('vessel') ||
        idLower.includes('pot'))
    ) {
      trackers.ceramicsDiscoveredYear = state.year;
    }
    if (
      trackers.bronzeDiscoveredYear === undefined &&
      (idLower.includes('bronze') ||
        idLower.includes('braz') ||
        (item.traits.includes('cupreous') && item.traits.includes('stannic')))
    ) {
      trackers.bronzeDiscoveredYear = state.year;
    }
    if (
      trackers.ironDiscoveredYear === undefined &&
      ((item.traits.includes('ferrous') && item.traits.includes('refined_metal')) ||
        (item.tier === 4 && (idLower.includes('iron') || idLower.includes('zelaz'))))
    ) {
      trackers.ironDiscoveredYear = state.year;
    }
    if (trackers.classicalDiscoveredYear === undefined && item.tier === 5) {
      trackers.classicalDiscoveredYear = state.year;
    }

    const importance: EventImportance = recipe.outputTier >= 2 ? 5 : 4;
    emitEvent(
      'discovery',
      importance,
      [agent.id],
      [agent.name],
      `${agent.name} dokonuje przełomowego odkrycia: ${item.namePl}.`,
      {
        itemId: item.id,
        itemNamePl: item.namePl,
        recipeId: recipe.id,
        action: recipe.action,
        inputNamesPl,
        tier: recipe.outputTier,
      },
    );

    if (recipe.outputTier > state.highestTierReached) {
      state.highestTierReached = recipe.outputTier as TechTier;
      if (recipe.outputTier >= 2) {
        const eraLabels: Record<number, string> = {
          2: 'era ceramiki i pieca',
          3: 'epoka brązu',
          4: 'epoka żelaza',
          5: 'epoka klasyczna (szkło, koło, pismo)',
        };
        const label = eraLabels[recipe.outputTier] ?? `poziom ${recipe.outputTier}`;
        emitEvent(
          'era_dawn',
          5,
          [agent.id],
          [agent.name],
          `Nastała ${label} — ${agent.name} otwiera nowy rozdział dziejów osady (${item.namePl}).`,
          {
            itemId: item.id,
            itemNamePl: item.namePl,
            recipeId: recipe.id,
            tier: recipe.outputTier,
          },
        );
      }
    }
    return record;
  }

  if (!record.isCurrentlyKnown) {
    record.isCurrentlyKnown = true;
    record.rediscoveredCount += 1;
    trackers.technologiesRediscoveredCount += 1;
    if (!agent.knownRecipes.includes(recipe.id)) {
      agent.knownRecipes.push(recipe.id);
    }
    emitEvent(
      'rediscovery',
      4,
      [agent.id],
      [agent.name],
      `${agent.name} przywraca osadzie zapomnianą sztukę: ${item.namePl}.`,
      {
        itemId: item.id,
        itemNamePl: item.namePl,
        recipeId: recipe.id,
        action: recipe.action,
        inputNamesPl,
        tier: recipe.outputTier,
      },
    );
    return record;
  }

  if (!agent.knownRecipes.includes(recipe.id)) {
    agent.knownRecipes.push(recipe.id);
  }
  return record;
}

export function propagateKnowledge(
  teacher: Agent,
  recipeId: string,
  tier: TechTier,
  aliveAgents: Agent[],
  config: BalanceConfig,
  rng: SeededRNG,
): void {
  const n = aliveAgents.length;
  if (n <= 1) return;

  const tierFactor = 1 / (1 + config.knowledgeTierDecay * tier);
  const mentorBonus = teacher.traits.includes('mentor') ? config.mentorTransmissionBonus : 0;
  const maxObs = Math.min(config.maxObserversPerCraft, n - 1);
  const maxAttempts = Math.min(n, maxObs + 3);
  const startIdx = rng.int(0, n - 1);
  let checked = 0;

  // Sample up to maxObs nearby observers deterministically without full-population scan
  for (let step = 0; step < maxAttempts && checked < maxObs; step++) {
    const idx = (startIdx + step * 3) % n;
    const observer = aliveAgents[idx]!;
    if (observer.status !== 'alive' || observer.id === teacher.id) continue;
    if (observer.knownRecipes.includes(recipeId)) continue;

    checked += 1;
    const rel = observer.relationships[teacher.id] ?? 0;
    const relBonus = Math.max(-0.08, (rel / 100) * 0.12);
    const curiosityFactor = 0.5 + (observer.curiosity / 10) * 0.8;
    const coopBonus = observer.traits.includes('cooperative') ? 0.06 : 0;
    const prob = Math.min(
      0.85,
      Math.max(
        0.01,
        (config.knowledgeTransmissionBase + mentorBonus + relBonus + coopBonus) *
          curiosityFactor *
          tierFactor,
      ),
    );
    if (rng.chance(prob)) {
      observer.knownRecipes.push(recipeId);
      observer.relationships[teacher.id] = Math.min(100, rel + 6);
      teacher.relationships[observer.id] = Math.min(
        100,
        (teacher.relationships[observer.id] ?? 0) + 4,
      );
    }
  }
}

export function killAgent(
  agent: Agent,
  cause: CauseOfDeath,
  state: WorldState,
  catalog: MaterialCatalog,
  trackers: SummaryTrackers,
  config: BalanceConfig,
  emitEvent: (
    type: ChronicleEventType,
    importance: EventImportance,
    involvedAgents: string[],
    involvedAgentNames: string[],
    description: string,
    metadata?: ChronicleEventMetadata,
  ) => void,
  cache?: TickCache,
): void {
  if (agent.status === 'dead') {
    return;
  }

  agent.status = 'dead';
  agent.health = 0;
  agent.causeOfDeath = cause;
  agent.deathYear = state.year;
  trackers.deathsByCause[cause] += 1;

  const aliveAfterDeath = state.population.filter((a) => a.status === 'alive');
  inheritAgentItems(agent, aliveAfterDeath);
  applyGriefOnDeath(agent, aliveAfterDeath, state);
  addGraveForAgent(agent, cause, state);

  for (const item of agent.inventory) {
    pushToCommunalStore(state, item, config, cache);
  }
  agent.inventory = [];
  const causeLabelPl: Record<CauseOfDeath, string> = {
    starvation: 'głodu', hypothermia: 'wychłodzenia', old_age: 'podeszłego wieku',
    conflict: 'walki w osadzie', accident: 'nieszczęśliwego wypadku',
  };
  const settlementName =
    state.settlements?.find((s) => s.id === agent.settlementId)?.name ?? 'Osada Macierzysta';
  const timeStampNote = state.dayInSeason !== undefined && state.timeString
    ? ` (Dzień ${state.dayInSeason}, ${state.timeString}, ${settlementName})`
    : ` (${settlementName})`;

  emitEvent(
    'death',
    cause === 'conflict' ? 4 : 3,
    [agent.id],
    [agent.name],
    `${agent.name} (wiek ${Math.floor(agent.age)} l.) umiera z powodu ${causeLabelPl[cause]}${timeStampNote}.`,
    {
      causeOfDeath: cause, victimName: agent.name, populationAlive: aliveAfterDeath.length,
      settlementName, dayInSeason: state.dayInSeason, timeString: state.timeString,
    },
  );

  checkLostKnowledgeAfterRemoval(
    agent.knownRecipes,
    [agent],
    aliveAfterDeath,
    state,
    catalog,
    trackers,
    emitEvent,
    cache,
  );
}

export function checkLostKnowledgeAfterRemoval(
  candidateRecipeIds: readonly string[],
  removedAgents: readonly Agent[],
  aliveRemaining: readonly Agent[],
  state: WorldState,
  catalog: MaterialCatalog,
  trackers: SummaryTrackers,
  emitEvent: (
    type: ChronicleEventType,
    importance: EventImportance,
    involvedAgents: string[],
    involvedAgentNames: string[],
    description: string,
    metadata?: ChronicleEventMetadata,
  ) => void,
  cache?: TickCache,
): void {
  const checked = new Set<string>();
  const primaryRemoved = removedAgents[0];

  for (const recipeId of candidateRecipeIds) {
    if (checked.has(recipeId)) continue;
    checked.add(recipeId);

    let someoneElseKnows = false;
    for (let i = 0; i < aliveRemaining.length; i++) {
      if (aliveRemaining[i]!.knownRecipes.includes(recipeId)) {
        someoneElseKnows = true;
        break;
      }
    }
    if (someoneElseKnows) continue;

    const record = trackers.discoveryByRecipeId.get(recipeId);
    if (!record || !record.isCurrentlyKnown) continue;

    const archived = hasIntactArchiveForRecipe(state, recipeId);
    if (archived || (state.biome.hasWrittenRecords && aliveRemaining.length > 0)) {
      if (aliveRemaining.length > 0 && primaryRemoved) {
        const mediumItemId = archived?.mediumItemId ?? 'clay_tablet';
        const mediumNamePl = archived?.mediumNamePl ?? 'gliniana tabliczka';
        emitEvent(
          'knowledge_preserved',
          4,
          [primaryRemoved.id],
          [primaryRemoved.name],
          `Choć ${primaryRemoved.name} odszedł z osady, zapis (${mediumNamePl}) ocalił wiedzę o: ${record.itemNamePl}.`,
          {
            recipeId: record.recipe.id,
            itemId: record.itemId,
            itemNamePl: record.itemNamePl,
            tier: record.tier,
            mediumItemId,
            mediumNamePl,
          },
        );
      }
      if (!archived && state.biome.hasWrittenRecords && aliveRemaining.length > 0) {
        let archivist = aliveRemaining[0]!;
        for (let i = 1; i < aliveRemaining.length; i++) {
          if (aliveRemaining[i]!.curiosity > archivist.curiosity) {
            archivist = aliveRemaining[i]!;
          }
        }
        if (!archivist.knownRecipes.includes(recipeId)) {
          archivist.knownRecipes.push(recipeId);
        }
      }
      continue;
    }

    record.isCurrentlyKnown = false;
    record.lostCount += 1;
    trackers.technologiesLostCount += 1;

    if (cache && catalog.getItemRoleById(record.itemId) === 'campfire') {
      cache.fireKnown = false;
      for (const d of state.discoveries) {
        if (d.isCurrentlyKnown && catalog.getItemRoleById(d.itemId) === 'campfire') {
          cache.fireKnown = true;
          break;
        }
      }
    }

    const actorIds = primaryRemoved ? [primaryRemoved.id] : [];
    const actorNames = primaryRemoved ? [primaryRemoved.name] : [];
    const msg = primaryRemoved
      ? `Wraz ze śmiercią ${primaryRemoved.name} osada bezpowrotnie utraciła wiedzę o: ${record.itemNamePl}.`
      : `Osada utraciła wiedzę o: ${record.itemNamePl}.`;

    emitEvent('knowledge_lost', record.tier >= 2 ? 5 : 4, actorIds, actorNames, msg, {
      recipeId: record.recipe.id,
      itemId: record.itemId,
      itemNamePl: record.itemNamePl,
      tier: record.tier,
    });
  }
}
