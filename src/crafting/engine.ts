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

  // 1. Krzesanie iskier (twardy kamień >= 8 + materiał łatwopalny >= 6)
  const isHardLithic = (item: Item) => hasTrait(item, 'lithic') && item.properties.hardness >= 8;
  const isKindling = (item: Item) => item.properties.flammability >= 6;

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
    !hasTrait(item, 'hafted_tool') && item.properties.hardness >= 6 && item.properties.weight >= 3;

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

  // 3. Rozniecanie ognia przez tarcie
  if (a.properties.hardness + b.properties.hardness >= 6.5) {
    const aFlammable = a.properties.flammability >= 6;
    const bFlammable = b.properties.flammability >= 6;

    let consumedIdx = -1;
    if (aFlammable && bFlammable) {
      if (b.properties.weight < a.properties.weight && a.properties.weight >= 1.5) {
        consumedIdx = 1;
      } else if (b.properties.weight >= 1.5) {
        consumedIdx = 0;
      } else if (a.properties.weight >= 1.5) {
        consumedIdx = 1;
      }
    } else if (aFlammable && b.properties.weight >= 1.5) {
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
    hasTrait(item, 'shaft') &&
    !hasTrait(item, 'bound_haft') &&
    !hasTrait(item, 'hafted_tool') &&
    !hasTrait(item, 'shelter');
  const isBinding = (item: Item) =>
    hasTrait(item, 'fibrous') && item.properties.flexibility >= 6;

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
    let id = 'stone_spear';
    let name = 'Stone Spear';
    let namePl = 'kamienna włócznia';
    let tier: TechTier = 1;
    let recipeId = 'bind_stone_spear';

    if (hasTrait(headItem, 'ferrous') || (headItem.tier >= 4 && headItem.properties.hardness >= 9)) {
      id = 'iron_spear';
      name = 'Iron Spear';
      namePl = 'żelazna włócznia';
      tier = 4;
      recipeId = 'bind_iron_spear';
    } else if (
      headItem.tier === 3 &&
      headItem.properties.hardness >= 8 &&
      !hasTrait(headItem, 'cupreous') &&
      !hasTrait(headItem, 'stannic')
    ) {
      id = 'bronze_spear';
      name = 'Bronze Spear';
      namePl = 'włócznia z brązu';
      tier = 3;
      recipeId = 'bind_bronze_spear';
    } else if (hasTrait(headItem, 'cupreous')) {
      id = 'copper_spear';
      name = 'Copper Spear';
      namePl = 'miedziana włócznia';
      tier = 3;
      recipeId = 'bind_copper_spear';
    }

    const materialTraits: MaterialTrait[] = ['hafted_tool', 'shaft'];
    for (const t of ['lithic', 'refined_metal', 'cupreous', 'stannic', 'ferrous'] as MaterialTrait[]) {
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
  const isHeavyWood = (item: Item) =>
    hasTrait(item, 'ligneous') &&
    item.properties.weight >= 4 &&
    !hasTrait(item, 'bound_haft') &&
    !hasTrait(item, 'shelter') &&
    !hasTrait(item, 'hafted_tool');
  const isHide = (item: Item) => hasTrait(item, 'hide') && !hasTrait(item, 'garment');
  const isClay = (item: Item) => hasTrait(item, 'mineral_clay');

  const heavyWoodCount = inputs.filter(isHeavyWood).length;
  const hideCount = inputs.filter(isHide).length;
  const clayCount = inputs.filter(isClay).length;
  const bindingCount = inputs.filter(isBinding).length;

  const isTwoItemShelter =
    inputs.length === 2 && heavyWoodCount === 1 && (hideCount === 1 || clayCount === 1);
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

  // Pozostałe konstrukcje wymagają dokładnie 2 składników
  if (inputs.length === 2) {
    const [a, b] = inputs;

    // 3. Zimowe okrycie (skóra + włókno)
    const hideItem = isHide(a) && isBinding(b) ? a : isHide(b) && isBinding(a) ? b : undefined;
    const fiberItem = hideItem === a ? b : hideItem === b ? a : undefined;
    if (hideItem && fiberItem) {
      const garment = buildItem({
        id: 'hide_garment',
        name: 'Hide Garment',
        namePl: 'skórzane okrycie',
        tier: 1,
        traits: ['garment', 'hide'],
        properties: {
          hardness: Math.min(10, hideItem.properties.hardness + 1.0),
          sharpness: 0,
          flexibility: hideItem.properties.flexibility,
          flammability: hideItem.properties.flammability,
          conductivity: 0.5,
          edibility: 0,
          weight: Math.min(10, hideItem.properties.weight + fiberItem.properties.weight * 0.5),
        },
        thermalPoint: hideItem.thermalPoint,
        recipeId: 'bind_hide_garment',
        components: [a.id, b.id].sort(),
        instanceId: nextId,
      });

      return succeed({
        action: 'bind',
        inputs,
        item: garment,
        recipeId: 'bind_hide_garment',
        requiredHeat: 0,
        consumedInputIndices: [0, 1],
      });
    }

    // 4. Półprodukt: oprawiony drzewiec (drzewiec + włókno)
    const shaftItem = isRawShaft(a) && isBinding(b) ? a : isRawShaft(b) && isBinding(a) ? b : undefined;
    const shaftBinding = shaftItem === a ? b : shaftItem === b ? a : undefined;
    if (shaftItem && shaftBinding) {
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

  // 1. Budowa pieca hutniczego: (ceramic + clay/lithic) lub (2x clay + lithic)
  const isCeramicComponent = (item: Item) =>
    hasTrait(item, 'ceramic') && !hasTrait(item, 'thermal_source');
  const isClay = (item: Item) => hasTrait(item, 'mineral_clay');
  const isStone = (item: Item) => hasTrait(item, 'lithic') && !hasTrait(item, 'hafted_tool');

  const isCeramicKiln =
    reactants.length === 2 &&
    reactants.some(isCeramicComponent) &&
    reactants.some((item) => !isCeramicComponent(item) && (isClay(item) || isStone(item)));

  const clayCount = reactants.filter(isClay).length;
  const stoneCount = reactants.filter(isStone).length;
  const isClayStoneKiln = reactants.length === 3 && clayCount === 2 && stoneCount === 1;

  if (isCeramicKiln || isClayStoneKiln) {
    const requiredHeat = isClayStoneKiln ? 5.5 : 5.0;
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

  // 2. Witryfikacja gliny -> naczynie ceramiczne
  if (reactants.length === 1 && isClay(reactants[0])) {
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
    } else if (item.properties.edibility >= 2) {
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
    if (raw.id === 'roasted_meat' || raw.id === 'roasted_berries' || raw.id === 'hearty_stew') {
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

  // 1. Stopowanie brązu (miedź + cyna)
  if (reactants.length === 2) {
    const cupreous = reactants.find((item) => hasTrait(item, 'cupreous'));
    const stannic = reactants.find((item) => item !== cupreous && hasTrait(item, 'stannic'));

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

  // 2. Redukcja pojedynczej rudy metalu
  if (reactants.length === 1) {
    const ore = reactants[0];
    if (!hasTrait(ore, 'metallic_ore')) {
      return fail('Ten materiał nie jest rudą metalu nadającą się do wytopu');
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
