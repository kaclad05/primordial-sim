import type {
  Agent,
  ChronicleEvent,
  ChronicleEventMetadata,
  ChronicleEventType,
  EventImportance,
  ICraftingEngine,
  Season,
  SimulationConfig,
  SimulationMode,
  SimulationSummary,
  WorldState,
} from '../types';
import {
  type PlannedDecision,
  type SimulationContext,
  executeAgentDecision,
  planAgentDecision,
} from './ai';
import type { BalanceConfig } from './config';
import { handleCrisisSchism, handleWinterRitual } from './culture';
import { NameRegistry } from './names';
import { applyAgentPhysiologyAndAging } from './physiology';
import { SeededRNG } from './rng';
import { checkMilestones, handleSeasonBirths, handleSocialInteractions } from './social';
import { processHealthAndDiseases, processMasterApprenticeSystem } from './society';
import { initializeWorldSettlements, stepWorldMapAndSettlements } from './worldMap';
import {
  type MaterialCatalog,
  SEASONS,
  type SummaryTrackers,
  type TickCache,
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

export interface SimulationRuntime {
  seedStr: string;
  simConfig: SimulationConfig;
  balance: BalanceConfig;
  craftingEngine: ICraftingEngine;
  rng: SeededRNG;
  mode: SimulationMode;
  ticksPerSeason: number;
  ticksPerYear: number;
  nameRegistry: NameRegistry;
  catalog: MaterialCatalog;
  trackers: SummaryTrackers;
  cache: TickCache;
  state: WorldState;
  ctx: SimulationContext;
  seasonEvents: ChronicleEvent[];
  nextAgentId: () => string;
  nextEventId: () => string;
  nextInstanceId: () => string;
  emitEvent: (
    type: ChronicleEventType,
    importance: EventImportance,
    involvedAgents: string[],
    involvedAgentNames: string[],
    description: string,
    metadata?: ChronicleEventMetadata,
  ) => void;
  orderIndices: number[];
  plans: PlannedDecision[];
  huntingBand: Agent[];
}

export function createSimulationRuntime(
  simConfig: SimulationConfig,
  balance: BalanceConfig,
  craftingEngine: ICraftingEngine,
): SimulationRuntime {
  const seedStr = String(simConfig.seed);
  const rng = new SeededRNG(seedStr);
  const initialPopulation = Math.max(
    1,
    Math.floor(simConfig.initialPopulation ?? balance.defaultInitialPopulation),
  );
  const ticksPerSeason = Math.max(1, balance.ticksPerSeason);
  const ticksPerYear = ticksPerSeason * SEASONS.length;

  let agentSeq = 0;
  let eventSeq = 0;
  let itemSeq = 0;

  const nextAgentId = (): string => `agent-${++agentSeq}`;
  const nextEventId = (): string => `evt-${++eventSeq}`;
  const nextInstanceId = (): string => `item-${++itemSeq}`;

  const nameRegistry = new NameRegistry();
  const catalog = buildMaterialCatalog(craftingEngine);
  const trackers = createSummaryTrackers(initialPopulation);
  const mode = simConfig.mode ?? 'world';
  const state = createInitialWorldState(
    seedStr,
    initialPopulation,
    balance,
    catalog,
    rng,
    nameRegistry,
    nextAgentId,
  );
  if (mode === 'world') {
    initializeWorldSettlements(state, rng, balance);
  }

  const runtime: SimulationRuntime = {
    seedStr,
    simConfig,
    balance,
    craftingEngine,
    rng,
    mode,
    ticksPerSeason,
    ticksPerYear,
    nameRegistry,
    catalog,
    trackers,
    cache: createTickCache(),
    state,
    ctx: undefined as unknown as SimulationContext,
    seasonEvents: [],
    nextAgentId,
    nextEventId,
    nextInstanceId,
    emitEvent: undefined as unknown as SimulationRuntime['emitEvent'],
    orderIndices: [],
    plans: [],
    huntingBand: [],
  };

  runtime.emitEvent = (
    type: ChronicleEventType,
    importance: EventImportance,
    involvedAgents: string[],
    involvedAgentNames: string[],
    description: string,
    metadata?: ChronicleEventMetadata,
  ): void => {
    const evt = createChronicleEvent(
      runtime.state,
      nextEventId(),
      type,
      importance,
      involvedAgents,
      involvedAgentNames,
      description,
      metadata,
    );
    runtime.state.events.push(evt);
    runtime.seasonEvents.push(evt);
  };

  runtime.ctx = {
    state: runtime.state,
    config: balance,
    rng,
    craftingEngine,
    catalog,
    trackers,
    cache: runtime.cache,
    nextInstanceId,
    emitEvent: runtime.emitEvent,
  };

  return runtime;
}

export function runSingleTick(
  runtime: SimulationRuntime,
  year: number,
  season: Season,
  tickInSeason: number,
): 'ok' | 'extinct_at_start' | 'extinct_at_end' {
  const {
    state,
    balance,
    rng,
    catalog,
    trackers,
    cache,
    ctx,
    emitEvent,
    mode,
    ticksPerYear,
    orderIndices,
    plans,
    huntingBand,
  } = runtime;

  state.year = year;
  state.season = season;
  state.tickInSeason = tickInSeason;
  state.totalTicks += 1;

  if (state.researchBoostTicks && state.researchBoostTicks > 0) {
    state.researchBoostTicks -= 1;
  }

  const aliveAtStart = state.population.filter((a) => a.status === 'alive');
  const aliveStartCount = aliveAtStart.length;
  if (aliveStartCount === 0) {
    state.isExtinct = true;
    state.extinctionYear = year;
    return 'extinct_at_start';
  }

  refreshAliveAgentCounts(state, catalog, aliveAtStart, cache);
  if (state.biome.archive && state.biome.archive.length > 0) {
    studyArchiveIfNeeded(state, aliveAtStart, catalog, cache);
  }

  advanceWeatherAndEcosystem(
    state,
    catalog,
    balance,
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
    balance,
    cache,
    emitEvent,
    trackers,
  );

  if (mode === 'world' && tickInSeason === 1) {
    stepWorldMapAndSettlements(state, rng, balance, emitEvent, trackers);
  }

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

  for (let i = aliveStartCount - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    const tmp = orderIndices[i]!;
    orderIndices[i] = orderIndices[j]!;
    orderIndices[j] = tmp;
  }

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
    balance,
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
    balance,
    rng,
    trackers,
    cache,
    survivorsAfterPhys,
    emitEvent,
  );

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
    runtime.simConfig.onSeasonEnd?.(state, runtime.seasonEvents);
    return 'extinct_at_end';
  }

  return 'ok';
}

