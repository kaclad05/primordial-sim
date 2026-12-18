import type { CraftingContext, CraftingResult, Item } from '../../types';
import { buildItem, createFireItem, fail, hasTrait, succeed } from '../helpers';
import { performRubProcessing } from './rubProcessing';

export function performRub(inputs: Item[], context?: CraftingContext): CraftingResult {
  if (inputs.length !== 2) {
    return fail('Tarcie wymaga dokładnie dwóch przedmiotów');
  }

  const [a, b] = inputs;
  const nextId = context?.nextInstanceId?.();

  // 1. Skręcanie włókien w sznur roślinny
  const isTwistableFiber = (item: Item) =>
    hasTrait(item, 'fibrous') && item.properties.flexibility >= 6;
  if (
    isTwistableFiber(a) &&
    isTwistableFiber(b) &&
    (a.properties.flexibility < 9.5 || b.properties.flexibility < 9.5)
  ) {
    const cordage = buildItem({
      id: 'cordage',
      name: 'Cordage',
      namePl: 'sznur roślinny',
      tier: 1,
      traits: ['fibrous'],
      properties: {
        hardness: Math.min(10, Math.max(a.properties.hardness, b.properties.hardness) + 0.5),
        sharpness: 0,
        flexibility: 9.5,
        flammability: Math.max(0, (a.properties.flammability + b.properties.flammability) / 2 - 0.5),
        conductivity: (a.properties.conductivity + b.properties.conductivity) / 2,
        edibility: 0,
        weight: Math.min(10, a.properties.weight + b.properties.weight * 0.5),
      },
      thermalPoint: 4,
      recipeId: 'twist_cordage',
      components: [a.id, b.id].sort(),
      instanceId: nextId,
    });

    return succeed({
      action: 'rub',
      inputs,
      item: cordage,
      recipeId: 'twist_cordage',
      requiredHeat: 0,
      consumedInputIndices: [0, 1],
    });
  }

  // 2. Wyprawianie skóry twardym skrobakiem
  const isRawHide = (item: Item) =>
    hasTrait(item, 'hide') && !hasTrait(item, 'garment') && item.properties.hardness < 3.0;
  const isScraper = (item: Item) => item.properties.hardness >= 6 && item.properties.sharpness >= 4;

  let hideIdx = -1;
  if (isRawHide(a) && isScraper(b)) {
    hideIdx = 0;
  } else if (isRawHide(b) && isScraper(a)) {
    hideIdx = 1;
  }

  if (hideIdx !== -1) {
    const hideItem = inputs[hideIdx];
    const curedHide = buildItem({
      id: 'cured_hide',
      name: 'Cured Hide',
      namePl: 'wyprawiona skóra',
      tier: 1,
      traits: ['hide'],
      properties: {
        ...hideItem.properties,
        hardness: Math.min(10, hideItem.properties.hardness + 1.5),
        flexibility: Math.min(10, hideItem.properties.flexibility + 1.5),
        flammability: Math.max(0, hideItem.properties.flammability - 0.5),
      },
      thermalPoint: hideItem.thermalPoint,
      recipeId: 'cure_hide',
      components: [hideItem.id],
      instanceId: nextId,
    });

    return succeed({
      action: 'rub',
      inputs,
      item: curedHide,
      recipeId: 'cure_hide',
      requiredHeat: 0,
      consumedInputIndices: [hideIdx],
    });
  }

  // 2b. Mielenie dzikiego ziarna na mąkę (ziarno + twardy kamień)
  const isRawGrain = (item: Item) =>
    hasTrait(item, 'grain') && !hasTrait(item, 'preserved_food');
  const isGrindstone = (item: Item) =>
    hasTrait(item, 'lithic') && item.properties.hardness >= 6 && !hasTrait(item, 'hafted_tool');

  let grainIdx = -1;
  if (isRawGrain(a) && isGrindstone(b)) {
    grainIdx = 0;
  } else if (isRawGrain(b) && isGrindstone(a)) {
    grainIdx = 1;
  }

  if (grainIdx !== -1) {
    const grainItem = inputs[grainIdx];
    const flour = buildItem({
      id: 'flour',
      name: 'Flour',
      namePl: 'mąka',
      tier: 1,
      traits: ['organic_plant', 'grain', 'preserved_food'],
      properties: {
        hardness: 0.5,
        sharpness: 0,
        flexibility: 1,
        flammability: 2,
        conductivity: 0.5,
        edibility: 4.5,
        weight: Math.max(0.5, grainItem.properties.weight * 0.9),
      },
      thermalPoint: 4,
      recipeId: 'grind_flour',
      components: [grainItem.id],
      instanceId: nextId,
    });

    return succeed({
      action: 'rub',
      inputs,
      item: flour,
      recipeId: 'grind_flour',
      requiredHeat: 0,
      consumedInputIndices: [grainIdx],
    });
  }

  // 2c. Osełka do ostrzenia narzędzi (twardy kamień + piasek kwarcowy)
  const isSand = (item: Item) => hasTrait(item, 'siliceous');
  if ((isGrindstone(a) && isSand(b)) || (isGrindstone(b) && isSand(a))) {
    const sandIdx = isSand(a) ? 0 : 1;
    const whetstone = buildItem({
      id: 'whetstone',
      name: 'Whetstone',
      namePl: 'osełka',
      tier: 1,
      traits: ['lithic', 'morale'],
      properties: {
        hardness: 7.5,
        sharpness: 1.5,
        flexibility: 0,
        flammability: 0,
        conductivity: 1,
        edibility: 0,
        weight: 2.5,
      },
      thermalPoint: 10,
      recipeId: 'craft_whetstone',
      components: [a.id, b.id].sort(),
      instanceId: nextId,
    });

    return succeed({
      action: 'rub',
      inputs,
      item: whetstone,
      recipeId: 'craft_whetstone',
      requiredHeat: 0,
      consumedInputIndices: [sandIdx],
    });
  }

  // 2d. Maść ziołowa (zioła lecznicze + kamień)
  const isHerbs = (item: Item) => hasTrait(item, 'medicinal') && item.id === 'herbs';
  if ((isHerbs(a) && isGrindstone(b)) || (isHerbs(b) && isGrindstone(a))) {
    const herbIdx = isHerbs(a) ? 0 : 1;
    const poultice = buildItem({
      id: 'herbal_poultice',
      name: 'Herbal Poultice',
      namePl: 'maść ziołowa',
      tier: 1,
      traits: ['medicinal', 'organic_plant'],
      properties: {
        hardness: 0.5,
        sharpness: 0,
        flexibility: 3,
        flammability: 1,
        conductivity: 0.5,
        edibility: 1.5,
        weight: 0.5,
      },
      thermalPoint: 3,
      recipeId: 'craft_herbal_poultice',
      components: [a.id, b.id].sort(),
      instanceId: nextId,
    });

    return succeed({
      action: 'rub',
      inputs,
      item: poultice,
      recipeId: 'craft_herbal_poultice',
      requiredHeat: 0,
      consumedInputIndices: [herbIdx],
    });
  }


  const procRes = performRubProcessing(a, b, inputs, nextId);
  if (procRes) return procRes;

  // 3. Rozniecanie ognia przez tarcie (wymaga hubki/materiału o palności >= 8.5 + drewna)
  if (a.properties.hardness + b.properties.hardness >= 4.5) {
    const aFlammable = a.properties.flammability >= 8.5;
    const bFlammable = b.properties.flammability >= 8.5;

    let consumedIdx = -1;
    if (aFlammable && b.properties.weight >= 1.5) {
      consumedIdx = 0;
    } else if (bFlammable && a.properties.weight >= 1.5) {
      consumedIdx = 1;
    }

    if (consumedIdx !== -1) {
      const fireItem = createFireItem(
        inputs.map((item) => item.id).sort(),
        nextId,
      );
      return succeed({
        action: 'rub',
        inputs,
        item: fireItem,
        recipeId: 'discover_fire',
        requiredHeat: 0,
        consumedInputIndices: [consumedIdx],
      });
    }
  }

  return fail('Tarcie tych przedmiotów nie przynosi użytecznego efektu');
}

