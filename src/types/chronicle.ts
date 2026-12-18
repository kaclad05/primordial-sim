import type { CauseOfDeath } from './agent';
import type { PhysicalAction } from './crafting';
import type { TechTier } from './material';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type DayPhase = 'dawn' | 'day' | 'dusk' | 'night';

/**
 * Waga wydarzenia od 1 (drobna czynność) do 5 (przełom cywilizacyjny lub katastrofa).
 */
export type EventImportance = 1 | 2 | 3 | 4 | 5;

export type ChronicleEventType =
  | 'discovery'
  | 'rediscovery'
  | 'knowledge_lost'
  | 'archive_recorded'
  | 'knowledge_preserved'
  | 'winter_ritual'
  | 'schism'
  | 'birth'
  | 'death'
  | 'weather_crisis'
  | 'cooperation'
  | 'conflict'
  | 'era_dawn'
  | 'milestone'
  | 'harvest'
  | 'spoilage'
  | 'disease'
  | 'epidemic'
  | 'healing'
  | 'trade'
  | 'diplomacy'
  | 'conquest'
  | 'tech_diffusion'
  | 'raid'
  | 'settlement_founded'
  | 'domestication'
  | 'dilemma'
  | 'extinction';

export interface SimulationTimestamp {
  year: number;
  season: Season;
  tickInSeason: number;
  totalTicks: number;
}

export interface ChronicleEventMetadata {
  itemId?: string;
  itemNamePl?: string;
  recipeId?: string;
  action?: PhysicalAction;
  inputNamesPl?: string[];
  tier?: TechTier;
  causeOfDeath?: CauseOfDeath;
  deathCount?: number;
  temperature?: number;
  populationAlive?: number;
  victimName?: string;
  mediumItemId?: string;
  mediumNamePl?: string;
  ritualKind?: 'feast' | 'hearth_vigil';
  departedCount?: number;
  settlementName?: string;
  dayInSeason?: number;
  timeString?: string;
}

export interface ChronicleEvent {
  id: string;
  timestamp: SimulationTimestamp;
  type: ChronicleEventType;
  importance: EventImportance;
  involvedAgents: string[];
  involvedAgentNames: string[];
  description: string;
  metadata?: ChronicleEventMetadata;
}
