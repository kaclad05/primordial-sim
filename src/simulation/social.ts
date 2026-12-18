import type {
  Agent,
  ChronicleEventMetadata,
  ChronicleEventType,
  EventImportance,
  Gender,
  WorldState,
} from '../types';
import type { BalanceConfig } from './config';
import type { NameRegistry } from './names';
import type { SeededRNG } from './rng';
import {
  type MaterialCatalog,
  type SummaryTrackers,
  type TickCache,
  countFoodAvailable,
  killAgent,
  pickTraits,
} from './world';

type EventEmitter = (
  type: ChronicleEventType,
  importance: EventImportance,
  involvedAgents: string[],
  involvedAgentNames: string[],
  description: string,
  metadata?: ChronicleEventMetadata,
) => void;

export function handleSocialInteractions(
    state: WorldState,
    catalog: MaterialCatalog,
    balance: BalanceConfig,
    rng: SeededRNG,
    trackers: SummaryTrackers,
    cache: TickCache,
    alive: Agent[],
    emitEvent: (
      type: ChronicleEventType,
      importance: EventImportance,
      involvedAgents: string[],
      involvedAgentNames: string[],
      description: string,
      metadata?: ChronicleEventMetadata,
    ) => void,
  ): void {
    if (alive.length < 2) return;

    // 1. Cooperative food sharing if any villager carries surplus food while another starves
    for (let i = 0; i < alive.length; i++) {
      const giver = alive[i]!;
      if (giver.hunger > 55) continue;
      if (!giver.traits.includes('cooperative') && !giver.traits.includes('mentor')) continue;

      let foodCount = 0;
      let firstFoodIdx = -1;
      for (let j = 0; j < giver.inventory.length; j++) {
        if (giver.inventory[j]!.efficiency.foodValue > 0) {
          if (firstFoodIdx < 0) firstFoodIdx = j;
          foodCount += 1;
        }
      }
      if (foodCount < 2 || firstFoodIdx < 0) continue;

      for (let k = 0; k < alive.length; k++) {
        const other = alive[k]!;
        if (
          other.id !== giver.id &&
          other.hunger > 70 &&
          (giver.relationships[other.id] ?? 0) >= 0 &&
          !other.inventory.some((item) => item.efficiency.foodValue > 0)
        ) {
          const [shared] = giver.inventory.splice(firstFoodIdx, 1);
          if (shared) {
            other.hunger = Math.max(0, other.hunger - shared.efficiency.foodValue);
            giver.relationships[other.id] = Math.min(100, (giver.relationships[other.id] ?? 0) + 6);
            other.relationships[giver.id] = Math.min(100, (other.relationships[giver.id] ?? 0) + 10);
          }
          break;
        }
      }
    }

    // 1b. Active mentoring: masters teach apprentices (especially children and youths)
    if (state.tickInSeason === 3) {
      const teachers = alive.filter(
        (a) => a.age >= 16 && a.hunger < 58 && a.knownRecipes.length > 0,
      );
      if (teachers.length > 0) {
        const teacher = rng.pick(teachers);
        const teachChance =
          balance.knowledgeTransmissionBase *
          (0.65 +
            (teacher.traits.includes('mentor') ? 0.5 : 0) +
            (teacher.role === 'elder' ? 0.35 : 0));
        if (rng.chance(teachChance)) {
          const candidates = alive.filter(
            (s) =>
              s.id !== teacher.id &&
              s.age >= 10 &&
              s.hunger < 65 &&
              teacher.knownRecipes.some((r) => !s.knownRecipes.includes(r)),
          );
          if (candidates.length > 0) {
            const childStudent = candidates.find((s) => s.parentIds?.includes(teacher.id));
            const student = childStudent ?? rng.pick(candidates);
            const missing = teacher.knownRecipes.filter((r) => !student.knownRecipes.includes(r));
            if (missing.length > 0) {
              const recipeId = rng.pick(missing);
              student.knownRecipes.push(recipeId);
              teacher.relationships[student.id] = Math.min(100, (teacher.relationships[student.id] ?? 0) + 8);
              student.relationships[teacher.id] = Math.min(100, (student.relationships[teacher.id] ?? 0) + 12);
              const rec = trackers.discoveryByRecipeId.get(recipeId);
              if (rec && rec.tier >= 2 && rng.chance(0.45)) {
                emitEvent(
                  'cooperation',
                  3,
                  [teacher.id, student.id],
                  [teacher.name, student.name],
                  `${teacher.name} przekazał ${student.name} tajniki rzemiosła: ${rec.itemNamePl}.`,
                  { itemId: rec.itemId, itemNamePl: rec.itemNamePl, tier: rec.tier },
                );
              }
            }
          }
        }
      }
    }

    // 2. Scarcity conflicts when food is gone and hunger exceeds threshold
    const campFood = countFoodAvailable(state, catalog, cache);
    if (campFood > 0) return;

    for (const attacker of rng.shuffle(alive)) {
      if (attacker.status !== 'alive') continue;
      if (attacker.age < 12 || attacker.hunger <= balance.conflictHungerThreshold) continue;

      let conflictProb = balance.conflictBaseChance;
      if (attacker.traits.includes('greedy')) conflictProb *= 2.0;
      if (attacker.traits.includes('cooperative')) conflictProb *= 0.35;
      if (!rng.chance(conflictProb)) continue;

      const currentAlive = state.population.filter((a) => a.status === 'alive' && a.id !== attacker.id);
      if (currentAlive.length === 0) break;

      const withFood = currentAlive.filter((v) =>
        v.inventory.some((i) => i.efficiency.foodValue > 0),
      );
      const pool = withFood.length > 0 ? withFood : currentAlive;
      const victim = rng.pick(pool);

      const foodIdx = victim.inventory.findIndex((i) => i.efficiency.foodValue > 0);
      if (foodIdx >= 0) {
        const [stolen] = victim.inventory.splice(foodIdx, 1);
        if (stolen) {
          attacker.hunger = Math.max(0, attacker.hunger - stolen.efficiency.foodValue);
        }
      }

      attacker.relationships[victim.id] = Math.max(
        -100,
        (attacker.relationships[victim.id] ?? 0) - 22,
      );
      victim.relationships[attacker.id] = Math.max(
        -100,
        (victim.relationships[attacker.id] ?? 0) - 30,
      );

      let dmg = rng.int(balance.conflictDamageMin, balance.conflictDamageMax);
      if (victim.traits.includes('resilient')) {
        dmg = Math.round(dmg * 0.7);
      }
      victim.health = Math.max(0, victim.health - dmg);
      const victimDied = victim.health <= 0;

      const aliveCountNow = state.population.filter((a) => a.status === 'alive').length - (victimDied ? 1 : 0);
      emitEvent(
        'conflict',
        victimDied ? 4 : 3,
        [attacker.id, victim.id],
        [attacker.name, victim.name],
        `${attacker.name} w desperacji głodu zaatakował ${victim.name} w walce o resztki jedzenia.`,
        {
          victimName: victim.name,
          causeOfDeath: victimDied ? 'conflict' : undefined,
          populationAlive: Math.max(0, aliveCountNow),
        },
      );

      if (victimDied) {
        killAgent(victim, 'conflict', state, catalog, trackers, balance, emitEvent, cache);
      }
      break;
    }
  }

