import { describe, expect, it } from 'vitest';
import type {
  CraftingContext,
  CraftingResult,
  ICraftingEngine,
  Item,
  ItemEfficiency,
  Material,
  MaterialTrait,
  PhysicalAction,
  PhysicalProperties,
  Recipe,
  Season,
  TechTier,
} from '../../types';
import {
  BALANCE_CONFIG,
  NameRegistry,
  SeededRNG,
  SimulationEngine,
  runSimulation,
} from '../index';

function makeProps(partial: Partial<PhysicalProperties> = {}): PhysicalProperties {
  return {
    hardness: partial.hardness ?? 2,
    sharpness: partial.sharpness ?? 1,
    flexibility: partial.flexibility ?? 1,
    flammability: partial.flammability ?? 1,
    conductivity: partial.conductivity ?? 1,
    edibility: partial.edibility ?? 0,
    weight: partial.weight ?? 2,
  };
}

function makeEfficiency(partial: Partial<ItemEfficiency> = {}): ItemEfficiency {
  return {
    hunting: partial.hunting ?? 1,
    woodcutting: partial.woodcutting ?? 1,
    mining: partial.mining ?? 1,
    winterSurvival: partial.winterSurvival ?? 0,
    foodValue: partial.foodValue ?? 0,
    heatOutput: partial.heatOutput ?? 0,
  };
}

interface MockItemDef {
  material: Material;
  efficiency: ItemEfficiency;
  maxDurability: number;
}

/**
 * Clean deterministic mock ICraftingEngine implementing Tier 0 -> 4 physics contracts
 * so simulation tests stay 100% isolated from src/crafting/.
 */