export function runEndOfSeason(runtime: SimulationRuntime, season: Season): void {
  const { state, catalog, balance, rng, trackers, cache, emitEvent, nameRegistry, nextAgentId } =
    runtime;

  if (season === 'winter') {
    handleWinterRitual(state, catalog, balance, rng, trackers, cache, emitEvent);
    const aliveAfterWinter = state.population.filter((a) => a.status === 'alive');
    ageArchiveEntries(state, aliveAfterWinter, catalog, trackers, balance, emitEvent, cache);
  }
  const aliveForMentoring = state.population.filter((a) => a.status === 'alive');
  processMasterApprenticeSystem(
    state,
    aliveForMentoring,
    rng,
    emitEvent,
    balance.knowledgeTransmissionBase,
  );
  handleCrisisSchism(state, catalog, balance, rng, trackers, cache, emitEvent);
  handleSeasonBirths(
    state,
    catalog,
    balance,
    rng,
    nameRegistry,
    trackers,
    nextAgentId,
    emitEvent,
  );
  checkMilestones(state, trackers, emitEvent);

  runtime.simConfig.onSeasonEnd?.(state, runtime.seasonEvents);
}

export function buildSimulationSummary(
  runtime: SimulationRuntime,
  yearsSimulated: number,
): SimulationSummary {
  const { seedStr, state, trackers } = runtime;
  const finalAlivePopulation = state.population.filter((a) => a.status === 'alive').length;

  return {
    seed: seedStr,
    yearsSimulated: state.isExtinct ? (state.extinctionYear ?? state.year) : yearsSimulated,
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
}
