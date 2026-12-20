import type { Agent, DayPhase, WorldState } from '../types';
import { type AgentAction, executeAgentDecision, planAgentDecision } from './ai';
import { hasAnyFoodAvailable } from './ai/inputs';
import { applyAgentPhysiologyAndAging } from './physiology';
import { handleSocialInteractions } from './social';
import { processHealthAndDiseases } from './society';
import type { SimulationRuntime } from './stepCore';
import { advanceWeatherAndEcosystem, refreshAliveAgentCounts, studyArchiveIfNeeded } from './world';
import { stepWorldMapAndSettlements } from './worldMap';
import { stepRealtimeCampSystems } from './campStep';
import { applyRestComfort } from './hazards';

export const MICRO_TICKS_PER_DAY = 1440; // 1 in-game minute per tick
export const REALTIME_DAYS_PER_SEASON = 5;
export const REALTIME_TICKS_PER_SEASON = MICRO_TICKS_PER_DAY * REALTIME_DAYS_PER_SEASON;
export const REALTIME_START_MINUTE = 360; // 06:00

function resolveZoneTarget(action: AgentAction, state: WorldState): { x: number; y: number } {
  const b = state.biome;
  const hasFire = b.activeFireTicks > 0;
  const hasShelter = b.shelterCount > 0;
  const hasWorkshop = b.communalStore.length > 0 || b.hasKiln;
  const hasMine =
    (b.stocks['copper_ore'] ?? 0) + (b.stocks['tin_ore'] ?? 0) + (b.stocks['iron_ore'] ?? 0) + (b.stocks['coal'] ?? 0) > 0;

  switch (action) {
    case 'rest':
      return hasShelter ? { x: 20, y: 22 } : { x: 46, y: 46 };
    case 'eat':
      return hasFire ? { x: 50, y: 48 } : { x: 66, y: 34 };
    case 'warm_up':
      return hasFire ? { x: 50, y: 48 } : hasShelter ? { x: 20, y: 22 } : { x: 48, y: 48 };
    case 'craft_known':
    case 'sharpen_tool':
      return hasWorkshop ? { x: 40, y: 68 } : { x: 48, y: 55 };
    case 'experiment':
      return hasFire ? { x: 54, y: 52 } : { x: 54, y: 58 };
    case 'forage':
      return { x: 75, y: 29 };
    case 'hunt':
      return { x: 86, y: 20 };
    case 'mine':
      return hasMine ? { x: 84, y: 76 } : { x: 70, y: 76 };
  }
}

const ACTION_DURATION_TICKS: Record<AgentAction, number> = {
  eat: 20, // 20 min
  warm_up: 40, // 40 min
  rest: 60, // 1h nap (or longer at night)
  sharpen_tool: 50, // 50 min
  forage: 90, // 1h 30m
  craft_known: 90, // 1h 30m
  mine: 120, // 2h
  experiment: 120, // 2h
  hunt: 160, // 2h 40m
};

function getActionLabels(action: AgentAction, isNightSleep: boolean, state: WorldState): { pl: string; en: string } {
  const hasFire = state.biome.activeFireTicks > 0;
  const hasShelter = state.biome.shelterCount > 0;
  const hasWorkshop = state.biome.communalStore.length > 0 || state.biome.hasKiln;
  const hasMine =
    (state.biome.stocks['copper_ore'] ?? 0) +
      (state.biome.stocks['tin_ore'] ?? 0) +
      (state.biome.stocks['iron_ore'] ?? 0) +
      (state.biome.stocks['coal'] ?? 0) >
    0;

  if (action === 'rest' && isNightSleep) {
    return hasShelter
      ? { pl: 'Śpi w schronieniu', en: 'Sleeping in shelter' }
      : { pl: 'Śpi pod gołym niebem', en: 'Sleeping outdoors' };
  }
  switch (action) {
    case 'eat':
      return hasFire
        ? { pl: 'Je posiłek przy ognisku', en: 'Eating by the hearth' }
        : { pl: 'Je zebrane zapasy', en: 'Eating raw rations' };
    case 'warm_up':
      return hasFire
        ? { pl: 'Grzeje się przy ogniu', en: 'Warming by the fire' }
        : hasShelter
          ? { pl: 'Rozgrzewa się w schronieniu', en: 'Warming in shelter' }
          : { pl: 'Kuli się z zimna (brak ognia)', en: 'Huddling from cold (no fire)' };
    case 'rest':
      return hasShelter
        ? { pl: 'Odpoczywa w schronieniu', en: 'Resting in shelter' }
        : { pl: 'Odpoczywa na polanie', en: 'Resting in clearing' };
    case 'forage':
      return { pl: 'Zbiera drewno i jagody', en: 'Foraging wood & berries' };
    case 'hunt':
      return { pl: 'Poluje w dziczy', en: 'Hunting game' };
    case 'mine':
      return hasMine
        ? { pl: 'Wydobywa kamień i rudę', en: 'Mining stone & ore' }
        : { pl: 'Zbiera krzemień, kamień i glinę', en: 'Gathering flint, stone & clay' };
    case 'craft_known':
      return hasWorkshop
        ? { pl: 'Wyrabia narzędzia w warsztacie', en: 'Crafting gear at workshop' }
        : { pl: 'Wytwarza ręcznie na polanie', en: 'Hand-crafting in clearing' };
    case 'sharpen_tool':
      return { pl: 'Ostrzy narzędzie na osełce', en: 'Sharpening a tool' };
    case 'experiment':
      return { pl: 'Eksperymentuje z materiałami', en: 'Experimenting with materials' };
  }
}

