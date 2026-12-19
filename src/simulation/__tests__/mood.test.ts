import { describe, expect, it } from 'vitest';
import type { Agent, WorldState } from '../../types';
import { BASE_MOOD, addAgentThought, applyGriefOnDeath, updateAgentMoodAndThoughts } from '../mood';

function makeAgent(overrides: Partial<Agent> = {}): Agent {
  return {
    id: 'a-1',
    name: 'Marek',
    age: 25,
    gender: 'male',
    health: 100,
    hunger: 10,
    warmth: 90,
    energy: 90,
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
    seed: 'mood-test',
    year: 1,
    season: 'spring',
    tickInSeason: 1,
    totalTicks: 10,
    weather: 'clear',
    temperature: 18,
    biome: {
      stocks: {},
      communalStore: [],
      activeFireTicks: 0,
      campHeatLevel: 0,
      shelterCount: 0,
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

describe('RimWorld Mood & Thoughts system', () => {
  it('computes mood strictly from physical conditions (outdoors penalty vs shelter + warm fire)', () => {
    const agent = makeAgent();
    const wilderness = makeState();
    updateAgentMoodAndThoughts(agent, wilderness);
    expect(agent.thoughts?.some((t) => t.id === 'no_shelter')).toBe(true);
    const outdoorsMood = agent.mood!;

    const sheltered = makeState({
      biome: {
        ...wilderness.biome,
        shelterCount: 2,
        activeFireTicks: 5,
      },
    });
    updateAgentMoodAndThoughts(agent, sheltered);
    expect(agent.thoughts?.some((t) => t.id === 'has_shelter')).toBe(true);
    expect(agent.thoughts?.some((t) => t.id === 'warm_fire')).toBe(true);
    expect(agent.mood!).toBeGreaterThan(outdoorsMood);
  });

  it('triggers mentalBreak when mood drops critically low under starvation, cold, exhaustion, and sickness', () => {
    const agent = makeAgent({
      hunger: 95,
      warmth: 10,
      energy: 10,
      isSick: true,
    });
    const blizzard = makeState({ weather: 'blizzard', temperature: -18 });
    updateAgentMoodAndThoughts(agent, blizzard);

    expect(agent.mood!).toBeLessThan(18);
    expect(agent.mentalBreak).toBe('tantrum');
  });

  it('applies grief thought to friends/family and expires temporary thoughts deterministically', () => {
    const victim = makeAgent({ id: 'v-1', name: 'Kalina' });
    const friend = makeAgent({ id: 'f-1', name: 'Borys', relationships: { 'v-1': 40 } });
    const stranger = makeAgent({ id: 's-1', name: 'Tadeusz', relationships: { 'v-1': 0 } });
    const state = makeState({ totalTicks: 100 });

    applyGriefOnDeath(victim, [friend, stranger], state);
    updateAgentMoodAndThoughts(friend, state);
    updateAgentMoodAndThoughts(stranger, state);

    expect(friend.thoughts?.some((t) => t.id === 'grief_v-1')).toBe(true);
    expect(stranger.thoughts?.some((t) => t.id === 'grief_v-1')).toBe(false);

    // Add a short-lived discovery joy thought and advance past expiry
    addAgentThought(stranger, { id: 'discovery_joy', labelPl: 'Odkrycie', labelEn: 'Discovery', delta: 16 }, state, 5);
    updateAgentMoodAndThoughts(stranger, state);
    expect(stranger.mood!).toBeGreaterThan(BASE_MOOD);

    state.totalTicks = 106;
    updateAgentMoodAndThoughts(stranger, state);
    expect(stranger.thoughts?.some((t) => t.id === 'discovery_joy')).toBe(false);
  });
});
