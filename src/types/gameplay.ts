import type { AgentRole } from './agent';
import type { Season } from './chronicle';
import type { TechTier } from './material';

/**
 * Spektrum zaangażowania gracza — od czystego obserwatora po głębokie zarządzanie.
 * Gracz może płynnie zmieniać styl bez ograniczeń w trakcie gry.
 */
export type PlayerControlStyle = 'observer' | 'guardian' | 'chieftain';

/**
 * Prędkość symulacji w trybie interaktywnym.
 */
export type GameSpeed = 'paused' | '1x' | '2x' | '4x' | '8x' | '16x';

/**
 * Dostępne tryby rozgrywki.
 */
export type GameModeId = 'epochs' | 'survival_challenge' | 'sandbox';

/**
 * Profil taktyczny priorytetów osady.
 */
export type DirectivePresetId =
  | 'balanced'
  | 'survive_winter'
  | 'age_of_discovery'
  | 'prosperity_and_trade'
  | 'expansion';

/**
 * Wagi priorytetów osady w skali 0.5–2.0 (1.0 = zachowanie domyślne AI).
 */
export interface SettlementPriorityWeights {
  food: number;
  fuel: number;
  crafting: number;
  research: number;
  building: number;
  diplomacyAndTrade: number;
}

/**
 * Dyrektywy gracza dla pojedynczej osady należącej do jego rodu.
 */
export interface SettlementDirectives {
  settlementId: string;
  preset: DirectivePresetId;
  weights: SettlementPriorityWeights;
  /** Opcjonalne ręczne przypisanie ról wybranym osadnikom: agentId -> AgentRole */
  roleOverrides: Record<string, AgentRole>;
  /** Czy osada ma dążyć do założenia osady-córki przy nadwyżce populacji */
  allowExpansion: boolean;
}

/**
 * Warunki wyzwalające dylemat w kronice.
 */
export interface DilemmaTrigger {
  minYear?: number;
  maxYear?: number;
  seasons?: Season[];
  minTier?: TechTier;
  maxTier?: TechTier;
  minPopulation?: number;
  maxPopulation?: number;
  /** Wymaga obecności aktywnej epidemii lub wysokiej liczby chorych */
  requiresDisease?: boolean;
  /** Wymaga niskiego poziomu zapasów opału / braku ognia */
  requiresLowFuel?: boolean;
  /** Wymaga niskich zapasów żywności */
  requiresLowFood?: boolean;
  /** Wymaga sąsiedniej osady do relacji/handlu */
  requiresNeighbor?: boolean;
  /** Minimalna przerwa w latach między kolejnymi wystąpieniami tego dylematu */
  cooldownYears: number;
}

/**
 * Realne konsekwencje wyboru w dylemacie (bez magicznych skrótów).
 */
export interface DilemmaEffect {
  /** Zmiana zapasów w osadzie: resourceId -> delta */
  stockDelta?: Record<string, number>;
  /** Zmiana czasu trwania ognia w obozie (w tickach) */
  fireTicksDelta?: number;
  /** Modyfikator zdrowia wszystkich żywych agentów w osadzie */
  healthDelta?: number;
  /** Modyfikator głodu (ujemny = najedzenie, dodatni = głód) */
  hungerDelta?: number;
  /** Modyfikator komfortu cieplnego */
  warmthDelta?: number;
  /** Zmiana relacji między osadnikami w osadzie */
  socialCohesionDelta?: number;
  /** Zmiana relacji dyplomatycznych z sąsiednią osadą */
  neighborRelationDelta?: number;
  /** Tymczasowy bonus/kara do szansy na eksperyment (w tickach) */
  researchBoostTicks?: number;
  /** Liczba nowych osadników przybyłych z zewnątrz (np. uchodźcy) */
  newcomersCount?: number;
  /** Ryzyko zawleczenia choroby (0–1) */
  epidemicRiskDelta?: number;
  /** Krótki literacki wpis do kroniki po podjęciu decyzji */
  chronicleSummaryPl: string;
}

export interface DilemmaChoice {
  id: string;
  labelPl: string;
  descriptionPl: string;
  effect: DilemmaEffect;
}

export interface DilemmaDefinition {
  id: string;
  titlePl: string;
  promptPl: string;
  trigger: DilemmaTrigger;
  choices: DilemmaChoice[];
  /** Wybór stosowany automatycznie w trybie Obserwatora / CLI / benchmarku */
  defaultChoiceId: string;
}

export interface PendingDilemma {
  instanceId: string;
  definitionId: string;
  settlementId: string;
  triggeredYear: number;
  triggeredSeason: Season;
  titlePl: string;
  promptPl: string;
  choices: DilemmaChoice[];
  defaultChoiceId: string;
}

/**
 * Cel epokowy lub kamień milowy rozgrywki.
 */
export interface EpochGoal {
  id: string;
  titlePl: string;
  descriptionPl: string;
  requiredTier?: TechTier;
  requiredItems?: string[];
  minPopulation?: number;
  minYear?: number;
  minArchivedTechs?: number;
}

export interface GameModeDefinition {
  id: GameModeId;
  namePl: string;
  descriptionPl: string;
  defaultControlStyle: PlayerControlStyle;
  pauseOnDilemmaByDefault: boolean;
  targetYears?: number;
  epochGoals: EpochGoal[];
  allowEndlessAfterVictory: boolean;
}

/**
 * Deterministyczna komenda gracza rejestrowana na konkretnym ticku symulacji.
 */
export type PlayerCommand =
  | {
      type: 'set_directives';
      tick: number;
      settlementId: string;
      directives: Partial<SettlementDirectives>;
    }
  | {
      type: 'resolve_dilemma';
      tick: number;
      instanceId: string;
      choiceId: string;
    }
  | {
      type: 'assign_role';
      tick: number;
      settlementId: string;
      agentId: string;
      role: AgentRole | null;
    }
  | {
      type: 'set_work_priority';
      tick: number;
      agentId: string;
      category: import('./agent').WorkCategory;
      priority: import('./agent').WorkPriorityLevel;
    };
