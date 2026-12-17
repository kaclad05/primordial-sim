import type { Item } from './material';

export type Gender = 'female' | 'male';

export type AgentStatus = 'alive' | 'dead';

export type CauseOfDeath = 'starvation' | 'hypothermia' | 'old_age' | 'conflict' | 'accident';

export type AgentTrait =
  | 'inventive'
  | 'hunter'
  | 'gatherer'
  | 'cooperative'
  | 'greedy'
  | 'resilient'
  | 'mentor';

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
}
