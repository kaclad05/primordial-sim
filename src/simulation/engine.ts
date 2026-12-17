import { defaultCraftingEngine } from '../crafting';
import type {
  Agent,
  ChronicleEvent,
  ChronicleEventMetadata,
  ChronicleEventType,
  EventImportance,
  Gender,
  ICraftingEngine,
  SimulationConfig,
  SimulationResult,
  SimulationSummary,
  WorldState,
} from '../types';
import { type PlannedDecision, type SimulationContext, executeAgentDecision, planAgentDecision } from './ai';
import { BALANCE_CONFIG, type BalanceConfig } from './config';
import { NameRegistry } from './names';
import { SeededRNG } from './rng';
import { processHealthAndDiseases } from './society';
import { initializeWorldSettlements, stepWorldMapAndSettlements } from './worldMap';
import {
  type MaterialCatalog,
  SEASONS,
  type SummaryTrackers,
  type TickCache,
  advanceWeatherAndEcosystem,
  buildMaterialCatalog,
  countFoodAvailable,
  createChronicleEvent,
  createInitialWorldState,
  createSummaryTrackers,
  createTickCache,
  getAgentBestGarmentProtection,
  killAgent,
  pickTraits,
  refreshAliveAgentCounts,
} from './world';

export interface SimulationEngineOptions {
  craftingEngine?: ICraftingEngine;
  balanceOverrides?: Partial<BalanceConfig>;
}

export class SimulationEngine {
  private readonly simConfig: SimulationConfig;
  private readonly balance: BalanceConfig;
  private readonly craftingEngine: ICraftingEngine;

  constructor(config: SimulationConfig, options?: SimulationEngineOptions) {
    this.simConfig = config;
    const overrides = options?.balanceOverrides;
    this.balance = {
      ...BALANCE_CONFIG,
      ...overrides,
      startingStocks: {
        ...BALANCE_CONFIG.startingStocks,
        ...overrides?.startingStocks,
      },
      stockCaps: {
        ...BALANCE_CONFIG.stockCaps,
        ...overrides?.stockCaps,
      },
      seasonBaseTemperatures: {
        ...BALANCE_CONFIG.seasonBaseTemperatures,
        ...overrides?.seasonBaseTemperatures,
      },
      weatherBySeason: {
        ...BALANCE_CONFIG.weatherBySeason,
        ...overrides?.weatherBySeason,
      },
    };
    this.craftingEngine = options?.craftingEngine ?? defaultCraftingEngine;
  }

