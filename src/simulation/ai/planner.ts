import type { Agent, DiscoveryRecord } from '../../types';
import {
  applyDirectivesToCraftNeedScore,
  applyDirectivesToScores,
} from '../directivesSupport';
import { getInjuryWorkMultiplier } from '../injuries';
import { getWorkPriorityMultiplier } from '../realism';
import { findDamagedToolForSharpening, hasWhetstoneAvailable } from '../world';
import { countToolsAtOrAboveTierCached, hasAnyFoodAvailable, hasInputsAvailableFast } from './inputs';
import {
  type AgentAction,
  type CraftCandidate,
  type PlannedDecision,
  type SimulationContext,
  computeAvailableHeatForCrafting,
  getBestToolCached,
} from './types';

function scoreKnownRecipeNeed(
  record: DiscoveryRecord,
  agent: Agent,
  aliveCount: number,
  totalFood: number,
  rawMeatTotal: number,
  woodTotal: number,
  garmentsCount: number,
  hasCarbon: boolean,
  shelterTarget: number,
  ctx: SimulationContext,
): number {
  const { state, catalog, cache } = ctx;
  const role = catalog.getItemRoleById(record.itemId);
  const inStoreCount = cache.storeCountsById.get(record.itemId) ?? 0;

  switch (role) {
    case 'campfire':
      return state.biome.activeFireTicks === 0 ? 90 : 0;
    case 'kiln':
      return !state.biome.hasKiln ? 78 : 0;
    case 'shelter':
      return state.biome.shelterCount < shelterTarget ? 68 : 0;
    case 'cooked_food':
      if (inStoreCount < aliveCount * 2 && (rawMeatTotal > 0 || totalFood < aliveCount * 2.5)) {
        return 58 + (agent.hunger > 45 ? 16 : 0);
      }
      return 0;
    case 'garment':
      if (garmentsCount < aliveCount) {
        return 52 + (state.season === 'winter' || state.season === 'autumn' ? 24 : 0);
      }
      return 0;
    case 'hafted_tool': {
      const toolsAtOrAboveTier = countToolsAtOrAboveTierCached(cache, record.tier);
      return toolsAtOrAboveTier < Math.ceil(aliveCount * 0.7) ? 54 + record.tier * 6 : 0;
    }
    case 'blade_head':
      return inStoreCount < 2 ? 48 + record.tier * 4 : 0;
    case 'refined_metal':
      return inStoreCount < 3 ? 54 + record.tier * 5 : 0;
    case 'carbon_fuel':
      return !hasCarbon || (inStoreCount < 4 && woodTotal > 10) ? 51 : 0;
    case 'container':
      return inStoreCount < 2 ? 49 : 0;
    case 'bound_haft':
      return inStoreCount < 3 ? 44 : 0;
    case 'written_record': {
      const archive = state.biome.archive ?? [];
      const archivedIds = new Set(
        archive.filter((e) => e.durability > 0).map((e) => e.recipeId),
      );
      let unarchivedCount = 0;
      for (let i = 0; i < state.discoveries.length; i++) {
        const d = state.discoveries[i]!;
        if (d.isCurrentlyKnown && !archivedIds.has(d.recipe.id)) {
          unarchivedCount += 1;
        }
      }
      if (unarchivedCount > 0) {
        return 56 + Math.min(14, unarchivedCount * 3);
      }
      return 0;
    }
    default:
      if (record.itemId === 'tinder' && state.biome.activeFireTicks === 0 && inStoreCount < 2) {
        return 85;
      }
      if (
        (record.itemId === 'shaped_clay' || record.itemId === 'leather_bellows') &&
        !state.biome.hasKiln &&
        inStoreCount < 1
      ) {
        return 62;
      }
      return inStoreCount < 2 ? 36 + record.tier * 4 : 0;
  }
}

export function evaluateBestKnownCraft(
  agent: Agent,
  ctx: SimulationContext,
  aliveCount: number,
  availableHeat: number,
): CraftCandidate | null {
  if (agent.knownRecipes.length === 0) return null;

  const { state, trackers, cache } = ctx;
  const totalFood = cache.stockFood + cache.storeFoodCount;
  const rawMeatTotal = cache.stockRawMeat;
  const woodTotal = cache.stockWood;
  const garmentsCount = cache.aliveGarmentCount + cache.storeGarmentCount;
  const hasCarbon = cache.stockCoal > 0 || cache.storeCarbonFuelCount > 0;
  const shelterTarget = Math.ceil(aliveCount / 3);

  let best: CraftCandidate | null = null;

  for (let i = 0; i < agent.knownRecipes.length; i++) {
    const recipeId = agent.knownRecipes[i]!;
    const record = trackers.discoveryByRecipeId.get(recipeId);
    if (!record) continue;
    const { recipe } = record;
    if (recipe.requiredHeat > availableHeat) continue;

    const rawNeedScore = scoreKnownRecipeNeed(
      record,
      agent,
      aliveCount,
      totalFood,
      rawMeatTotal,
      woodTotal,
      garmentsCount,
      hasCarbon,
      shelterTarget,
      ctx,
    );
    const role = ctx.catalog.getItemRoleById(record.itemId);
    const needScore = applyDirectivesToCraftNeedScore(rawNeedScore, role, state, agent);
    if (needScore <= 0 || (best && needScore <= best.needScore)) continue;
    if (!hasInputsAvailableFast(recipe.inputIds, agent, state, cache)) continue;

    best = {
      record,
      needScore,
      requiredHeat: recipe.requiredHeat,
    };
  }

  return best;
}


