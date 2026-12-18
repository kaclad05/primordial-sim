import type {
  CraftingContext,
  CraftingResult,
  Item,
  MaterialTrait,
  PhysicalAction,
  PhysicalProperties,
  Recipe,
  TechTier,
} from '../types';
import { calculateEfficiency, calculateMaxDurability } from './efficiency';

export function clamp0to10(value: number): number {
  return Math.round(Math.min(10, Math.max(0, value)) * 100) / 100;
}

export function normalizeProperties(props: PhysicalProperties): PhysicalProperties {
  return {
    hardness: clamp0to10(props.hardness),
    sharpness: clamp0to10(props.sharpness),
    flexibility: clamp0to10(props.flexibility),
    flammability: clamp0to10(props.flammability),
    conductivity: clamp0to10(props.conductivity),
    edibility: clamp0to10(props.edibility),
    weight: clamp0to10(props.weight),
  };
}

export function uniqueTraits(traits: MaterialTrait[]): MaterialTrait[] {
  return Array.from(new Set(traits));
}

export function buildItem(params: {
  id: string;
  name: string;
  namePl: string;
  tier: TechTier;
  traits: MaterialTrait[];
  properties: PhysicalProperties;
  thermalPoint: number;
  recipeId?: string;
  components?: string[];
  instanceId?: string;
}): Item {
  const properties = normalizeProperties(params.properties);
  const traits = uniqueTraits(params.traits);
  const efficiency = calculateEfficiency(properties, traits, params.tier);
  const maxDurability = calculateMaxDurability(properties, traits, params.tier);

  return {
    id: params.id,
    name: params.name,
    namePl: params.namePl,
    tier: params.tier,
    traits,
    properties,
    thermalPoint: clamp0to10(params.thermalPoint),
    durability: maxDurability,
    maxDurability,
    efficiency,
    ...(params.instanceId !== undefined ? { instanceId: params.instanceId } : {}),
    ...(params.recipeId !== undefined ? { recipeId: params.recipeId } : {}),
    ...(params.components !== undefined ? { components: params.components } : {}),
  };
}

export function fail(reason: string): CraftingResult {
  return {
    success: false,
    consumedInputIndices: [],
    reason,
  };
}

export function succeed(params: {
  action: PhysicalAction;
  inputs: Item[];
  item: Item;
  recipeId: string;
  requiredHeat: number;
  consumedInputIndices: number[];
}): CraftingResult {
  const sortedConsumed = Array.from(new Set(params.consumedInputIndices)).sort((a, b) => a - b);
  const recipe: Recipe = {
    id: params.recipeId,
    action: params.action,
    inputIds: params.inputs.map((input) => input.id).sort(),
    outputId: params.item.id,
    outputNamePl: params.item.namePl,
    outputTier: params.item.tier,
    requiredHeat: params.requiredHeat,
  };

  return {
    success: true,
    item: params.item,
    recipe,
    consumedInputIndices: sortedConsumed,
  };
}

export function hasTrait(item: Item, trait: MaterialTrait): boolean {
  return item.traits.includes(trait);
}

export interface HeatBreakdown {
  effectiveHeat: number;
  thermalIndices: number[];
  fuelIndices: number[];
  reactantIndices: number[];
}

export function analyzeHeat(inputs: Item[], context?: CraftingContext): HeatBreakdown {
  const thermalIndices: number[] = [];
  const fuelIndices: number[] = [];
  const reactantIndices: number[] = [];

  let maxThermalHeat = 0;
  let maxFuelBoost = 0;

  inputs.forEach((item, index) => {
    if (hasTrait(item, 'thermal_source')) {
      thermalIndices.push(index);
      const thermalHeat =
        item.efficiency?.heatOutput > 0
          ? item.efficiency.heatOutput
          : calculateEfficiency(item.properties, item.traits, item.tier).heatOutput;
      maxThermalHeat = Math.max(maxThermalHeat, thermalHeat);
    } else if (hasTrait(item, 'carbon_fuel')) {
      fuelIndices.push(index);
      const fuelBoost =
        item.efficiency?.heatOutput > 0
          ? item.efficiency.heatOutput
          : calculateEfficiency(item.properties, item.traits, item.tier).heatOutput;
      maxFuelBoost = Math.max(maxFuelBoost, fuelBoost);
    } else {
      reactantIndices.push(index);
    }
  });

  const baseHeat = Math.max(context?.availableHeat ?? 0, maxThermalHeat);
  const effectiveHeat = baseHeat > 0 ? Math.min(10, baseHeat + maxFuelBoost) : 0;

  return {
    effectiveHeat,
    thermalIndices,
    fuelIndices,
    reactantIndices,
  };
}

export function createFireItem(components: string[], instanceId?: string): Item {
  return buildItem({
    id: 'fire',
    name: 'Fire',
    namePl: 'ogień',
    tier: 1,
    traits: ['thermal_source'],
    properties: {
      hardness: 0,
      sharpness: 0,
      flexibility: 0,
      flammability: 0,
      conductivity: 5,
      edibility: 0,
      weight: 0,
    },
    thermalPoint: 5,
    recipeId: 'discover_fire',
    components,
    instanceId,
  });
}

export const isSand = (item: Item): boolean =>
  hasTrait(item, 'siliceous') && item.properties.hardness <= 5;

export const isHeavyWood = (item: Item): boolean =>
  hasTrait(item, 'ligneous') &&
  item.properties.weight >= 4 &&
  !hasTrait(item, 'bound_haft') &&
  !hasTrait(item, 'shelter') &&
  !hasTrait(item, 'hafted_tool');

export const isHardStone = (item: Item): boolean =>
  hasTrait(item, 'lithic') && !hasTrait(item, 'hafted_tool') && !hasTrait(item, 'masonry');

export const isStructuralMetal = (item: Item): boolean =>
  hasTrait(item, 'refined_metal') && !hasTrait(item, 'hafted_tool');

export const isCeramicContainer = (item: Item): boolean =>
  hasTrait(item, 'container') && hasTrait(item, 'ceramic');

export const isBinding = (item: Item): boolean =>
  hasTrait(item, 'fibrous') && item.properties.flexibility >= 6;

export const isClay = (item: Item): boolean => hasTrait(item, 'mineral_clay');

export const isHide = (item: Item): boolean => hasTrait(item, 'hide') && !hasTrait(item, 'garment');

export const isRawShaft = (item: Item): boolean =>
  hasTrait(item, 'shaft') &&
  !hasTrait(item, 'bound_haft') &&
  !hasTrait(item, 'hafted_tool') &&
  !hasTrait(item, 'shelter');

