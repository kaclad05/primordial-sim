import type {
  CraftingContext,
  CraftingResult,
  ICraftingEngine,
  Item,
  ItemEfficiency,
  Material,
  MaterialTrait,
  PhysicalAction,
  PhysicalProperties,
  TechTier,
} from '../types';

export function createCraftingEngine(): ICraftingEngine {
  return {
    getBaseMaterials(): Material[] {
      return [];
    },
    getMaterialById(_id: string): Item | undefined {
      return undefined;
    },
    createBaseItem(_materialId: string, _instanceId?: string): Item {
      throw new Error('CraftingEngine not yet implemented');
    },
    calculateEfficiency(
      _properties: PhysicalProperties,
      _traits: MaterialTrait[],
      _tier: TechTier,
    ): ItemEfficiency {
      return {
        hunting: 1,
        woodcutting: 1,
        mining: 1,
        winterSurvival: 0,
        foodValue: 0,
        heatOutput: 0,
      };
    },
    performAction(
      _action: PhysicalAction,
      _inputs: Item[],
      _context?: CraftingContext,
    ): CraftingResult {
      return {
        success: false,
        consumedInputIndices: [],
        reason: 'CraftingEngine not yet implemented',
      };
    },
  };
}

export const defaultCraftingEngine: ICraftingEngine = createCraftingEngine();
