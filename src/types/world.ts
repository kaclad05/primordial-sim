import type { Agent, CauseOfDeath } from './agent';
import type { ChronicleEvent, Season } from './chronicle';
import type { Recipe } from './crafting';
import type { Item, TechTier } from './material';

export type WeatherType = 'clear' | 'rain' | 'heatwave' | 'frost' | 'blizzard' | 'drought';

export interface BiomeResources {
  /** Liczba dostępnych jednostek surowców naturalnych w okolicy obozu */
  stocks: Record<string, number>;
  /** Wspólny magazyn wytworzonych przedmiotów, narzędzi i przetworzonej żywności */
  communalStore: Item[];
  /** Ile ticków ogień będzie jeszcze płonąć */
  activeFireTicks: number;
  /** Aktualna dostępna temperatura paleniska/pieca w obozie (0–10) */
  campHeatLevel: number;
  /** Liczba zbudowanych schronień */
  shelterCount: number;
  /** Czy osada posiada piec hutniczy */
  hasKiln: boolean;
}

export interface DiscoveryRecord {
  recipe: Recipe;
  itemId: string;
  itemNamePl: string;
  tier: TechTier;
  firstDiscoveredYear: number;
  firstDiscoveredSeason: Season;
  firstDiscovererName: string;
  isCurrentlyKnown: boolean;
  lostCount: number;
  rediscoveredCount: number;
}

export interface WorldState {
  seed: string;
  year: number;
  season: Season;
  tickInSeason: number;
  totalTicks: number;
  weather: WeatherType;
  /** Temperatura otoczenia w stopniach Celsjusza */
  temperature: number;
  biome: BiomeResources;
  population: Agent[];
  discoveries: DiscoveryRecord[];
  events: ChronicleEvent[];
  highestTierReached: TechTier;
  isExtinct: boolean;
  extinctionYear?: number;
}

export interface SimulationConfig {
  years: number;
  seed: string | number;
  initialPopulation?: number;
  onSeasonEnd?: (state: WorldState, seasonEvents: ChronicleEvent[]) => void;
}

export interface SimulationSummary {
  seed: string;
  yearsSimulated: number;
  survived: boolean;
  extinctionYear?: number;
  peakPopulation: number;
  finalAlivePopulation: number;
  highestTier: TechTier;
  fireDiscoveredYear?: number;
  ceramicsDiscoveredYear?: number;
  bronzeDiscoveredYear?: number;
  ironDiscoveredYear?: number;
  deathsByCause: Record<CauseOfDeath, number>;
  technologiesLostCount: number;
  technologiesRediscoveredCount: number;
}

export interface SimulationResult {
  finalState: WorldState;
  events: ChronicleEvent[];
  summary: SimulationSummary;
}