  run(): SimulationResult {
    const seedStr = String(this.simConfig.seed);
    const rng = new SeededRNG(seedStr);
    const initialPopulation = Math.max(
      1,
      Math.floor(this.simConfig.initialPopulation ?? this.balance.defaultInitialPopulation),
    );
    const totalYears = Math.max(0, Math.floor(this.simConfig.years));
    const ticksPerSeason = Math.max(1, this.balance.ticksPerSeason);
    const ticksPerYear = ticksPerSeason * SEASONS.length;

    let agentSeq = 0;
    let eventSeq = 0;
    let itemSeq = 0;

    const nextAgentId = (): string => `agent-${++agentSeq}`;
    const nextEventId = (): string => `evt-${++eventSeq}`;
    const nextInstanceId = (): string => `item-${++itemSeq}`;

    const nameRegistry = new NameRegistry();
    const catalog = buildMaterialCatalog(this.craftingEngine);
    const trackers = createSummaryTrackers(initialPopulation);
    const mode = this.simConfig.mode ?? 'world';
    const state = createInitialWorldState(
      seedStr,
      initialPopulation,
      this.balance,
      catalog,
      rng,
      nameRegistry,
      nextAgentId,
    );
    if (mode === 'world') {
      initializeWorldSettlements(state, rng, this.balance);
    }

    let seasonEvents: ChronicleEvent[] = [];

    const emitEvent = (
      type: ChronicleEventType,
      importance: EventImportance,
      involvedAgents: string[],
      involvedAgentNames: string[],
      description: string,
      metadata?: ChronicleEventMetadata,
    ): void => {
      const evt = createChronicleEvent(
        state,
        nextEventId(),
        type,
        importance,
        involvedAgents,
        involvedAgentNames,
        description,
        metadata,
      );
      state.events.push(evt);
      seasonEvents.push(evt);
    };

    const cache = createTickCache();

    const ctx: SimulationContext = {
      state,
      config: this.balance,
      rng,
      craftingEngine: this.craftingEngine,
      catalog,
      trackers,
      cache,
      nextInstanceId,
      emitEvent,
    };

    const orderIndices: number[] = [];
    const plans: PlannedDecision[] = [];
    const huntingBand: Agent[] = [];

    outer: for (let year = 1; year <= totalYears; year++) {
      for (let seasonIdx = 0; seasonIdx < SEASONS.length; seasonIdx++) {
        const season = SEASONS[seasonIdx]!;
        seasonEvents = [];

        for (let tickInSeason = 1; tickInSeason <= ticksPerSeason; tickInSeason++) {
          state.year = year;
          state.season = season;
          state.tickInSeason = tickInSeason;
          state.totalTicks += 1;

          const aliveAtStart = state.population.filter((a) => a.status === 'alive');
          const aliveStartCount = aliveAtStart.length;
          if (aliveStartCount === 0) {
            state.isExtinct = true;
            state.extinctionYear = year;
            break outer;
          }

          refreshAliveAgentCounts(state, catalog, aliveAtStart, cache);

          advanceWeatherAndEcosystem(
            state,
            catalog,
            this.balance,
            rng,
            trackers,
            emitEvent,
            aliveAtStart,
            cache,
          );

          processHealthAndDiseases(
            state,
            aliveAtStart,
            rng,
            this.balance,
            cache,
            emitEvent,
          );

          if (mode === 'world' && tickInSeason === 1) {
            stepWorldMapAndSettlements(state, rng, this.balance, emitEvent);
          }

          // Plan decisions (identifying cooperative hunting bands) using indexed array
          plans.length = aliveStartCount;
          orderIndices.length = aliveStartCount;
          huntingBand.length = 0;
          for (let i = 0; i < aliveStartCount; i++) {
            const agent = aliveAtStart[i]!;
            const plan = planAgentDecision(agent, ctx, aliveStartCount);
            plans[i] = plan;
            orderIndices[i] = i;
            if (plan.action === 'hunt') {
              huntingBand.push(agent);
            }
          }

          // Shuffle execution order indices in-place
          for (let i = aliveStartCount - 1; i > 0; i--) {
            const j = Math.floor(rng.next() * (i + 1));
            const tmp = orderIndices[i]!;
            orderIndices[i] = orderIndices[j]!;
            orderIndices[j] = tmp;
          }

          // Execute actions in randomized deterministic order
          for (let k = 0; k < aliveStartCount; k++) {
            const idx = orderIndices[k]!;
            const agent = aliveAtStart[idx]!;
            if (agent.status !== 'alive') continue;
            executeAgentDecision(
              agent,
              plans[idx]!,
              ctx,
              aliveAtStart,
              huntingBand.length,
              huntingBand,
            );
          }

          // Physiology, aging & survival checks
          let aliveCountAfterActions = 0;
          for (let i = 0; i < aliveStartCount; i++) {
            if (aliveAtStart[i]!.status === 'alive') aliveCountAfterActions += 1;
          }
          const shelterCoverage = Math.min(
            1,
            (state.biome.shelterCount * 3) / Math.max(1, aliveCountAfterActions),
          );

          for (let i = 0; i < aliveStartCount; i++) {
            const agent = aliveAtStart[i]!;
            if (agent.status !== 'alive') continue;
            const action = plans[i]!.action;

            // Hunger accumulation (0 = full, 100 = starvation death)
            let hungerDelta = this.balance.baseHungerGainPerTick;
            if (action === 'hunt' || action === 'mine') {
              hungerDelta += this.balance.activeHungerBonus;
            } else if (action === 'rest') {
              hungerDelta = Math.max(1, hungerDelta - this.balance.restingHungerReduction);
            }
            agent.hunger = Math.min(100, Math.max(0, agent.hunger + hungerDelta));

            // Warmth & cold exposure (100 = warm, 0 = hypothermia death)
            if (state.temperature < this.balance.comfortTemperature) {
              const coldGap = this.balance.comfortTemperature - state.temperature;
              let warmthLoss = coldGap * this.balance.coldLossMultiplier;

              if (state.biome.activeFireTicks > 0) {
                warmthLoss *= 1 - this.balance.fireExposureMitigation;
              }
              if (shelterCoverage > 0) {
                warmthLoss *= 1 - shelterCoverage * this.balance.maxShelterMitigation;
              }
              if (agent.traits.includes('resilient')) {
                warmthLoss *= 0.8;
              }
              if (agent.age < 6 && state.biome.shelterCount === 0 && state.biome.activeFireTicks === 0) {
                warmthLoss *= 1.2;
              }

              const garmentProtection =
                getAgentBestGarmentProtection(agent) * this.balance.garmentWarmthMultiplier;
              warmthLoss = Math.max(0, warmthLoss - garmentProtection);

              const passiveFireWarmth =
                state.biome.activeFireTicks > 0 ? this.balance.firePassiveWarmthBonus : 0;

              agent.warmth = Math.min(
                100,
                Math.max(0, agent.warmth - warmthLoss + passiveFireWarmth),
              );
            } else {
              agent.warmth = Math.min(100, agent.warmth + this.balance.warmthRecoveryWarmTemp);
              if (state.weather === 'heatwave' && state.temperature >= 32) {
                agent.energy = Math.max(0, agent.energy - 4);
              }
            }

            // Starvation damage
            if (agent.hunger >= 100) {
              agent.health = Math.max(0, agent.health - this.balance.criticalStarvationDamage);
              if (agent.health <= 0) {
                killAgent(agent, 'starvation', state, catalog, trackers, this.balance, emitEvent, cache);
                continue;
              }
            } else if (agent.hunger >= this.balance.starvationThreshold) {
              const dmg =
                this.balance.severeStarvationDamage *
                (agent.traits.includes('resilient') ? 0.7 : 1);
              agent.health = Math.max(0, agent.health - dmg);
              if (agent.health <= 0) {
                killAgent(agent, 'starvation', state, catalog, trackers, this.balance, emitEvent, cache);
                continue;
              }
            }

            // Hypothermia damage
            if (agent.warmth <= 0) {
              agent.health = Math.max(0, agent.health - this.balance.lethalHypothermiaDamage);
              if (agent.health <= 0) {
                killAgent(agent, 'hypothermia', state, catalog, trackers, this.balance, emitEvent, cache);
                continue;
              }
            } else if (agent.warmth <= this.balance.hypothermiaThreshold) {
              const dmg =
                this.balance.hypothermiaDamage * (agent.traits.includes('resilient') ? 0.7 : 1);
              agent.health = Math.max(0, agent.health - dmg);
              if (agent.health <= 0) {
                killAgent(agent, 'hypothermia', state, catalog, trackers, this.balance, emitEvent, cache);
                continue;
              }
            }

            // Natural healing when fed and warm
            if (
              agent.hunger < 45 &&
              agent.warmth > 55 &&
              agent.energy > 35 &&
              agent.health < 100
            ) {
              agent.health = Math.min(100, agent.health + this.balance.naturalHealthRecovery);
            }

            // Aging and natural old-age mortality
            agent.age = Math.round((agent.age + 1 / ticksPerYear) * 10000) / 10000;
            if (agent.age >= this.balance.oldAgeStart) {
              let oldAgeChance = this.balance.oldAgeLowTickDeathChance;
              if (agent.age >= this.balance.oldAgeHigh) {
                oldAgeChance = this.balance.oldAgeHighTickDeathChance;
              } else if (agent.age >= this.balance.oldAgeMid) {
                oldAgeChance = this.balance.oldAgeMidTickDeathChance;
              }
              if (agent.traits.includes('resilient')) {
                oldAgeChance *= 0.65;
              }
              if (rng.chance(oldAgeChance)) {
                killAgent(agent, 'old_age', state, catalog, trackers, this.balance, emitEvent, cache);
                continue;
              }
            }
          }

          // Social sharing and scarcity conflicts
          const survivorsAfterPhys = aliveAtStart.filter((a) => a.status === 'alive');
          this.handleSocialInteractions(
            state,
            catalog,
            rng,
            trackers,
            cache,
            survivorsAfterPhys,
            emitEvent,
          );

          // Check population peak & extinction
          let aliveEndCount = 0;
          for (let i = 0; i < survivorsAfterPhys.length; i++) {
            if (survivorsAfterPhys[i]!.status === 'alive') aliveEndCount += 1;
          }
          if (aliveEndCount > trackers.peakPopulation) {
            trackers.peakPopulation = aliveEndCount;
          }

          if (aliveEndCount === 0) {
            state.isExtinct = true;
            state.extinctionYear = year;
            emitEvent(
              'extinction',
              5,
              [],
              [],
              `Osada przestała istnieć w roku ${year} — nikt nie przetrwał próby czasu.`,
              { populationAlive: 0 },
            );
            this.simConfig.onSeasonEnd?.(state, seasonEvents);
            break outer;
          }
        }

        // End-of-season demographic events and milestones
        this.handleSeasonBirths(
          state,
          catalog,
          rng,
          nameRegistry,
          trackers,
          nextAgentId,
          emitEvent,
        );
        this.checkMilestones(state, trackers, emitEvent);

        this.simConfig.onSeasonEnd?.(state, seasonEvents);
      }
    }

    const finalAlivePopulation = state.population.filter((a) => a.status === 'alive').length;

    const summary: SimulationSummary = {
      seed: seedStr,
      yearsSimulated: state.isExtinct ? (state.extinctionYear ?? state.year) : totalYears,
      survived: !state.isExtinct,
      extinctionYear: state.isExtinct ? state.extinctionYear : undefined,
      peakPopulation: trackers.peakPopulation,
      finalAlivePopulation,
      highestTier: state.highestTierReached,
      fireDiscoveredYear: trackers.fireDiscoveredYear,
      ceramicsDiscoveredYear: trackers.ceramicsDiscoveredYear,
      bronzeDiscoveredYear: trackers.bronzeDiscoveredYear,
      ironDiscoveredYear: trackers.ironDiscoveredYear,
      classicalDiscoveredYear: trackers.classicalDiscoveredYear,
      deathsByCause: { ...trackers.deathsByCause },
      technologiesLostCount: trackers.technologiesLostCount,
      technologiesRediscoveredCount: trackers.technologiesRediscoveredCount,
      settlementsFoundedCount: state.settlements ? state.settlements.length : undefined,
      activeSettlementsCount: state.settlements
        ? state.settlements.filter((s) => !s.isAbandoned).length
        : undefined,
    };

    return {
      finalState: state,
      events: state.events,
      summary,
    };
  }

