import type {
  CraftingContext,
  CraftingResult,
  ICraftingEngine,
  Item,
  Material,
  MaterialTrait,
  PhysicalAction,
  PhysicalProperties,
  Recipe,
  TechTier,
} from '../types';
import { calculateEfficiency, calculateMaxDurability } from './efficiency';
import { BASE_MATERIALS, BASE_MATERIALS_BY_ID, cloneMaterial } from './materials';

function clamp0to10(value: number): number {
  return Math.round(Math.min(10, Math.max(0, value)) * 100) / 100;
}

function normalizeProperties(props: PhysicalProperties): PhysicalProperties {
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

function uniqueTraits(traits: MaterialTrait[]): MaterialTrait[] {
  return Array.from(new Set(traits));
}

function buildItem(params: {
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

function fail(reason: string): CraftingResult {
  return {
    success: false,
    consumedInputIndices: [],
    reason,
  };
}

function succeed(params: {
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

function hasTrait(item: Item, trait: MaterialTrait): boolean {
  return item.traits.includes(trait);
}

interface HeatBreakdown {
  effectiveHeat: number;
  thermalIndices: number[];
  fuelIndices: number[];
  reactantIndices: number[];
}

function analyzeHeat(inputs: Item[], context?: CraftingContext): HeatBreakdown {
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

function createFireItem(components: string[], instanceId?: string): Item {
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

function performStrike(inputs: Item[], context?: CraftingContext): CraftingResult {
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

function performRub(inputs: Item[], context?: CraftingContext): CraftingResult {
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

function performBind(inputs: Item[], context?: CraftingContext): CraftingResult {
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

  // 0a. Kamienna budowla (Tier 5: 2x ciosany kamień + zaprawa murarska)
  if (inputs.length === 3) {
    const dressedCnt = inputs.filter((i) => i.id === 'dressed_stone').length;
    const mortarCnt = inputs.filter((i) => i.id === 'lime_mortar').length;
    const brickCnt = inputs.filter((i) => i.id === 'fired_brick').length;

    if ((dressedCnt === 2 && mortarCnt === 1) || (dressedCnt === 1 && brickCnt === 1 && mortarCnt === 1)) {
      const stoneHall = buildItem({
        id: 'stone_building',
        name: 'Stone Building',
        namePl: 'kamienna budowla',
        tier: 5,
        traits: ['masonry', 'shelter', 'lithic'],
        properties: {
          hardness: 9.0,
          sharpness: 0,
          flexibility: 0.5,
          flammability: 0,
          conductivity: 1.5,
          edibility: 0,
          weight: 10,
        },
        thermalPoint: 10,
        recipeId: 'build_stone_hall',
        components: inputs.map((item) => item.id).sort(),
        instanceId: nextId,
      });

      return succeed({
        action: 'bind',
        inputs,
        item: stoneHall,
        recipeId: 'build_stone_hall',
        requiredHeat: 0,
        consumedInputIndices: allIndices,
      });
    }

    // 0b. Wóz kołowy (Tier 5: 2x drewniane koło + metal)
    const wheelCnt = inputs.filter((i) => i.id === 'wooden_wheel').length;
    const metalCnt = inputs.filter(isStructuralMetal).length;
    if (wheelCnt === 2 && metalCnt === 1) {
      const cart = buildItem({
        id: 'wheeled_cart',
        name: 'Wheeled Cart',
        namePl: 'wóz kołowy',
        tier: 5,
        traits: ['wheeled_transport', 'ligneous', 'refined_metal'],
        properties: {
          hardness: 7.0,
          sharpness: 0,
          flexibility: 2.0,
          flammability: 3.5,
          conductivity: 3.0,
          edibility: 0,
          weight: 8.5,
        },
        thermalPoint: 6,
        recipeId: 'bind_wheel_cart',
        components: inputs.map((item) => item.id).sort(),
        instanceId: nextId,
      });

      return succeed({
        action: 'bind',
        inputs,
        item: cart,
        recipeId: 'bind_wheel_cart',
        requiredHeat: 0,
        consumedInputIndices: allIndices,
      });
    }

    // 0b2. Kamienne palenisko (Tier 1: 2x kamień + drewno)
    const stoneHearthCnt = inputs.filter(isHardStone).length;
    const heavyWoodHearth = inputs.filter(isHeavyWood).length;
    if (stoneHearthCnt === 2 && heavyWoodHearth === 1) {
      const hearth = buildItem({
        id: 'stone_hearth',
        name: 'Stone Hearth',
        namePl: 'kamienne palenisko',
        tier: 1,
        traits: ['thermal_source', 'hearth', 'lithic'],
        properties: {
          hardness: 7.5,
          sharpness: 0,
          flexibility: 0,
          flammability: 0,
          conductivity: 3.0,
          edibility: 0,
          weight: 9.0,
        },
        thermalPoint: 8,
        recipeId: 'build_hearth',
        components: inputs.map((item) => item.id).sort(),
        instanceId: nextId,
      });

      return succeed({
        action: 'bind',
        inputs,
        item: hearth,
        recipeId: 'build_hearth',
        requiredHeat: 0,
        consumedInputIndices: allIndices,
      });
    }

    // 0b3. Kamienne żarna (Tier 1: 2x kamień + patyk)
    const stickQuernCnt = inputs.filter((i) => i.id === 'stick').length;
    if (stoneHearthCnt === 2 && stickQuernCnt === 1) {
      const quern = buildItem({
        id: 'stone_quern',
        name: 'Stone Quern',
        namePl: 'kamienne żarna',
        tier: 1,
        traits: ['lithic'],
        properties: {
          hardness: 8.0,
          sharpness: 0.5,
          flexibility: 0,
          flammability: 0,
          conductivity: 1.0,
          edibility: 0,
          weight: 7.5,
        },
        thermalPoint: 10,
        recipeId: 'build_quern',
        components: inputs.map((item) => item.id).sort(),
        instanceId: nextId,
      });

      return succeed({
        action: 'bind',
        inputs,
        item: quern,
        recipeId: 'build_quern',
        requiredHeat: 0,
        consumedInputIndices: allIndices,
      });
    }

    // 0c. Łuk i strzały (Tier 1: giętki patyk + sznur + ostra głowica/krzemień/kość)
    const bowLimbIdx = inputs.findIndex(
      (item) =>
        hasTrait(item, 'shaft') &&
        item.properties.flexibility >= 3 &&
        item.properties.weight <= 3 &&
        !hasTrait(item, 'bound_haft') &&
        !hasTrait(item, 'hafted_tool'),
    );
    const bowStringIdx = inputs.findIndex(
      (item, idx) =>
        idx !== bowLimbIdx && hasTrait(item, 'fibrous') && item.properties.flexibility >= 9,
    );
    const arrowTipIdx = inputs.findIndex(
      (item, idx) =>
        idx !== bowLimbIdx &&
        idx !== bowStringIdx &&
        (hasTrait(item, 'blade_head') || hasTrait(item, 'lithic') || hasTrait(item, 'osseous')) &&
        item.properties.sharpness >= 2 &&
        !hasTrait(item, 'hafted_tool'),
    );

    if (bowLimbIdx !== -1 && bowStringIdx !== -1 && arrowTipIdx !== -1) {
      const tip = inputs[arrowTipIdx];
      const bow = buildItem({
        id: 'hunting_bow',
        name: 'Hunting Bow',
        namePl: 'łuk i strzały',
        tier: 1,
        traits: ['ranged_weapon', 'hafted_tool', 'ligneous', 'fibrous'],
        properties: {
          hardness: Math.max(4, tip.properties.hardness * 0.7),
          sharpness: Math.min(10, tip.properties.sharpness),
          flexibility: 8.0,
          flammability: 5.0,
          conductivity: 0.5,
          edibility: 0,
          weight: 2.5,
        },
        thermalPoint: 5,
        recipeId: 'bind_bow',
        components: inputs.map((item) => item.id).sort(),
        instanceId: nextId,
      });

      return succeed({
        action: 'bind',
        inputs,
        item: bow,
        recipeId: 'bind_bow',
        requiredHeat: 0,
        consumedInputIndices: allIndices,
      });
    }
  }

  // 0d. Spichlerz (Tier 2: naczynie ceramiczne + drewno [+ włókno/glina])
  const isCeramicContainer = (item: Item) =>
    hasTrait(item, 'ceramic') && hasTrait(item, 'container');
  const ceramicCnt = inputs.filter(isCeramicContainer).length;
  const granaryWoodCnt = inputs.filter(isHeavyWood).length;
  const granaryBindOrClay = inputs.filter((item) => isBinding(item) || isClay(item)).length;
  if (
    ceramicCnt === 1 &&
    granaryWoodCnt >= 1 &&
    (inputs.length === 2 || (inputs.length === 3 && granaryBindOrClay === 1))
  ) {
    const granary = buildItem({
      id: 'granary_structure',
      name: 'Granary',
      namePl: 'spichlerz',
      tier: 2,
      traits: ['granary', 'ceramic', 'ligneous'],
      properties: {
        hardness: 7.0,
        sharpness: 0,
        flexibility: 1.0,
        flammability: 2.5,
        conductivity: 1.5,
        edibility: 0,
        weight: 9.5,
      },
      thermalPoint: 7,
      recipeId: 'build_granary',
      components: inputs.map((item) => item.id).sort(),
      instanceId: nextId,
    });

    return succeed({
      action: 'bind',
      inputs,
      item: granary,
      recipeId: 'build_granary',
      requiredHeat: 0,
      consumedInputIndices: allIndices,
    });
  }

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

  // Pozostałe konstrukcje wymagają dokładnie 2 składników
  if (inputs.length === 2) {
    const [a, b] = inputs;

    // 3. Zimowe okrycie lub ciepły płaszcz futrzany (wyprawiona skóra -> Tier 2 płaszcz)
    const hideItem = isHide(a) && isBinding(b) ? a : isHide(b) && isBinding(a) ? b : undefined;
    const fiberItem = hideItem === a ? b : hideItem === b ? a : undefined;
    if (hideItem && fiberItem) {
      const isCured = hideItem.id === 'cured_hide';
      const garment = buildItem({
        id: isCured ? 'fur_cloak' : 'hide_garment',
        name: isCured ? 'Fur Cloak' : 'Hide Garment',
        namePl: isCured ? 'ciepły płaszcz futrzany' : 'skórzane okrycie',
        tier: isCured ? 2 : 1,
        traits: ['garment', 'hide'],
        properties: {
          hardness: Math.min(10, hideItem.properties.hardness + (isCured ? 1.5 : 1.0)),
          sharpness: 0,
          flexibility: hideItem.properties.flexibility,
          flammability: hideItem.properties.flammability,
          conductivity: 0.5,
          edibility: 0,
          weight: Math.min(10, hideItem.properties.weight + fiberItem.properties.weight * 0.5),
        },
        thermalPoint: hideItem.thermalPoint,
        recipeId: isCured ? 'bind_fur_cloak' : 'bind_hide_garment',
        components: [a.id, b.id].sort(),
        instanceId: nextId,
      });

      return succeed({
        action: 'bind',
        inputs,
        item: garment,
        recipeId: isCured ? 'bind_fur_cloak' : 'bind_hide_garment',
        requiredHeat: 0,
        consumedInputIndices: [0, 1],
      });
    }

    // 3b. Pochodnia (patyk + węgiel/węgiel drzewny, Tier 1)
    const isLightStick = (item: Item) =>
      hasTrait(item, 'shaft') && item.properties.weight <= 3 && !hasTrait(item, 'hafted_tool');
    const isFuel = (item: Item) => hasTrait(item, 'carbon_fuel');
    if ((isLightStick(a) && isFuel(b)) || (isLightStick(b) && isFuel(a))) {
      const torch = buildItem({
        id: 'torch',
        name: 'Torch',
        namePl: 'pochodnia',
        tier: 1,
        traits: ['lighting', 'ligneous'],
        properties: {
          hardness: 3.0,
          sharpness: 0,
          flexibility: 1.0,
          flammability: 8.5,
          conductivity: 1.0,
          edibility: 0,
          weight: 2.0,
        },
        thermalPoint: 4,
        recipeId: 'bind_torch',
        components: [a.id, b.id].sort(),
        instanceId: nextId,
      });

      return succeed({
        action: 'bind',
        inputs,
        item: torch,
        recipeId: 'bind_torch',
        requiredHeat: 0,
        consumedInputIndices: [0, 1],
      });
    }

    // 3c. Kościany amulet (kość + włókno, Tier 1)
    const isRawBone = (item: Item) => hasTrait(item, 'osseous') && !hasTrait(item, 'blade_head');
    if ((isRawBone(a) && isBinding(b)) || (isRawBone(b) && isBinding(a))) {
      const amulet = buildItem({
        id: 'bone_amulet',
        name: 'Bone Amulet',
        namePl: 'kościany amulet',
        tier: 1,
        traits: ['morale', 'osseous'],
        properties: {
          hardness: 5.0,
          sharpness: 0,
          flexibility: 2.0,
          flammability: 1.0,
          conductivity: 0.5,
          edibility: 0,
          weight: 0.5,
        },
        thermalPoint: 7,
        recipeId: 'bind_bone_amulet',
        components: [a.id, b.id].sort(),
        instanceId: nextId,
      });

      return succeed({
        action: 'bind',
        inputs,
        item: amulet,
        recipeId: 'bind_bone_amulet',
        requiredHeat: 0,
        consumedInputIndices: [0, 1],
      });
    }

    // 3d. Szklane paciorki (szkło + włókno, Tier 5)
    const isGlass = (item: Item) => hasTrait(item, 'vitreous');
    if ((isGlass(a) && isBinding(b)) || (isGlass(b) && isBinding(a))) {
      const beads = buildItem({
        id: 'glass_beads',
        name: 'Glass Beads',
        namePl: 'szklane paciorki',
        tier: 5,
        traits: ['morale', 'vitreous'],
        properties: {
          hardness: 6.0,
          sharpness: 0,
          flexibility: 3.0,
          flammability: 0,
          conductivity: 2.0,
          edibility: 0,
          weight: 0.5,
        },
        thermalPoint: 9,
        recipeId: 'bind_glass_beads',
        components: [a.id, b.id].sort(),
        instanceId: nextId,
      });

      return succeed({
        action: 'bind',
        inputs,
        item: beads,
        recipeId: 'bind_glass_beads',
        requiredHeat: 0,
        consumedInputIndices: [0, 1],
      });
    }

    // 3e. Gliniana lampka oliwna (naczynie ceramiczne + mięso/tłuszcz, Tier 2)
    const isFlesh = (item: Item) => hasTrait(item, 'organic_flesh') && item.id === 'meat';
    if ((isCeramicContainer(a) && isFlesh(b)) || (isCeramicContainer(b) && isFlesh(a))) {
      const lamp = buildItem({
        id: 'oil_lamp',
        name: 'Oil Lamp',
        namePl: 'gliniana lampka',
        tier: 2,
        traits: ['lighting', 'ceramic'],
        properties: {
          hardness: 6.0,
          sharpness: 0,
          flexibility: 0,
          flammability: 2.0,
          conductivity: 3.0,
          edibility: 0,
          weight: 2.0,
        },
        thermalPoint: 8,
        recipeId: 'bind_oil_lamp',
        components: [a.id, b.id].sort(),
        instanceId: nextId,
      });

      return succeed({
        action: 'bind',
        inputs,
        item: lamp,
        recipeId: 'bind_oil_lamp',
        requiredHeat: 0,
        consumedInputIndices: [0, 1],
      });
    }

    // 4. Półprodukt: oprawiony drzewiec (drzewiec + włókno)
    const shaftItem = isRawShaft(a) && isBinding(b) ? a : isRawShaft(b) && isBinding(a) ? b : undefined;
    const shaftBinding = shaftItem === a ? b : shaftItem === b ? a : undefined;
    if (shaftItem && shaftBinding && shaftBinding.id !== 'cordage') {
      const haft = buildItem({
        id: 'bound_haft',
        name: 'Bound Haft',
        namePl: 'oprawiony drzewiec',
        tier: 1,
        traits: ['shaft', 'bound_haft', 'fibrous'],
        properties: {
          hardness: shaftItem.properties.hardness,
          sharpness: shaftItem.properties.sharpness,
          flexibility: Math.min(
            10,
            (shaftItem.properties.flexibility + shaftBinding.properties.flexibility) / 2,
          ),
          flammability: shaftItem.properties.flammability,
          conductivity: shaftItem.properties.conductivity,
          edibility: 0,
          weight: Math.min(10, shaftItem.properties.weight + shaftBinding.properties.weight * 0.5),
        },
        thermalPoint: shaftItem.thermalPoint,
        recipeId: 'bind_bound_haft',
        components: [a.id, b.id].sort(),
        instanceId: nextId,
      });

      return succeed({
        action: 'bind',
        inputs,
        item: haft,
        recipeId: 'bind_bound_haft',
        requiredHeat: 0,
        consumedInputIndices: [0, 1],
      });
    }

    // 5. Miech skórzany (wyprawiona skóra + drewno, Tier 2)
    const isCuredHide = (item: Item) => item.id === 'cured_hide';
    if ((isCuredHide(a) && isHeavyWood(b)) || (isCuredHide(b) && isHeavyWood(a))) {
      const bellows = buildItem({
        id: 'leather_bellows',
        name: 'Leather Bellows',
        namePl: 'miech skórzany',
        tier: 2,
        traits: ['bellows', 'hide', 'ligneous'],
        properties: {
          hardness: 4.5,
          sharpness: 0,
          flexibility: 7.0,
          flammability: 2.5,
          conductivity: 1.0,
          edibility: 0,
          weight: 5.0,
        },
        thermalPoint: 5,
        recipeId: 'bind_bellows',
        components: [a.id, b.id].sort(),
        instanceId: nextId,
      });

      return succeed({
        action: 'bind',
        inputs,
        item: bellows,
        recipeId: 'bind_bellows',
        requiredHeat: 0,
        consumedInputIndices: [0, 1],
      });
    }

    // 6. Sidła łowieckie (patyk + sznur roślinny, Tier 1)
    const isCordage = (item: Item) => item.id === 'cordage';
    if ((isLightStick(a) && isCordage(b)) || (isLightStick(b) && isCordage(a))) {
      const snare = buildItem({
        id: 'snare_trap',
        name: 'Snare Trap',
        namePl: 'sidła łowieckie',
        tier: 1,
        traits: ['hafted_tool', 'fibrous'],
        properties: {
          hardness: 3.5,
          sharpness: 4.0,
          flexibility: 7.5,
          flammability: 5.0,
          conductivity: 0.5,
          edibility: 0,
          weight: 1.5,
        },
        thermalPoint: 4,
        recipeId: 'bind_snare',
        components: [a.id, b.id].sort(),
        instanceId: nextId,
      });

      return succeed({
        action: 'bind',
        inputs,
        item: snare,
        recipeId: 'bind_snare',
        requiredHeat: 0,
        consumedInputIndices: [0, 1],
      });
    }

    // 6b. Motyka kościana / kopaczka do uprawy ziemi (drewno o masie >= 4 + kość, Tier 1)
    const isHoeBone = (item: Item) =>
      hasTrait(item, 'osseous') && !hasTrait(item, 'blade_head') && item.id !== 'bone_amulet';
    if ((isHeavyWood(a) && isHoeBone(b)) || (isHeavyWood(b) && isHoeBone(a))) {
      const hoe = buildItem({
        id: 'wooden_hoe',
        name: 'Bone-Tipped Hoe',
        namePl: 'motyka kościana',
        tier: 1,
        traits: ['hafted_tool', 'ligneous', 'osseous'],
        properties: {
          hardness: 5.5,
          sharpness: 3.5,
          flexibility: 2.0,
          flammability: 3.5,
          conductivity: 1.0,
          edibility: 0,
          weight: 4.5,
        },
        thermalPoint: 5,
        recipeId: 'bind_wooden_hoe',
        components: [a.id, b.id].sort(),
        instanceId: nextId,
      });
      return succeed({
        action: 'bind',
        inputs,
        item: hoe,
        recipeId: 'bind_wooden_hoe',
        requiredHeat: 0,
        consumedInputIndices: [0, 1],
      });
    }

    // 7. Zwój skórzany (wyprawiona skóra + gliniana tabliczka, Tier 5)
    const isTablet = (item: Item) => item.id === 'clay_tablet';
    if ((isCuredHide(a) && isTablet(b)) || (isCuredHide(b) && isTablet(a))) {
      const scroll = buildItem({
        id: 'leather_scroll',
        name: 'Leather Scroll',
        namePl: 'zwój skórzany',
        tier: 5,
        traits: ['written_record', 'hide'],
        properties: {
          hardness: 4.0,
          sharpness: 0,
          flexibility: 8.5,
          flammability: 2.5,
          conductivity: 0.5,
          edibility: 0,
          weight: 1.0,
        },
        thermalPoint: 5,
        recipeId: 'bind_scroll',
        components: [a.id, b.id].sort(),
        instanceId: nextId,
      });

      return succeed({
        action: 'bind',
        inputs,
        item: scroll,
        recipeId: 'bind_scroll',
        requiredHeat: 0,
        consumedInputIndices: [0, 1],
      });
    }
  }

  return fail('Nie można fizycznie połączyć wybranych materiałów');
}

function performHeat(inputs: Item[], context?: CraftingContext): CraftingResult {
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

function performCook(inputs: Item[], context?: CraftingContext): CraftingResult {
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

function performSmelt(inputs: Item[], context?: CraftingContext): CraftingResult {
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