export function planAgentDecision(
  agent: Agent,
  ctx: SimulationContext,
  aliveCount: number,
): PlannedDecision {
  const { state, config, rng, catalog, trackers, cache } = ctx;

  const availableHeat = computeAvailableHeatForCrafting(state, catalog, config, cache);
  const totalFood = cache.stockFood + cache.storeFoodCount;
  const totalFuel = cache.stockWood + cache.stockCoal + cache.storeCarbonFuelCount;
  const isChild = agent.age < 10;

  let eatScore = 0;
  let warmUpScore = 0;
  let restScore = 0;
  let forageScore = 0;
  let huntScore = 0;
  let mineScore = 0;
  let craftScore = 0;
  let experimentScore = 0;

  // 1. EAT (0 = full, 100 = starvation death)
  if (hasAnyFoodAvailable(agent, cache)) {
    if (agent.hunger >= 75) {
      eatScore = 102 + (agent.hunger - 75);
    } else if (agent.hunger >= 50) {
      eatScore = 55 + (agent.hunger - 50) * 1.6;
    } else if (agent.hunger >= 30) {
      eatScore = 22 + (agent.hunger - 30) * 1.2;
    } else {
      eatScore = 4;
    }
  }

  // 2. WARM UP (100 = warm, 0 = hypothermia death)
  let knowsFire = false;
  for (let i = 0; i < agent.knownRecipes.length; i++) {
    const rec = trackers.discoveryByRecipeId.get(agent.knownRecipes[i]!);
    if (rec && catalog.getItemRoleById(rec.itemId) === 'campfire') {
      knowsFire = true;
      break;
    }
  }
  const canRelight = state.biome.activeFireTicks === 0 && knowsFire && totalFuel > 0;
  const fireNeedsTending =
    state.biome.activeFireTicks === 1 && state.temperature < 14 && totalFuel > 0;

  if (agent.warmth < 25) {
    warmUpScore = 96 + (25 - agent.warmth) * 1.5;
  } else if (agent.warmth < 55) {
    warmUpScore = 44 + (55 - agent.warmth) * 1.3;
  } else if (state.temperature < 6 && canRelight) {
    warmUpScore = 72;
  } else if (fireNeedsTending) {
    warmUpScore = 46;
  } else if (agent.warmth < 72 && state.temperature < 0 && state.biome.activeFireTicks > 0) {
    warmUpScore = 32;
  }

  // 3. REST (100 = rested, 0 = exhausted)
  if (agent.energy < 20) {
    restScore = 86 + (20 - agent.energy);
  } else if (agent.energy < 40) {
    restScore = 38 + (40 - agent.energy) * 1.7;
  } else if (agent.health < 45 && agent.hunger < 55 && agent.warmth > 45) {
    restScore = 48;
  } else {
    restScore = 6;
  }

  // 4. FORAGE
  {
    let fs = 24;
    if (totalFood < aliveCount * 2.2) fs += 36;
    if (totalFuel < aliveCount * 2) fs += 24;
    if (cache.stockVine < 4 || cache.stockStone < 4) fs += 14;
    if (state.season === 'spring' || state.season === 'summer') fs += 12;
    if (state.season === 'winter') fs -= 10;
    if (agent.traits.includes('gatherer')) fs += 22;
    if (agent.traits.includes('resilient')) fs += 5;
    const woodTool = getBestToolCached(agent, state, cache, 'woodcutting');
    if (woodTool) fs += (woodTool.score - 1) * 7;
    if (agent.energy < 25) fs -= 24;
    forageScore = Math.max(0, fs);
  }

  // 5. HUNT
  if (!isChild) {
    let hs = 26;
    if (totalFood < aliveCount * 2.4) hs += state.season === 'winter' ? 44 : 32;
    if ((state.season === 'autumn' || state.season === 'winter') && cache.stockHide < 4) {
      hs += 14;
    }
    if (agent.traits.includes('hunter')) hs += 26;
    if (agent.traits.includes('cooperative')) hs += 7;
    const huntTool = getBestToolCached(agent, state, cache, 'hunting');
    if (huntTool) hs += (huntTool.score - 1) * 14;
    if (state.season === 'winter') hs -= 6;
    if (agent.energy < 30 || agent.health < 35) hs -= 28;
    huntScore = Math.max(0, hs);
  }

  // 6. MINE
  if (!isChild) {
    let ms = 14;
    if (totalFood >= aliveCount * 1.2 || agent.hunger < 55) ms += 12;
    if (cache.stockClay < 4) ms += 12;
    if (cache.fireKnown && cache.stockClay < 4) ms += 18;
    if (state.biome.hasKiln && (cache.stockOre < 5 || cache.stockCoal < 3)) ms += 24;
    if (state.discoveries.length >= 2) ms += 10;
    const mineTool = getBestToolCached(agent, state, cache, 'mining');
    if (mineTool) ms += (mineTool.score - 1) * 14;
    if (agent.hunger > 65 || agent.energy < 30) ms -= 28;
    mineScore = Math.max(0, ms);
  }

  // 7. CRAFT KNOWN
  let chosenCraftRecipeId: string | undefined;
  if (!isChild && agent.energy > 18 && agent.knownRecipes.length > 0 && eatScore < 98) {
    const candidate = evaluateBestKnownCraft(agent, ctx, aliveCount, availableHeat);
    if (candidate) {
      chosenCraftRecipeId = candidate.record.recipe.id;
      craftScore =
        candidate.needScore +
        (agent.traits.includes('inventive') ? 8 : 0) +
        (agent.traits.includes('mentor') ? 4 : 0);
    }
  }

  // 7b. SHARPEN TOOL WITH WHETSTONE
  let sharpenScore = 0;
  if (
    !isChild &&
    agent.energy > 20 &&
    eatScore < 98 &&
    hasWhetstoneAvailable(agent, state, cache) &&
    findDamagedToolForSharpening(agent, state)
  ) {
    sharpenScore =
      62 +
      (agent.role === 'smith' ? 12 : 0) +
      (agent.traits.includes('inventive') ? 6 : 0);
  }

  // 8. EXPERIMENT
  if (!isChild && config.experimentBaseChance > 0 && eatScore < 98) {
    const winterDesperation =
      !cache.fireKnown && state.temperature <= config.winterColdDesperationTemp
        ? config.winterColdDesperationBonus
        : 0;

    if ((agent.hunger < 68 && agent.energy > 22 && agent.health > 32) || winterDesperation > 0) {
      let es = config.experimentBaseChance * 100 + agent.curiosity * 2.5 + winterDesperation;
      if (agent.traits.includes('inventive')) es += config.inventiveExperimentBonus;
      if (agent.knownRecipes.length < 2 && state.discoveries.length < 3) es += 2;
      if (agent.hunger < 45 && agent.warmth > 55) es += 5;
      if (state.biome.hasKiln && state.highestTierReached < 5) es += 5;
      if (state.highestTierReached >= 5 && agent.knownRecipes.length >= 5) es -= 14;
      if (
        config.experimentBaseChance < 0.25 &&
        agent.lastDiscoveryTick !== undefined &&
        state.totalTicks - agent.lastDiscoveryTick < 4
      ) {
        es -= 12;
      }
      experimentScore = Math.max(0, es);
    }
  }

  if (state.dayPhase === 'night') {
    const hasLight = agent.inventory.some((i) => i.traits.includes('lighting'));
    if (agent.energy < 82 && eatScore < 95 && warmUpScore < 90) {
      restScore += 32 + (hasLight ? -8 : 0);
    }
    if (!hasLight && totalFood >= aliveCount) {
      forageScore = Math.max(0, forageScore - 16);
      huntScore = Math.max(0, huntScore - 18);
      mineScore = Math.max(0, mineScore - 16);
    }
  } else if (state.dayPhase === 'dusk' && craftScore > 0) {
    craftScore += 6;
  }

  const directiveScores = {
    forageScore,
    huntScore,
    mineScore,
    craftScore,
    experimentScore,
  };
  applyDirectivesToScores(state, agent, directiveScores);
  const injMult = getInjuryWorkMultiplier(agent);
  forageScore = directiveScores.forageScore * getWorkPriorityMultiplier(agent, 'forage') * injMult;
  huntScore = directiveScores.huntScore * getWorkPriorityMultiplier(agent, 'hunt') * injMult;
  mineScore = directiveScores.mineScore * getWorkPriorityMultiplier(agent, 'mine') * injMult;
  craftScore = directiveScores.craftScore * getWorkPriorityMultiplier(agent, 'craft') * injMult;
  experimentScore = directiveScores.experimentScore * getWorkPriorityMultiplier(agent, 'research');

  let bestAction: AgentAction = 'forage';
  let bestScore = Number.NEGATIVE_INFINITY;
  const candidates: Array<[number, AgentAction]> = [
    [eatScore, 'eat'],
    [warmUpScore, 'warm_up'],
    [restScore, 'rest'],
    [huntScore, 'hunt'],
    [forageScore, 'forage'],
    [mineScore, 'mine'],
    [craftScore, 'craft_known'],
    [sharpenScore, 'sharpen_tool'],
    [experimentScore, 'experiment'],
  ];
  for (const [score, action] of candidates) {
    if (score > 0) {
      const t = score + rng.range(0, 4.5);
      if (t > bestScore) {
        bestScore = t;
        bestAction = action;
      }
    }
  }

  return bestAction === 'craft_known'
    ? { action: bestAction, craftRecipeId: chosenCraftRecipeId }
    : { action: bestAction };
}

