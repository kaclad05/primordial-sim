import type { Agent, CauseOfDeath } from './agent';
import type { ChronicleEvent, DayPhase, Season } from './chronicle';
import type { Recipe } from './crafting';
import type { PendingDilemma, SettlementDirectives } from './gameplay';
import type { Item, TechTier } from './material';

export type WeatherType = 'clear' | 'rain' | 'heatwave' | 'frost' | 'blizzard' | 'drought';

export interface ArchiveEntry {
  recipeId: string;
  itemId: string;
  itemNamePl: string;
  tier: TechTier;
  mediumItemId: string;
  mediumNamePl: string;
  authorName: string;
  recordedYear: number;
  durability: number;
  maxDurability: number;
}

export interface GraveRecord {
  agentId: string;
  name: string;
  age: number;
  deathYear: number;
  causeOfDeath: CauseOfDeath;
  campX: number;
  campY: number;
  /** Czy zmarły został pochowany (wymaga odkrycia kopca grobowego) */
  buried?: boolean;
}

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
  /** Obsiane pola zbóż oczekujące na jesienne żniwa */
  plantedCrops?: number;
  /** Liczba zbudowanych spichlerzy chroniących zapasy */
  granaryCount?: number;
  /** Liczba kamiennych budowli (Tier 5) */
  stoneBuildingCount?: number;
  /** Liczba wozów / transportu kołowego (Tier 5) */
  cartCount?: number;
  /** Czy osada posiada zapisane tabliczki/archiwum chroniące wiedzę */
  hasWrittenRecords?: boolean;
  /** Archiwum osady (gliniane tabliczki i zwoje skórzane chroniące konkretne receptury) */
  archive?: ArchiveEntry[];
  /** Liczba udomowionych zwierząt w stadzie osady */
  livestockCount?: number;
  /** Sezonowy bonus pielęgnacji upraw (np. deszcz latem, nawóz) */
  cropCareBonus?: number;
  /** Groby i kurhany zmarłych osadników w widoku obozu */
  graves?: GraveRecord[];
  /** Strefy magazynowe w obozie */
  stockpileZones?: import('./camp').StockpileZone[];
  /** Kolejka planów i aktywnych budów (wyłącznie odkryte technologie) */
  blueprints?: import('./camp').Blueprint[];
  /** Aktywni najeźdźcy na mapie obozu */
  raiders?: import('./camp').CampRaider[];
  /** Aktualny raport izolacji cieplnej wnętrza budynków */
  thermal?: import('./camp').ThermalReport;
  /** Stan techniczny schronień (0–100); pogoda i pożary je niszczą, koloniści naprawiają */
  shelterIntegrity?: number;
  /** Aktywne pożary do ugaszenia na mapie obozu */
  campFires?: import('./camp').CampFireHazard[];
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

export type TileBiome = 'forest' | 'plains' | 'hills' | 'mountains' | 'river';

export interface WorldTile {
  x: number;
  y: number;
  biome: TileBiome;
  fertility: number;
  woodDensity: number;
  oreRichness: number;
  sandRichness: number;
  /** Aktualna gęstość zwierzyny łownej na kafelku (0.05–1.5) */
  wildlifeDensity?: number;
  /** Aktualna żyzność gleby na kafelku po uprawie/ugorowaniu (0.1–1.5) */
  soilHealth?: number;
  settlementId?: string;
}

export type DiplomaticStatus =
  | 'neutral'
  | 'non_aggression'
  | 'alliance'
  | 'tribute'
  | 'vassal'
  | 'hostile';

export interface Settlement {
  id: string;
  name: string;
  x: number;
  y: number;
  tileBiome: TileBiome;
  foundedYear: number;
  biome: BiomeResources;
  highestTierReached: TechTier;
  relations: Record<string, number>;
  diplomacy?: Record<string, DiplomaticStatus>;
  knownRecipes?: string[];
  vassalOfId?: string;
  isAbandoned: boolean;
}

export interface WorldMap {
  width: number;
  height: number;
  tiles: WorldTile[];
}

export interface WorldState {
  seed: string;
  year: number;
  season: Season;
  tickInSeason: number;
  dayInSeason?: number;
  dayPhase?: DayPhase;
  minuteOfDay?: number;
  timeString?: string;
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
  /** Ryzyko zawleczenia zarazy po handlu lub najeździe */
  lastExternalContactEpidemicRisk?: number;
  /** Mapa 2D i osady w trybie świata */
  map?: WorldMap;
  settlements?: Settlement[];
  /** Dyrektywy gracza dla poszczególnych osad rodu */
  directivesBySettlement?: Record<string, SettlementDirectives>;
  /** Kolejka dylematów oczekujących na decyzję gracza */
  pendingDilemmas?: PendingDilemma[];
  /** Ostatni rok wyzwolenia każdego dylematu (definitionId -> year) */
  dilemmaCooldowns?: Record<string, number>;
  /** Tymczasowy bonus do badań/eksperymentów z dylematów (w tickach) */
  researchBoostTicks?: number;
}

export type SimulationMode = 'world' | 'classic';

export interface SimulationConfig {
  years: number;
  seed: string | number;
  initialPopulation?: number;
  mode?: SimulationMode;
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
  classicalDiscoveredYear?: number;
  deathsByCause: Record<CauseOfDeath, number>;
  technologiesLostCount: number;
  technologiesRediscoveredCount: number;
  archivedTechnologiesCount?: number;
  winterRitualsCount?: number;
  schismsCount?: number;
  epidemicsCount?: number;
  treatiesCount?: number;
  conquestsCount?: number;
  diffusedTechnologiesCount?: number;
  settlementsFoundedCount?: number;
  activeSettlementsCount?: number;
}

export interface SimulationResult {
  finalState: WorldState;
  events: ChronicleEvent[];
  summary: SimulationSummary;
}
