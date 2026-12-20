import type { Item } from './material';

export type Gender = 'female' | 'male';

export type AgentStatus = 'alive' | 'dead' | 'departed';

export type CauseOfDeath = 'starvation' | 'hypothermia' | 'old_age' | 'conflict' | 'accident';

export type AgentTrait =
  | 'inventive'
  | 'hunter'
  | 'gatherer'
  | 'cooperative'
  | 'greedy'
  | 'resilient'
  | 'mentor';

export type AgentRole = 'generalist' | 'hunter' | 'smith' | 'farmer' | 'herbalist' | 'elder';

export type WorkCategory = 'forage' | 'hunt' | 'mine' | 'craft' | 'research';

export type WorkPriorityLevel = 0 | 1 | 2 | 3 | 4;

export type BodyPart = 'head' | 'torso' | 'arm' | 'leg';

export type InjuryKind = 'bruise' | 'laceration' | 'frostbite' | 'burn' | 'fracture';

export interface AgentInjury {
  id: string;
  kind: InjuryKind;
  bodyPart: BodyPart;
  labelPl: string;
  labelEn: string;
  severity: number; // 0..1
  bleeding: number; // health loss per macro tick
  tended: boolean;
  createdYear: number;
}

export interface AgentExperience {
  hunting: number;
  crafting: number;
  farming: number;
  healing: number;
}

export interface AgentActivityLogEntry {
  day: number;
  timeStr: string;
  action: string;
  labelPl: string;
  labelEn: string;
}

export interface AgentThought {
  id: string;
  labelPl: string;
  labelEn: string;
  delta: number;
  expiresAtTick?: number;
}

/**
 * Reprezentacja pojedynczego mieszkańca osady.
 */
export interface Agent {
  id: string;
  name: string;
  /** Wiek w latach */
  age: number;
  gender: Gender;
  /** Zdrowie w skali 0–100 (0 = śmierć, 100 = pełnia sił) */
  health: number;
  /**
   * Poziom głodu w skali 0–100:
   * - 0 = całkowicie najedzony
   * - 100 = krytyczny głód prowadzący do śmierci głodowej
   */
  hunger: number;
  /**
   * Komfort cieplny w skali 0–100:
   * - 0 = śmiertelna hipotermia
   * - 100 = pełne ogrzanie
   */
  warmth: number;
  /**
   * Poziom energii w skali 0–100:
   * - 0 = skrajne wyczerpanie
   * - 100 = pełen wypoczynek
   */
  energy: number;
  /** Nastrój psychiczny w skali 0–100 (pochodna aktywnych myśli i warunków życia) */
  mood?: number;
  /** Aktywne myśli wpływające na nastrój (w stylu RimWorld) */
  thoughts?: AgentThought[];
  /** Czy agent przeżywa załamanie nerwowe z powodu skrajnie niskiego nastroju */
  mentalBreak?: 'none' | 'daze' | 'tantrum';
  /** Aktywne urazy ciała i odmrożenia (realistyczny system zdrowia w stylu RimWorld) */
  injuries?: AgentInjury[];
  /** Priorytety pracy gracza w skali 0–4 (0 = wyłączone, 1 = najwyższy, 4 = najniższy) */
  workPriorities?: Partial<Record<WorkCategory, WorkPriorityLevel>>;
  /** Aktualne zadanie noszenia i odkładania surowców do strefy magazynowej lub planu budowy */
  hauling?: import('./camp').HaulingTask | null;
  /** Czy agent przebywa wewnątrz schronienia (podlega dynamicznej izolacji cieplnej) */
  inShelter?: boolean;
  /** Czy osadnik jest zmobilizowany do obrony obozu (tryb Draft jak w RimWorld) */
  drafted?: boolean;
  /** Wrodzona ciekawość i skłonność do eksperymentów (0–10) */
  curiosity: number;
  /** Lista kanonicznych ID przepisów znanych przez agenta */
  knownRecipes: string[];
  /** Relacje z innymi agentami: ID agenta -> sympatia od -100 do +100 */
  relationships: Record<string, number>;
  traits: AgentTrait[];
  status: AgentStatus;
  causeOfDeath?: CauseOfDeath;
  deathYear?: number;
  inventory: Item[];
  /** Specjalizacja społeczna wynikająca z doświadczenia i wieku */
  role?: AgentRole;
  /** Doświadczenie w głównych dziedzinach */
  experience?: AgentExperience;
  /** ID rodziców (do dziedziczenia i więzi rodzinnych) */
  parentIds?: [string, string];
  /** Czy agent jest aktualnie chory */
  isSick?: boolean;
  /** Czas trwania choroby w tickach */
  diseaseTicks?: number;
  /** ID osady, do której należy agent (w trybie świata 2D) */
  settlementId?: string;
  /** Tick ostatniego odkrycia technologicznego (do cooldownu eksperymentów) */
  lastDiscoveryTick?: number;
  /** ID mistrza prowadzącego terminowanie (system Mistrz–Uczeń) */
  mentorId?: string;
  /** Bieżąca czynność w trybie czasu rzeczywistego (np. 'hunt', 'rest', 'craft_known') */
  currentAction?: string;
  actionLabelPl?: string;
  actionLabelEn?: string;
  actionRecipeId?: string;
  actionTicksRemaining?: number;
  actionTotalTicks?: number;
  /** Współrzędne lokalne w widoku obozu (0–100) */
  campX?: number;
  campY?: number;
  campTargetX?: number;
  campTargetY?: number;
  /** Osobisty dziennik czynności z ostatnich godzin/dni */
  dailyLog?: AgentActivityLogEntry[];
}