export function handleSeasonBirths(
    state: WorldState,
    catalog: MaterialCatalog,
    balance: BalanceConfig,
    rng: SeededRNG,
    nameRegistry: NameRegistry,
    trackers: SummaryTrackers,
    nextAgentId: () => string,
    emitEvent: (
      type: ChronicleEventType,
      importance: EventImportance,
      involvedAgents: string[],
      involvedAgentNames: string[],
      description: string,
      metadata?: ChronicleEventMetadata,
    ) => void,
  ): void {
    const alive = state.population.filter((a) => a.status === 'alive');
    if (alive.length < 2) return;

    const carryingCapacity =
      balance.baseCarryingCapacity +
      state.biome.shelterCount * balance.capacityPerShelter;
    if (alive.length >= carryingCapacity) return;

    let avgHunger = 0;
    let avgWarmth = 0;
    for (const a of alive) {
      avgHunger += a.hunger;
      avgWarmth += a.warmth;
    }
    avgHunger /= alive.length;
    avgWarmth /= alive.length;

    if (avgHunger > balance.birthMaxHunger || avgWarmth < balance.birthMinWarmth) {
      return;
    }
    if (countFoodAvailable(state, catalog) < alive.length * 0.8) {
      return;
    }

    const fertileFemales = alive.filter(
      (a) =>
        a.gender === 'female' &&
        a.age >= balance.fertileMinAge &&
        a.age <= balance.fertileMaxAgeFemale &&
        a.hunger < 65 &&
        a.health > 50,
    );
    const fertileMales = alive.filter(
      (a) =>
        a.gender === 'male' &&
        a.age >= balance.fertileMinAge &&
        a.age <= balance.fertileMaxAgeMale &&
        a.hunger < 65 &&
        a.health > 50,
    );
    if (fertileFemales.length === 0 || fertileMales.length === 0) return;

    const capacityFactor = Math.max(0.15, 1 - alive.length / (carryingCapacity + 2));
    const birthProb = Math.min(0.45, balance.birthBaseChancePerSeason * capacityFactor);
    if (!rng.chance(birthProb)) return;

    const mother = rng.pick(fertileFemales);
    const compatibleFathers = fertileMales.filter(
      (m) => (mother.relationships[m.id] ?? 0) >= -10,
    );
    if (compatibleFathers.length === 0) return;
    const father = rng.pick(compatibleFathers);

    const gender: Gender = rng.chance(0.5) ? 'female' : 'male';
    const childName = nameRegistry.generate(gender, rng, father.name);
    const curiosity = Math.max(
      1,
      Math.min(10, Math.round((mother.curiosity + father.curiosity) / 2) + rng.int(-2, 2)),
    );

    const child: Agent = {
      id: nextAgentId(),
      name: childName,
      age: 0,
      gender,
      health: 100,
      hunger: 20,
      warmth: Math.max(60, Math.round((mother.warmth + father.warmth) / 2)),
      energy: 90,
      curiosity,
      knownRecipes: [],
      relationships: {},
      traits: pickTraits(rng, rng.chance(0.4) ? 2 : 1),
      status: 'alive',
      inventory: [],
      parentIds: [mother.id, father.id],
      settlementId: mother.settlementId,
    };

    for (const villager of alive) {
      const affinity = villager.id === mother.id || villager.id === father.id ? 50 : 15;
      child.relationships[villager.id] = affinity;
      villager.relationships[child.id] = affinity;
    }

    state.population.push(child);
    const newAliveCount = alive.length + 1;
    if (newAliveCount > trackers.peakPopulation) {
      trackers.peakPopulation = newAliveCount;
    }

    emitEvent(
      'birth',
      3,
      [child.id, mother.id, father.id],
      [child.name, mother.name, father.name],
      `W osadzie przyszło na świat dziecko: ${child.name} (rodzice: ${mother.name} i ${father.name}).`,
      { populationAlive: newAliveCount },
    );
  }

