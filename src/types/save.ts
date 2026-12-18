import type { CauseOfDeath } from './agent';
import type { Season } from './chronicle';
import type {
  GameModeId,
  GameSpeed,
  PlayerCommand,
  PlayerControlStyle,
} from './gameplay';
import type { TechTier } from './material';
import type { SimulationMode, WorldState } from './world';

export const SAVE_SCHEMA_VERSION = 1;

export interface SaveGameMetadata {
  slotId: string;
  namePl: string;
  savedAtIso: string;
  schemaVersion: number;
  seed: string;
  year: number;
  season: Season;
  populationAlive: number;
  highestTier: TechTier;
  gameMode: GameModeId;
  isAutosave: boolean;
}

export interface SerializedTrackers {
  peakPopulation: number;
  deathsByCause: Record<CauseOfDeath, number>;
  fireDiscoveredYear?: number;
  ceramicsDiscoveredYear?: number;
  bronzeDiscoveredYear?: number;
  ironDiscoveredYear?: number;
  classicalDiscoveredYear?: number;
  technologiesLostCount: number;
  technologiesRediscoveredCount: number;
  archivedTechnologiesCount: number;
  winterRitualsCount: number;
  schismsCount: number;
  epidemicsCount: number;
  treatiesCount: number;
  conquestsCount: number;
  diffusedTechnologiesCount: number;
  lastSchismTick: number;
  populationMilestonesHit: number[];
  yearMilestonesHit: number[];
  lastCrisisSeasonWeather: string;
  lastCooperationSeasonTick: number;
}

export interface SerializedRuntimeState {
  rngState: number;
  nameRegistry: { usedNames: string[]; counter: number };
  seqCounters: { agentSeq: number; eventSeq: number; itemSeq: number };
  trackers: SerializedTrackers;
}

export interface SerializedSessionState {
  scale?: 'macro' | 'realtime';
  gameMode: GameModeId;
  controlStyle: PlayerControlStyle;
  speed: GameSpeed;
  lastActiveSpeed: Exclude<GameSpeed, 'paused'>;
  pauseOnDilemma: boolean;
  pausedForDilemma: boolean;
  enableDilemmas: boolean;
  accumulatedMs: number;
  currentYear: number;
  currentSeasonIdx: number;
  currentTickInSeason: number;
  dilemmaSeq: number;
  completedGoalIds: string[];
  commandLog: PlayerCommand[];
}

export interface SaveGameFile {
  schemaVersion: number;
  metadata: SaveGameMetadata;
  simConfig: {
    years: number;
    seed: string;
    initialPopulation: number;
    mode: SimulationMode;
  };
  runtime: SerializedRuntimeState;
  session: SerializedSessionState;
  state: WorldState;
}

export interface MetaProgressionState {
  schemaVersion: number;
  totalGamesPlayed: number;
  totalYearsSimulated: number;
  highestTierEverReached: TechTier;
  bestSurvivalYears: number;
  unlockedMilestones: string[];
  discoveredRecipeIds: string[];
}
