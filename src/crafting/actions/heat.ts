import type { CraftingContext, CraftingResult, Item } from '../../types';
import { analyzeHeat, buildItem, fail, hasTrait, succeed } from '../helpers';

export function performHeat(inputs: Item[], context?: CraftingContext): CraftingResult {
  if (inputs.length === 0) {
    return fail('Wypalanie wymaga co najmniej jednego materiału');
  }

  const { effectiveHeat, fuelIndices, reactantIndices } = analyzeHeat(inputs, context);
  if (reactantIndices.length === 0) {
    return fail('Brak surowca do obróbki termicznej');
  }

  const reactants = reactantIndices.map((idx) => inputs[idx]);
  const consumed = [...reactantIndices, ...fuelIndices];
  const nextId = context?.nextInstanceId?.();

  // 1. Budowa pieca hutniczego (ceramika + miech skórzany [+ cegła/kamień])
  const isCeramicComponent = (item: Item) =>
    hasTrait(item, 'ceramic') && !hasTrait(item, 'thermal_source');
  const isBellows = (item: Item) => hasTrait(item, 'bellows');
  const isClay = (item: Item) => hasTrait(item, 'mineral_clay');

  const isBellowsKiln =
    reactants.length === 2 &&
    reactants.some(isCeramicComponent) &&
    reactants.some(isBellows);

  if (isBellowsKiln) {
    const requiredHeat = 5.0;
    if (effectiveHeat < requiredHeat) {
      return fail(
        `Zbyt niska temperatura do budowy pieca hutniczego (wymagany żar >= ${requiredHeat})`,
      );
    }

    const kiln = buildItem({
      id: 'kiln_furnace',
      name: 'Kiln Furnace',
      namePl: 'piec hutniczy',
      tier: 2,
      traits: ['thermal_source', 'ceramic'],
      properties: {
        hardness: 7.5,
        sharpness: 0,
        flexibility: 0,
        flammability: 0,
        conductivity: 4,
        edibility: 0,
        weight: 10,
      },
      thermalPoint: 10,
      recipeId: 'build_kiln_furnace',
      components: reactants.map((item) => item.id).sort(),
      instanceId: nextId,
    });

    return succeed({
      action: 'heat',
      inputs,
      item: kiln,
      recipeId: 'build_kiln_furnace',
      requiredHeat,
      consumedInputIndices: consumed,
    });
  }

  // 2. Witryfikacja uformowanej gliny -> naczynie ceramiczne
  if (reactants.length === 1 && reactants[0].id === 'shaped_clay') {
    const requiredHeat = 5.0;
    if (effectiveHeat < requiredHeat) {
      return fail('Zbyt niska temperatura do wypalenia ceramiki (wymagany żar >= 5)');
    }

    const clay = reactants[0];
    const vessel = buildItem({
      id: 'ceramic_vessel',
      name: 'Ceramic Vessel',
      namePl: 'naczynie ceramiczne',
      tier: 2,
      traits: ['ceramic', 'container'],
      properties: {
        hardness: 6.5,
        sharpness: 0.5,
        flexibility: 0.5,
        flammability: 0,
        conductivity: 3.5,
        edibility: 0,
        weight: Math.max(1.5, clay.properties.weight - 0.5),
      },
      thermalPoint: 9,
      recipeId: 'bake_ceramic_vessel',
      components: [clay.id],
      instanceId: nextId,
    });

    return succeed({
      action: 'heat',
      inputs,
      item: vessel,
      recipeId: 'bake_ceramic_vessel',
      requiredHeat,
      consumedInputIndices: consumed,
    });
  }

  // 3. Piroliza drewna -> węgiel drzewny
  if (
    reactants.length === 1 &&
    hasTrait(reactants[0], 'ligneous') &&
    reactants[0].properties.weight >= 4 &&
    !hasTrait(reactants[0], 'shelter') &&
    !hasTrait(reactants[0], 'hafted_tool')
  ) {
    const requiredHeat = 5.0;
    if (effectiveHeat < requiredHeat) {
      return fail('Zbyt niska temperatura do wypału węgla drzewnego (wymagany żar >= 5)');
    }

    const wood = reactants[0];
    const charcoal = buildItem({
      id: 'charcoal',
      name: 'Charcoal',
      namePl: 'węgiel drzewny',
      tier: 2,
      traits: ['carbon_fuel'],
      properties: {
        hardness: 3.0,
        sharpness: 0,
        flexibility: 0.5,
        flammability: 9.5,
        conductivity: 1.5,
        edibility: 0,
        weight: Math.max(1.5, wood.properties.weight * 0.5),
      },
      thermalPoint: 5,
      recipeId: 'pyrolyze_charcoal',
      components: [wood.id],
      instanceId: nextId,
    });

    return succeed({
      action: 'heat',
      inputs,
      item: charcoal,
      recipeId: 'pyrolyze_charcoal',
      requiredHeat,
      consumedInputIndices: consumed,
    });
  }

  // 4. Konserwacja żywności: wędzenie mięsa i suszenie owoców
  if (reactants.length === 1) {
    const rawFood = reactants[0];
    if (
      rawFood.id === 'meat' &&
      hasTrait(rawFood, 'organic_flesh') &&
      !hasTrait(rawFood, 'preserved_food')
    ) {
      const requiredHeat = 4.0;
      if (effectiveHeat < requiredHeat) {
        return fail('Zbyt niska temperatura do wędzenia mięsa (wymagany żar >= 4)');
      }

      const smoked = buildItem({
        id: 'smoked_meat',
        name: 'Smoked Meat',
        namePl: 'wędzone mięso',
        tier: 1,
        traits: ['organic_flesh', 'preserved_food'],
        properties: {
          ...rawFood.properties,
          edibility: Math.min(10, rawFood.properties.edibility + 3.5),
          flammability: Math.max(0, rawFood.properties.flammability - 0.5),
        },
        thermalPoint: rawFood.thermalPoint,
        recipeId: 'smoke_meat',
        components: [rawFood.id],
        instanceId: nextId,
      });

      return succeed({
        action: 'heat',
        inputs,
        item: smoked,
        recipeId: 'smoke_meat',
        requiredHeat,
        consumedInputIndices: consumed,
      });
    }

    if (
      rawFood.id === 'berries' &&
      hasTrait(rawFood, 'organic_plant') &&
      !hasTrait(rawFood, 'preserved_food') &&
      !hasTrait(rawFood, 'grain')
    ) {
      const requiredHeat = 4.0;
      if (effectiveHeat < requiredHeat) {
        return fail('Zbyt niska temperatura do suszenia owoców (wymagany żar >= 4)');
      }

      const dried = buildItem({
        id: 'dried_berries',
        name: 'Dried Berries',
        namePl: 'suszone owoce',
        tier: 1,
        traits: ['organic_plant', 'preserved_food'],
        properties: {
          ...rawFood.properties,
          edibility: Math.min(10, rawFood.properties.edibility + 2.0),
          weight: Math.max(0.2, rawFood.properties.weight * 0.6),
        },
        thermalPoint: rawFood.thermalPoint,
        recipeId: 'dry_berries',
        components: [rawFood.id],
        instanceId: nextId,
      });

      return succeed({
        action: 'heat',
        inputs,
        item: dried,
        recipeId: 'dry_berries',
        requiredHeat,
        consumedInputIndices: consumed,
      });
    }
  }

  // 5. Wypalana cegła (glina + piasek kwarcowy, Tier 2)
  if (reactants.length === 2) {
    const clayItem = reactants.find((r) => hasTrait(r, 'mineral_clay'));
    const sandItem = reactants.find((r) => hasTrait(r, 'siliceous'));
    if (clayItem && sandItem) {
      const requiredHeat = 5.5;
      if (effectiveHeat < requiredHeat) {
        return fail('Zbyt niska temperatura do wypału cegły (wymagany żar >= 5.5)');
      }

      const brick = buildItem({
        id: 'fired_brick',
        name: 'Fired Brick',
        namePl: 'wypalana cegła',
        tier: 2,
        traits: ['masonry', 'ceramic'],
        properties: {
          hardness: 7.5,
          sharpness: 0,
          flexibility: 0.5,
          flammability: 0,
          conductivity: 2.0,
          edibility: 0,
          weight: 4.5,
        },
        thermalPoint: 9,
        recipeId: 'bake_brick',
        components: [clayItem.id, sandItem.id].sort(),
        instanceId: nextId,
      });

      return succeed({
        action: 'heat',
        inputs,
        item: brick,
        recipeId: 'bake_brick',
        requiredHeat,
        consumedInputIndices: consumed,
      });
    }
  }

  return fail('Te materiały nie ulegają przemianie termicznej przy użyciu obróbki cieplnej');
}

