import type {
  Agent,
  ArchiveEntry,
  ChronicleEventMetadata,
  ChronicleEventType,
  DiscoveryRecord,
  EventImportance,
  Item,
  WorldState,
} from '../types';
import type { SummaryTrackers, TickCache } from './cache';
import type { MaterialCatalog } from './catalog';
import type { BalanceConfig } from './config';
import { checkLostKnowledgeAfterRemoval } from './knowledge';

type EventEmitter = (
  type: ChronicleEventType,
  importance: EventImportance,
  involvedAgents: string[],
  involvedAgentNames: string[],
  description: string,
  metadata?: ChronicleEventMetadata,
) => void;

export function hasIntactArchiveForRecipe(
  state: WorldState,
  recipeId: string,
): ArchiveEntry | undefined {
  const archive = state.biome.archive;
  if (!archive || archive.length === 0) return undefined;
  return archive.find((entry) => entry.recipeId === recipeId && entry.durability > 0);
}

export function inscribeKnowledgeToArchive(
  agent: Agent,
  mediumItem: Item,
  state: WorldState,
  catalog: MaterialCatalog,
  trackers: SummaryTrackers,
  emitEvent: EventEmitter,
): ArchiveEntry | undefined {
  if (!state.biome.archive) {
    state.biome.archive = [];
  }
  state.biome.hasWrittenRecords = true;
  const archive = state.biome.archive;

  const archivedIds = new Set(archive.filter((e) => e.durability > 0).map((e) => e.recipeId));
  const candidates: DiscoveryRecord[] = [];
  for (const d of state.discoveries) {
    if (!d.isCurrentlyKnown) continue;
    if (archivedIds.has(d.recipe.id)) continue;
    candidates.push(d);
  }

  let target: DiscoveryRecord | undefined;
  if (candidates.length > 0) {
    candidates.sort((a, b) => {
      const aAgent = agent.knownRecipes.includes(a.recipe.id) ? 1 : 0;
      const bAgent = agent.knownRecipes.includes(b.recipe.id) ? 1 : 0;
      if (aAgent !== bAgent) return bAgent - aAgent;
      const aSelf = catalog.getItemRoleById(a.itemId) === 'written_record' ? 0 : 1;
      const bSelf = catalog.getItemRoleById(b.itemId) === 'written_record' ? 0 : 1;
      if (aSelf !== bSelf) return bSelf - aSelf;
      if (a.tier !== b.tier) return b.tier - a.tier;
      return a.firstDiscoveredYear - b.firstDiscoveredYear;
    });
    target = candidates[0];
  } else if (archive.length > 0) {
    const sortedArchive = [...archive].sort(
      (a, b) =>
        a.durability / Math.max(1, a.maxDurability) - b.durability / Math.max(1, b.maxDurability),
    );
    const oldest = sortedArchive[0];
    if (oldest && oldest.durability < oldest.maxDurability * 0.7) {
      target = trackers.discoveryByRecipeId.get(oldest.recipeId);
      const idx = archive.indexOf(oldest);
      if (idx >= 0) archive.splice(idx, 1);
    }
  }

  if (!target) return undefined;

  const entry: ArchiveEntry = {
    recipeId: target.recipe.id,
    itemId: target.itemId,
    itemNamePl: target.itemNamePl,
    tier: target.tier,
    mediumItemId: mediumItem.id,
    mediumNamePl: mediumItem.namePl,
    authorName: agent.name,
    recordedYear: state.year,
    durability: mediumItem.durability,
    maxDurability: mediumItem.maxDurability,
  };
  archive.push(entry);
  trackers.archivedTechnologiesCount += 1;

  emitEvent(
    'archive_recorded',
    target.tier >= 3 ? 4 : 3,
    [agent.id],
    [agent.name],
    `${agent.name} utrwalił wiedzę o: ${target.itemNamePl} (${mediumItem.namePl}).`,
    {
      recipeId: target.recipe.id,
      itemId: target.itemId,
      itemNamePl: target.itemNamePl,
      tier: target.tier,
      mediumItemId: mediumItem.id,
      mediumNamePl: mediumItem.namePl,
    },
  );

  return entry;
}

export function studyArchiveIfNeeded(
  state: WorldState,
  aliveAgents: readonly Agent[],
  catalog: MaterialCatalog,
  cache?: TickCache,
): void {
  const archive = state.biome.archive;
  if (!archive || archive.length === 0 || aliveAgents.length === 0) return;

  for (const entry of archive) {
    if (entry.durability <= 0) continue;
    let someoneKnows = false;
    for (let i = 0; i < aliveAgents.length; i++) {
      if (aliveAgents[i]!.knownRecipes.includes(entry.recipeId)) {
        someoneKnows = true;
        break;
      }
    }
    if (someoneKnows) continue;

    let scholar = aliveAgents[0]!;
    let bestScore = -1;
    for (let i = 0; i < aliveAgents.length; i++) {
      const a = aliveAgents[i]!;
      const ageScore = a.age >= 12 ? 10 : 0;
      const traitScore =
        (a.traits.includes('mentor') ? 4 : 0) + (a.traits.includes('inventive') ? 3 : 0);
      const score = ageScore + a.curiosity + traitScore;
      if (score > bestScore) {
        bestScore = score;
        scholar = a;
      }
    }

    if (!scholar.knownRecipes.includes(entry.recipeId)) {
      scholar.knownRecipes.push(entry.recipeId);
      if (cache && catalog.getItemRoleById(entry.itemId) === 'campfire') {
        cache.fireKnown = true;
      }
    }
  }
}

export function ageArchiveEntries(
  state: WorldState,
  aliveAgents: readonly Agent[],
  catalog: MaterialCatalog,
  trackers: SummaryTrackers,
  config: BalanceConfig,
  emitEvent: EventEmitter,
  cache?: TickCache,
): void {
  const archive = state.biome.archive;
  if (!archive || archive.length === 0) return;

  const expiredRecipes: string[] = [];
  for (let i = archive.length - 1; i >= 0; i--) {
    const entry = archive[i]!;
    const decay =
      entry.mediumItemId === 'clay_tablet'
        ? config.archiveDecayClayPerYear
        : config.archiveDecayLeatherPerYear;
    entry.durability = Math.max(0, entry.durability - decay);
    if (entry.durability <= 0) {
      expiredRecipes.push(entry.recipeId);
      archive.splice(i, 1);
    }
  }

  state.biome.hasWrittenRecords = archive.some((e) => e.durability > 0);

  if (expiredRecipes.length > 0) {
    checkLostKnowledgeAfterRemoval(
      expiredRecipes,
      [],
      aliveAgents,
      state,
      catalog,
      trackers,
      emitEvent,
      cache,
    );
  }
}
