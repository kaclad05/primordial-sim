import type { CraftingResult, Item } from '../../types';
import {
  buildItem,
  hasTrait,
  isBinding,
  isClay,
  isHardStone,
  isHeavyWood,
  isStructuralMetal,
  succeed,
} from '../helpers';

export function performBindStructures(
  inputs: Item[],
  allIndices: number[],
  nextId?: string,
): CraftingResult | null {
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


  return null;
}
