import type {
  ChronicleEventMetadata,
  ChronicleEventType,
  EventImportance,
  WorldState,
} from '../types';
import type { BalanceConfig } from './config';
import type { SeededRNG } from './rng';
import {
  type MaterialCatalog,
  type SummaryTrackers,
  type TickCache,
  checkLostKnowledgeAfterRemoval,
  consumeStock,
  countFoodAvailable,
  removeStoreAt,
} from './world';

type EventEmitter = (
  type: ChronicleEventType,
  importance: EventImportance,
  involvedAgents: string[],
  involvedAgentNames: string[],
  description: string,
  metadata?: ChronicleEventMetadata,
) => void;

export function handleWinterRitual(
  state: WorldState,
  catalog: MaterialCatalog,
  balance: BalanceConfig,
  rng: SeededRNG,
  trackers: SummaryTrackers,
  cache: TickCache,
  emitEvent: EventEmitter,
): void {
  const alive = state.population.filter((a) => a.status === 'alive');
  if (alive.length < balance.winterRitualMinPop) return;
  if (state.biome.activeFireTicks <= 0) return;

  const foodAvail = countFoodAvailable(state, catalog, cache);
  const feastThreshold = Math.ceil(alive.length * 0.6);
  const isFeast = foodAvail >= feastThreshold;
  if (!isFeast && !rng.chance(0.55)) return;

  const hasMoraleArtifacts = state.biome.communalStore.some(
    (i) =>
      i.traits.includes('morale') ||
      i.id === 'fermented_berries' ||
      i.id === 'bone_amulet' ||
      i.id === 'glass_beads',
  );
  const moraleBonus = hasMoraleArtifacts ? 3 : 0;

  if (isFeast) {
    let toConsume = Math.min(foodAvail, Math.max(1, Math.floor(alive.length / 3)));
    while (toConsume > 0) {
      const storeIdx = state.biome.communalStore.findIndex(
        (i) => i.efficiency.foodValue > 0 || i.properties.edibility > 0,
      );
      if (storeIdx >= 0) {
        removeStoreAt(state, storeIdx, cache);
        toConsume -= 1;
        continue;
      }
      let consumedStock = false;
      for (const id of [...catalog.plantFoodIds, ...catalog.fleshIds]) {
        if (consumeStock(state, id, 1)) {
          consumedStock = true;
          break;
        }
      }
      if (!consumedStock) break;
      toConsume -= 1;
    }

    for (const a of alive) {
      a.warmth = Math.min(100, a.warmth + 12 + moraleBonus);
      a.hunger = Math.max(0, a.hunger - 14);
      a.energy = Math.min(100, a.energy + 8 + moraleBonus);
    }

    const relGain = balance.winterRitualRelationshipGain + moraleBonus;
    for (let i = 0; i < alive.length; i++) {
      for (let j = i + 1; j < alive.length; j++) {
        const a = alive[i]!;
        const b = alive[j]!;
        a.relationships[b.id] = Math.min(100, (a.relationships[b.id] ?? 0) + relGain);
        b.relationships[a.id] = Math.min(100, (b.relationships[a.id] ?? 0) + relGain);
      }
    }

    let taught = 0;
    const teachers = alive.filter((a) => a.knownRecipes.length > 0);
    if (teachers.length > 0) {
      teachers.sort((a, b) => {
        const aMentor = a.traits.includes('mentor') ? 1 : 0;
        const bMentor = b.traits.includes('mentor') ? 1 : 0;
        return bMentor - aMentor || b.knownRecipes.length - a.knownRecipes.length;
      });
      const teacher = teachers[0]!;
      const recipeId = rng.pick(teacher.knownRecipes);
      for (const listener of rng.shuffle(alive)) {
        if (taught >= 2) break;
        if (listener.id === teacher.id || listener.knownRecipes.includes(recipeId)) continue;
        if (rng.chance(0.45 + listener.curiosity * 0.04)) {
          listener.knownRecipes.push(recipeId);
          taught += 1;
        }
      }
    }

    trackers.winterRitualsCount += 1;
    const isNotableFeast =
      trackers.winterRitualsCount === 1 || taught > 0 || trackers.winterRitualsCount % 4 === 1;
    emitEvent(
      'winter_ritual',
      isNotableFeast ? 3 : 2,
      [],
      [],
      `Przy zimowym palenisku plemię wyprawiło wspólną ucztę i przekazało młodym opowieści przodków.`,
      { ritualKind: 'feast', populationAlive: alive.length },
    );
    return;
  }

  for (const a of alive) {
    a.warmth = Math.min(100, a.warmth + 8 + moraleBonus);
    a.energy = Math.min(100, a.energy + 4 + moraleBonus);
  }
  const relGain = balance.winterRitualVigilRelationshipGain + moraleBonus;
  for (let i = 0; i < alive.length; i++) {
    for (let j = i + 1; j < alive.length; j++) {
      const a = alive[i]!;
      const b = alive[j]!;
      a.relationships[b.id] = Math.min(100, (a.relationships[b.id] ?? 0) + relGain);
      b.relationships[a.id] = Math.min(100, (b.relationships[a.id] ?? 0) + relGain);
    }
  }

  trackers.winterRitualsCount += 1;
  const isNotableVigil = trackers.winterRitualsCount === 1 || trackers.winterRitualsCount % 5 === 1;
  emitEvent(
    'winter_ritual',
    isNotableVigil ? 3 : 2,
    [],
    [],
    `W mroźną noc mieszkańcy skupili się wokół ogniska na zimowym czuwaniu i obrzędzie jedności.`,
    { ritualKind: 'hearth_vigil', populationAlive: alive.length },
  );
}

