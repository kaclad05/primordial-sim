import type { CraftingContext, CraftingResult, Item, MaterialTrait, TechTier } from '../../types';
import { buildItem, fail, hasTrait, succeed } from '../helpers';
import { performBindPair } from './bindPair';
import { performBindStructures } from './bindStructures';

export function performBind(inputs: Item[], context?: CraftingContext): CraftingResult {
  if (inputs.length !== 2 && inputs.length !== 3) {
    return fail('Łączenie wymaga dwóch lub trzech przedmiotów');
  }

  const nextId = context?.nextInstanceId?.();
  const allIndices = inputs.map((_, index) => index);

  const isBinding = (item: Item) =>
    hasTrait(item, 'fibrous') && item.properties.flexibility >= 6;
  const isHeavyWood = (item: Item) =>
    hasTrait(item, 'ligneous') &&
    item.properties.weight >= 4 &&
    !hasTrait(item, 'bound_haft') &&
    !hasTrait(item, 'shelter') &&
    !hasTrait(item, 'hafted_tool') &&
    !hasTrait(item, 'granary') &&
    !hasTrait(item, 'wheeled_transport');
  const isHide = (item: Item) => hasTrait(item, 'hide') && !hasTrait(item, 'garment');
  const isClay = (item: Item) => hasTrait(item, 'mineral_clay');
  const isHardStone = (item: Item) =>
    hasTrait(item, 'lithic') &&
    item.properties.hardness >= 7 &&
    !hasTrait(item, 'hafted_tool') &&
    !hasTrait(item, 'masonry');
  const isStructuralMetal = (item: Item) =>
    hasTrait(item, 'refined_metal') &&
    !hasTrait(item, 'stannic') &&
    !hasTrait(item, 'blade_head') &&
    !hasTrait(item, 'hafted_tool') &&
    item.properties.hardness >= 5;

  const structRes = performBindStructures(inputs, allIndices, nextId);
  if (structRes) return structRes;

  // 1. Narzędzie trzonkowe (głowica + oprawiony drzewiec LUB głowica + drzewiec + włókno)
  const isToolHead = (item: Item) =>
    item.properties.hardness >= 5 &&
    item.properties.sharpness >= 5.5 &&
    !hasTrait(item, 'hafted_tool') &&
    !hasTrait(item, 'bound_haft') &&
    !hasTrait(item, 'shelter');
  const isBoundHaft = (item: Item) =>
    hasTrait(item, 'bound_haft') && !hasTrait(item, 'hafted_tool');
  const isRawShaft = (item: Item) =>
    (hasTrait(item, 'shaft') || (hasTrait(item, 'osseous') && !hasTrait(item, 'blade_head'))) &&
    !hasTrait(item, 'bound_haft') &&
    !hasTrait(item, 'hafted_tool') &&
    !hasTrait(item, 'shelter');

  let headItem: Item | undefined;
  let shaftOrHaftItem: Item | undefined;
  let bindingItem: Item | undefined;

  if (inputs.length === 2) {
    const head = inputs.find(isToolHead);
    const haft = inputs.find((item) => item !== head && isBoundHaft(item));
    if (head && haft) {
      headItem = head;
      shaftOrHaftItem = haft;
    }
  } else if (inputs.length === 3) {
    const headIdx = inputs.findIndex(isToolHead);
    const shaftIdx = inputs.findIndex((item, idx) => idx !== headIdx && isRawShaft(item));
    const bindingIdx = inputs.findIndex(
      (item, idx) => idx !== headIdx && idx !== shaftIdx && isBinding(item),
    );
    if (headIdx !== -1 && shaftIdx !== -1 && bindingIdx !== -1) {
      headItem = inputs[headIdx];
      shaftOrHaftItem = inputs[shaftIdx];
      bindingItem = inputs[bindingIdx];
    }
  }

  if (headItem && shaftOrHaftItem) {
    let matPrefix = 'stone';
    let matName = 'Stone';
    let matNamePl = 'kamienna';
    let matNamePlMasc = 'kamienny';
    let tier: TechTier = 1;

    if (headItem.id === 'steel_ingot' || (headItem.tier >= 5 && hasTrait(headItem, 'ferrous'))) {
      matPrefix = 'steel';
      matName = 'Steel';
      matNamePl = 'stalowa';
      matNamePlMasc = 'stalowy';
      tier = 5;
    } else if (hasTrait(headItem, 'ferrous') || (headItem.tier >= 4 && headItem.properties.hardness >= 9)) {
      matPrefix = 'iron';
      matName = 'Iron';
      matNamePl = 'żelazna';
      matNamePlMasc = 'żelazny';
      tier = 4;
    } else if (
      headItem.tier === 3 &&
      headItem.properties.hardness >= 8 &&
      !hasTrait(headItem, 'cupreous') &&
      !hasTrait(headItem, 'stannic')
    ) {
      matPrefix = 'bronze';
      matName = 'Bronze';
      matNamePl = 'z brązu';
      matNamePlMasc = 'z brązu';
      tier = 3;
    } else if (hasTrait(headItem, 'cupreous')) {
      matPrefix = 'copper';
      matName = 'Copper';
      matNamePl = 'miedziana';
      matNamePlMasc = 'miedziany';
      tier = 3;
    } else if (hasTrait(headItem, 'osseous')) {
      matPrefix = 'bone';
      matName = 'Bone';
      matNamePl = 'kościana';
      matNamePlMasc = 'kościany';
      tier = 1;
    }

    let toolKind: 'spear' | 'axe' | 'pickaxe' | 'sickle' = 'spear';
    if (hasTrait(shaftOrHaftItem, 'osseous')) {
      toolKind = 'sickle';
    } else if (isBoundHaft(shaftOrHaftItem)) {
      toolKind = 'pickaxe';
    } else if (shaftOrHaftItem.properties.weight >= 4) {
      toolKind = 'axe';
    }

    const kindNames = {
      spear: { en: 'Spear', pl: matPrefix === 'bronze' ? 'włócznia z brązu' : `${matNamePl} włócznia` },
      axe: { en: 'Axe', pl: matPrefix === 'bronze' ? 'siekiera z brązu' : `${matNamePl} siekiera` },
      pickaxe: { en: 'Pickaxe', pl: matPrefix === 'bronze' ? 'kilof z brązu' : `${matNamePlMasc} kilof` },
      sickle: { en: 'Sickle', pl: matPrefix === 'bronze' ? 'sierp z brązu' : `${matNamePlMasc} sierp` },
    }[toolKind];

    const id = `${matPrefix}_${toolKind}`;
    const name = `${matName} ${kindNames.en}`;
    const namePl = kindNames.pl;
    const recipeId = `bind_${id}`;

    const materialTraits: MaterialTrait[] = ['hafted_tool', 'shaft'];
    for (const t of [
      'lithic',
      'osseous',
      'refined_metal',
      'cupreous',
      'stannic',
      'ferrous',
    ] as MaterialTrait[]) {
      if (hasTrait(headItem, t)) {
        materialTraits.push(t);
      }
    }

    const spear = buildItem({
      id,
      name,
      namePl,
      tier,
      traits: materialTraits,
      properties: {
        hardness: headItem.properties.hardness,
        sharpness: headItem.properties.sharpness,
        flexibility: Math.min(
          10,
          (shaftOrHaftItem.properties.flexibility + (bindingItem?.properties.flexibility ?? 5)) / 3,
        ),
        flammability: Math.max(0, shaftOrHaftItem.properties.flammability - 2),
        conductivity: headItem.properties.conductivity,
        edibility: 0,
        weight: Math.min(
          10,
          headItem.properties.weight * 0.6 + shaftOrHaftItem.properties.weight * 0.5 + 0.5,
        ),
      },
      thermalPoint: headItem.thermalPoint,
      recipeId,
      components: inputs.map((item) => item.id).sort(),
      instanceId: nextId,
    });

    return succeed({
      action: 'bind',
      inputs,
      item: spear,
      recipeId,
      requiredHeat: 0,
      consumedInputIndices: allIndices,
    });
  }

  // 2. Schronienie (drewno o masie >= 4 + skóra/glina LUB 2x drewno + włókno/skóra/glina)

  const heavyWoodCount = inputs.filter(isHeavyWood).length;
  const hideCount = inputs.filter(isHide).length;
  const clayCount = inputs.filter(isClay).length;
  const bindingCount = inputs.filter(isBinding).length;

  const isTwoItemShelter =
    inputs.length === 2 &&
    heavyWoodCount === 1 &&
    ((hideCount === 1 && !inputs.some((i) => i.id === 'cured_hide')) || clayCount === 1);
  const isThreeItemShelter =
    inputs.length === 3 &&
    ((heavyWoodCount === 2 && hideCount + clayCount + bindingCount === 1) ||
      (heavyWoodCount === 1 && hideCount + clayCount >= 1 && hideCount + clayCount + bindingCount === 2));

  if (isTwoItemShelter || isThreeItemShelter) {
    const shelter = buildItem({
      id: 'shelter_structure',
      name: 'Shelter Structure',
      namePl: 'schronienie',
      tier: 1,
      traits: ['shelter', 'ligneous'],
      properties: {
        hardness: 6.0,
        sharpness: 0,
        flexibility: 1.5,
        flammability: 4.5,
        conductivity: 1.0,
        edibility: 0,
        weight: 9.5,
      },
      thermalPoint: 5,
      recipeId: 'build_shelter',
      components: inputs.map((item) => item.id).sort(),
      instanceId: nextId,
    });

    return succeed({
      action: 'bind',
      inputs,
      item: shelter,
      recipeId: 'build_shelter',
      requiredHeat: 0,
      consumedInputIndices: allIndices,
    });
  }

  // 2b. Pleciony kosz (2x włókno + patyk, Tier 1)
  if (inputs.length === 3) {
    const fiberCnt = inputs.filter(isBinding).length;
    const stickItem = inputs.find(
      (item) => hasTrait(item, 'shaft') && item.properties.weight <= 3 && !hasTrait(item, 'hafted_tool'),
    );
    if (fiberCnt === 2 && stickItem) {
      const basket = buildItem({
        id: 'woven_basket',
        name: 'Woven Basket',
        namePl: 'pleciony kosz',
        tier: 1,
        traits: ['container', 'fibrous'],
        properties: {
          hardness: 2.5,
          sharpness: 0,
          flexibility: 6.5,
          flammability: 5.5,
          conductivity: 0.5,
          edibility: 0,
          weight: 1.5,
        },
        thermalPoint: 4,
        recipeId: 'bind_woven_basket',
        components: inputs.map((item) => item.id).sort(),
        instanceId: nextId,
      });

      return succeed({
        action: 'bind',
        inputs,
        item: basket,
        recipeId: 'bind_woven_basket',
        requiredHeat: 0,
        consumedInputIndices: allIndices,
      });
    }
  }


  if (inputs.length === 2) {
    const [a, b] = inputs;
    const pairRes = performBindPair(a, b, inputs, isHide, isBinding, isRawShaft, nextId);
    if (pairRes) return pairRes;
  }

  return fail('Nie można fizycznie połączyć wybranych materiałów');
}

