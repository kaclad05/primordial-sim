import { join } from 'node:path';
import { formatChronicle, scoreDramaticInterest } from '../chronicle';
import { DIRECTIVE_PRESETS, GAME_MODES } from '../gameplay';
import {
  getCauseOfDeathName,
  getDictionary,
  getEraName,
  getItemName,
  localizeDirectivePreset,
  localizeGameMode,
} from '../i18n';
import {
  FileSystemSaveStorage,
  attachAutosaveToStorage,
  exportSaveGame,
  loadSessionFromSlot,
} from '../save';
import {
  DEFAULT_SETTLEMENT_ID,
  type InteractiveSimulationSession,
  SimulationEngine,
} from '../simulation';
import { type SteamworksAdapter, createSteamworksAdapter } from '../steam';
import { isDemoLimitReached, isSteamDemoMode } from './demoAndLogging';
import { buildMainCampEcology, mapAlivePopulationSnapshot } from './snapshotBuilder';
import { buildFullTechCatalog } from './techCatalog';
import {
  cancelBlueprint,
  getUnlockedBlueprintSpecs,
  queueBlueprint,
} from '../simulation/blueprints';
import { BALANCE_CONFIG } from '../simulation/config';
import { ensureStockpileZones, toggleStockpileZone } from '../simulation/hauling';
import { spawnCampRaid } from '../simulation/raids';
import { SeededRNG } from '../simulation/rng';
import { computeShelterThermalReport } from '../simulation/thermal';
import type {
  AgentRole,
  CauseOfDeath,
  DirectivePresetId,
  GameModeId,
  GameSpeed,
  Locale,
  SettlementPriorityWeights,
  SimulationMode,
} from '../types';

export interface NewGameParams {
  seed?: string;
  years?: number;
  mode?: SimulationMode;
  gameMode?: GameModeId;
  initialPopulation?: number;
  lang?: Locale;
}

export class UiSessionManager {
  private readonly storage: FileSystemSaveStorage;
  private readonly steam: SteamworksAdapter;
  private activeSession: InteractiveSimulationSession | null = null;

  constructor(saveDir: string = join(process.cwd(), '.primordial-saves')) {
    this.storage = new FileSystemSaveStorage(saveDir);
    this.steam = createSteamworksAdapter({
      cloudFallbackDir: join(saveDir, 'steam_cloud'),
    });
  }

  startNewGame(params: NewGameParams): ReturnType<UiSessionManager['buildSnapshot']> {
    const seed = params.seed?.trim() || 'saga-11';
    const years = Math.min(500, Math.max(10, Number(params.years ?? 100)));
    const mode: SimulationMode = params.mode === 'classic' ? 'classic' : 'world';
    const gameMode: GameModeId = params.gameMode ?? 'epochs';
    const initialPopulation = Math.min(20, Math.max(4, Number(params.initialPopulation ?? 8)));
    const locale: Locale = params.lang === 'en' ? 'en' : 'pl';

    const engine = new SimulationEngine({ seed, years, mode, initialPopulation });
    this.activeSession = engine.createSession({
      scale: 'realtime',
      gameMode,
      initialSpeed: 'paused',
      autosaveIntervalYears: 5,
      onAutosave: attachAutosaveToStorage(this.storage),
    });

    return this.buildSnapshot(locale);
  }

  getOrCreateSession(locale: Locale = 'pl'): ReturnType<UiSessionManager['buildSnapshot']> {
    if (!this.activeSession) {
      return this.startNewGame({ lang: locale });
    }
    return this.buildSnapshot(locale);
  }

  step(kind: 'tick' | 'hour' | 'day' | 'season', locale: Locale = 'pl', count = 1) {
    if (!this.activeSession) this.startNewGame({ lang: locale });
    const session = this.activeSession!;
    if (kind === 'tick') {
      const steps = Math.max(1, Math.min(60, Math.floor(count)));
      if (steps > 1) {
        session.stepBatch(steps);
      } else {
        session.stepTick();
      }
    } else if (kind === 'hour') {
      session.stepHour();
    } else if (kind === 'day') {
      session.stepDay();
    } else {
      session.stepSeason();
    }
    return this.buildSnapshot(locale);
  }

