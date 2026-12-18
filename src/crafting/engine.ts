import type {
  CraftingContext,
  CraftingResult,
  ICraftingEngine,
  Item,
  Material,
  PhysicalAction,
} from '../types';
import { performBind } from './actions/bind';
import { performCook } from './actions/cook';
import { performHeat } from './actions/heat';
import { performRub } from './actions/rub';
import { performSmelt } from './actions/smelt';
import { performStrike } from './actions/strike';
import { calculateEfficiency } from './efficiency';
import { buildItem, fail } from './helpers';
import { BASE_MATERIALS, BASE_MATERIALS_BY_ID, cloneMaterial } from './materials';

export function createCraftingEngine(): ICraftingEngine {
  const createBaseItem = (materialId: string, instanceId?: string): Item => {
    const material = BASE_MATERIALS_BY_ID.get(materialId);
    if (!material) {
      throw new Error(`Nieznany materiał bazowy: ${materialId}`);
    }

    return buildItem({
      id: material.id,
      name: material.name,
      namePl: material.namePl,
      tier: material.tier,
      traits: [...material.traits],
      properties: { ...material.properties },
      thermalPoint: material.thermalPoint,
      components: [material.id],
      instanceId,
    });
  };

  return {
    getBaseMaterials(): Material[] {
      return BASE_MATERIALS.map(cloneMaterial);
    },

    getMaterialById(id: string): Item | undefined {
      if (!BASE_MATERIALS_BY_ID.has(id)) {
        return undefined;
      }
      return createBaseItem(id);
    },

    createBaseItem,

    calculateEfficiency,

    performAction(
      action: PhysicalAction,
      inputs: Item[],
      context?: CraftingContext,
    ): CraftingResult {
      switch (action) {
        case 'strike':
          return performStrike(inputs, context);
        case 'rub':
          return performRub(inputs, context);
        case 'bind':
          return performBind(inputs, context);
        case 'heat':
          return performHeat(inputs, context);
        case 'cook':
          return performCook(inputs, context);
        case 'smelt':
          return performSmelt(inputs, context);
        default: {
          const exhaustive: never = action;
          return fail(`Nieznana akcja fizyczna: ${String(exhaustive)}`);
        }
      }
    },
  };
}