function createMockCraftingEngine(options?: { onlyFireRecipe?: boolean }): ICraftingEngine {
  const defs = new Map<string, MockItemDef>();

  const register = (
    id: string,
    name: string,
    namePl: string,
    tier: TechTier,
    traits: MaterialTrait[],
    thermalPoint: number,
    props: Partial<PhysicalProperties>,
    eff: Partial<ItemEfficiency>,
    maxDurability = 30,
  ): void => {
    defs.set(id, {
      material: {
        id,
        name,
        namePl,
        tier,
        traits,
        thermalPoint,
        properties: makeProps(props),
      },
      efficiency: makeEfficiency(eff),
      maxDurability,
    });
  };

  // Base materials (Tier 0)
  register('berries', 'Berries', 'Jagody', 0, ['organic_plant'], 2, { edibility: 5, weight: 1 }, { foodValue: 22 }, 1);
  register('meat', 'Raw Meat', 'Surowe mięso', 0, ['organic_flesh'], 2, { edibility: 6, weight: 2 }, { foodValue: 28 }, 1);
  register('hide', 'Animal Hide', 'Skóra zwierzęca', 0, ['hide', 'fibrous'], 4, { flexibility: 6, weight: 2 }, {}, 20);
  register('stick', 'Stick', 'Patyk', 0, ['ligneous', 'shaft'], 3, { flammability: 7, flexibility: 3, weight: 2 }, {}, 10);
  register('wood', 'Wood', 'Drewno', 0, ['ligneous', 'shaft'], 4, { hardness: 4, flammability: 8, weight: 5 }, {}, 15);
  register('vine', 'Vine', 'Pnącze', 0, ['fibrous'], 3, { flexibility: 8, flammability: 5, weight: 1 }, {}, 15);
  register('sharp_stone', 'Sharp Stone', 'Ostry kamień', 0, ['lithic', 'blade_head'], 10, { hardness: 7, sharpness: 5, weight: 3 }, { hunting: 1.2, woodcutting: 1.2 }, 25);
  register('flint', 'Flint', 'Krzemień', 0, ['lithic', 'blade_head'], 10, { hardness: 8, sharpness: 6, weight: 2 }, { hunting: 1.25 }, 25);
  register('clay', 'Clay', 'Glina', 0, ['mineral_clay'], 5, { flexibility: 5, weight: 3 }, {}, 10);
  register('coal', 'Coal', 'Węgiel kamienny', 0, ['carbon_fuel'], 5, { hardness: 4, flammability: 9, weight: 3 }, { heatOutput: 4 }, 1);
  register('copper_ore', 'Copper Ore', 'Ruda miedzi', 0, ['metallic_ore', 'cupreous'], 8, { hardness: 6, conductivity: 6, weight: 6 }, {}, 20);
  register('tin_ore', 'Tin Ore', 'Ruda cyny', 0, ['metallic_ore', 'stannic'], 7, { hardness: 5, conductivity: 5, weight: 5 }, {}, 20);
  register('iron_ore', 'Iron Ore', 'Ruda żelaza', 0, ['metallic_ore', 'ferrous'], 9, { hardness: 8, conductivity: 6, weight: 7 }, {}, 20);

  // Crafted items (Tier 1..4)
  register('fire', 'Campfire', 'Ogień', 1, ['thermal_source'], 0, { flammability: 10 }, { heatOutput: 5 }, 1);
  register('rope', 'Plant Rope', 'Sznur roślinny', 1, ['bound_haft', 'fibrous'], 3, { flexibility: 9, hardness: 3 }, {}, 25);
  register('stone_spear', 'Stone Spear', 'Kamienna włócznia', 1, ['hafted_tool'], 10, { hardness: 7, sharpness: 6 }, { hunting: 1.9, woodcutting: 1.5, mining: 1.3 }, 35);
  register('hide_garment', 'Hide Garment', 'Skórzane okrycie', 1, ['garment', 'hide'], 4, { flexibility: 7 }, { winterSurvival: 28 }, 40);
  register('shelter_structure', 'Wooden Shelter', 'Szałas drewniany', 1, ['shelter'], 5, { hardness: 6 }, { winterSurvival: 20 }, 60);
  register('roasted_meat', 'Roasted Meat', 'Pieczone mięso', 1, ['organic_flesh'], 2, { edibility: 9 }, { foodValue: 52 }, 1);

  register('ceramic_vessel', 'Ceramic Vessel', 'Naczynie gliniane', 2, ['ceramic', 'container'], 10, { hardness: 7 }, {}, 40);
  register('charcoal', 'Charcoal', 'Węgiel drzewny', 2, ['carbon_fuel'], 5, { flammability: 10 }, { heatOutput: 6 }, 1);
  register('kiln_furnace', 'Kiln Furnace', 'Piec hutniczy', 2, ['thermal_source', 'ceramic'], 10, { hardness: 9 }, { heatOutput: 9 }, 80);
  register('hearty_stew', 'Hearty Stew', 'Pożywna polewka', 2, ['organic_flesh', 'organic_plant'], 2, { edibility: 10 }, { foodValue: 68 }, 1);

  register('copper_ingot', 'Copper Ingot', 'Sztabka miedzi', 3, ['refined_metal', 'cupreous'], 8, { hardness: 7, conductivity: 8 }, {}, 45);
  register('tin_ingot', 'Tin Ingot', 'Sztabka cyny', 3, ['refined_metal', 'stannic'], 7, { hardness: 5, conductivity: 7 }, {}, 45);
  register('bronze_ingot', 'Bronze Ingot', 'Sztabka brązu', 3, ['refined_metal', 'cupreous', 'stannic'], 8, { hardness: 8.5, conductivity: 8 }, {}, 55);
  register('bronze_blade', 'Bronze Blade', 'Brązowe ostrze', 3, ['blade_head', 'refined_metal', 'cupreous', 'stannic'], 8, { hardness: 8.5, sharpness: 8 }, { mining: 1.7, hunting: 1.6 }, 50);
  register('bronze_spear', 'Bronze Spear', 'Brązowa włócznia', 3, ['hafted_tool'], 9, { hardness: 8.5, sharpness: 8.5 }, { hunting: 2.6, woodcutting: 2.1, mining: 1.9 }, 55);

  register('iron_bloom', 'Iron Bloom', 'Łupka żelaza', 4, ['refined_metal', 'ferrous'], 9, { hardness: 9.2, conductivity: 7 }, {}, 60);
  register('iron_blade', 'Iron Blade', 'Żelazne ostrze', 4, ['blade_head', 'refined_metal', 'ferrous'], 9, { hardness: 9.5, sharpness: 9 }, { mining: 2.2, hunting: 2.0 }, 65);
  register('iron_spear', 'Iron Spear', 'Żelazna włócznia', 4, ['hafted_tool'], 10, { hardness: 9.5, sharpness: 9.5 }, { hunting: 3.3, woodcutting: 2.7, mining: 2.6 }, 70);

  let seq = 0;

  const toItem = (id: string, instanceId?: string, recipeId?: string, components?: string[]): Item => {
    const def = defs.get(id);
    if (!def) {
      throw new Error(`Unknown material: ${id}`);
    }
    return {
      ...def.material,
      properties: { ...def.material.properties },
      traits: [...def.material.traits],
      instanceId: instanceId ?? `mock-${++seq}`,
      durability: def.maxDurability,
      maxDurability: def.maxDurability,
      efficiency: { ...def.efficiency },
      recipeId,
      components,
    };
  };

  const makeSuccess = (
    action: PhysicalAction,
    inputs: Item[],
    outputId: string,
    consumedInputIndices: number[],
    requiredHeat: number,
    context?: CraftingContext,
  ): CraftingResult => {
    const def = defs.get(outputId)!;
    const inputIds = inputs.map((i) => i.id).sort();
    const recipe: Recipe = {
      id: `${action}:${inputIds.join('+')}=>${outputId}`,
      action,
      inputIds: inputs.map((i) => i.id),
      outputId,
      outputNamePl: def.material.namePl,
      outputTier: def.material.tier,
      requiredHeat,
    };
    const instanceId = context?.nextInstanceId?.() ?? `mock-${++seq}`;
    const item = toItem(outputId, instanceId, recipe.id, inputs.map((i) => i.id));
    return {
      success: true,
      item,
      recipe,
      consumedInputIndices,
    };
  };

  return {
    getBaseMaterials(): Material[] {
      return Array.from(defs.values())
        .filter((d) => d.material.tier === 0)
        .map((d) => d.material);
    },
    getMaterialById(id: string): Item | undefined {
      return defs.has(id) ? toItem(id) : undefined;
    },
    createBaseItem(materialId: string, instanceId?: string): Item {
      return toItem(materialId, instanceId);
    },
    calculateEfficiency(
      properties: PhysicalProperties,
      traits: MaterialTrait[],
      tier: TechTier,
    ): ItemEfficiency {
      return {
        hunting: traits.includes('hafted_tool') ? 1.5 + tier * 0.45 : 1,
        woodcutting: traits.includes('hafted_tool') ? 1.3 + tier * 0.35 : 1,
        mining: traits.includes('hafted_tool') ? 1.2 + tier * 0.35 : 1,
        winterSurvival: traits.includes('garment') ? 25 : traits.includes('shelter') ? 20 : 0,
        foodValue: Math.round(properties.edibility * 6),
        heatOutput: traits.includes('thermal_source') ? 5 + tier * 2 : 0,
      };
    },
    performAction(
      action: PhysicalAction,
      inputs: Item[],
      context?: CraftingContext,
    ): CraftingResult {
      const heat = context?.availableHeat ?? 0;
      const ids = inputs.map((i) => i.id);

      // Fire discovery via rub or strike
      if (action === 'rub' && inputs.length === 2 && inputs.every((i) => i.traits.includes('ligneous'))) {
        return makeSuccess(action, inputs, 'fire', [0, 1], 0, context);
      }
      if (action === 'strike' && inputs.length === 2 && ids.includes('flint') && inputs.every((i) => i.traits.includes('lithic'))) {
        return makeSuccess(action, inputs, 'fire', [0], 0, context);
      }

      if (options?.onlyFireRecipe) {
        return { success: false, consumedInputIndices: [], reason: 'Disabled in test' };
      }

      if (action === 'rub' && inputs.length === 2 && inputs.every((i) => i.id === 'vine')) {
        return makeSuccess(action, inputs, 'rope', [0, 1], 0, context);
      }

      if (action === 'bind') {
        const hasHide = inputs.some((i) => i.traits.includes('hide'));
        const hasFiber = inputs.some((i) => i.traits.includes('fibrous') || i.traits.includes('bound_haft'));
        if (inputs.length === 2 && hasHide && hasFiber) {
          return makeSuccess(action, inputs, 'hide_garment', [0, 1], 0, context);
        }

        const woodCount = inputs.filter((i) => i.traits.includes('ligneous')).length;
        if (inputs.length === 3 && woodCount >= 2 && hasFiber) {
          return makeSuccess(action, inputs, 'shelter_structure', [0, 1, 2], 0, context);
        }

        const blade = inputs.find((i) => i.traits.includes('blade_head'));
        const shaft = inputs.find((i) => i.traits.includes('shaft') || i.traits.includes('ligneous'));
        if (blade && shaft && hasFiber && inputs.length === 3) {
          if (blade.id === 'iron_blade') {
            return makeSuccess(action, inputs, 'iron_spear', [0, 1, 2], 0, context);
          }
          if (blade.id === 'bronze_blade') {
            return makeSuccess(action, inputs, 'bronze_spear', [0, 1, 2], 0, context);
          }
          if (blade.traits.includes('lithic')) {
            return makeSuccess(action, inputs, 'stone_spear', [0, 1, 2], 0, context);
          }
        }
      }

      if (action === 'cook' && heat >= 4) {
        const hasMeat = inputs.some((i) => i.id === 'meat');
        const hasBerries = inputs.some((i) => i.id === 'berries');
        const hasVessel = inputs.some((i) => i.id === 'ceramic_vessel');
        if (hasMeat && hasBerries && hasVessel) {
          const consumed = inputs.map((_, idx) => idx).filter((idx) => inputs[idx]!.id !== 'ceramic_vessel');
          return makeSuccess(action, inputs, 'hearty_stew', consumed, 4, context);
        }
        if (inputs.length === 1 && hasMeat) {
          return makeSuccess(action, inputs, 'roasted_meat', [0], 4, context);
        }
      }

      if (action === 'heat' && heat >= 4) {
        if (inputs.length === 1 && ids[0] === 'clay') {
          return makeSuccess(action, inputs, 'ceramic_vessel', [0], 4, context);
        }
        if (inputs.length === 1 && (ids[0] === 'wood' || ids[0] === 'stick')) {
          return makeSuccess(action, inputs, 'charcoal', [0], 4, context);
        }
        if (inputs.length === 2 && ids.includes('clay') && inputs.some((i) => i.traits.includes('lithic'))) {
          return makeSuccess(action, inputs, 'kiln_furnace', [0, 1], 4, context);
        }
      }

      if (action === 'smelt') {
        if (inputs.length === 1 && ids[0] === 'copper_ore') {
          if (heat < 8) return { success: false, consumedInputIndices: [], reason: 'Too cold' };
          return makeSuccess(action, inputs, 'copper_ingot', [0], 8, context);
        }
        if (inputs.length === 1 && ids[0] === 'tin_ore') {
          if (heat < 7) return { success: false, consumedInputIndices: [], reason: 'Too cold' };
          return makeSuccess(action, inputs, 'tin_ingot', [0], 7, context);
        }
        if (
          inputs.length === 2 &&
          ((ids.includes('copper_ore') && ids.includes('tin_ore')) ||
            (ids.includes('copper_ingot') && ids.includes('tin_ingot')))
        ) {
          if (heat < 8) return { success: false, consumedInputIndices: [], reason: 'Too cold' };
          return makeSuccess(action, inputs, 'bronze_ingot', [0, 1], 8, context);
        }
        if (inputs.length === 1 && ids[0] === 'iron_ore') {
          if (heat < 9.5) return { success: false, consumedInputIndices: [], reason: 'Requires peak kiln heat' };
          return makeSuccess(action, inputs, 'iron_bloom', [0], 9.5, context);
        }
      }

      if (action === 'strike') {
        if (ids.includes('bronze_ingot')) {
          return makeSuccess(action, inputs, 'bronze_blade', [ids.indexOf('bronze_ingot')], 0, context);
        }
        if (ids.includes('iron_bloom')) {
          return makeSuccess(action, inputs, 'iron_blade', [ids.indexOf('iron_bloom')], 0, context);
        }
      }

      return { success: false, consumedInputIndices: [], reason: 'No matching physical reaction' };
    },
  };
}