  setSpeed(speed: GameSpeed, locale: Locale = 'pl') {
    if (!this.activeSession) this.startNewGame({ lang: locale });
    this.activeSession!.setSpeed(speed);
    return this.buildSnapshot(locale);
  }

  setDirectives(
    settlementId: string,
    update: { preset?: DirectivePresetId; weights?: Partial<SettlementPriorityWeights> },
    locale: Locale = 'pl',
  ) {
    if (!this.activeSession) this.startNewGame({ lang: locale });
    this.activeSession!.setDirectives(settlementId || DEFAULT_SETTLEMENT_ID, {
      preset: update.preset,
      weights: update.weights as SettlementPriorityWeights | undefined,
    });
    return this.buildSnapshot(locale);
  }

  assignRole(settlementId: string, agentId: string, role: AgentRole | null, locale: Locale = 'pl') {
    if (!this.activeSession) this.startNewGame({ lang: locale });
    this.activeSession!.assignRole(settlementId || DEFAULT_SETTLEMENT_ID, agentId, role);
    return this.buildSnapshot(locale);
  }

  setWorkPriority(
    agentId: string,
    category: import('../types').WorkCategory,
    priority: import('../types').WorkPriorityLevel,
    locale: Locale = 'pl',
  ) {
    if (!this.activeSession) this.startNewGame({ lang: locale });
    this.activeSession!.setWorkPriority(agentId, category, priority);
    return this.buildSnapshot(locale);
  }

  queueBlueprint(
    kind: import('../types').BlueprintKind,
    campX?: number,
    campY?: number,
    locale: Locale = 'pl',
  ) {
    if (!this.activeSession) this.startNewGame({ lang: locale });
    const state = this.activeSession!.getState();
    const res = queueBlueprint(state, kind, campX, campY);
    if (!res.ok) return { ok: false, reason: res.reason };
    return { ok: true, blueprint: res.blueprint, state: this.buildSnapshot(locale) };
  }

  cancelBlueprint(blueprintId: string, locale: Locale = 'pl') {
    if (!this.activeSession) this.startNewGame({ lang: locale });
    cancelBlueprint(this.activeSession!.getState(), blueprintId, BALANCE_CONFIG);
    return this.buildSnapshot(locale);
  }

  toggleStockpileZone(zoneId: string, enabled: boolean, locale: Locale = 'pl') {
    if (!this.activeSession) this.startNewGame({ lang: locale });
    toggleStockpileZone(this.activeSession!.getState(), zoneId, enabled);
    return this.buildSnapshot(locale);
  }

  triggerRaid(locale: Locale = 'pl') {
    if (!this.activeSession) this.startNewGame({ lang: locale });
    const state = this.activeSession!.getState();
    const rng = new SeededRNG(`raid-${state.seed}-${state.totalTicks}`);
    spawnCampRaid(state, rng);
    return this.buildSnapshot(locale);
  }
  getActiveState() { return this.activeSession?.getState() ?? null; }

  resolveDilemma(instanceId: string, choiceId: string, locale: Locale = 'pl') {
    if (!this.activeSession) this.startNewGame({ lang: locale });
    this.activeSession!.resolveDilemma(instanceId, choiceId);
    return this.buildSnapshot(locale);
  }

  saveGame(slotId: string, namePl: string) {
    if (!this.activeSession) throw new Error('Brak aktywnej sesji gry do zapisania.');
    const save = exportSaveGame(this.activeSession, slotId, namePl);
    this.storage.saveSlot(save);
    this.steam.syncCloudSave(slotId, JSON.stringify(save));
    return save.metadata;
  }

  listSaves() {
    return this.storage.listSlots();
  }

  loadGame(slotId: string, locale: Locale = 'pl') {
    const loaded = loadSessionFromSlot(this.storage, slotId);
    if (!loaded) throw new Error(`Nie znaleziono zapisu w slocie: ${slotId}`);
    this.activeSession = loaded;
    return this.buildSnapshot(locale);
  }

