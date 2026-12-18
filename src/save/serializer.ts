import { defaultCraftingEngine } from '../crafting';
import { BALANCE_CONFIG, type BalanceConfig } from '../simulation/config';
import { SimulationEngine } from '../simulation/engine';
import type { InteractiveSimulationSession } from '../simulation/interactive';
import { rebuildTickCacheFromState } from '../simulation/cache';
import {
  type ICraftingEngine,
  SAVE_SCHEMA_VERSION,
  type SaveGameFile,
  type SerializedTrackers,
} from '../types';

export interface ExportSaveOptions {
  isAutosave?: boolean;
  savedAtIso?: string;
}

export interface ImportSaveOptions {
  craftingEngine?: ICraftingEngine;
  balanceOverrides?: Partial<BalanceConfig>;
  autosaveIntervalYears?: number;
  onAutosave?: (session: InteractiveSimulationSession, year: number) => void;
}

export function exportSaveGame(
  session: InteractiveSimulationSession,
  slotId: string,
  namePl: string,
  options?: ExportSaveOptions,
): SaveGameFile {
  const runtime = session.getRuntime();
  const state = runtime.state;
  const trackers = runtime.trackers;
  const sessionSnap = session.getSessionSnapshot();
  const aliveCount = state.population.filter((a) => a.status === 'alive').length;

  const serializedTrackers: SerializedTrackers = {
    peakPopulation: trackers.peakPopulation,
    deathsByCause: { ...trackers.deathsByCause },
    fireDiscoveredYear: trackers.fireDiscoveredYear,
    ceramicsDiscoveredYear: trackers.ceramicsDiscoveredYear,
    bronzeDiscoveredYear: trackers.bronzeDiscoveredYear,
    ironDiscoveredYear: trackers.ironDiscoveredYear,
    classicalDiscoveredYear: trackers.classicalDiscoveredYear,
    technologiesLostCount: trackers.technologiesLostCount,
    technologiesRediscoveredCount: trackers.technologiesRediscoveredCount,
    archivedTechnologiesCount: trackers.archivedTechnologiesCount,
    winterRitualsCount: trackers.winterRitualsCount,
    schismsCount: trackers.schismsCount,
    epidemicsCount: trackers.epidemicsCount,
    treatiesCount: trackers.treatiesCount,
    conquestsCount: trackers.conquestsCount,
    diffusedTechnologiesCount: trackers.diffusedTechnologiesCount,
    lastSchismTick: trackers.lastSchismTick,
    populationMilestonesHit: [...trackers.populationMilestonesHit],
    yearMilestonesHit: [...trackers.yearMilestonesHit],
    lastCrisisSeasonWeather: trackers.lastCrisisSeasonWeather,
    lastCooperationSeasonTick: trackers.lastCooperationSeasonTick,
  };

  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    metadata: {
      slotId,
      namePl,
      savedAtIso: options?.savedAtIso ?? new Date().toISOString(),
      schemaVersion: SAVE_SCHEMA_VERSION,
      seed: runtime.seedStr,
      year: state.year,
      season: state.season,
      populationAlive: aliveCount,
      highestTier: state.highestTierReached,
      gameMode: sessionSnap.gameMode,
      isAutosave: options?.isAutosave ?? false,
    },
    simConfig: {
      years: runtime.simConfig.years,
      seed: runtime.seedStr,
      initialPopulation:
        runtime.simConfig.initialPopulation ?? BALANCE_CONFIG.defaultInitialPopulation,
      mode: runtime.mode,
    },
    runtime: {
      rngState: runtime.rng.getState(),
      nameRegistry: runtime.nameRegistry.getSnapshot(),
      seqCounters: runtime.getSeqCounters(),
      trackers: serializedTrackers,
    },
    session: sessionSnap,
    state: structuredClone(state),
  };
}

