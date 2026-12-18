import type { CraftingResult, Item } from '../../types';
import { buildItem, hasTrait, isSand, succeed } from '../helpers';

export function performRubProcessing(
  a: Item,
  b: Item,
  inputs: Item[],
  nextId?: string,
): CraftingResult | null {
  // 2e. Hubka / rozpałka (patyk + włókno, Tier 1)
  const isTinderStick = (item: Item) => hasTrait(item, 'shaft') && item.properties.weight <= 3 && !hasTrait(item, 'hafted_tool');
  const isTinderFiber = (item: Item) => hasTrait(item, 'fibrous') && item.properties.flammability >= 4;
  if ((isTinderStick(a) && isTinderFiber(b)) || (isTinderStick(b) && isTinderFiber(a))) {
    const tinder = buildItem({
      id: 'tinder',
      name: 'Tinder',
      namePl: 'hubka',
      tier: 1,
      traits: ['fibrous'],
      properties: {
        hardness: 1.5,
        sharpness: 0,
        flexibility: 4.0,
        flammability: 9.5,
        conductivity: 0.5,
        edibility: 0,
        weight: 1.0,
      },
      thermalPoint: 3,
      recipeId: 'make_tinder',
      components: [a.id, b.id].sort(),
      instanceId: nextId,
    });
    return succeed({
      action: 'rub',
      inputs,
      item: tinder,
      recipeId: 'make_tinder',
      requiredHeat: 0,
      consumedInputIndices: [0, 1],
    });
  }

  // 2f. Uformowana glina (glina + patyk/drewno, Tier 1)
  const isRawClay = (item: Item) => item.id === 'clay';
  const isClayPaddle = (item: Item) => hasTrait(item, 'ligneous') && !hasTrait(item, 'shelter') && !hasTrait(item, 'hafted_tool');
  if ((isRawClay(a) && isClayPaddle(b)) || (isRawClay(b) && isClayPaddle(a))) {
    const clayIdx = isRawClay(a) ? 0 : 1;
    const shaped = buildItem({
      id: 'shaped_clay',
      name: 'Shaped Clay',
      namePl: 'uformowana glina',
      tier: 1,
      traits: ['mineral_clay'],
      properties: {
        ...inputs[clayIdx].properties,
        hardness: 2.5,
        flexibility: 4.0,
      },
      thermalPoint: 5,
      recipeId: 'shape_clay',
      components: [inputs[clayIdx].id],
      instanceId: nextId,
    });
    return succeed({
      action: 'rub',
      inputs,
      item: shaped,
      recipeId: 'shape_clay',
      requiredHeat: 0,
      consumedInputIndices: [clayIdx],
    });
  }

  // 2g. Zaprawa murarska (glina + piasek kwarcowy, Tier 2)
  if ((isRawClay(a) && isSand(b)) || (isRawClay(b) && isSand(a))) {
    const mortar = buildItem({
      id: 'lime_mortar',
      name: 'Lime Mortar',
      namePl: 'zaprawa murarska',
      tier: 2,
      traits: ['mineral_clay', 'siliceous'],
      properties: {
        hardness: 4.0,
        sharpness: 0,
        flexibility: 2.5,
        flammability: 0,
        conductivity: 1.5,
        edibility: 0,
        weight: 4.5,
      },
      thermalPoint: 8,
      recipeId: 'mix_mortar',
      components: [a.id, b.id].sort(),
      instanceId: nextId,
    });
    return succeed({
      action: 'rub',
      inputs,
      item: mortar,
      recipeId: 'mix_mortar',
      requiredHeat: 0,
      consumedInputIndices: [0, 1],
    });
  }

  // 2h. Ciasto chlebowe (mąka + jagody/zioła, Tier 1)
  const isFlour = (item: Item) => item.id === 'flour';
  const isDoughMixer = (item: Item) => (item.id === 'berries' || item.id === 'herbs') && hasTrait(item, 'organic_plant');
  if ((isFlour(a) && isDoughMixer(b)) || (isFlour(b) && isDoughMixer(a))) {
    const dough = buildItem({
      id: 'bread_dough',
      name: 'Bread Dough',
      namePl: 'ciasto chlebowe',
      tier: 1,
      traits: ['organic_plant', 'grain'],
      properties: {
        hardness: 1.0,
        sharpness: 0,
        flexibility: 4.0,
        flammability: 0.5,
        conductivity: 1.0,
        edibility: 5.0,
        weight: 1.5,
      },
      thermalPoint: 4.5,
      recipeId: 'knead_dough',
      components: [a.id, b.id].sort(),
      instanceId: nextId,
    });
    return succeed({
      action: 'rub',
      inputs,
      item: dough,
      recipeId: 'knead_dough',
      requiredHeat: 0,
      consumedInputIndices: [0, 1],
    });
  }

  // 2i. Napój owocowy / fermentacja (jagody + naczynie ceramiczne, Tier 2)
  const isBerries = (item: Item) => item.id === 'berries';
  const isCeramicJar = (item: Item) => hasTrait(item, 'ceramic') && hasTrait(item, 'container');
  if ((isBerries(a) && isCeramicJar(b)) || (isBerries(b) && isCeramicJar(a))) {
    const berryIdx = isBerries(a) ? 0 : 1;
    const wine = buildItem({
      id: 'fermented_berries',
      name: 'Fermented Berries',
      namePl: 'napój owocowy',
      tier: 2,
      traits: ['morale', 'organic_plant', 'preserved_food'],
      properties: {
        hardness: 0.5,
        sharpness: 0,
        flexibility: 2.0,
        flammability: 0.5,
        conductivity: 1.0,
        edibility: 4.5,
        weight: 1.0,
      },
      thermalPoint: 4,
      recipeId: 'ferment_berries',
      components: [inputs[berryIdx].id],
      instanceId: nextId,
    });
    return succeed({
      action: 'rub',
      inputs,
      item: wine,
      recipeId: 'ferment_berries',
      requiredHeat: 0,
      consumedInputIndices: [berryIdx],
    });
  }

  // 2j. Wyrób sera (świeże mleko + naczynie ceramiczne, Tier 2, żywność konserwowana)
  const isMilk = (item: Item) => item.id === 'milk';
  if ((isMilk(a) && isCeramicJar(b)) || (isMilk(b) && isCeramicJar(a))) {
    const milkIdx = isMilk(a) ? 0 : 1;
    const cheese = buildItem({
      id: 'cheese',
      name: 'Aged Cheese',
      namePl: 'ser dojrzewający',
      tier: 2,
      traits: ['preserved_food', 'organic_flesh'],
      properties: {
        hardness: 2.0,
        sharpness: 0,
        flexibility: 1.5,
        flammability: 0.5,
        conductivity: 1.0,
        edibility: 8.0,
        weight: 1.5,
      },
      thermalPoint: 4,
      recipeId: 'make_cheese',
      components: [inputs[milkIdx].id],
      instanceId: nextId,
    });
    return succeed({
      action: 'rub',
      inputs,
      item: cheese,
      recipeId: 'make_cheese',
      requiredHeat: 0,
      consumedInputIndices: [milkIdx],
    });
  }


  return null;
}
