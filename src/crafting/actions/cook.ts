import type { CraftingContext, CraftingResult, Item, MaterialTrait, TechTier } from '../../types';
import { analyzeHeat, buildItem, fail, hasTrait, succeed } from '../helpers';

export function performCook(inputs: Item[], context?: CraftingContext): CraftingResult {
  if (inputs.length === 0) {
    return fail('Gotowanie wymaga co najmniej jednego składnika spożywczego');
  }

  const { effectiveHeat, fuelIndices, reactantIndices } = analyzeHeat(inputs, context);

  const containerIndices: number[] = [];
  const foodIndices: number[] = [];

  for (const idx of reactantIndices) {
    const item = inputs[idx];
    if (hasTrait(item, 'container')) {
      containerIndices.push(idx);
    } else if (item.properties.edibility >= 2 || hasTrait(item, 'medicinal')) {
      foodIndices.push(idx);
    } else {
      return fail('Do gotowania nadają się wyłącznie składniki jadalne i naczynia');
    }
  }

  if (foodIndices.length === 0) {
    return fail('Brak jadalnych składników do ugotowania');
  }

  if (effectiveHeat < 4.0) {
    return fail('Zbyt niska temperatura do gotowania (wymagany żar >= 4)');
  }

  const nextId = context?.nextInstanceId?.();
  const foodItems = foodIndices.map((idx) => inputs[idx]);
  const hasContainer = containerIndices.length > 0;
  const hasFlesh = foodItems.some((item) => hasTrait(item, 'organic_flesh'));
  const hasPlant = foodItems.some((item) => hasTrait(item, 'organic_plant'));
  const consumed = [...foodIndices, ...fuelIndices];

  // -1. Leczniczy wywar ziołowy (zioła + naczynie, Tier 2)
  if (foodItems.length === 1 && hasTrait(foodItems[0], 'medicinal') && hasContainer) {
    if (foodItems[0].id === 'herbal_tea') {
      return fail('Wywar ziołowy jest już zaparzony');
    }
    const tea = buildItem({
      id: 'herbal_tea',
      name: 'Herbal Tea',
      namePl: 'wywar ziołowy',
      tier: 2,
      traits: ['medicinal', 'organic_plant'],
      properties: {
        hardness: 0.5,
        sharpness: 0,
        flexibility: 2,
        flammability: 0,
        conductivity: 1,
        edibility: 3.0,
        weight: 0.5,
      },
      thermalPoint: 4,
      recipeId: 'brew_herbal_tea',
      components: [foodItems[0].id],
      instanceId: nextId,
    });

    return succeed({
      action: 'cook',
      inputs,
      item: tea,
      recipeId: 'brew_herbal_tea',
      requiredHeat: 4.0,
      consumedInputIndices: consumed,
    });
  }

  // 0. Wypiek chleba (ciasto chlebowe -> chleb, Tier 2)
  if (foodItems.length === 1 && foodItems[0].id === 'bread_dough') {
    if (effectiveHeat < 4.5) {
      return fail('Zbyt niska temperatura do wypieku chleba (wymagany żar >= 4.5)');
    }
    const flour = foodItems[0];
    const bread = buildItem({
      id: 'bread',
      name: 'Bread',
      namePl: 'chleb',
      tier: 2,
      traits: ['organic_plant', 'preserved_food'],
      properties: {
        hardness: 1.5,
        sharpness: 0,
        flexibility: 2.0,
        flammability: 1.0,
        conductivity: 1.0,
        edibility: 8.5,
        weight: Math.max(0.5, flour.properties.weight),
      },
      thermalPoint: 4.5,
      recipeId: 'bake_bread',
      components: [flour.id],
      instanceId: nextId,
    });

    return succeed({
      action: 'cook',
      inputs,
      item: bread,
      recipeId: 'bake_bread',
      requiredHeat: 4.5,
      consumedInputIndices: consumed,
    });
  }

  // 1. Pożywny gulasz: mięso + roślina LUB składnik jadalny + naczynie ceramiczne
  const isStewCombo =
    (hasFlesh && hasPlant && foodItems.length === 2) ||
    (hasContainer && foodItems.length >= 1 && foodItems.length <= 2);

  if (isStewCombo) {
    if (foodItems.length === 1 && foodItems[0].id === 'hearty_stew') {
      return fail('Gulasz jest już w pełni ugotowany');
    }

    const stewTraits: MaterialTrait[] = [];
    if (hasFlesh) stewTraits.push('organic_flesh');
    if (hasPlant) stewTraits.push('organic_plant');
    if (stewTraits.length === 0) stewTraits.push('organic_plant');

    const stewTier: TechTier = hasContainer ? 2 : 1;
    const stew = buildItem({
      id: 'hearty_stew',
      name: 'Hearty Stew',
      namePl: 'pożywny gulasz',
      tier: stewTier,
      traits: stewTraits,
      properties: {
        hardness: 0.5,
        sharpness: 0,
        flexibility: 3,
        flammability: 0,
        conductivity: 2,
        edibility: 10,
        weight: Math.min(10, foodItems.reduce((sum, item) => sum + item.properties.weight, 0)),
      },
      thermalPoint: 4,
      recipeId: 'cook_stew',
      components: foodItems.map((item) => item.id).sort(),
      instanceId: nextId,
    });

    return succeed({
      action: 'cook',
      inputs,
      item: stew,
      recipeId: 'cook_stew',
      requiredHeat: 4.0,
      consumedInputIndices: consumed,
    });
  }

  // 2. Pieczenie / prażenie pojedynczego składnika jadalnego
  if (foodItems.length === 1 && !hasContainer) {
    const raw = foodItems[0];
    if (
      raw.id === 'roasted_meat' ||
      raw.id === 'roasted_berries' ||
      raw.id === 'hearty_stew' ||
      raw.id === 'smoked_meat' ||
      raw.id === 'dried_berries' ||
      raw.id === 'bread'
    ) {
      return fail('Ten pokarm został już poddany obróbce cieplnej');
    }

    const isFlesh = hasTrait(raw, 'organic_flesh');
    const id = isFlesh ? 'roasted_meat' : 'roasted_berries';
    const name = isFlesh ? 'Roasted Meat' : 'Roasted Berries';
    const namePl = isFlesh ? 'pieczone mięso' : 'prażone jagody';
    const recipeId = isFlesh ? 'cook_meat' : 'cook_berries';

    const cooked = buildItem({
      id,
      name,
      namePl,
      tier: 1,
      traits: [...raw.traits],
      properties: {
        ...raw.properties,
        edibility: Math.min(10, raw.properties.edibility + 4),
        flammability: Math.max(0, raw.properties.flammability - 0.5),
      },
      thermalPoint: raw.thermalPoint,
      recipeId,
      components: [raw.id],
      instanceId: nextId,
    });

    return succeed({
      action: 'cook',
      inputs,
      item: cooked,
      recipeId,
      requiredHeat: 4.0,
      consumedInputIndices: consumed,
    });
  }

  return fail('Nie można przygotować potrawy z tej kombinacji składników');
}