describe('SeededRNG', () => {
  it('is strictly deterministic for identical seeds and distinct across different seeds', () => {
    const a = new SeededRNG('primordial-42');
    const b = new SeededRNG('primordial-42');
    const c = new SeededRNG('primordial-43');

    const seqA = Array.from({ length: 20 }, () => a.next());
    const seqB = Array.from({ length: 20 }, () => b.next());
    const seqC = Array.from({ length: 20 }, () => c.next());

    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
    for (const val of seqA) {
      expect(val).toBeGreaterThanOrEqual(0);
      expect(val).toBeLessThan(1);
    }
  });

  it('implements int, range, chance, pick, and non-mutating shuffle', () => {
    const rng = new SeededRNG(1337);
    for (let i = 0; i < 50; i++) {
      const iv = rng.int(3, 7);
      expect(Number.isInteger(iv)).toBe(true);
      expect(iv).toBeGreaterThanOrEqual(3);
      expect(iv).toBeLessThanOrEqual(7);

      const rv = rng.range(-2.5, 4.5);
      expect(rv).toBeGreaterThanOrEqual(-2.5);
      expect(rv).toBeLessThan(4.5);
    }

    expect(rng.chance(0)).toBe(false);
    expect(rng.chance(1)).toBe(true);
    expect(() => rng.pick([])).toThrow();

    const input = [1, 2, 3, 4, 5, 6];
    const snapshot = input.slice();
    const shuffled = rng.shuffle(input);
    expect(input).toEqual(snapshot);
    expect(shuffled.slice().sort((x, y) => x - y)).toEqual(snapshot);
  });
});

describe('NameRegistry', () => {
  it('generates deterministic unique Slavic names even beyond base pool size', () => {
    const rng = new SeededRNG('names');
    const reg = new NameRegistry();
    const generated = new Set<string>();
    for (let i = 0; i < 90; i++) {
      const name = reg.generate(i % 2 === 0 ? 'female' : 'male', rng, 'Marek');
      expect(generated.has(name)).toBe(false);
      generated.add(name);
    }
    expect(generated.size).toBe(90);
  });
});

