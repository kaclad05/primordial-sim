import type { CraftingContext, CraftingResult, Item } from '../../types';
import { analyzeHeat, buildItem, fail, hasTrait, succeed } from '../helpers';

export function performSmelt(inputs: Item[], context?: CraftingContext): CraftingResult {
  if (inputs.length === 0) {
    return fail('Wytop wymaga co najmniej jednej rudy lub metalu');
  }

  const { effectiveHeat, fuelIndices, reactantIndices } = analyzeHeat(inputs, context);
  if (reactantIndices.length === 0) {
    return fail('Brak rudy lub metalu do wytopu');
  }

  const reactants = reactantIndices.map((idx) => inputs[idx]);
  if (reactants.some((item) => hasTrait(item, 'blade_head') || hasTrait(item, 'hafted_tool'))) {
    return fail('Wytop służy do redukcji rud i tworzenia stopów metali');
  }

  const consumed = [...reactantIndices, ...fuelIndices];
  const nextId = context?.nextInstanceId?.();

  // 1. Stopowanie brązu (miedź + cyna — wymagane przetopione sztabki)
  if (reactants.length === 2) {
    const cupreous = reactants.find(
      (item) => hasTrait(item, 'cupreous') && hasTrait(item, 'refined_metal'),
    );
    const stannic = reactants.find(
      (item) => item !== cupreous && hasTrait(item, 'stannic') && hasTrait(item, 'refined_metal'),
    );

    if (cupreous && stannic) {
      const requiredHeat = 7.0;
      if (effectiveHeat < requiredHeat) {
        return fail('Zbyt niska temperatura do stopienia brązu (wymagany żar >= 7)');
      }

      const bronze = buildItem({
        id: 'bronze_ingot',
        name: 'Bronze Ingot',
        namePl: 'brąz',
        tier: 3,
        traits: ['refined_metal'],
        properties: {
          hardness: 8.0,
          sharpness: 2.5,
          flexibility: 1.5,
          flammability: 0,
          conductivity: 8.5,
          edibility: 0,
          weight: 6.0,
        },
        thermalPoint: 7,
        recipeId: 'alloy_bronze',
        components: [cupreous.id, stannic.id].sort(),
        instanceId: nextId,
      });

      return succeed({
        action: 'smelt',
        inputs,
        item: bronze,
        recipeId: 'alloy_bronze',
        requiredHeat,
        consumedInputIndices: consumed,
      });
    }
  }

  // 1b. Nawęglanie żelaza -> stal (iron_bloom + paliwo węglowe przy żarze >= 9.5, Tier 5)
  if (reactants.length === 1 && hasTrait(reactants[0], 'refined_metal') && hasTrait(reactants[0], 'ferrous') && reactants[0].id !== 'steel_ingot' && fuelIndices.length > 0) {
    const requiredHeat = 9.5;
    if (effectiveHeat < requiredHeat) {
      return fail('Zbyt niska temperatura do wytopu stali (wymagany żar >= 9.5)');
    }
    const iron = reactants[0];
    const steel = buildItem({
      id: 'steel_ingot',
      name: 'Steel Ingot',
      namePl: 'stal',
      tier: 5,
      traits: ['refined_metal', 'ferrous'],
      properties: {
        hardness: 9.8,
        sharpness: 4.0,
        flexibility: 2.0,
        flammability: 0,
        conductivity: 8.5,
        edibility: 0,
        weight: 6.5,
      },
      thermalPoint: 9.5,
      recipeId: 'smelt_steel',
      components: [iron.id],
      instanceId: nextId,
    });

    return succeed({
      action: 'smelt',
      inputs,
      item: steel,
      recipeId: 'smelt_steel',
      requiredHeat,
      consumedInputIndices: consumed,
    });
  }

  // 2. Redukcja pojedynczej rudy metalu lub wytop szkła
  if (reactants.length === 1) {
    const ore = reactants[0];
    if (!hasTrait(ore, 'metallic_ore') && !hasTrait(ore, 'siliceous')) {
      return fail('Ten materiał nie jest rudą metalu ani surowcem do wytopu');
    }

    if (hasTrait(ore, 'ferrous')) {
      const requiredHeat = 9.0;
      if (effectiveHeat < requiredHeat) {
        return fail(
          'Zbyt niska temperatura do wytopu żelaza (wymagany żar >= 9, np. piec hutniczy z węglem)',
        );
      }

      const ironBloom = buildItem({
        id: 'iron_bloom',
        name: 'Iron Bloom',
        namePl: 'żelazo dymarskie',
        tier: 4,
        traits: ['refined_metal', 'ferrous'],
        properties: {
          hardness: 8.5,
          sharpness: 3.0,
          flexibility: 1.5,
          flammability: 0,
          conductivity: 8.0,
          edibility: 0,
          weight: 6.5,
        },
        thermalPoint: 9,
        recipeId: 'smelt_iron',
        components: [ore.id],
        instanceId: nextId,
      });

      return succeed({
        action: 'smelt',
        inputs,
        item: ironBloom,
        recipeId: 'smelt_iron',
        requiredHeat,
        consumedInputIndices: consumed,
      });
    }

    if (hasTrait(ore, 'cupreous')) {
      const requiredHeat = 7.0;
      if (effectiveHeat < requiredHeat) {
        return fail('Zbyt niska temperatura do wytopu miedzi (wymagany żar >= 7)');
      }

      const copper = buildItem({
        id: 'copper_ingot',
        name: 'Copper Ingot',
        namePl: 'miedź',
        tier: 3,
        traits: ['refined_metal', 'cupreous'],
        properties: {
          hardness: 5.5,
          sharpness: 2.0,
          flexibility: 2.5,
          flammability: 0,
          conductivity: 9.0,
          edibility: 0,
          weight: 6.0,
        },
        thermalPoint: 7,
        recipeId: 'smelt_copper',
        components: [ore.id],
        instanceId: nextId,
      });

      return succeed({
        action: 'smelt',
        inputs,
        item: copper,
        recipeId: 'smelt_copper',
        requiredHeat,
        consumedInputIndices: consumed,
      });
    }

    if (hasTrait(ore, 'stannic')) {
      const requiredHeat = 6.0;
      if (effectiveHeat < requiredHeat) {
        return fail('Zbyt niska temperatura do wytopu cyny (wymagany żar >= 6)');
      }

      const tin = buildItem({
        id: 'tin_ingot',
        name: 'Tin Ingot',
        namePl: 'cyna',
        tier: 3,
        traits: ['refined_metal', 'stannic'],
        properties: {
          hardness: 4.0,
          sharpness: 1.0,
          flexibility: 3.5,
          flammability: 0,
          conductivity: 7.0,
          edibility: 0,
          weight: 5.0,
        },
        thermalPoint: 6,
        recipeId: 'smelt_tin',
        components: [ore.id],
        instanceId: nextId,
      });

      return succeed({
        action: 'smelt',
        inputs,
        item: tin,
        recipeId: 'smelt_tin',
        requiredHeat,
        consumedInputIndices: consumed,
      });
    }

    if (hasTrait(ore, 'siliceous')) {
      const requiredHeat = 9.0;
      if (effectiveHeat < requiredHeat) {
        return fail(
          'Zbyt niska temperatura do wytopu szkła (wymagany żar >= 9, np. piec hutniczy z węglem)',
        );
      }

      const glass = buildItem({
        id: 'glass_vessel',
        name: 'Glass Vessel',
        namePl: 'szklane naczynie',
        tier: 5,
        traits: ['vitreous', 'container'],
        properties: {
          hardness: 6.5,
          sharpness: 1.0,
          flexibility: 0.5,
          flammability: 0,
          conductivity: 4.0,
          edibility: 0,
          weight: Math.max(1.0, ore.properties.weight - 1.5),
        },
        thermalPoint: 9,
        recipeId: 'smelt_glass',
        components: [ore.id],
        instanceId: nextId,
      });

      return succeed({
        action: 'smelt',
        inputs,
        item: glass,
        recipeId: 'smelt_glass',
        requiredHeat,
        consumedInputIndices: consumed,
      });
    }
  }

  return fail('Nieudany proces wytopu dla podanych materiałów');
}

