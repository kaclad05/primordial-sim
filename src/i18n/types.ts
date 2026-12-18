import type {
  AgentRole,
  AgentTrait,
  CauseOfDeath,
  DayPhase,
  DiplomaticStatus,
  Season,
  TechTier,
  TileBiome,
  WeatherType,
} from '../types';

export interface UiDictionary {
  appTitle: string;
  appSubtitle: string;
  languageLabel: string;
  controls: {
    seedLabel: string;
    yearsLabel: string;
    modeLabel: string;
    modeWorld: string;
    modeClassic: string;
    runButton: string;
    runningButton: string;
  };
  tabs: {
    chronicle: string;
    map: string;
    discoveries: string;
    population: string;
    stocks: string;
  };
  summary: {
    status: string;
    survived: string;
    extinctInYear: string;
    era: string;
    population: string;
    discoveries: string;
    dramaScore: string;
    settlements: string;
    deathsTitle: string;
    noDeaths: string;
  };
  seasons: Record<Season, string>;
  dayPhases: Record<DayPhase, string>;
  weather: Record<WeatherType, string>;
  eras: Record<TechTier, string>;
  roles: Record<AgentRole, string>;
  traits: Record<AgentTrait, string>;
  causesOfDeath: Record<CauseOfDeath, string>;
  biomes: Record<TileBiome, string>;
  diplomacy: Record<DiplomaticStatus, string>;
}
