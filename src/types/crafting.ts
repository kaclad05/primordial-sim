import type { Item, Material, MaterialTrait, PhysicalProperties, ItemEfficiency, TechTier } from './material';

/**
 * Podstawowe akcje fizyczne przekształcające właściwości materiałów.
 */
export type PhysicalAction = 'strike' | 'rub' | 'bind' | 'heat' | 'cook' | 'smelt';

/**
 * Kanoniczny przepis odkryty lub wykonany przez silnik fizyczny.
 */
export interface Recipe {
  id: string;
  action: PhysicalAction;
  inputIds: string[];
  outputId: string;
  outputNamePl: string;
  outputTier: TechTier;
  requiredHeat: number;
}

/**
 * Kontekst środowiskowy wykonania akcji fizycznej (np. dostępny żar paleniska/pieca).
 */
export interface CraftingContext {
  availableHeat: number;
  nextInstanceId?: () => string;
}

/**
 * Wynik wykonania akcji fizycznej na liście przedmiotów wejściowych.
 */
export interface CraftingResult {
  success: boolean;
  item?: Item;
  recipe?: Recipe;
  /** Indeksy z tablicy inputs, które zostały zużyte podczas procesu */
  consumedInputIndices: number[];
  reason?: string;
}

/**
 * Kontrakt silnika emergentnego wytwarzania i odkryć technologicznych.
 */
export interface ICraftingEngine {
  getBaseMaterials(): Material[];
  getMaterialById(id: string): Item | undefined;
  createBaseItem(materialId: string, instanceId?: string): Item;
  calculateEfficiency(properties: PhysicalProperties, traits: MaterialTrait[], tier: TechTier): ItemEfficiency;
  performAction(action: PhysicalAction, inputs: Item[], context?: CraftingContext): CraftingResult;
}