export function handleCrisisSchism(
  state: WorldState,
  catalog: MaterialCatalog,
  balance: BalanceConfig,
  rng: SeededRNG,
  trackers: SummaryTrackers,
  cache: TickCache,
  emitEvent: EventEmitter,
): void {
  const alive = state.population.filter((a) => a.status === 'alive');
  if (alive.length < balance.schismMinPop) return;
  if (state.totalTicks - trackers.lastSchismTick < balance.schismCooldownTicks) return;

  let avgHunger = 0;
  let avgWarmth = 0;
  let cooperativeCount = 0;
  for (const a of alive) {
    avgHunger += a.hunger;
    avgWarmth += a.warmth;
    if (a.traits.includes('cooperative')) cooperativeCount += 1;
  }
  avgHunger /= alive.length;
  avgWarmth /= alive.length;

  let hostilePairs = 0;
  for (let i = 0; i < alive.length; i++) {
    for (let j = i + 1; j < alive.length; j++) {
      const a = alive[i]!;
      const b = alive[j]!;
      if ((a.relationships[b.id] ?? 0) < -10 || (b.relationships[a.id] ?? 0) < -10) {
        hostilePairs += 1;
      }
    }
  }

  const foodAvail = countFoodAvailable(state, catalog, cache);
  const extremeStarvation = avgHunger >= 68;
  const compoundCrisis =
    (avgHunger >= 58 || (foodAvail === 0 && avgHunger >= 48)) &&
    (avgWarmth < 50 ||
      state.biome.activeFireTicks === 0 ||
      hostilePairs > 0 ||
      state.weather === 'blizzard' ||
      state.weather === 'drought');

  if (!extremeStarvation && !compoundCrisis) return;

  const prob = Math.max(
    0.03,
    Math.min(
      0.95,
      balance.schismBaseChance +
        (hostilePairs > 0 ? 0.08 : 0) +
        (extremeStarvation ? 0.08 : 0) -
        (cooperativeCount / alive.length) * 0.08,
    ),
  );
  if (!rng.chance(prob)) return;

  const adults = alive.filter((a) => a.age >= 10);
  const candidatePool = adults.length >= 2 ? adults : alive;
  const maxDepart = Math.min(candidatePool.length, alive.length - 3);
  const departedCount = Math.max(2, Math.min(maxDepart, Math.floor(alive.length * 0.3)));
  if (departedCount < 2 || alive.length - departedCount < 3) return;

  const scored = candidatePool.map((agent) => {
    let relSum = 0;
    for (const other of alive) {
      if (other.id !== agent.id) {
        relSum += agent.relationships[other.id] ?? 0;
      }
    }
    const greedyPenalty = agent.traits.includes('greedy') ? -15 : 0;
    return { agent, score: relSum / Math.max(1, alive.length - 1) + greedyPenalty };
  });
  scored.sort((a, b) => a.score - b.score);

  const departed = scored.slice(0, departedCount).map((s) => s.agent);
  const departedIds = new Set(departed.map((a) => a.id));
  const departedRecipes: string[] = [];

  for (const d of departed) {
    d.status = 'departed';
    departedRecipes.push(...d.knownRecipes);
  }

  const remainingAlive = alive.filter((a) => !departedIds.has(a.id));
  cache.toolsDirty = true;

  trackers.lastSchismTick = state.totalTicks;
  trackers.schismsCount += 1;

  emitEvent(
    'schism',
    departedCount >= 3 ? 5 : 4,
    departed.map((d) => d.id),
    departed.map((d) => d.name),
    `W obliczu głębokiego kryzysu doszło do rozłamu — ${departed.map((d) => d.name).join(', ')} opuścili osadę, ruszając w nieznane.`,
    {
      departedCount,
      populationAlive: remainingAlive.length,
    },
  );

  checkLostKnowledgeAfterRemoval(
    departedRecipes,
    departed,
    remainingAlive,
    state,
    catalog,
    trackers,
    emitEvent,
    cache,
  );
}
