import { defaultCraftingEngine } from '../crafting';
import type {
  Agent,
  ChronicleEvent,
  ChronicleEventMetadata,
  ChronicleEventType,
  EventImportance,
  ICraftingEngine,
  SimulationConfig,
  SimulationResult,
  SimulationSummary,
} from '../types';
import {
  type PlannedDecision,
  type SimulationContext,
  executeAgentDecision,
  planAgentDecision,
} from './ai';
import { BALANCE_CONFIG, type BalanceConfig } from './config';
import { handleCrisisSchism, handleWinterRitual } from './culture';
import { NameRegistry } from './names';
import { applyAgentPhysiologyAndAging } from './physiology';
import { SeededRNG } from './rng';
import { checkMilestones, handleSeasonBirths, handleSocialInteractions } from './social';
import { processHealthAndDiseases, processMasterApprenticeSystem } from './society';
import { initializeWorldSettlements, stepWorldMapAndSettlements } from './worldMap';
import {
  SEASONS,
  advanceWeatherAndEcosystem,
  ageArchiveEntries,
  buildMaterialCatalog,
  createChronicleEvent,
  createInitialWorldState,
  createSummaryTrackers,
  createTickCache,
  refreshAliveAgentCounts,
  studyArchiveIfNeeded,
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
          if (state.biome.archive && state.biome.archive.length > 0) {
            studyArchiveIfNeeded(state, aliveAtStart, catalog, cache);
          }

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
            trackers,
          );

          if (mode === 'world' && tickInSeason === 1) {
            stepWorldMapAndSettlements(state, rng, this.balance, emitEvent, trackers);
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


          applyAgentPhysiologyAndAging(
            aliveAtStart,
            plans,
            state,
            catalog,
            this.balance,
            rng,
            trackers,
            cache,
            ticksPerYear,
            emitEvent,
          );

          const survivorsAfterPhys = aliveAtStart.filter((a) => a.status === 'alive');
          handleSocialInteractions(
            state,
            catalog,
            this.balance,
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
        if (season === 'winter') {
          handleWinterRitual(state, catalog, this.balance, rng, trackers, cache, emitEvent);
          const aliveAfterWinter = state.population.filter((a) => a.status === 'alive');
          ageArchiveEntries(state, aliveAfterWinter, catalog, trackers, this.balance, emitEvent, cache);
        }
        const aliveForMentoring = state.population.filter((a) => a.status === 'alive');
        processMasterApprenticeSystem(
          state,
          aliveForMentoring,
          rng,
          emitEvent,
          this.balance.knowledgeTransmissionBase,
        );
        handleCrisisSchism(state, catalog, this.balance, rng, trackers, cache, emitEvent);
        handleSeasonBirths(
          state,
          catalog,
          this.balance,
          rng,
          nameRegistry,
          trackers,
          nextAgentId,
          emitEvent,
        );
        checkMilestones(state, trackers, emitEvent);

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
      archivedTechnologiesCount: trackers.archivedTechnologiesCount,
      winterRitualsCount: trackers.winterRitualsCount,
      schismsCount: trackers.schismsCount,
      epidemicsCount: trackers.epidemicsCount,
      treatiesCount: trackers.treatiesCount,
      conquestsCount: trackers.conquestsCount,
      diffusedTechnologiesCount: trackers.diffusedTechnologiesCount,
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
}

export function runSimulation(
  config: SimulationConfig,
  options?: SimulationEngineOptions,
): SimulationResult {
  return new SimulationEngine(config, options).run();
}