export function checkMilestones(
    state: WorldState,
    trackers: SummaryTrackers,
    emitEvent: (
      type: ChronicleEventType,
      importance: EventImportance,
      involvedAgents: string[],
      involvedAgentNames: string[],
      description: string,
      metadata?: ChronicleEventMetadata,
    ) => void,
  ): void {
    const aliveCount = state.population.filter((a) => a.status === 'alive').length;

    for (const popTarget of [15, 25]) {
      if (aliveCount >= popTarget && !trackers.populationMilestonesHit.has(popTarget)) {
        trackers.populationMilestonesHit.add(popTarget);
        emitEvent(
          'milestone',
          4,
          [],
          [],
          `Osada rozrosła się i liczy już ${aliveCount} żywych mieszkańców.`,
          { populationAlive: aliveCount },
        );
      }
    }

    if (state.season === 'winter') {
      for (const yearTarget of [25, 50, 100]) {
        if (state.year === yearTarget && !trackers.yearMilestonesHit.has(yearTarget)) {
          trackers.yearMilestonesHit.add(yearTarget);
          emitEvent(
            'milestone',
            4,
            [],
            [],
            `Minęło ${yearTarget} lat od założenia osady (${aliveCount} ocalałych).`,
            { populationAlive: aliveCount },
          );
        }
      }
    }
  }
