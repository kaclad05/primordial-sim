import type { Agent, DayPhase, WorldState } from '../types';
import { type AgentAction, executeAgentDecision, planAgentDecision } from './ai';
import { applyAgentPhysiologyAndAging } from './physiology';
import { handleSocialInteractions } from './social';
import { processHealthAndDiseases } from './society';
import type { SimulationRuntime } from './stepCore';
import { advanceWeatherAndEcosystem, refreshAliveAgentCounts, studyArchiveIfNeeded } from './world';
import { stepWorldMapAndSettlements } from './worldMap';

export const MICRO_TICKS_PER_DAY = 1440; // 1 in-game minute per tick
export const REALTIME_DAYS_PER_SEASON = 5;
export const REALTIME_TICKS_PER_SEASON = MICRO_TICKS_PER_DAY * REALTIME_DAYS_PER_SEASON;
export const REALTIME_START_MINUTE = 360; // 06:00

const CAMP_ZONES: Record<string, { x: number; y: number }> = {
  rest: { x: 22, y: 26 },
  eat: { x: 48, y: 48 },
  warm_up: { x: 52, y: 52 },
  craft_known: { x: 40, y: 66 },
  sharpen_tool: { x: 44, y: 70 },
  experiment: { x: 58, y: 64 },
  forage: { x: 82, y: 28 },
  hunt: { x: 86, y: 20 },
  mine: { x: 80, y: 78 },
};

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

function getActionLabels(action: AgentAction, isNightSleep: boolean): { pl: string; en: string } {
  if (action === 'rest' && isNightSleep) {
    return { pl: 'Śpi w schronieniu', en: 'Sleeping in shelter' };
  }
  switch (action) {
    case 'eat':
      return { pl: 'Je posiłek przy ognisku', en: 'Eating by the hearth' };
    case 'warm_up':
      return { pl: 'Grzeje się przy ogniu', en: 'Warming by the fire' };
    case 'rest':
      return { pl: 'Odpoczywa w obozie', en: 'Resting in camp' };
    case 'forage':
      return { pl: 'Zbiera drewno i jagody', en: 'Foraging wood & berries' };
    case 'hunt':
      return { pl: 'Poluje w dziczy', en: 'Hunting game' };
    case 'mine':
      return { pl: 'Wydobywa kamień i rudę', en: 'Mining stone & ore' };
    case 'craft_known':
      return { pl: 'Wyrabia narzędzia/przedmioty', en: 'Crafting gear' };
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

  const microCtx = { ...ctx, config: microBalance };
  const completedPlans: Array<{ agent: Agent; action: AgentAction; recipeId?: string }> = [];

  for (let i = 0; i < aliveAtStart.length; i++) {
    const agent = aliveAtStart[i]!;
    stepAgentMovement(agent);

    const emergencyEat = agent.hunger >= 86 && agent.currentAction !== 'eat';
    const emergencyWarm = agent.warmth <= 22 && agent.currentAction !== 'warm_up';

    if (!agent.currentAction || (agent.actionTicksRemaining ?? 0) <= 0 || emergencyEat || emergencyWarm) {
      const plan = emergencyEat
        ? { action: 'eat' as const }
        : emergencyWarm
          ? { action: 'warm_up' as const }
          : planAgentDecision(agent, microCtx, aliveAtStart.length);

      const isNightSleep = plan.action === 'rest' && state.dayPhase === 'night';
      const duration = isNightSleep ? 360 : ACTION_DURATION_TICKS[plan.action];
      const labels = getActionLabels(plan.action, isNightSleep);
      const zone = CAMP_ZONES[plan.action] ?? { x: 50, y: 50 };

      agent.currentAction = plan.action;
      agent.actionLabelPl = labels.pl;
      agent.actionLabelEn = labels.en;
      agent.actionRecipeId = plan.craftRecipeId;
      agent.actionTotalTicks = duration;
      agent.actionTicksRemaining = duration;
      agent.campTargetX = zone.x + Math.round(rng.range(-6, 6));
      agent.campTargetY = zone.y + Math.round(rng.range(-6, 6));
    }

    // Gradual tick-by-tick energy/rest updates so the player sees live changes every minute
    if (agent.currentAction === 'rest') {
      agent.energy = Math.min(100, agent.energy + microBalance.restEnergyRecovery);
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
    const labels = getActionLabels(item.action, item.action === 'rest' && state.dayPhase === 'night');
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