export function formatTimeOfDay(minuteOfDay: number): string {
  const m = ((minuteOfDay % 1440) + 1440) % 1440;
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function getDayPhaseFromMinute(minuteOfDay: number): DayPhase {
  const m = ((minuteOfDay % 1440) + 1440) % 1440;
  if (m >= 300 && m < 480) return 'dawn'; // 05:00 - 07:55
  if (m >= 480 && m < 1080) return 'day'; // 08:00 - 17:55
  if (m >= 1080 && m < 1260) return 'dusk'; // 18:00 - 20:55
  return 'night'; // 21:00 - 04:55
}

export function initializeRealtimeState(state: WorldState): void {
  state.minuteOfDay = REALTIME_START_MINUTE;
  state.timeString = formatTimeOfDay(REALTIME_START_MINUTE);
  state.dayInSeason = 1;
  state.dayPhase = getDayPhaseFromMinute(REALTIME_START_MINUTE);

  for (let i = 0; i < state.population.length; i++) {
    const a = state.population[i]!;
    a.campX = 28 + ((i * 11) % 36);
    a.campY = 34 + ((i * 17) % 28);
    a.campTargetX = a.campX;
    a.campTargetY = a.campY;
    a.dailyLog = [];
  }
}

function appendDailyLog(agent: Agent, state: WorldState, action: string, pl: string, en: string): void {
  if (!agent.dailyLog) agent.dailyLog = [];
  agent.dailyLog.push({
    day: state.dayInSeason ?? 1,
    timeStr: state.timeString ?? '06:00',
    action,
    labelPl: pl,
    labelEn: en,
  });
  if (agent.dailyLog.length > 30) {
    agent.dailyLog.shift();
  }
}

function stepAgentMovement(agent: Agent): void {
  if (agent.campX === undefined || agent.campY === undefined) {
    agent.campX = 48;
    agent.campY = 48;
  }
  const tx = agent.campTargetX ?? agent.campX;
  const ty = agent.campTargetY ?? agent.campY;
  const dx = tx - agent.campX;
  const dy = ty - agent.campY;
  const dist = Math.hypot(dx, dy);
  if (dist <= 1.2) {
    agent.campX = tx;
    agent.campY = ty;
  } else {
    agent.campX = Math.round((agent.campX + (dx / dist) * 1.2) * 10) / 10;
    agent.campY = Math.round((agent.campY + (dy / dist) * 1.2) * 10) / 10;
  }
}

export function runRealtimeMicroTick(
  runtime: SimulationRuntime,
  year: number,
  season: WorldState['season'],
  tickInSeason: number,
): 'ok' | 'extinct_at_start' | 'extinct_at_end' {
  const { state, balance, rng, catalog, trackers, cache, ctx, emitEvent, mode } = runtime;

  const totalDayTick = tickInSeason - 1;
  const minute = (REALTIME_START_MINUTE + tickInSeason) % 1440;
  state.year = year;
  state.season = season;
  state.tickInSeason = tickInSeason;
  state.dayInSeason = Math.floor(totalDayTick / MICRO_TICKS_PER_DAY) + 1;
  state.minuteOfDay = minute;
  state.timeString = formatTimeOfDay(minute);
  state.dayPhase = getDayPhaseFromMinute(minute);
  state.totalTicks += 1;

  if (state.researchBoostTicks && state.researchBoostTicks > 0) {
    state.researchBoostTicks -= 1;
  }

  const aliveAtStart = state.population.filter((a) => a.status === 'alive');
  if (aliveAtStart.length === 0) {
    state.isExtinct = true;
    state.extinctionYear = year;
    return 'extinct_at_start';
  }

  refreshAliveAgentCounts(state, catalog, aliveAtStart, cache);
  if (state.biome.archive && state.biome.archive.length > 0 && tickInSeason % 240 === 1) {
    studyArchiveIfNeeded(state, aliveAtStart, catalog, cache);
  }

  // Macro world/ecosystem updates run once every 360 micro-ticks (6 in-game hours) with micro-scaled config
  const microBalance = {
    ...balance,
    ticksPerSeason: REALTIME_TICKS_PER_SEASON,
    baseHungerGainPerTick: 0.048,
    activeHungerBonus: 0.02,
    restingHungerReduction: 0.028,
    coldLossMultiplier: 0.009,
    severeStarvationDamage: 0.1,
    criticalStarvationDamage: 0.3,
    hypothermiaDamage: 0.1,
    lethalHypothermiaDamage: 0.3,
    firePassiveWarmthBonus: 0.16,
    fireWarmUpRecovery: 18,
    restEnergyRecovery: 0.23,
    restHealthRecovery: 0.05,
    naturalHealthRecovery: 0.016,
    experimentBaseChance: 0.16,
    huntAccidentChance: 0.0025,
    mineAccidentChance: 0.002,
    oldAgeLowTickDeathChance: balance.oldAgeLowTickDeathChance / 480,
    oldAgeMidTickDeathChance: balance.oldAgeMidTickDeathChance / 480,
    oldAgeHighTickDeathChance: balance.oldAgeHighTickDeathChance / 480,
  };

  if (tickInSeason % 360 === 1) {
    const prevFire = state.biome.activeFireTicks;
    advanceWeatherAndEcosystem(
      state,
      catalog,
      { ...microBalance, ticksPerSeason: 3 },
      rng,
      trackers,
      emitEvent,
      aliveAtStart,
      cache,
    );
    if (prevFire > 1 && state.biome.activeFireTicks < prevFire) {
      state.biome.activeFireTicks = Math.max(1, prevFire - 1);
    }
    processHealthAndDiseases(state, aliveAtStart, rng, microBalance, cache, emitEvent, trackers);
  } else {
    // Smooth sinusoidal daily temperature curve
    const baseTemp = balance.seasonBaseTemperatures[season];
    const diurnal = -5 * Math.cos(((minute - 240) * Math.PI * 2) / 1440);
    state.temperature = Math.round(baseTemp + diurnal);
  }

  if (mode === 'world' && tickInSeason === 1) {
    stepWorldMapAndSettlements(state, rng, microBalance, emitEvent, trackers);
  }

  stepRealtimeCampSystems(state, aliveAtStart, rng, microBalance, emitEvent);

  const microCtx = { ...ctx, config: microBalance };
  const completedPlans: Array<{ agent: Agent; action: AgentAction; recipeId?: string }> = [];

  for (let i = 0; i < aliveAtStart.length; i++) {
    const agent = aliveAtStart[i]!;
    stepAgentMovement(agent);

    const canEatNow = hasAnyFoodAvailable(agent, cache);
    const emergencyEat = canEatNow && agent.hunger >= 75 && agent.currentAction !== 'eat';
    const emergencyWarm = agent.warmth <= 22 && agent.currentAction !== 'warm_up';

    const isBroken = agent.mentalBreak === 'daze' || agent.mentalBreak === 'tantrum';
    if (!agent.currentAction || (agent.actionTicksRemaining ?? 0) <= 0 || emergencyEat || emergencyWarm) {
      const plan = emergencyEat
        ? { action: 'eat' as const }
        : emergencyWarm
          ? { action: 'warm_up' as const }
          : isBroken
            ? { action: 'rest' as const }
            : planAgentDecision(agent, microCtx, aliveAtStart.length);

      const isNightSleep = plan.action === 'rest' && state.dayPhase === 'night' && !isBroken;
      const duration = isBroken ? 45 : isNightSleep ? 360 : ACTION_DURATION_TICKS[plan.action];
      const labels = isBroken
        ? agent.mentalBreak === 'tantrum'
          ? { pl: 'Załamanie: wybuch furii', en: 'Mental break: tantrum' }
          : { pl: 'Załamanie: błądzenie w otępieniu', en: 'Mental break: dazed wander' }
        : getActionLabels(plan.action, isNightSleep, state);
      const zone = isBroken
        ? { x: Math.round(rng.range(24, 72)), y: Math.round(rng.range(24, 72)) }
        : resolveZoneTarget(plan.action, state);

      agent.currentAction = plan.action;
      agent.actionLabelPl = labels.pl;
      agent.actionLabelEn = labels.en;
      agent.actionRecipeId = plan.craftRecipeId;
      agent.actionTotalTicks = duration;
      agent.actionTicksRemaining = duration;
      agent.campTargetX = zone.x + Math.round(rng.range(-5, 5));
      agent.campTargetY = zone.y + Math.round(rng.range(-5, 5));
    }

    // Gradual tick-by-tick energy/rest updates so the player sees live changes every minute
    if (agent.currentAction === 'rest') {
      const restMult = applyRestComfort(agent, state);
      agent.energy = Math.min(100, agent.energy + microBalance.restEnergyRecovery * restMult);
      if (agent.hunger < 65 && agent.warmth > 35) {
        agent.health = Math.min(100, agent.health + microBalance.restHealthRecovery);
      }
      if (agent.energy >= 98 && state.dayPhase !== 'night') {
        agent.actionTicksRemaining = 1;
      }
    } else if (agent.currentAction !== 'eat' && agent.currentAction !== 'warm_up') {
      const fatigue = agent.currentAction === 'hunt' || agent.currentAction === 'mine' ? 0.068 : 0.044;
      agent.energy = Math.max(0, agent.energy - fatigue);
    }

    agent.actionTicksRemaining = Math.max(0, (agent.actionTicksRemaining ?? 1) - 1);

    if (agent.actionTicksRemaining === 0) {
      const act = agent.currentAction as AgentAction;
      completedPlans.push({ agent, action: act, recipeId: agent.actionRecipeId });
    }
  }

  const huntingBand = completedPlans.filter((p) => p.action === 'hunt').map((p) => p.agent);
  for (const item of completedPlans) {
    if (item.agent.status !== 'alive') continue;
    if (item.action !== 'rest') {
      executeAgentDecision(
        item.agent,
        { action: item.action, craftRecipeId: item.recipeId },
        microCtx,
        aliveAtStart,
        huntingBand.length,
        huntingBand,
      );
    }
    const labels = getActionLabels(item.action, item.action === 'rest' && state.dayPhase === 'night', state);
    appendDailyLog(item.agent, state, item.action, labels.pl, labels.en);
    item.agent.currentAction = undefined;
  }

  const framePlans = aliveAtStart.map((a) => ({
    action: (a.currentAction as AgentAction) ?? 'rest',
  }));
  applyAgentPhysiologyAndAging(
    aliveAtStart,
    framePlans,
    state,
    catalog,
    microBalance,
    rng,
    trackers,
    cache,
    REALTIME_TICKS_PER_SEASON * 4,
    emitEvent,
  );

  const survivors = aliveAtStart.filter((a) => a.status === 'alive');
  if (tickInSeason % 120 === 1) {
    handleSocialInteractions(state, catalog, microBalance, rng, trackers, cache, survivors, emitEvent);
  }

  if (survivors.length > trackers.peakPopulation) {
    trackers.peakPopulation = survivors.length;
  }
  if (survivors.length === 0) {
    state.isExtinct = true;
    state.extinctionYear = year;
    emitEvent(
      'extinction',
      5,
      [],
      [],
      `Osada przestała istnieć w roku ${year} — nikt nie przetrwał próby czasu.`,
      { populationAlive: 0 },
    );
    runtime.simConfig.onSeasonEnd?.(state, runtime.seasonEvents);
    return 'extinct_at_end';
  }

  return 'ok';
}
