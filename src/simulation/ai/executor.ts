import type { Agent } from '../../types';
import {
  applyCraftingQuality,
  computeCampHeat,
  consumeAnyFireFuel,
  consumeCarbonFuel,
  consumeStock,
  inscribeKnowledgeToArchive,
  propagateKnowledge,
  registerDiscoveryAndLearn,
  removeStoreAt,
  sharpenToolWithWhetstone,
  storeCraftedItem,
} from '../world';
import { addAgentThought } from '../mood';
import { ensureAgentExperience, updateAgentRole } from '../society';
import { pickExperimentCandidate } from './experiment';
import { executeGatherActions } from './gatherAndFeed';
import { assembleInputsByIds, consumeOrigins, eatBestFoodOnce, hasInputsAvailableFast } from './inputs';
import { evaluateBestKnownCraft } from './planner';
import {
  type PlannedDecision,
  type SimulationContext,
  computeAvailableHeatForCrafting,
} from './types';

export function executeAgentDecision(
  agent: Agent,
  decision: PlannedDecision,
  ctx: SimulationContext,
  aliveAgents: Agent[],
  huntingBandCount: number,
  huntingBandAgents: Agent[],
): void {
  const { state, config, rng, craftingEngine, catalog, trackers, cache, emitEvent, nextInstanceId } = ctx;
  const availableHeat = computeAvailableHeatForCrafting(state, catalog, config, cache);

  switch (decision.action) {
    case 'eat': {
      const ate = eatBestFoodOnce(agent, ctx);
      if (ate && agent.hunger > 38) {
        eatBestFoodOnce(agent, ctx);
      }
      if (ate) {
        const dur = state.dayInSeason !== undefined ? 360 : 2;
        addAgentThought(
          agent,
          {
            id: 'ate_meal',
            labelPl: state.biome.activeFireTicks > 0 ? 'Zjadł ciepły posiłek' : 'Najadł się zapasami',
            labelEn: state.biome.activeFireTicks > 0 ? 'Ate by the fire' : 'Ate raw rations',
            delta: state.biome.activeFireTicks > 0 ? +6 : +2,
          },
          state,
          dur,
        );
      }
      agent.energy = Math.min(100, agent.energy + 2);
      break;
    }

    case 'warm_up': {
      const hasGarment = agent.inventory.some(
        (i) => i.traits.includes('garment') || i.efficiency.winterSurvival > 0,
      );
      if (!hasGarment && cache.storeGarmentCount > 0) {
        const gIdx = state.biome.communalStore.findIndex(
          (i) => i.traits.includes('garment') || i.efficiency.winterSurvival > 0,
        );
        if (gIdx >= 0) {
          const garment = removeStoreAt(state, gIdx, cache);
          if (garment) {
            agent.inventory.push(garment);
            cache.aliveGarmentCount += 1;
          }
        }
      }

      if (state.biome.activeFireTicks === 0) {
        const craft = evaluateBestKnownCraft(agent, ctx, aliveAgents.length, 0);
        if (craft && catalog.getItemRoleById(craft.record.itemId) === 'campfire') {
          const origins = assembleInputsByIds(craft.record.recipe.inputIds, agent, ctx);
          if (origins) {
            const res = craftingEngine.performAction(
              craft.record.recipe.action,
              origins.map((o) => o.item),
              { availableHeat: 0, nextInstanceId },
            );
            if (res.success && res.item) {
              consumeOrigins(origins, res.consumedInputIndices, agent, ctx);
              storeCraftedItem(agent, res.item, state, catalog, config, cache);
            }
          }
        }
      } else if (state.biome.activeFireTicks <= 2) {
        if (consumeAnyFireFuel(state, catalog, cache)) {
          state.biome.activeFireTicks += config.fireDurationPerFuel;
          state.biome.campHeatLevel = computeCampHeat(state, catalog, config, cache);
        }
      }

      const warmthGain =
        state.biome.activeFireTicks > 0
          ? config.fireWarmUpRecovery
          : state.biome.shelterCount > 0
            ? state.temperature < 0
              ? 7
              : 12
            : state.temperature < 0
              ? 2
              : 6;
      agent.warmth = Math.min(100, agent.warmth + warmthGain);
      agent.energy = Math.min(100, agent.energy + 10);
      break;
    }

    case 'rest': {
      agent.energy = Math.min(100, agent.energy + config.restEnergyRecovery);
      if (agent.hunger < 65 && agent.warmth > 35) {
        agent.health = Math.min(100, agent.health + config.restHealthRecovery);
      }
      break;
    }

    case 'forage':
    case 'hunt':
    case 'mine': {
      executeGatherActions(decision.action, agent, ctx, aliveAgents, huntingBandCount, huntingBandAgents);
      break;
    }

    case 'craft_known': {
      agent.energy = Math.max(0, agent.energy - 10);

      // Naprawa zużytego narzędzia w ekwipunku lub magazynie (jeśli mamy patyk/drewno)
      const repairTarget =
        agent.inventory.find(
          (item) =>
            (item.traits.includes('hafted_tool') || item.traits.includes('ranged_weapon')) &&
            item.maxDurability > 0 &&
            item.durability <= item.maxDurability * 0.35,
        ) ??
        state.biome.communalStore.find(
          (item) =>
            (item.traits.includes('hafted_tool') || item.traits.includes('ranged_weapon')) &&
            item.maxDurability > 0 &&
            item.durability <= item.maxDurability * 0.35,
        );
      if (repairTarget && ((state.biome.stocks['stick'] ?? 0) > 0 || (state.biome.stocks['wood'] ?? 0) > 0)) {
        if ((state.biome.stocks['stick'] ?? 0) > 0) {
          consumeStock(state, 'stick', 1);
        } else {
          consumeStock(state, 'wood', 1);
        }
        repairTarget.durability = repairTarget.maxDurability;
      }

      let record = decision.craftRecipeId
        ? trackers.discoveryByRecipeId.get(decision.craftRecipeId)
        : undefined;
      if (
        !record ||
        record.recipe.requiredHeat > availableHeat ||
        !hasInputsAvailableFast(record.recipe.inputIds, agent, state, cache)
      ) {
        const fallback = evaluateBestKnownCraft(agent, ctx, aliveAgents.length, availableHeat);
        record = fallback?.record;
      }
      if (!record) break;

      const origins = assembleInputsByIds(record.recipe.inputIds, agent, ctx);
      if (!origins) break;

      const inputs = origins.map((o) => o.item);
      const result = craftingEngine.performAction(record.recipe.action, inputs, {
        availableHeat,
        nextInstanceId,
      });

      if (result.success && result.item && result.recipe) {
        consumeOrigins(origins, result.consumedInputIndices, agent, ctx);
        if (result.recipe.requiredHeat >= config.highHeatFuelThreshold) {
          consumeCarbonFuel(state, catalog, cache);
        }
        catalog.getItemRole(result.item);
        applyCraftingQuality(agent, result.item, rng);
        const craftExp = ensureAgentExperience(agent);
        craftExp.crafting += 1;
        updateAgentRole(agent);
        storeCraftedItem(agent, result.item, state, catalog, config, cache);
        registerDiscoveryAndLearn(
          agent,
          result.item,
          result.recipe,
          inputs,
          state,
          catalog,
          trackers,
          emitEvent,
          cache,
        );
        if (result.item.traits.includes('written_record')) {
          inscribeKnowledgeToArchive(agent, result.item, state, catalog, trackers, emitEvent);
        }
        propagateKnowledge(
          agent,
          result.recipe.id,
          result.recipe.outputTier,
          aliveAgents,
          config,
          rng,
        );
      }
      break;
    }

    case 'sharpen_tool': {
      agent.energy = Math.max(0, agent.energy - 6);
      sharpenToolWithWhetstone(agent, state, cache);
      break;
    }

    case 'experiment': {
      agent.energy = Math.max(0, agent.energy - 12);
      const candidate = pickExperimentCandidate(agent, ctx, availableHeat);
      if (!candidate) break;

      const inputs = candidate.origins.map((o) => o.item);
      const result = craftingEngine.performAction(candidate.action, inputs, {
        availableHeat,
        nextInstanceId,
      });

      if (result.success && result.item && result.recipe) {
        const existingRec = trackers.discoveryByRecipeId.get(result.recipe.id);
        const isNewBreakthrough = !existingRec || !existingRec.isCurrentlyKnown;
        if (isNewBreakthrough && config.experimentBaseChance < 0.25) {
          const role = catalog.getItemRole(result.item);
          let breakthroughChance = 0.60 + agent.curiosity * 0.015;
          if (role === 'campfire') {
            breakthroughChance =
              0.18 +
              agent.curiosity * 0.015 +
              (state.temperature <= config.winterColdDesperationTemp ? 0.16 : 0);
          } else if (result.recipe.outputTier === 2) {
            breakthroughChance = 0.52 + agent.curiosity * 0.015;
          } else if (result.recipe.outputTier === 3) {
            breakthroughChance = 0.45 + agent.curiosity * 0.015;
          } else if (result.recipe.outputTier === 4) {
            breakthroughChance = 0.32 + agent.curiosity * 0.015;
          } else if (result.recipe.outputTier >= 5) {
            breakthroughChance = 0.24 + agent.curiosity * 0.015;
          }
          if (!rng.chance(Math.min(0.95, breakthroughChance))) {
            break;
          }
        }

        consumeOrigins(candidate.origins, result.consumedInputIndices, agent, ctx);
        if (result.recipe.requiredHeat >= config.highHeatFuelThreshold) {
          consumeCarbonFuel(state, catalog, cache);
        }
        catalog.getItemRole(result.item);
        applyCraftingQuality(agent, result.item, rng);
        const expCraft = ensureAgentExperience(agent);
        expCraft.crafting += 1;
        updateAgentRole(agent);
        storeCraftedItem(agent, result.item, state, catalog, config, cache);
        if (isNewBreakthrough) {
          agent.lastDiscoveryTick = state.totalTicks;
          const dur = state.dayInSeason !== undefined ? 1440 : 4;
          addAgentThought(
            agent,
            {
              id: 'discovery_joy',
              labelPl: `Euforia odkrycia: ${result.item.namePl}`,
              labelEn: `Discovery joy: ${result.item.name}`,
              delta: +16,
            },
            state,
            dur,
          );
        }
        registerDiscoveryAndLearn(
          agent,
          result.item,
          result.recipe,
          inputs,
          state,
          catalog,
          trackers,
          emitEvent,
          cache,
        );
        if (result.item.traits.includes('written_record')) {
          inscribeKnowledgeToArchive(agent, result.item, state, catalog, trackers, emitEvent);
        }
        propagateKnowledge(
          agent,
          result.recipe.id,
          result.recipe.outputTier,
          aliveAgents,
          config,
          rng,
        );
      }
      break;
    }
  }
}