export function parseAndMigrateSaveGame(raw: unknown): SaveGameFile {
  const parsed: unknown = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Nieprawidłowy format pliku zapisu (oczekiwano obiektu JSON).');
  }

  const candidate = parsed as Partial<SaveGameFile>;
  if (typeof candidate.schemaVersion !== 'number') {
    throw new Error('Brak numeru wersji schematu (schemaVersion) w pliku zapisu.');
  }
  if (candidate.schemaVersion > SAVE_SCHEMA_VERSION) {
    throw new Error(
      `Nieobsługiwana nowsza wersja zapisu (${candidate.schemaVersion} > ${SAVE_SCHEMA_VERSION}).`,
    );
  }
  if (!candidate.state || !candidate.runtime || !candidate.session || !candidate.simConfig) {
    throw new Error('Uszkodzony plik zapisu: brak wymaganych sekcji stanu gry.');
  }

  return candidate as SaveGameFile;
}

export function importSaveGame(
  rawOrFile: SaveGameFile | string,
  options?: ImportSaveOptions,
): InteractiveSimulationSession {
  const save = parseAndMigrateSaveGame(rawOrFile);
  const engine = new SimulationEngine(
    {
      years: save.simConfig.years,
      seed: save.simConfig.seed,
      initialPopulation: save.simConfig.initialPopulation,
      mode: save.simConfig.mode,
    },
    {
      craftingEngine: options?.craftingEngine ?? defaultCraftingEngine,
      balanceOverrides: options?.balanceOverrides,
    },
  );

  const session = engine.createSession({
    scale: save.session.scale ?? 'macro',
    gameMode: save.session.gameMode,
    controlStyle: save.session.controlStyle,
    initialSpeed: save.session.speed,
    pauseOnDilemma: save.session.pauseOnDilemma,
    enableDilemmas: save.session.enableDilemmas,
    autosaveIntervalYears: options?.autosaveIntervalYears,
    onAutosave: options?.onAutosave,
  });

  const runtime = session.getRuntime();
  const restoredState = structuredClone(save.state);
  const freshCache = rebuildTickCacheFromState(restoredState, runtime.catalog);

  runtime.state = restoredState;
  runtime.cache = freshCache;
  runtime.ctx.state = restoredState;
  runtime.ctx.cache = freshCache;

  runtime.rng.setState(save.runtime.rngState);
  runtime.nameRegistry.restoreSnapshot(save.runtime.nameRegistry);
  runtime.setSeqCounters(save.runtime.seqCounters);

  const t = save.runtime.trackers;
  runtime.trackers.peakPopulation = t.peakPopulation;
  runtime.trackers.deathsByCause = { ...t.deathsByCause };
  runtime.trackers.fireDiscoveredYear = t.fireDiscoveredYear;
  runtime.trackers.ceramicsDiscoveredYear = t.ceramicsDiscoveredYear;
  runtime.trackers.bronzeDiscoveredYear = t.bronzeDiscoveredYear;
  runtime.trackers.ironDiscoveredYear = t.ironDiscoveredYear;
  runtime.trackers.classicalDiscoveredYear = t.classicalDiscoveredYear;
  runtime.trackers.technologiesLostCount = t.technologiesLostCount;
  runtime.trackers.technologiesRediscoveredCount = t.technologiesRediscoveredCount;
  runtime.trackers.archivedTechnologiesCount = t.archivedTechnologiesCount;
  runtime.trackers.winterRitualsCount = t.winterRitualsCount;
  runtime.trackers.schismsCount = t.schismsCount;
  runtime.trackers.epidemicsCount = t.epidemicsCount;
  runtime.trackers.treatiesCount = t.treatiesCount;
  runtime.trackers.conquestsCount = t.conquestsCount;
  runtime.trackers.diffusedTechnologiesCount = t.diffusedTechnologiesCount;
  runtime.trackers.lastSchismTick = t.lastSchismTick;
  runtime.trackers.populationMilestonesHit = new Set(t.populationMilestonesHit);
  runtime.trackers.yearMilestonesHit = new Set(t.yearMilestonesHit);
  runtime.trackers.lastCrisisSeasonWeather = t.lastCrisisSeasonWeather;
  runtime.trackers.lastCooperationSeasonTick = t.lastCooperationSeasonTick;

  runtime.trackers.discoveryByRecipeId = new Map();
  for (const record of restoredState.discoveries) {
    runtime.trackers.discoveryByRecipeId.set(record.recipe.id, record);
  }

  session.restoreSessionSnapshot(save.session);
  return session;
}
