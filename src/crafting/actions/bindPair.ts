import type { CraftingResult, Item } from '../../types';
import { buildItem, hasTrait, isCeramicContainer, isHeavyWood, succeed } from '../helpers';

export function performBindPair(
  a: Item,
  b: Item,
  inputs: Item[],
  isHide: (item: Item) => boolean,
  isBinding: (item: Item) => boolean,
  isRawShaft: (item: Item) => boolean,
  nextId?: string,
): CraftingResult | null {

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


    // 8. Kopiec grobowy / pochówek (kamień + kość -> kopiec grobowy, Tier 1)
    const isCairnStone = (item: Item) =>
      hasTrait(item, 'lithic') && !hasTrait(item, 'blade_head') && !hasTrait(item, 'hafted_tool');
    if ((isCairnStone(a) && isRawBone(b)) || (isCairnStone(b) && isRawBone(a))) {
      const mound = buildItem({
        id: 'burial_mound',
        name: 'Burial Mound',
        namePl: 'kopiec grobowy',
        tier: 1,
        traits: ['morale', 'burial'],
        properties: {
          hardness: 7.0,
          sharpness: 0,
          flexibility: 0.5,
          flammability: 0,
          conductivity: 0.5,
          edibility: 0,
          weight: 9.0,
        },
        thermalPoint: 9,
        recipeId: 'bind_burial_mound',
        components: [a.id, b.id].sort(),
        instanceId: nextId,
      });

      return succeed({
        action: 'bind',
        inputs,
        item: mound,
        recipeId: 'bind_burial_mound',
        requiredHeat: 0,
        consumedInputIndices: [0, 1],
      });
    }


  return null;
}
