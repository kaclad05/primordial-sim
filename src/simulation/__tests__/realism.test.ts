import { describe, expect, it } from 'vitest';
import type { Agent, WorldState } from '../../types';
import { createInjury, getInjuryWorkMultiplier, processAgentInjuries } from '../injuries';
import { SimulationEngine } from '../engine';
import { defaultCraftingEngine } from '../../crafting';
import {
  addGraveForAgent,
  applySeasonalFoodSpoilage,
  buryPendingDead,
  getWorkPriorityMultiplier,
  hasBurialKnowledge,
} from '../realism';

function makeAgent(overrides: Partial<Agent> = {}): Agent {
  return {
    id: 'a-1',
    name: 'Borys',
    age: 28,
    gender: 'male',
    health: 100,
    hunger: 15,
    warmth: 85,
    energy: 85,
    curiosity: 6,
    knownRecipes: [],
    relationships: {},
    traits: [],
    status: 'alive',
    inventory: [],
    ...overrides,
  };
}

function makeState(overrides: Partial<WorldState> = {}): WorldState {
  return {
    seed: 'realism-test',
    year: 3,
    season: 'summer',
    tickInSeason: 1,
    totalTicks: 20,
    weather: 'clear',
    temperature: 22,
    biome: {
      stocks: { meat: 30, berries: 30, smoked_meat: 10 },
      communalStore: [],
      activeFireTicks: 0,
      campHeatLevel: 0,
      shelterCount: 1,
      hasKiln: false,
    },
    population: [],
    discoveries: [],
    events: [],
    highestTierReached: 0,
    isExtinct: false,
    ...overrides,
  };
}

describe('RimWorld Realism: Injuries, Graves, Spoilage, and Work Priorities', () => {
  it('inflicts body-part injuries, reduces work efficiency, tends with herbal medicine, and heals', () => {
    const agent = makeAgent();
    const state = makeState({
      biome: {
        ...makeState().biome,
        communalStore: [
          {
            id: 'herbal_poultice',
            name: 'Herbal Poultice',
            namePl: 'maść ziołowa',
            tier: 1,
            traits: ['medicinal'],
            properties: {
              hardness: 1, sharpness: 0, flexibility: 5, flammability: 2,
              conductivity: 0, edibility: 0, weight: 0.5,
            },
            thermalPoint: 3,
            efficiency: { hunting: 0, woodcutting: 0, mining: 0, winterSurvival: 0, foodValue: 0, farming: 0, heatOutput: 0 },
            durability: 1,
            maxDurability: 1,
            components: ['herbs'],
          },
        ],
      },
    });

    const inj = createInjury(agent, 'laceration', 'arm', 0.6, state);
    expect(inj.bleeding).toBeGreaterThan(0);
    expect(getInjuryWorkMultiplier(agent)).toBeLessThan(1);

    processAgentInjuries(agent, state, false);
    expect(agent.injuries?.[0]?.tended).toBe(true);
    expect(state.biome.communalStore).toHaveLength(0);

    // Advance healing to completion
    for (let i = 0; i < 6; i++) processAgentInjuries(agent, state, false);
    expect(agent.injuries).toHaveLength(0);
    expect(getInjuryWorkMultiplier(agent)).toBe(1);
  });

  it('inflicts frostbite when warmth is critically low in freezing temperature', () => {
    const agent = makeAgent({ warmth: 3 });
    const state = makeState({ season: 'winter', temperature: -12 });
    processAgentInjuries(agent, state, false);
    expect(agent.injuries?.some((i) => i.kind === 'frostbite')).toBe(true);
  });

  it('gates graves behind burial_mound discovery and caps visible memorials at 16', () => {
    const state = makeState();
    expect(hasBurialKnowledge(state)).toBe(false);
    const first = addGraveForAgent(makeAgent({ id: 'dead-first', name: 'Marek', age: 35 }), 'accident', state);
    expect(first.buried).toBe(false);

    // Discover & craft burial_mound emergently using sharp_stone + bone via bind
    const stone = defaultCraftingEngine.createBaseItem('sharp_stone');
    const bone = defaultCraftingEngine.createBaseItem('bone');
    const craftRes = defaultCraftingEngine.performAction('bind', [stone, bone]);
    expect(craftRes.success).toBe(true);
    expect(craftRes.item?.id).toBe('burial_mound');

    const buriedCount = buryPendingDead(state);
    expect(buriedCount).toBe(1);
    expect(state.biome.graves?.[0]?.buried).toBe(true);

    for (let i = 0; i < 18; i++) {
      addGraveForAgent(makeAgent({ id: `dead-${i}`, name: `Osadnik ${i}`, age: 40 }), 'old_age', state);
    }
    expect(state.biome.graves).toHaveLength(16);
    expect(state.biome.graves?.[15]?.name).toBe('Osadnik 17');
  });

  it('spoils raw food faster in summer heatwave than in winter, preserves smoked meat, and respects granaries', () => {
    const heatwave = makeState({ season: 'summer', weather: 'heatwave', temperature: 35 });
    const winter = makeState({ season: 'winter', weather: 'frost', temperature: -10 });
    const withGranary = makeState({
      season: 'summer',
      weather: 'heatwave',
      temperature: 35,
      biome: { ...makeState().biome, granaryCount: 2 },
    });

    const rHeat = applySeasonalFoodSpoilage(heatwave);
    const rWinter = applySeasonalFoodSpoilage(winter);
    const rGranary = applySeasonalFoodSpoilage(withGranary);

    expect(rHeat.spoiledTotal).toBeGreaterThan(rWinter.spoiledTotal);
    expect(rGranary.spoiledTotal).toBeLessThan(rHeat.spoiledTotal);
    expect(heatwave.biome.stocks.smoked_meat).toBe(10);
  });

  it('applies RimWorld work priority multipliers and logs deterministic set_work_priority commands', () => {
    const agent = makeAgent({ workPriorities: { hunt: 0, forage: 1, mine: 4 } });
    expect(getWorkPriorityMultiplier(agent, 'hunt')).toBe(0);
    expect(getWorkPriorityMultiplier(agent, 'forage')).toBe(1.75);
    expect(getWorkPriorityMultiplier(agent, 'mine')).toBe(0.65);
    expect(getWorkPriorityMultiplier(agent, 'craft')).toBe(1.0);

    const session = new SimulationEngine({ years: 5, seed: 'wp-test' }).createSession({
      enableDilemmas: false,
      initialSpeed: '1x',
    });
    const first = session.getState().population[0]!;
    expect(session.setWorkPriority(first.id, 'hunt', 1)).toBe(true);
    expect(session.getState().population[0]!.workPriorities?.hunt).toBe(1);
    expect(session.getCommandLog().some((c) => c.type === 'set_work_priority')).toBe(true);
  });
});
