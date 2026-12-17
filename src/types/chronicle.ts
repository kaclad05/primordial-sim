import type { CauseOfDeath } from './agent';
import type { PhysicalAction } from './crafting';
import type { TechTier } from './material';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

/**
 * Waga wydarzenia od 1 (drobna czynność) do 5 (przełom cywilizacyjny lub katastrofa).
 */
export type EventImportance = 1 | 2 | 3 | 4 | 5;

export type ChronicleEventType =
  | 'discovery'
  | 'rediscovery'
  | 'knowledge_lost'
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
  | 'healing'
  | 'trade'
  | 'raid'
  | 'settlement_founded'
  | 'domestication'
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
