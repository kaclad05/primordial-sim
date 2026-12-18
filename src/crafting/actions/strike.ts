import type { CraftingContext, CraftingResult, Item, MaterialTrait, TechTier } from '../../types';
import { buildItem, createFireItem, fail, hasTrait, succeed } from '../helpers';

export function performStrike(inputs: Item[], context?: CraftingContext): CraftingResult {
  if (inputs.length !== 2) {
    return fail('Uderzenie wymaga dokładnie dwóch przedmiotów');
  }

  const [a, b] = inputs;
  const nextId = context?.nextInstanceId?.();

  // 1. Krzesanie iskier (twardy kamień >= 8 + hubka/materiał o wysokiej palności >= 8.5)
  const isHardLithic = (item: Item) => hasTrait(item, 'lithic') && item.properties.hardness >= 8;
  const isKindling = (item: Item) => item.properties.flammability >= 8.5;

  if ((isHardLithic(a) && isKindling(b)) || (isHardLithic(b) && isKindling(a))) {
    const kindlingIdx = isHardLithic(a) && isKindling(b) ? 1 : 0;
    const fireItem = createFireItem(
      inputs.map((item) => item.id).sort(),
      nextId,
    );
    return succeed({
      action: 'strike',
      inputs,
      item: fireItem,
      recipeId: 'discover_fire',
      requiredHeat: 0,
      consumedInputIndices: [kindlingIdx],
    });
  }

  // 2. Kucie metalu (młot o twardości >= 6 i masie >= 3 + wytopiony metal bez cechy blade_head)
  const isForgeableMetal = (item: Item) =>
    hasTrait(item, 'refined_metal') &&
    !hasTrait(item, 'blade_head') &&
    !hasTrait(item, 'hafted_tool');
  const isValidHammer = (hammer: Item, target: Item) =>
    !hasTrait(hammer, 'blade_head') &&
    !hasTrait(hammer, 'hafted_tool') &&
    hammer.properties.hardness >= 6 &&
    hammer.properties.weight >= 3 &&
    (!hasTrait(hammer, 'refined_metal') || hammer.properties.hardness > target.properties.hardness);

  let forgeTargetIdx = -1;
  if (isForgeableMetal(b) && isValidHammer(a, b)) {
    forgeTargetIdx = 1;
  } else if (isForgeableMetal(a) && isValidHammer(b, a)) {
    forgeTargetIdx = 0;
  }

  if (forgeTargetIdx !== -1) {
    const target = inputs[forgeTargetIdx];
    if (hasTrait(target, 'stannic')) {
      return fail('Cyna jest zbyt miękka, by wykuć z niej trwałe ostrze');
    }

    let id = 'bronze_blade';
    let name = 'Forged Bronze Blade';
    let namePl = 'kute ostrze z brązu';
    let tier: TechTier = 3;
    let recipeId = 'forge_bronze_blade';
    const bladeTraits: MaterialTrait[] = ['refined_metal', 'blade_head'];

    if (hasTrait(target, 'ferrous')) {
      id = 'iron_blade';
      name = 'Forged Iron Blade';
      namePl = 'kute ostrze żelazne';
      tier = 4;
      recipeId = 'forge_iron_blade';
      bladeTraits.push('ferrous');
    } else if (hasTrait(target, 'cupreous')) {
      id = 'copper_blade';
      name = 'Forged Copper Blade';
      namePl = 'kute ostrze miedziane';
      tier = 3;
      recipeId = 'forge_copper_blade';
      bladeTraits.push('cupreous');
    }

    const forgedBlade = buildItem({
      id,
      name,
      namePl,
      tier,
      traits: bladeTraits,
      properties: {
        ...target.properties,
        sharpness: Math.min(10, target.properties.sharpness + 4.0),
        hardness: Math.min(10, target.properties.hardness + 1.0),
      },
      thermalPoint: target.thermalPoint,
      recipeId,
      components: [target.id],
      instanceId: nextId,
    });

    return succeed({
      action: 'strike',
      inputs,
      item: forgedBlade,
      recipeId,
      requiredHeat: 0,
      consumedInputIndices: [forgeTargetIdx],
    });
  }

  // 3. Łupanie krzemienia i kamienia (twardy bijak + kruchy materiał lithic)
  const isBrittleLithicTarget = (item: Item) =>
    hasTrait(item, 'lithic') &&
    item.properties.flexibility <= 2 &&
    !hasTrait(item, 'blade_head') &&
    !hasTrait(item, 'hafted_tool');
  const isKnapStriker = (item: Item) =>
    !hasTrait(item, 'hafted_tool') &&
    !hasTrait(item, 'refined_metal') &&
    item.properties.hardness >= 6 &&
    item.properties.weight >= 3;

  let knapTargetIdx = -1;
  const aCanTarget = isBrittleLithicTarget(a) && isKnapStriker(b);
  const bCanTarget = isBrittleLithicTarget(b) && isKnapStriker(a);

  if (aCanTarget && bCanTarget) {
    // Cięższy kamień pełni rolę bijaka (tłuczka), lżejszy lub twardszy krzemień ulega łupaniu
    if (a.properties.weight > b.properties.weight) {
      knapTargetIdx = 1;
    } else if (b.properties.weight > a.properties.weight) {
      knapTargetIdx = 0;
    } else if (a.properties.hardness > b.properties.hardness) {
      knapTargetIdx = 0;
    } else {
      knapTargetIdx = 1;
    }
  } else if (bCanTarget) {
    knapTargetIdx = 1;
  } else if (aCanTarget) {
    knapTargetIdx = 0;
  }

  if (knapTargetIdx !== -1) {
    const target = inputs[knapTargetIdx];
    const isFlint = target.properties.hardness >= 8.0;
    const id = isFlint ? 'flint_blade' : 'stone_blade';
    const name = isFlint ? 'Flint Blade' : 'Stone Blade';
    const namePl = isFlint ? 'krzemienne ostrze' : 'ostrze kamienne';
    const recipeId = isFlint ? 'knap_flint_blade' : 'knap_stone_blade';

    const blade = buildItem({
      id,
      name,
      namePl,
      tier: 1,
      traits: ['lithic', 'blade_head'],
      properties: {
        ...target.properties,
        sharpness: Math.min(9.5, target.properties.sharpness + 3.0),
        weight: Math.max(1, target.properties.weight - 1.0),
      },
      thermalPoint: target.thermalPoint,
      recipeId,
      components: [target.id],
      instanceId: nextId,
    });

    return succeed({
      action: 'strike',
      inputs,
      item: blade,
      recipeId,
      requiredHeat: 0,
      consumedInputIndices: [knapTargetIdx],
    });
  }

  // 4. Zapisywanie glinianych tabliczek (pismo, Tier 5: glina + rylec)
  const isTabletClay = (item: Item) => hasTrait(item, 'mineral_clay');
  const isStylus = (item: Item) => item.id === 'stylus';

  let tabletClayIdx = -1;
  if (isTabletClay(a) && isStylus(b)) {
    tabletClayIdx = 0;
  } else if (isTabletClay(b) && isStylus(a)) {
    tabletClayIdx = 1;
  }

  if (tabletClayIdx !== -1) {
    const tablet = buildItem({
      id: 'clay_tablet',
      name: 'Clay Tablet',
      namePl: 'gliniana tabliczka',
      tier: 5,
      traits: ['written_record', 'ceramic'],
      properties: {
        hardness: 5.5,
        sharpness: 0,
        flexibility: 0.5,
        flammability: 0,
        conductivity: 2.0,
        edibility: 0,
        weight: 2.5,
      },
      thermalPoint: 9,
      recipeId: 'inscribe_tablet',
      components: inputs.map((item) => item.id).sort(),
      instanceId: nextId,
    });

    return succeed({
      action: 'strike',
      inputs,
      item: tablet,
      recipeId: 'inscribe_tablet',
      requiredHeat: 0,
      consumedInputIndices: [tabletClayIdx],
    });
  }

  // 4b. Ciosany kamień (twardy kamień + metalowe ostrze, Tier 3)
  const isMetalChisel = (item: Item) => hasTrait(item, 'refined_metal') && hasTrait(item, 'blade_head');
  const isRawBuildingStone = (item: Item) =>
    hasTrait(item, 'lithic') && !hasTrait(item, 'blade_head') && !hasTrait(item, 'hafted_tool') && item.id !== 'dressed_stone' && item.id !== 'whetstone';
  if ((isRawBuildingStone(a) && isMetalChisel(b)) || (isRawBuildingStone(b) && isMetalChisel(a))) {
    const stoneIdx = isRawBuildingStone(a) ? 0 : 1;
    const dressed = buildItem({
      id: 'dressed_stone',
      name: 'Dressed Stone',
      namePl: 'ciosany kamień',
      tier: 3,
      traits: ['lithic', 'masonry'],
      properties: {
        hardness: 8.5,
        sharpness: 0.5,
        flexibility: 0,
        flammability: 0,
        conductivity: 1.5,
        edibility: 0,
        weight: 6.0,
      },
      thermalPoint: 10,
      recipeId: 'dress_stone',
      components: [inputs[stoneIdx].id],
      instanceId: nextId,
    });
    return succeed({
      action: 'strike',
      inputs,
      item: dressed,
      recipeId: 'dress_stone',
      requiredHeat: 0,
      consumedInputIndices: [stoneIdx],
    });
  }

  // 4c. Drewniane koło (drewno + metalowe ostrze, Tier 3)
  const isWheelWood = (item: Item) =>
    hasTrait(item, 'ligneous') && item.properties.weight >= 4 && !hasTrait(item, 'shelter') && !hasTrait(item, 'hafted_tool');
  if ((isWheelWood(a) && isMetalChisel(b)) || (isWheelWood(b) && isMetalChisel(a))) {
    const woodIdx = isWheelWood(a) ? 0 : 1;
    const wheel = buildItem({
      id: 'wooden_wheel',
      name: 'Wooden Wheel',
      namePl: 'drewniane koło',
      tier: 3,
      traits: ['ligneous', 'wheeled_transport'],
      properties: {
        hardness: 5.5,
        sharpness: 0,
        flexibility: 2.0,
        flammability: 5.0,
        conductivity: 0.5,
        edibility: 0,
        weight: 4.5,
      },
      thermalPoint: 5,
      recipeId: 'carve_wheel',
      components: [inputs[woodIdx].id],
      instanceId: nextId,
    });
    return succeed({
      action: 'strike',
      inputs,
      item: wheel,
      recipeId: 'carve_wheel',
      requiredHeat: 0,
      consumedInputIndices: [woodIdx],
    });
  }

  // 4d. Rylec pisarski (kość lub metal + osełka/krzemień, Tier 3)
  const isStylusBlank = (item: Item) =>
    (hasTrait(item, 'refined_metal') && !hasTrait(item, 'stannic') && !hasTrait(item, 'blade_head')) ||
    (hasTrait(item, 'osseous') && !hasTrait(item, 'blade_head') && item.id !== 'bone_amulet');
  const isShaper = (item: Item) => item.id === 'whetstone';
  if ((isStylusBlank(a) && isShaper(b)) || (isStylusBlank(b) && isShaper(a))) {
    const blankIdx = isStylusBlank(a) ? 0 : 1;
    const blank = inputs[blankIdx];
    const stylus = buildItem({
      id: 'stylus',
      name: 'Stylus',
      namePl: 'rylec',
      tier: hasTrait(blank, 'refined_metal') ? 3 : 2,
      traits: ['blade_head', ...(hasTrait(blank, 'refined_metal') ? (['refined_metal'] as MaterialTrait[]) : (['osseous'] as MaterialTrait[]))],
      properties: {
        hardness: Math.max(5.5, blank.properties.hardness),
        sharpness: 5.0,
        flexibility: 1.0,
        flammability: 0,
        conductivity: blank.properties.conductivity,
        edibility: 0,
        weight: 1.0,
      },
      thermalPoint: blank.thermalPoint,
      recipeId: 'craft_stylus',
      components: [blank.id],
      instanceId: nextId,
    });
    return succeed({
      action: 'strike',
      inputs,
      item: stylus,
      recipeId: 'craft_stylus',
      requiredHeat: 0,
      consumedInputIndices: [blankIdx],
    });
  }

  // 5. Łupanie kości/poroża (kość + twardy kamień/ostrze -> kościane ostrze)
  const isRawBone = (item: Item) =>
    hasTrait(item, 'osseous') && !hasTrait(item, 'blade_head') && !hasTrait(item, 'hafted_tool');
  const isBoneStriker = (item: Item) =>
    !hasTrait(item, 'hafted_tool') && item.properties.hardness >= 6 && !hasTrait(item, 'osseous');

  let boneTargetIdx = -1;
  if (isRawBone(a) && isBoneStriker(b)) {
    boneTargetIdx = 0;
  } else if (isRawBone(b) && isBoneStriker(a)) {
    boneTargetIdx = 1;
  }

  if (boneTargetIdx !== -1) {
    const boneItem = inputs[boneTargetIdx];
    const boneBlade = buildItem({
      id: 'bone_blade',
      name: 'Bone Blade',
      namePl: 'kościane ostrze',
      tier: 1,
      traits: ['osseous', 'blade_head'],
      properties: {
        ...boneItem.properties,
        sharpness: Math.min(8.0, boneItem.properties.sharpness + 4.5),
        weight: Math.max(1.0, boneItem.properties.weight - 0.5),
      },
      thermalPoint: boneItem.thermalPoint,
      recipeId: 'knap_bone_blade',
      components: [boneItem.id],
      instanceId: nextId,
    });

    return succeed({
      action: 'strike',
      inputs,
      item: boneBlade,
      recipeId: 'knap_bone_blade',
      requiredHeat: 0,
      consumedInputIndices: [boneTargetIdx],
    });
  }

  return fail('Uderzenie tych materiałów nie wywołuje trwałej przemiany fizycznej');
}