  buildSnapshot(locale: Locale = 'pl') {
    const session = this.activeSession!;
    this.steam.evaluateSessionAchievements(session);
    const state = session.getState();
    const summary = session.getSummary();
    const progress = session.getEpochProgress();
    const seasonNamesPl: Record<string, string> = {
      spring: 'Wiosna',
      summer: 'Lato',
      autumn: 'Jesień',
      winter: 'Zima',
    };
    const seasonNamesEn: Record<string, string> = {
      spring: 'Spring',
      summer: 'Summer',
      autumn: 'Autumn',
      winter: 'Winter',
    };
    const chronicleLines =
      state.dayInSeason !== undefined
        ? state.events.map((e) => {
            const sLabel =
              locale === 'en'
                ? seasonNamesEn[e.timestamp.season] ?? e.timestamp.season
                : seasonNamesPl[e.timestamp.season] ?? e.timestamp.season;
            const day = typeof e.metadata?.dayInSeason === 'number' ? e.metadata.dayInSeason : 1;
            const time = typeof e.metadata?.timeString === 'string' ? e.metadata.timeString : '';
            const place =
              typeof e.metadata?.settlementName === 'string' ? e.metadata.settlementName : '';
            const stamp = [
              `${locale === 'en' ? 'Yr' : 'Rok'} ${e.timestamp.year}`,
              sLabel,
              `${locale === 'en' ? 'Day' : 'Dz'} ${day}${time ? ` ${time}` : ''}`,
              place,
            ]
              .filter(Boolean)
              .join(', ');
            return `[${stamp}] ${e.description}`;
          })
        : formatChronicle(state.events, locale);
    const dramaScore = scoreDramaticInterest(session.toSimulationResult());

    const deathsSummary = (Object.keys(summary.deathsByCause) as CauseOfDeath[]).map((cause) => ({
      cause,
      label: getCauseOfDeathName(cause, locale),
      count: summary.deathsByCause[cause] ?? 0,
    }));

    return {
      locale,
      dictionary: getDictionary(locale),
      steamDemo: {
        enabled: isSteamDemoMode(),
        limitReached: isDemoLimitReached(state),
      },
      unlockedAchievements: this.steam.getUnlockedAchievements(),
      speed: session.getSpeed(),
      isPaused: session.isPaused(),
      isPausedForDilemma: session.isPausedForDilemma(),
      controlStyle: session.getControlStyle(),
      gameMode: session.getGameMode().id,
      epochProgress: progress,
      pendingDilemmas: session.getPendingDilemmas(),
      directivesBySettlement: state.directivesBySettlement ?? {},
      presets: Object.values(DIRECTIVE_PRESETS).map((p) => ({
        id: p.id,
        ...localizeDirectivePreset(p, locale),
        weights: p.weights,
      })),
      modes: Object.values(GAME_MODES).map((m) => ({
        id: m.id,
        ...localizeGameMode(m, locale),
      })),
      summary: {
        ...summary,
        year: state.year,
        season: state.season,
        dayInSeason: state.dayInSeason ?? 1,
        dayPhase: state.dayPhase ?? 'dawn',
        minuteOfDay: state.minuteOfDay ?? 360,
        timeString: state.timeString ?? '06:00',
        weather: state.weather,
        temperature: state.temperature,
        eraName: getEraName(summary.highestTier, locale),
        dramaScore: Math.round(dramaScore * 10) / 10,
        deathsSummary,
      },
      map: state.map ?? null,
      settlements: (state.settlements ?? []).map((s) => {
        const tile = state.map?.tiles.find((t) => t.x === s.x && t.y === s.y);
        return {
          id: s.id,
          name: s.name,
          x: s.x,
          y: s.y,
          tileBiome: s.tileBiome,
          foundedYear: s.foundedYear,
          highestTierReached: s.highestTierReached,
          relations: s.relations,
          isAbandoned: s.isAbandoned,
          stocks: s.biome.stocks,
          shelterCount: s.biome.shelterCount,
          granaryCount: s.biome.granaryCount ?? 0,
          stoneBuildingCount: s.biome.stoneBuildingCount ?? 0,
          livestockCount: s.biome.livestockCount ?? 0,
          soilHealth: tile?.soilHealth ?? tile?.fertility ?? 1,
          hasKiln: s.biome.hasKiln,
          hasWrittenRecords: s.biome.hasWrittenRecords ?? false,
        };
      }),
      biome: {
        stocks: state.biome.stocks,
        activeFireTicks: state.biome.activeFireTicks,
        campHeatLevel: state.biome.campHeatLevel ?? 0,
        graves: (state.biome.graves ?? []).map((g) => ({
          agentId: g.agentId,
          name: g.name,
          age: g.age,
          deathYear: g.deathYear,
          causeOfDeath: g.causeOfDeath,
          campX: g.campX,
          campY: g.campY,
        })),
        shelterCount: state.biome.shelterCount,
        granaryCount: state.biome.granaryCount ?? 0,
        stoneBuildingCount: state.biome.stoneBuildingCount ?? 0,
        cartCount: state.biome.cartCount ?? 0,
        livestockCount: state.biome.livestockCount ?? 0,
        plantedCrops: state.biome.plantedCrops ?? 0,
        soilHealth: Math.round(
          ((state.settlements?.[0]
            ? state.map?.tiles.find(
                (t) => t.x === state.settlements![0]!.x && t.y === state.settlements![0]!.y,
              )?.soilHealth
            : undefined) ?? 1) * 100,
        ),
        storedFood: state.biome.communalStore.filter((i) => i.properties.edibility > 0).length,
        hasKiln: state.biome.hasKiln,
        hasWrittenRecords: state.biome.hasWrittenRecords ?? false,
        archiveCount: state.biome.archive?.length ?? 0,
        archiveRecords: (state.biome.archive ?? []).slice(0, 20).map((ar) => ({
          recipeId: ar.recipeId,
          itemName: getItemName(ar.itemId, locale, ar.itemNamePl),
          medium: ar.mediumNamePl,
        })),
        communalStoreSummary: Object.values(
          state.biome.communalStore.reduce<
            Record<string, { itemId: string; name: string; tier: number; count: number }>
          >((acc, item) => {
            if (!acc[item.id]) {
              acc[item.id] = {
                itemId: item.id,
                name: getItemName(item.id, locale, item.namePl),
                tier: item.tier,
                count: 0,
              };
            }
            acc[item.id]!.count += 1;
            return acc;
          }, {}),
        ),
        stockpileZones: ensureStockpileZones(state),
        blueprints: state.biome.blueprints ?? [],
        raiders: state.biome.raiders ?? [],
        thermal: computeShelterThermalReport(state), shelterIntegrity: state.biome.shelterIntegrity ?? 100, campFires: state.biome.campFires ?? [],
        unlockedBlueprints: getUnlockedBlueprintSpecs(state).map((s) => ({ kind: s.kind, label: locale === 'en' ? s.labelEn : s.labelPl, requiredMaterials: s.requiredMaterials, workRequired: s.workRequired })),
      },
      techCatalog: buildFullTechCatalog(locale),
      discoveries: state.discoveries.map((d) => ({
        itemId: d.itemId,
        itemName: getItemName(d.itemId, locale, d.itemNamePl),
        tier: d.tier,
        firstDiscoveredYear: d.firstDiscoveredYear,
        firstDiscoveredSeason: d.firstDiscoveredSeason,
        firstDiscovererName: d.firstDiscovererName,
        isCurrentlyKnown: d.isCurrentlyKnown,
        lostCount: d.lostCount,
        rediscoveredCount: d.rediscoveredCount,
        action: d.recipe.action,
        inputIds: d.recipe.inputIds,
        inputNames: d.recipe.inputIds.map((id) => getItemName(id, locale, id)),
        requiresFire: d.recipe.requiredHeat > 0,
        requiresKiln: d.recipe.requiredHeat >= 900,
      })),
      mainCampEcology: buildMainCampEcology(state),
      alivePopulation: mapAlivePopulationSnapshot(state, locale, DEFAULT_SETTLEMENT_ID),
      chronicleLines: chronicleLines.slice(-150),
    };
  }
}
