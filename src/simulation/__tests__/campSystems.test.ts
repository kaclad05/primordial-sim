import { describe, expect, it } from 'vitest';
import type { Agent, WorldState } from '../../types';
import { BALANCE_CONFIG } from '../config';
import {
  cancelBlueprint,
  isBlueprintUnlocked,
  queueBlueprint,
  stepBlueprintConstruction,
} from '../blueprints';
import {
  assignHaulingTask,
  ensureStockpileZones,
  stepAgentHauling,
  toggleStockpileZone,
} from '../hauling';
import { spawnCampRaid, stepCampRaids } from '../raids';
import { SeededRNG } from '../rng';
import { computeShelterThermalReport, getAgentAmbientTemperature } from '../thermal';
import {
  applyRestComfort,
  spawnCampFireHazard,
  stepCampFires,
  stepDraftedAgents,
  stepShelterMaintenance,
} from '../hazards';

function makeAgent(overrides: Partial<Agent> = {}): Agent {
  return {
    id: 'a-1',
    name: 'Marek',
    age: 28,
    gender: 'male',
    health: 100,
    hunger: 20,
    warmth: 80,
    energy: 80,
    curiosity: 5,
    knownRecipes: [],
    relationships: {},
    traits: [],
    status: 'alive',
    inventory: [],
    campX: 50,
    campY: 48,
    ...overrides,
  };
}

function makeState(overrides: Partial<WorldState> = {}): WorldState {
  return {
    seed: 'camp-test',
    year: 1,
    season: 'winter',
    tickInSeason: 1,
    totalTicks: 10,
    weather: 'frost',
    temperature: -12,
    population: [],
    discoveries: [],
    events: [],
    highestTierReached: 1,
    biome: {
      stocks: { wood: 10, hide: 4, vine: 6, sharp_stone: 8, berries: 10, bone: 4 },
      communalStore: [],
      activeFireTicks: 0,
      campHeatLevel: 5,
      shelterCount: 0,
      hasKiln: false,
    },
    ...overrides,
    isExtinct: overrides.isExtinct ?? false,
  };
}

