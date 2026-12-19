import type { Agent, AgentThought, WorldState } from '../types';

export const BASE_MOOD = 62;

/**
 * Adds or refreshes a temporary event thought (e.g. grief, discovery joy, meal).
 * Strictly deterministic — uses state.totalTicks for expiry.
 */
export function addAgentThought(
  agent: Agent,
  thought: Omit<AgentThought, 'expiresAtTick'>,
  state: WorldState,
  durationTicks: number,
): void {
  if (!agent.thoughts) agent.thoughts = [];
  const expiresAtTick = state.totalTicks + Math.max(1, durationTicks);
  const existingIdx = agent.thoughts.findIndex((t) => t.id === thought.id);
  const entry: AgentThought = { ...thought, expiresAtTick };
  if (existingIdx >= 0) {
    agent.thoughts[existingIdx] = entry;
  } else {
    agent.thoughts.push(entry);
  }
}

/**
 * Evaluates all continuous physical/environmental thoughts and updates mood (0..100)
 * and mentalBreak state for an agent based strictly on actual world conditions.
 */
export function updateAgentMoodAndThoughts(agent: Agent, state: WorldState): void {
  if (agent.status !== 'alive') return;

  // Keep non-expired event thoughts
  const persistent: AgentThought[] = (agent.thoughts ?? []).filter(
    (t) => t.expiresAtTick !== undefined && t.expiresAtTick > state.totalTicks,
  );

  // Condition-derived thoughts (recomputed every update so there is zero drift or magic)
  const live: AgentThought[] = [];

  if (agent.hunger >= 85) {
    live.push({ id: 'starving', labelPl: 'Głoduje', labelEn: 'Starving', delta: -24 });
  } else if (agent.hunger >= 60) {
    live.push({ id: 'hungry', labelPl: 'Głodny', labelEn: 'Hungry', delta: -10 });
  } else if (agent.hunger <= 20) {
    live.push({ id: 'well_fed', labelPl: 'Syty', labelEn: 'Well fed', delta: +8 });
  }

  if (agent.warmth <= 22) {
    live.push({ id: 'freezing', labelPl: 'Przemarznięty', labelEn: 'Freezing', delta: -22 });
  } else if (agent.warmth <= 45) {
    live.push({ id: 'cold', labelPl: 'Marznie', labelEn: 'Chilly', delta: -9 });
  } else if (state.biome.activeFireTicks > 0 && agent.warmth >= 70) {
    live.push({ id: 'warm_fire', labelPl: 'Ciepło przy ognisku', labelEn: 'Warm by fire', delta: +7 });
  }

  if (agent.energy <= 18) {
    live.push({ id: 'exhausted', labelPl: 'Skrajnie zmęczony', labelEn: 'Exhausted', delta: -16 });
  } else if (agent.energy <= 35) {
    live.push({ id: 'tired', labelPl: 'Zmęczony', labelEn: 'Tired', delta: -6 });
  } else if (agent.energy >= 85) {
    live.push({ id: 'rested', labelPl: 'Wypoczęty', labelEn: 'Well rested', delta: +5 });
  }

  if (agent.isSick) {
    live.push({ id: 'sick', labelPl: 'Chory', labelEn: 'Sick', delta: -14 });
  }

  if (state.biome.shelterCount === 0) {
    live.push({
      id: 'no_shelter',
      labelPl: 'Brak schronienia (pod gołym niebem)',
      labelEn: 'No shelter (outdoors)',
      delta: -6,
    });
  } else {
    live.push({
      id: 'has_shelter',
      labelPl: 'Dach nad głową',
      labelEn: 'Sheltered',
      delta: +5,
    });
  }

  if (state.weather === 'blizzard') {
    live.push({ id: 'blizzard_dread', labelPl: 'Lęk przed zamiecią', labelEn: 'Blizzard dread', delta: -10 });
  } else if (state.weather === 'rain' && state.biome.shelterCount === 0) {
    live.push({ id: 'soaked_rain', labelPl: 'Przemoczony deszczem', labelEn: 'Soaked by rain', delta: -8 });
  } else if (state.weather === 'clear' && state.temperature >= 12 && state.temperature <= 26) {
    live.push({ id: 'nice_weather', labelPl: 'Przyjemna pogoda', labelEn: 'Pleasant weather', delta: +4 });
  }

  const hasGarment = agent.inventory.some((i) => i.traits.includes('garment'));
  if (hasGarment && state.temperature < 8) {
    live.push({ id: 'warm_clothes', labelPl: 'Ciepłe okrycie', labelEn: 'Warm clothing', delta: +5 });
  }

  if (agent.traits.includes('resilient')) {
    live.push({ id: 'resilient_mind', labelPl: 'Wytrzymały duch', labelEn: 'Resilient spirit', delta: +5 });
  }

  const all = [...persistent, ...live];
  const rawMood = BASE_MOOD + all.reduce((sum, t) => sum + t.delta, 0);
  const mood = Math.max(0, Math.min(100, Math.round(rawMood)));

  agent.thoughts = all;
  agent.mood = mood;

  if (mood < 18) {
    agent.mentalBreak = agent.traits.includes('greedy') || agent.hunger >= 85 ? 'tantrum' : 'daze';
  } else if (mood >= 28) {
    agent.mentalBreak = 'none';
  }
}

/**
 * Triggers deterministic grief thoughts on living friends/relatives when a colonist dies.
 */
export function applyGriefOnDeath(victim: Agent, aliveAgents: readonly Agent[], state: WorldState): void {
  const isRealtime = state.dayInSeason !== undefined;
  const duration = isRealtime ? 1440 : 6; // 1 full day in realtime, or 2 seasons in macro

  for (const other of aliveAgents) {
    if (other.id === victim.id || other.status !== 'alive') continue;
    const isParentOrChild =
      other.parentIds?.includes(victim.id) || victim.parentIds?.includes(other.id);
    const rel = other.relationships[victim.id] ?? 0;
    if (isParentOrChild) {
      addAgentThought(
        other,
        {
          id: `grief_${victim.id}`,
          labelPl: `Żałoba po śmierci bliskiego: ${victim.name}`,
          labelEn: `Grieving loved one: ${victim.name}`,
          delta: -18,
        },
        state,
        duration * 2,
      );
    } else if (rel >= 20) {
      addAgentThought(
        other,
        {
          id: `grief_${victim.id}`,
          labelPl: `Smutek po śmierci przyjaciela: ${victim.name}`,
          labelEn: `Mourning friend: ${victim.name}`,
          delta: -10,
        },
        state,
        duration,
      );
    }
  }
}