describe('SimulationEngine', () => {
  it('progresses seasons and ticks deterministically and triggers onSeasonEnd', () => {
    const engine = createMockCraftingEngine();
    const seasonsSeen: Season[] = [];

    const res1 = runSimulation(
      {
        years: 5,
        seed: 'test-seed',
        onSeasonEnd: (state) => {
          seasonsSeen.push(state.season);
        },
      },
      { craftingEngine: engine },
    );

    const res2 = runSimulation(
      { years: 5, seed: 'test-seed' },
      { craftingEngine: engine },
    );

    expect(seasonsSeen).toHaveLength(20);
    expect(seasonsSeen.slice(0, 4)).toEqual(['spring', 'summer', 'autumn', 'winter']);
    expect(res1.finalState.totalTicks).toBe(60);
    expect(res1.finalState.year).toBe(5);
    expect(res1.finalState.season).toBe('winter');
    expect(res1.finalState.tickInSeason).toBe(3);

    // Full determinism
    expect(res1.summary).toEqual(res2.summary);
    expect(res1.events).toEqual(res2.events);
    expect(res1.finalState.discoveries).toEqual(res2.finalState.discoveries);
  });

  it('aligns hunger (100=starvation death) and warmth (0=hypothermia death) and emits extinction', () => {
    const engine = createMockCraftingEngine({ onlyFireRecipe: true });

    // Extreme starvation scenario: 0 starting food, 0 hunting yield, warm climate
    const starveRes = runSimulation(
      { years: 4, seed: 'starve-test', initialPopulation: 4 },
      {
        craftingEngine: engine,
        balanceOverrides: {
          startingStocks: { stick: 0, wood: 0, berries: 0 },
          stockCaps: { berries: 0, meat: 0 },
          huntBaseSuccessChance: 0,
          forageBaseYield: 0,
          baseHungerGainPerTick: 25,
          seasonBaseTemperatures: { spring: 20, summer: 22, autumn: 20, winter: 20 },
        },
      },
    );

    expect(starveRes.summary.survived).toBe(false);
    expect(starveRes.finalState.isExtinct).toBe(true);
    expect(starveRes.summary.extinctionYear).toBeDefined();
    expect(starveRes.summary.deathsByCause.starvation).toBeGreaterThan(0);
    const extinctionEvt = starveRes.events.find((e) => e.type === 'extinction');
    expect(extinctionEvt).toBeDefined();
    expect(extinctionEvt?.importance).toBe(5);

    // Extreme hypothermia scenario: lethal -40C freezing, plenty of food, no fire allowed
    const freezeRes = runSimulation(
      { years: 4, seed: 'freeze-test', initialPopulation: 4 },
      {
        craftingEngine: createMockCraftingEngine({ onlyFireRecipe: true }),
        balanceOverrides: {
          startingStocks: { berries: 80, stick: 0, wood: 0, flint: 0, sharp_stone: 0 },
          seasonBaseTemperatures: { spring: -35, summer: -35, autumn: -35, winter: -45 },
          baseHungerGainPerTick: 2,
          winterColdDesperationBonus: 0,
          experimentBaseChance: 0,
        },
      },
    );

    expect(freezeRes.summary.survived).toBe(false);
    expect(freezeRes.finalState.isExtinct).toBe(true);
    expect(freezeRes.summary.deathsByCause.hypothermia).toBeGreaterThan(0);
  });

  it('emits knowledge_lost and updates DiscoveryRecord when the sole knower dies', () => {
    // 1 agent only, 0 transmission, discovers fire, then starves -> knowledge_lost MUST fire!
    const engine = createMockCraftingEngine({ onlyFireRecipe: true });

    const res = runSimulation(
      { years: 6, seed: 'lone-scholar', initialPopulation: 1 },
      {
        craftingEngine: engine,
        balanceOverrides: {
          startingStocks: { stick: 12, wood: 12, berries: 6 },
          stockCaps: { berries: 0, meat: 0 },
          huntBaseSuccessChance: 0,
          forageBaseYield: 0,
          baseHungerGainPerTick: 8,
          winterColdDesperationBonus: 80,
          experimentBaseChance: 0.9,
          knowledgeTransmissionBase: 0,
          seasonBaseTemperatures: { spring: 0, summer: 0, autumn: 0, winter: -5 },
        },
      },
    );

    const discoveryEvt = res.events.find((e) => e.type === 'discovery');
    expect(discoveryEvt).toBeDefined();

    const lostEvt = res.events.find((e) => e.type === 'knowledge_lost');
    expect(lostEvt).toBeDefined();
    expect(lostEvt?.metadata?.recipeId).toBe(discoveryEvt?.metadata?.recipeId);
    expect(lostEvt?.metadata?.itemId).toBe(discoveryEvt?.metadata?.itemId);
    expect(lostEvt?.metadata?.itemNamePl).toBe(discoveryEvt?.metadata?.itemNamePl);
    expect(lostEvt?.metadata?.tier).toBe(discoveryEvt?.metadata?.tier);

    const lostRecord = res.finalState.discoveries.find(
      (d) => d.recipe.id === lostEvt?.metadata?.recipeId,
    );
    expect(lostRecord).toBeDefined();
    expect(lostRecord?.isCurrentlyKnown).toBe(false);
    expect(lostRecord?.lostCount).toBeGreaterThanOrEqual(1);
    expect(res.summary.technologiesLostCount).toBeGreaterThanOrEqual(1);
  });

  it('supports knowledge_lost followed by rediscovery when elders die and survivors reinvent the craft', { timeout: 20000 }, () => {
    const engine = createMockCraftingEngine({ onlyFireRecipe: true });

    // Start with 2 agents: elder discovers fire quickly while no transmission occurs (0% transmission),
    // elder dies of old age, then survivor later experiments and rediscovers fire!
    const res = runSimulation(
      { years: 30, seed: 'rediscovery-arc', initialPopulation: 2 },
      {
        craftingEngine: engine,
        balanceOverrides: {
          ticksPerSeason: 3,
          startingAgeMin: 50,
          startingAgeMax: 55,
          oldAgeStart: 53,
          oldAgeMid: 54,
          oldAgeHigh: 55,
          oldAgeLowTickDeathChance: 0.15,
          oldAgeMidTickDeathChance: 0.25,
          oldAgeHighTickDeathChance: 0.35,
          knowledgeTransmissionBase: 0,
          mentorTransmissionBonus: 0,
          winterColdDesperationBonus: 65,
          startingStocks: { stick: 40, wood: 40, berries: 60 },
          birthBaseChancePerSeason: 0.4,
        },
      },
    );

    // Verify we can also observe knowledge_lost + rediscovery across multi-year civilization runs
    const multiRun = Array.from({ length: 48 }, (_, idx) =>
      runSimulation(
        { years: 40, seed: `loss-rediscover-${idx}`, initialPopulation: 5 },
        {
          craftingEngine: createMockCraftingEngine(),
          balanceOverrides: {
            ticksPerSeason: 3,
            baseHungerGainPerTick: 11.1,
            coldLossMultiplier: 1.04,
            knowledgeTransmissionBase: 0.05,
            knowledgeTierDecay: 3.5,
            oldAgeStart: 42,
            oldAgeMid: 48,
            oldAgeHigh: 55,
            oldAgeLowTickDeathChance: 0.03,
            oldAgeMidTickDeathChance: 0.08,
            oldAgeHighTickDeathChance: 0.18,
          },
        },
      ),
    );

    const hasLoss = multiRun.some((r) => r.summary.technologiesLostCount >= 1) || res.summary.technologiesLostCount >= 1;
    const hasRediscovery = multiRun.some((r) => r.summary.technologiesRediscoveredCount >= 1);

    expect(hasLoss).toBe(true);
    expect(hasRediscovery).toBe(true);

    const rediscoveredRun = multiRun.find((r) => r.summary.technologiesRediscoveredCount >= 1);
    if (rediscoveredRun) {
      const redEvt = rediscoveredRun.events.find((e) => e.type === 'rediscovery');
      expect(redEvt).toBeDefined();
      const rec = rediscoveredRun.finalState.discoveries.find(
        (d) => d.recipe.id === redEvt?.metadata?.recipeId,
      );
      expect(rec?.rediscoveredCount).toBeGreaterThanOrEqual(1);
    }
  });

  it('emergently discovers Tiers 1..4 including fire, ceramics, kiln, bronze, and iron', () => {
    const res = runSimulation(
      { years: 100, seed: 'civilization-rise', initialPopulation: 8 },
      {
        craftingEngine: createMockCraftingEngine(),
        balanceOverrides: {
          ticksPerSeason: 3,
          startingStocks: {
            stick: 20,
            wood: 18,
            sharp_stone: 8,
            flint: 8,
            vine: 10,
            clay: 8,
            berries: 28,
            coal: 4,
            copper_ore: 4,
            tin_ore: 4,
            iron_ore: 4,
          },
          seasonBaseTemperatures: { spring: 13, summer: 23, autumn: 9, winter: -5 },
          coldLossMultiplier: 0.85,
          baseHungerGainPerTick: 8.0,
          birthBaseChancePerSeason: 0.28,
          huntAccidentChance: 0.004,
          mineAccidentChance: 0.003,
          experimentBaseChance: 0.5,
        },
      },
    );

    expect(res.summary.survived).toBe(true);
    expect(res.summary.fireDiscoveredYear).toBeDefined();
    expect(res.summary.ceramicsDiscoveredYear).toBeDefined();
    expect(res.summary.bronzeDiscoveredYear).toBeDefined();
    expect(res.summary.ironDiscoveredYear).toBeDefined();
    expect(res.finalState.biome.hasKiln).toBe(true);
    expect(res.summary.highestTier).toBe(4);
    expect(res.finalState.discoveries.length).toBeGreaterThanOrEqual(6);

    const discoveryEvents = res.events.filter((e) => e.type === 'discovery');
    expect(discoveryEvents.length).toBeGreaterThanOrEqual(6);
    expect(res.events.some((e) => e.type === 'era_dawn')).toBe(true);
    expect(res.events.some((e) => e.type === 'birth')).toBe(true);
  });

  it('is compatible with defaultCraftingEngine and executes 100-year runs rapidly', () => {
    // Smoke test default constructor signature without options against real crafting engine
    const smoke = new SimulationEngine({ years: 20, seed: 'sim-60' }).run();
    expect(smoke.summary.seed).toBe('sim-60');
    expect(smoke.summary.yearsSimulated).toBe(20);
    expect(smoke.summary.highestTier).toBeGreaterThanOrEqual(1);

    // Performance check: 20 runs x 100 years (24,000 ticks) should finish in a few seconds
    const mockEngine = createMockCraftingEngine();
    const start = performance.now();
    for (let i = 0; i < 20; i++) {
      runSimulation(
        { years: 100, seed: `perf-${i}` },
        {
          craftingEngine: mockEngine,
          balanceOverrides: {
            ticksPerSeason: 3,
            baseHungerGainPerTick: 11.1,
            coldLossMultiplier: 1.04,
          },
        },
      );
    }
    const elapsedMs = performance.now() - start;
    expect(elapsedMs).toBeLessThan(5000);
  });

  it('keeps BALANCE_CONFIG aligned with expected baseline conventions', () => {
    expect(BALANCE_CONFIG.ticksPerSeason).toBe(3);
    expect(BALANCE_CONFIG.defaultInitialPopulation).toBe(8);
    expect(BALANCE_CONFIG.seasonBaseTemperatures.winter).toBeLessThan(0);
    expect(BALANCE_CONFIG.seasonBaseTemperatures.summer).toBeGreaterThan(20);
  });

  it('tracks tile ecology (wildlifeDensity, soilHealth) and seasonal agriculture in world mode', () => {
    const res = runSimulation({ years: 15, seed: 'sim-45', initialPopulation: 8, mode: 'world' });
    expect(res.finalState.map).toBeDefined();
    const tiles = res.finalState.map!.tiles;
    expect(tiles.length).toBe(400);
    expect(tiles.every((t) => typeof t.wildlifeDensity === 'number' && typeof t.soilHealth === 'number')).toBe(
      true,
    );
    const main = res.finalState.settlements![0]!;
    const mainTile = tiles[main.y * res.finalState.map!.width + main.x]!;
    expect(mainTile.wildlifeDensity).toBeGreaterThanOrEqual(0.1);
    expect(mainTile.soilHealth).toBeGreaterThanOrEqual(0.2);
  });

  it('protects knowledge from loss via archive when the last knower dies and lets survivors re-read it', async () => {
    const {
      buildMaterialCatalog,
      createInitialWorldState,
      createSummaryTrackers,
      inscribeKnowledgeToArchive,
      killAgent,
      registerDiscoveryAndLearn,
      studyArchiveIfNeeded,
    } = await import('../world');
    const { defaultCraftingEngine } = await import('../../crafting');

    const catalog = buildMaterialCatalog(defaultCraftingEngine);
    const rng = new SeededRNG('archive-test');
    const names = new NameRegistry();
    let seq = 0;
    const state = createInitialWorldState(
      'archive-test',
      3,
      BALANCE_CONFIG,
      catalog,
      rng,
      names,
      () => `a-${++seq}`,
    );
    const trackers = createSummaryTrackers(3);
    const emitEvent = (
      type: any,
      importance: any,
      involvedAgents: string[],
      involvedAgentNames: string[],
      description: string,
      metadata?: any,
    ) => {
      state.events.push({
        id: `e-${state.events.length + 1}`,
        timestamp: { year: state.year, season: state.season, tickInSeason: 1, totalTicks: 1 },
        type,
        importance,
        involvedAgents,
        involvedAgentNames,
        description,
        metadata,
      });
    };

    const elder = state.population[0]!;
    const survivor1 = state.population[1]!;
    const survivor2 = state.population[2]!;
    survivor1.age = 20;
    survivor2.age = 22;

    const copperRes = defaultCraftingEngine.performAction(
      'smelt',
      [defaultCraftingEngine.createBaseItem('copper_ore')],
      { availableHeat: 8 },
    );
    expect(copperRes.success).toBe(true);
    registerDiscoveryAndLearn(
      elder,
      copperRes.item!,
      copperRes.recipe!,
      [],
      state,
      catalog,
      trackers,
      emitEvent,
    );

    const whetstoneRes = defaultCraftingEngine.performAction(
      'rub',
      [defaultCraftingEngine.createBaseItem('sharp_stone'), defaultCraftingEngine.createBaseItem('quartz_sand')],
    );
    expect(whetstoneRes.success).toBe(true);
    const stylusRes = defaultCraftingEngine.performAction(
      'strike',
      [defaultCraftingEngine.createBaseItem('bone'), whetstoneRes.item!],
    );
    expect(stylusRes.success).toBe(true);
    expect(stylusRes.item?.id).toBe('stylus');
    const tabletRes = defaultCraftingEngine.performAction(
      'strike',
      [defaultCraftingEngine.createBaseItem('clay'), stylusRes.item!],
    );
    expect(tabletRes.success).toBe(true);
    expect(tabletRes.item?.id).toBe('clay_tablet');

    const entry = inscribeKnowledgeToArchive(
      elder,
      tabletRes.item!,
      state,
      catalog,
      trackers,
      emitEvent,
    );
    expect(entry).toBeDefined();
    expect(entry?.recipeId).toBe(copperRes.recipe!.id);

    // Elder is the ONLY knower of copper smelting, and dies
    killAgent(elder, 'old_age', state, catalog, trackers, BALANCE_CONFIG, emitEvent);

    expect(trackers.technologiesLostCount).toBe(0);
    expect(trackers.discoveryByRecipeId.get(copperRes.recipe!.id)?.isCurrentlyKnown).toBe(true);
    expect(state.events.some((e) => e.type === 'knowledge_preserved')).toBe(true);
    expect(state.events.some((e) => e.type === 'knowledge_lost')).toBe(false);

    // Survivor reads the clay tablet from the archive
    studyArchiveIfNeeded(state, [survivor1, survivor2], catalog);
    expect(
      survivor1.knownRecipes.includes(copperRes.recipe!.id) ||
        survivor2.knownRecipes.includes(copperRes.recipe!.id),
    ).toBe(true);
  });

  it('triggers winter_ritual at the hearth and schism under deep crisis', () => {
    const ritualRun = runSimulation(
      { years: 15, seed: 'ritual-check', initialPopulation: 8, mode: 'classic' },
      {
        balanceOverrides: {
          experimentBaseChance: 0.4,
          startingStocks: {
            stick: 25,
            wood: 30,
            flint: 8,
            berries: 50,
            meat: 20,
            clay: 10,
          },
        },
      },
    );
    expect(ritualRun.summary.winterRitualsCount ?? 0).toBeGreaterThanOrEqual(1);
    expect(ritualRun.events.some((e) => e.type === 'winter_ritual')).toBe(true);

    const schismRun = runSimulation(
      { years: 4, seed: 'schism-crisis', initialPopulation: 10, mode: 'classic' },
      {
        balanceOverrides: {
          ticksPerSeason: 3,
          startingStocks: {
            stick: 10,
            wood: 10,
            berries: 0,
          },
          huntBaseSuccessChance: 0,
          schismBaseChance: 0.95,
          schismCooldownTicks: 1,
          baseHungerGainPerTick: 24,
          weatherBySeason: {
            spring: [{ weather: 'drought', weight: 100, tempDelta: 0 }],
            summer: [{ weather: 'drought', weight: 100, tempDelta: 0 }],
            autumn: [{ weather: 'drought', weight: 100, tempDelta: 0 }],
            winter: [{ weather: 'blizzard', weight: 100, tempDelta: -10 }],
          },
        },
      },
    );
    expect(schismRun.summary.schismsCount ?? 0).toBeGreaterThanOrEqual(1);
    expect(schismRun.events.some((e) => e.type === 'schism')).toBe(true);
    expect(schismRun.finalState.population.some((a) => a.status === 'departed')).toBe(true);
  });

  it('sharpens valuable tools with whetstone and produces masterwork items with high crafting experience', async () => {
    const {
      applyCraftingQuality,
      buildMaterialCatalog,
      createInitialWorldState,
      findDamagedToolForSharpening,
      sharpenToolWithWhetstone,
    } = await import('../world');
    const { defaultCraftingEngine } = await import('../../crafting');

    const catalog = buildMaterialCatalog(defaultCraftingEngine);
    const rng = new SeededRNG('sharpen-masterwork');
    const names = new NameRegistry();
    let seq = 0;
    const state = createInitialWorldState(
      'sharpen-masterwork',
      3,
      BALANCE_CONFIG,
      catalog,
      rng,
      names,
      () => `a-${++seq}`,
    );

    const crafter = state.population[0]!;
    const whetstone = defaultCraftingEngine.performAction('rub', [
      defaultCraftingEngine.createBaseItem('sharp_stone'),
      defaultCraftingEngine.createBaseItem('quartz_sand'),
    ]).item!;
    state.biome.communalStore.push(whetstone);

    const bronzeAxe = defaultCraftingEngine.createBaseItem('sharp_stone');
    bronzeAxe.id = 'bronze_axe';
    bronzeAxe.name = 'Bronze Axe';
    bronzeAxe.namePl = 'Topór z brązu';
    bronzeAxe.tier = 3;
    bronzeAxe.traits = ['hafted_tool', 'refined_metal'];
    bronzeAxe.durability = 40;
    bronzeAxe.maxDurability = 100;
    crafter.inventory.push(bronzeAxe);

    const target = findDamagedToolForSharpening(crafter, state);
    expect(target?.id).toBe('bronze_axe');

    const sharpened = sharpenToolWithWhetstone(crafter, state);
    expect(sharpened).toBe(true);
    expect(bronzeAxe.durability).toBeGreaterThan(40);
    expect(whetstone.durability).toBeLessThan(whetstone.maxDurability);

    // Masterwork quality check with high crafting experience
    crafter.experience = { hunting: 0, farming: 0, healing: 0, crafting: 25 };
    let sawMasterwork = false;
    for (let i = 0; i < 20; i++) {
      const sample = defaultCraftingEngine.createBaseItem('sharp_stone');
      sample.tier = 2;
      sample.traits = ['hafted_tool'];
      sample.maxDurability = 50;
      sample.durability = 50;
      sample.efficiency.mining = 2;
      const baseMax = sample.maxDurability;
      const baseMining = sample.efficiency.mining;
      applyCraftingQuality(crafter, sample, rng);
      if (sample.quality === 'masterwork') {
        sawMasterwork = true;
        expect(sample.maxDurability).toBeGreaterThan(baseMax);
        expect(sample.efficiency.mining).toBeGreaterThan(baseMining);
        break;
      }
    }
    expect(sawMasterwork).toBe(true);
  });

  it('trains apprentices under masters, consumes kiln fuel, and scales caravan trade with wheeled_cart', async () => {
    const {
      buildMaterialCatalog,
      createSummaryTrackers,
      registerDiscoveryAndLearn,
    } = await import('../world');
    const { processMasterApprenticeSystem } = await import('../society');
    const { advanceWeatherAndEcosystem } = await import('../weatherAndCrops');
    const { stepWorldMapAndSettlements } = await import('../worldMap');
    const { defaultCraftingEngine } = await import('../../crafting');

    const catalog = buildMaterialCatalog(defaultCraftingEngine);
    const rng = new SeededRNG('mentor-fuel-cart');
    const state = new SimulationEngine({
      years: 1,
      seed: 'mentor-fuel-cart',
      initialPopulation: 4,
      mode: 'world',
    }).run().finalState;
    const trackers = createSummaryTrackers(4);
    const emitEvent = (
      type: any,
      importance: any,
      involvedAgents: string[],
      involvedAgentNames: string[],
      description: string,
      metadata?: any,
    ) => {
      state.events.push({
        id: `e-${state.events.length + 1}`,
        timestamp: { year: state.year, season: state.season, tickInSeason: 1, totalTicks: 1 },
        type,
        importance,
        involvedAgents,
        involvedAgentNames,
        description,
        metadata,
      });
    };

    const master = state.population[0]!;
    const apprentice = state.population[1]!;
    master.status = 'alive';
    apprentice.status = 'alive';
    master.age = 42;
    master.experience = { hunting: 0, farming: 0, healing: 0, crafting: 15 };
    apprentice.age = 16;
    apprentice.experience = { hunting: 0, farming: 0, healing: 0, crafting: 0 };

    const copperRes = defaultCraftingEngine.performAction(
      'smelt',
      [defaultCraftingEngine.createBaseItem('copper_ore')],
      { availableHeat: 8 },
    );
    registerDiscoveryAndLearn(
      master,
      copperRes.item!,
      copperRes.recipe!,
      [],
      state,
      catalog,
      trackers,
      emitEvent,
    );

    let learned = false;
    for (let i = 0; i < 15; i++) {
      processMasterApprenticeSystem(state, [master, apprentice], rng, emitEvent);
      if (apprentice.knownRecipes.includes(copperRes.recipe!.id)) {
        learned = true;
        break;
      }
    }
    expect(apprentice.mentorId).toBe(master.id);
    expect(learned).toBe(true);
    expect(apprentice.experience?.crafting ?? 0).toBeGreaterThan(0);

    // Kiln fuel logistics: active kiln consumes coal/charcoal
    state.biome.hasKiln = true;
    state.biome.shelterCount = 1;
    state.biome.activeFireTicks = 10;
    state.biome.communalStore = [];
    state.biome.stocks['coal'] = 3;
    advanceWeatherAndEcosystem(state, catalog, BALANCE_CONFIG, rng, trackers, emitEvent, state.population);
    expect(state.biome.stocks['coal']).toBe(2);
    expect(state.biome.activeFireTicks).toBe(9);

    // Fallback to wood/stick when coal is exhausted
    state.biome.stocks = { wood: 3 };
    state.biome.communalStore = [];
    advanceWeatherAndEcosystem(state, catalog, BALANCE_CONFIG, rng, trackers, emitEvent, state.population);
    expect(state.biome.activeFireTicks).toBe(8);

    // Wheeled cart caravan trade volume bonus
    state.weather = 'clear';
    state.biome.cartCount = 2;
    state.biome.stocks['wood'] = 20;
    const partner = state.settlements![1]!;
    partner.isAbandoned = false;
    partner.biome.stocks['copper_ore'] = 10;
    const oreBefore = state.biome.stocks['copper_ore'] ?? 0;
    for (let i = 0; i < 12; i++) {
      stepWorldMapAndSettlements(state, rng, BALANCE_CONFIG, emitEvent);
      if ((state.biome.stocks['copper_ore'] ?? 0) > oreBefore) {
        break;
      }
    }
    expect(state.biome.stocks['copper_ore'] ?? 0).toBeGreaterThanOrEqual(oreBefore + 4);
  });

  it('models hygiene-mitigated epidemics, gradual aging, full geopolitics, and archive-gated tech diffusion', async () => {
    const { computeSettlementHygiene, processEpidemicsAndHealth } = await import('../epidemics');
    const { getPhysicalAgeMultiplier } = await import('../society');
    const { processDiplomacyAndTrade } = await import('../diplomacy');
    const { buildMaterialCatalog, createSummaryTrackers, registerDiscoveryAndLearn } = await import('../world');
    const { defaultCraftingEngine } = await import('../../crafting');

    expect(getPhysicalAgeMultiplier(30)).toBe(1);
    expect(getPhysicalAgeMultiplier(60)).toBeLessThan(1);
    expect(getPhysicalAgeMultiplier(80)).toBe(0.55);

    const catalog = buildMaterialCatalog(defaultCraftingEngine);
    const rng = new SeededRNG('epidemic-diplomacy');
    const state = new SimulationEngine(
      {
        years: 1,
        seed: 'epidemic-diplomacy',
        initialPopulation: 16,
        mode: 'world',
      },
      { balanceOverrides: { coldLossMultiplier: 0.25 } },
    ).run().finalState;
    const trackers = createSummaryTrackers(16);
    const emitEvent = (
      type: any,
      importance: any,
      involvedAgents: string[],
      involvedAgentNames: string[],
      description: string,
      metadata?: any,
    ) => {
      state.events.push({
        id: `e-${state.events.length + 1}`,
        timestamp: { year: state.year, season: state.season, tickInSeason: 1, totalTicks: 1 },
        type,
        importance,
        involvedAgents,
        involvedAgentNames,
        description,
        metadata,
      });
    };

    // Hygiene check: stone_building + ceramic_vessel + herbal_poultice boost hygiene
    const baseHygiene = computeSettlementHygiene(state);
    state.biome.stoneBuildingCount = 2;
    const poultice = defaultCraftingEngine.createBaseItem('herbs');
    poultice.id = 'herbal_poultice';
    const ceramic = defaultCraftingEngine.createBaseItem('clay');
    ceramic.id = 'ceramic_vessel';
    state.biome.communalStore.push(poultice, ceramic);
    expect(computeSettlementHygiene(state)).toBeGreaterThan(baseHygiene);

    // Epidemic trigger via external contact risk
    state.biome.stoneBuildingCount = 0;
    state.biome.communalStore = [];
    state.tickInSeason = 1;
    const alive = state.population.filter((a) => a.status === 'alive');
    for (let i = 0; i < 30; i++) {
      state.lastExternalContactEpidemicRisk = 0.25;
      state.tickInSeason = 1;
      processEpidemicsAndHealth(state, alive, rng, emitEvent, trackers);
      if (trackers.epidemicsCount > 0) break;
    }
    expect(trackers.epidemicsCount).toBeGreaterThanOrEqual(1);
    expect(state.events.some((e) => e.type === 'epidemic')).toBe(true);

    // Diplomacy: non_aggression -> alliance -> rare tech_diffusion -> conquest
    const main = state.settlements![0]!;
    const partner = state.settlements![1]!;
    partner.isAbandoned = false;
    state.weather = 'clear';
    main.relations[partner.id] = 55;
    main.diplomacy = { [partner.id]: 'non_aggression' };
    partner.diplomacy = { [main.id]: 'non_aggression' };

    for (let i = 0; i < 15; i++) {
      processDiplomacyAndTrade(state, main, [main, partner], alive, rng, BALANCE_CONFIG, emitEvent, trackers);
      if (main.diplomacy[partner.id] === 'alliance') break;
    }
    expect(main.diplomacy[partner.id]).toBe('alliance');
    expect(trackers.treatiesCount).toBeGreaterThanOrEqual(1);

    // Archive-gated tech diffusion
    const copperRes = defaultCraftingEngine.performAction(
      'smelt',
      [defaultCraftingEngine.createBaseItem('copper_ore')],
      { availableHeat: 8 },
    );
    registerDiscoveryAndLearn(alive[0]!, copperRes.item!, copperRes.recipe!, [], state, catalog, trackers, emitEvent);
    state.biome.hasWrittenRecords = true;
    partner.biome.hasWrittenRecords = true;
    state.biome.stocks['wood'] = 40;
    partner.biome.stocks['copper_ore'] = 40;

    for (let i = 0; i < 40; i++) {
      processDiplomacyAndTrade(state, main, [main, partner], alive, rng, BALANCE_CONFIG, emitEvent, trackers);
      if (trackers.diffusedTechnologiesCount > 0) break;
    }
    expect(trackers.diffusedTechnologiesCount).toBeGreaterThanOrEqual(1);
    expect(state.events.some((e) => e.type === 'tech_diffusion')).toBe(true);

    // Conquest & vassalization under deep hostility
    state.highestTierReached = 3;
    main.diplomacy[partner.id] = 'hostile';
    partner.diplomacy[main.id] = 'hostile';
    main.relations[partner.id] = -60;
    partner.relations[main.id] = -60;
    for (let i = 0; i < 40; i++) {
      processDiplomacyAndTrade(state, main, [main, partner], alive, rng, BALANCE_CONFIG, emitEvent, trackers);
      if (partner.vassalOfId === main.id) break;
    }
    expect(partner.vassalOfId).toBe(main.id);
    expect(trackers.conquestsCount).toBeGreaterThanOrEqual(1);
    expect(state.events.some((e) => e.type === 'conquest')).toBe(true);
  });
});