describe('Camp Systems (Hauling, Thermal, Blueprints, Raids)', () => {
  it('initializes and toggles stockpile zones and completes hauling trips to blueprints', () => {
    const state = makeState({
      discoveries: [
        {
          recipe: { id: 'bind_shelter', action: 'bind', inputIds: ['wood', 'hide', 'vine'], outputId: 'shelter_structure', outputNamePl: 'schronienie', outputTier: 1, requiredHeat: 0 },
          itemId: 'shelter_structure',
          itemNamePl: 'schronienie',
          tier: 1,
          firstDiscoveredYear: 1,
          firstDiscoveredSeason: 'spring',
          firstDiscovererName: 'Marek',
          isCurrentlyKnown: true,
          lostCount: 0,
          rediscoveredCount: 0,
        },
      ],
    });
    const zones = ensureStockpileZones(state);
    expect(zones.length).toBeGreaterThanOrEqual(4);
    expect(toggleStockpileZone(state, 'zone-fuel', false)).toBe(true);
    expect(state.biome.stockpileZones?.find((z) => z.id === 'zone-fuel')?.enabled).toBe(false);

    const queued = queueBlueprint(state, 'shelter_structure');
    expect(queued.ok).toBe(true);
    if (!queued.ok) return;

    const agent = makeAgent({ campX: 66, campY: 32 });
    expect(assignHaulingTask(agent, state)).toBe(true);
    expect(agent.hauling?.targetType).toBe('blueprint');

    for (let i = 0; i < 40 && agent.hauling; i++) {
      stepAgentHauling(agent, state, 10);
    }
    expect(agent.hauling).toBeNull();
    const totalDelivered = Object.values(queued.blueprint.deliveredMaterials).reduce((a, b) => a + b, 0);
    expect(totalDelivered).toBe(1);
  });

  it('computes dynamic indoor/outdoor thermal insulation scaling with shelter tier and fire', () => {
    const open = makeState({ temperature: -12, weather: 'blizzard' });
    const rOpen = computeShelterThermalReport(open);
    expect(rOpen.shelterTier).toBe('none');
    expect(rOpen.insulation).toBe(0);

    const basic = makeState({
      temperature: -12,
      weather: 'blizzard',
      biome: { ...makeState().biome, shelterCount: 2, activeFireTicks: 5, campHeatLevel: 5 },
    });
    const rBasic = computeShelterThermalReport(basic);
    expect(rBasic.shelterTier).toBe('basic');
    expect(rBasic.indoorTemp).toBeGreaterThan(rOpen.indoorTemp);

    const stone = makeState({
      temperature: -12,
      weather: 'blizzard',
      biome: { ...makeState().biome, stoneBuildingCount: 2, shelterCount: 2, activeFireTicks: 5, campHeatLevel: 5 },
    });
    const rStone = computeShelterThermalReport(stone);
    expect(rStone.shelterTier).toBe('stone');
    expect(rStone.insulation).toBeGreaterThan(rBasic.insulation);
    expect(rStone.indoorTemp).toBeGreaterThanOrEqual(rBasic.indoorTemp);

    const indoorsAgent = makeAgent({ inShelter: true });
    const outdoorsAgent = makeAgent({ inShelter: false });
    expect(getAgentAmbientTemperature(indoorsAgent, stone)).toBe(rStone.indoorTemp);
    expect(getAgentAmbientTemperature(outdoorsAgent, stone)).toBe(rStone.outdoorTemp);
  });

  it('strictly gates blueprints behind discoveries, refunds materials on cancel, and builds real structures', () => {
    const state = makeState();
    expect(isBlueprintUnlocked(state, 'shelter_structure')).toBe(false);
    const blocked = queueBlueprint(state, 'shelter_structure');
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.reason).toBe('not_discovered');

    // Now discover shelter_structure
    state.discoveries.push({
      recipe: { id: 'bind_shelter', action: 'bind', inputIds: ['wood', 'hide', 'vine'], outputId: 'shelter_structure', outputNamePl: 'schronienie', outputTier: 1, requiredHeat: 0 },
      itemId: 'shelter_structure',
      itemNamePl: 'schronienie',
      tier: 1,
      firstDiscoveredYear: 1,
      firstDiscoveredSeason: 'spring',
      firstDiscovererName: 'Marek',
      isCurrentlyKnown: true,
      lostCount: 0,
      rediscoveredCount: 0,
    });
    const queued = queueBlueprint(state, 'shelter_structure', 24, 24);
    expect(queued.ok).toBe(true);
    if (!queued.ok) return;

    // Test cancel refund
    queued.blueprint.deliveredMaterials = { wood: 2 };
    const woodBefore = state.biome.stocks.wood ?? 0;
    expect(cancelBlueprint(state, queued.blueprint.id, BALANCE_CONFIG)).toBe(true);
    expect(state.biome.stocks.wood).toBe(woodBefore + 2);

    // Queue again and complete construction
    const q2 = queueBlueprint(state, 'shelter_structure', 24, 24);
    expect(q2.ok).toBe(true);
    if (!q2.ok) return;
    q2.blueprint.status = 'building';
    const builder = makeAgent({ campX: 24, campY: 24 });
    const done = stepBlueprintConstruction(builder, state, 120);
    expect(done?.kind).toBe('shelter_structure');
    expect(state.biome.shelterCount).toBe(1);
    expect(state.biome.blueprints).toHaveLength(0);
  });

  it('spawns hostile raiders on camp edge and resolves live combat with injuries and loot', () => {
    const state = makeState({ highestTierReached: 2 });
    const rng = new SeededRNG('raid-unit-test');
    const defender = makeAgent({ campX: 50, campY: 48, health: 100 });
    state.population = [defender];

    const spawned = spawnCampRaid(state, rng);
    expect(spawned.length).toBeGreaterThanOrEqual(1);
    expect(state.biome.raiders?.length).toBe(spawned.length);

    let defeatedTotal = 0;
    let fledTotal = 0;
    for (let i = 0; i < 60 && (state.biome.raiders?.length ?? 0) > 0; i++) {
      const r = stepCampRaids(state, [defender], rng, BALANCE_CONFIG);
      defeatedTotal += r.defeated;
      fledTotal += r.fled;
    }
    expect(defeatedTotal + fledTotal).toBe(spawned.length);
  });

  it('spawns wildfires, extinguishes them via colonist firefighting, and repairs worn shelters using wood', () => {
    const state = makeState({
      weather: 'clear',
      biome: { ...makeState().biome, shelterCount: 1, shelterIntegrity: 70 },
    });
    const rng = new SeededRNG('fire-test');
    const fighter = makeAgent({ campX: 50, campY: 50, energy: 80, currentAction: 'craft_known' });
    const fire = spawnCampFireHazard(state, rng);
    expect(fire).not.toBeNull();
    let extinguished = 0;
    for (let i = 0; i < 40 && (state.biome.campFires?.length ?? 0) > 0; i++) {
      extinguished += stepCampFires(state, [fighter], rng).extinguished;
    }
    expect(extinguished).toBe(1);

    const woodBefore = state.biome.stocks.wood ?? 0;
    fighter.currentAction = 'craft_known';
    stepShelterMaintenance(state, [fighter]);
    expect(state.biome.stocks.wood).toBe(woodBefore - 1);
    expect((state.biome.shelterIntegrity ?? 0)).toBeGreaterThan(70);
  });

  it('moves drafted colonists toward active raiders to intercept them', () => {
    const state = makeState();
    const rng = new SeededRNG('draft-test');
    spawnCampRaid(state, rng);
    const raider = state.biome.raiders![0]!;
    const colonist = makeAgent({ campX: 50, campY: 50, drafted: true });
    const beforeDist = Math.hypot(raider.campX - 50, raider.campY - 50);
    stepDraftedAgents(state, [colonist]);
    const afterDist = Math.hypot(raider.campX - (colonist.campX ?? 50), raider.campY - (colonist.campY ?? 50));
    expect(afterDist).toBeLessThan(beforeDist);
    expect(colonist.currentAction).toBe('combat');
  });

  it('scales rest comfort between bare cold ground, basic shelter, and stone building', () => {
    const open = makeState({ temperature: 2 });
    const bareAgent = makeAgent();
    const openMult = applyRestComfort(bareAgent, open);
    expect(openMult).toBeLessThan(1);
    expect(bareAgent.thoughts?.some((t) => t.id === 'slept_on_ground')).toBe(true);

    const basic = makeState({ biome: { ...makeState().biome, shelterCount: 1 } });
    expect(applyRestComfort(makeAgent(), basic)).toBeGreaterThan(openMult);

    const stone = makeState({ biome: { ...makeState().biome, stoneBuildingCount: 1, shelterCount: 1 } });
    expect(applyRestComfort(makeAgent(), stone)).toBeGreaterThan(applyRestComfort(makeAgent(), basic));
  });
});