  private handleSocialInteractions(
    state: WorldState,
    catalog: MaterialCatalog,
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
          this.balance.knowledgeTransmissionBase *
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
      if (attacker.age < 12 || attacker.hunger <= this.balance.conflictHungerThreshold) continue;

      let conflictProb = this.balance.conflictBaseChance;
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

      let dmg = rng.int(this.balance.conflictDamageMin, this.balance.conflictDamageMax);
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
        killAgent(victim, 'conflict', state, catalog, trackers, this.balance, emitEvent, cache);
      }
      break;
    }
  }

  private handleSeasonBirths(
    state: WorldState,
    catalog: MaterialCatalog,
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
      this.balance.baseCarryingCapacity +
      state.biome.shelterCount * this.balance.capacityPerShelter;
    if (alive.length >= carryingCapacity) return;

    let avgHunger = 0;
    let avgWarmth = 0;
    for (const a of alive) {
      avgHunger += a.hunger;
      avgWarmth += a.warmth;
    }
    avgHunger /= alive.length;
    avgWarmth /= alive.length;

    if (avgHunger > this.balance.birthMaxHunger || avgWarmth < this.balance.birthMinWarmth) {
      return;
    }
    if (countFoodAvailable(state, catalog) < alive.length * 0.8) {
      return;
    }

    const fertileFemales = alive.filter(
      (a) =>
        a.gender === 'female' &&
        a.age >= this.balance.fertileMinAge &&
        a.age <= this.balance.fertileMaxAgeFemale &&
        a.hunger < 65 &&
        a.health > 50,
    );
    const fertileMales = alive.filter(
      (a) =>
        a.gender === 'male' &&
        a.age >= this.balance.fertileMinAge &&
        a.age <= this.balance.fertileMaxAgeMale &&
        a.hunger < 65 &&
        a.health > 50,
    );
    if (fertileFemales.length === 0 || fertileMales.length === 0) return;

    const capacityFactor = Math.max(0.15, 1 - alive.length / (carryingCapacity + 2));
    const birthProb = Math.min(0.45, this.balance.birthBaseChancePerSeason * capacityFactor);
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

  private checkMilestones(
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
}

export function runSimulation(
  config: SimulationConfig,
  options?: SimulationEngineOptions,
): SimulationResult {
  return new SimulationEngine(config, options).run();
}
