import type {
  Agent,
  ChronicleEventMetadata,
  ChronicleEventType,
  EventImportance,
  WorldState,
} from '../types';
import type { PlannedDecision } from './ai';
import type { BalanceConfig } from './config';
import { processAgentInjuries } from './injuries';
import { updateAgentMoodAndThoughts } from './mood';
import { getAgentAmbientTemperature } from './thermal';
import type { SeededRNG } from './rng';
import {
  type MaterialCatalog,
  type SummaryTrackers,
  type TickCache,
  getAgentBestGarmentProtection,
  killAgent,
} from './world';

type EventEmitter = (
  type: ChronicleEventType,
  importance: EventImportance,
  involvedAgents: string[],
  involvedAgentNames: string[],
  description: string,
  metadata?: ChronicleEventMetadata,
) => void;

export function applyAgentPhysiologyAndAging(
  aliveAtStart: readonly Agent[],
  plans: readonly PlannedDecision[],
  state: WorldState,
  catalog: MaterialCatalog,
  balance: BalanceConfig,
  rng: SeededRNG,
  trackers: SummaryTrackers,
  cache: TickCache,
  ticksPerYear: number,
  emitEvent: EventEmitter,
): void {
  let aliveCountAfterActions = 0;
  for (let i = 0; i < aliveAtStart.length; i++) {
    if (aliveAtStart[i]!.status === 'alive') aliveCountAfterActions += 1;
  }
  const shelterCoverage = Math.min(
    1,
    (state.biome.shelterCount * 3) / Math.max(1, aliveCountAfterActions),
  );

  for (let i = 0; i < aliveAtStart.length; i++) {
    const agent = aliveAtStart[i]!;
    if (agent.status !== 'alive') continue;
    const action = plans[i]!.action;

    const envEnergyDrain = balance.ticksPerSeason > 20 ? 0.08 : 4;
    let hungerDelta = balance.baseHungerGainPerTick;
    if (action === 'hunt' || action === 'mine') {
      hungerDelta += balance.activeHungerBonus;
    } else if (action === 'rest') {
      hungerDelta = Math.max(
        balance.baseHungerGainPerTick * 0.25,
        hungerDelta - balance.restingHungerReduction,
      );
    }
    agent.hunger = Math.min(100, Math.max(0, agent.hunger + hungerDelta));
    if (
      state.dayPhase === 'night' &&
      (action === 'hunt' || action === 'mine' || action === 'forage') &&
      !agent.inventory.some((item) => item.traits.includes('lighting'))
    ) {
      agent.energy = Math.max(0, agent.energy - envEnergyDrain);
    }

    const ambientTemp = getAgentAmbientTemperature(agent, state);
    if (ambientTemp < balance.comfortTemperature) {
      const coldGap = balance.comfortTemperature - ambientTemp;
      let warmthLoss = coldGap * balance.coldLossMultiplier;

      if (state.biome.activeFireTicks > 0) {
        warmthLoss *= 1 - balance.fireExposureMitigation;
      }
      if (shelterCoverage > 0) {
        warmthLoss *= 1 - shelterCoverage * balance.maxShelterMitigation;
      }
      if (agent.traits.includes('resilient')) {
        warmthLoss *= 0.8;
      }
      if (agent.age < 6 && state.biome.shelterCount === 0 && state.biome.activeFireTicks === 0) {
        warmthLoss *= 1.2;
      }

      const garmentProtection =
        getAgentBestGarmentProtection(agent) * balance.garmentWarmthMultiplier;
      warmthLoss = Math.max(0, warmthLoss - garmentProtection);

      const passiveFireWarmth =
        state.biome.activeFireTicks > 0 ? balance.firePassiveWarmthBonus : 0;

      agent.warmth = Math.min(100, Math.max(0, agent.warmth - warmthLoss + passiveFireWarmth));
    } else {
      agent.warmth = Math.min(100, agent.warmth + balance.warmthRecoveryWarmTemp);
      if (state.weather === 'heatwave' && state.temperature >= 32) {
        agent.energy = Math.max(0, agent.energy - envEnergyDrain);
      }
    }

    if (agent.hunger >= 100) {
      agent.health = Math.max(0, agent.health - balance.criticalStarvationDamage);
      if (agent.health <= 0) {
        killAgent(agent, 'starvation', state, catalog, trackers, balance, emitEvent, cache);
        continue;
      }
    } else if (agent.hunger >= balance.starvationThreshold) {
      const dmg =
        balance.severeStarvationDamage * (agent.traits.includes('resilient') ? 0.7 : 1);
      agent.health = Math.max(0, agent.health - dmg);
      if (agent.health <= 0) {
        killAgent(agent, 'starvation', state, catalog, trackers, balance, emitEvent, cache);
        continue;
      }
    }

    if (agent.warmth <= 0) {
      agent.health = Math.max(0, agent.health - balance.lethalHypothermiaDamage);
      if (agent.health <= 0) {
        killAgent(agent, 'hypothermia', state, catalog, trackers, balance, emitEvent, cache);
        continue;
      }
    } else if (agent.warmth <= balance.hypothermiaThreshold) {
      const dmg = balance.hypothermiaDamage * (agent.traits.includes('resilient') ? 0.7 : 1);
      agent.health = Math.max(0, agent.health - dmg);
      if (agent.health <= 0) {
        killAgent(agent, 'hypothermia', state, catalog, trackers, balance, emitEvent, cache);
        continue;
      }
    }

    if (
      agent.hunger < 45 &&
      agent.warmth > 55 &&
      agent.energy > 35 &&
      agent.health < 100
    ) {
      agent.health = Math.min(100, agent.health + balance.naturalHealthRecovery);
    }

    agent.age = Math.round((agent.age + 1 / ticksPerYear) * 10000) / 10000;
    if (agent.age >= balance.oldAgeStart) {
      let oldAgeChance = balance.oldAgeLowTickDeathChance;
      if (agent.age >= balance.oldAgeHigh) {
        oldAgeChance = balance.oldAgeHighTickDeathChance;
      } else if (agent.age >= balance.oldAgeMid) {
        oldAgeChance = balance.oldAgeMidTickDeathChance;
      }
      if (agent.traits.includes('resilient')) {
        oldAgeChance *= 0.65;
      }
      if (rng.chance(oldAgeChance)) {
        killAgent(agent, 'old_age', state, catalog, trackers, balance, emitEvent, cache);
        continue;
      }
    }

    processAgentInjuries(agent, state, balance.ticksPerSeason > 20);
    if (agent.health <= 0) {
      killAgent(agent, 'accident', state, catalog, trackers, balance, emitEvent, cache);
      continue;
    }

    updateAgentMoodAndThoughts(agent, state);
  }
}
