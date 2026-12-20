import type { Agent } from '../../types';
import { addStock, consumeStock, degradeTool, killAgent } from '../world';
import { inflictRandomAccidentInjury } from '../injuries';
import { ensureAgentExperience, getPhysicalAgeMultiplier, updateAgentRole } from '../society';
import { type SimulationContext, getBestToolCached } from './types';

export function executeGatherActions(
  action: 'forage' | 'hunt' | 'mine',
  agent: Agent,
  ctx: SimulationContext,
  aliveAgents: Agent[],
  huntingBandCount: number,
  huntingBandAgents: Agent[],
): void {
  const { state, config, rng, catalog, trackers, cache, emitEvent } = ctx;
  switch (action) {
    case 'forage': {
      agent.energy = Math.max(0, agent.energy - (agent.age < 10 ? 5 : 10));
      const tool = getBestToolCached(agent, state, cache, 'woodcutting');
      const toolEff = tool ? tool.score : 1;
      const traitBonus = agent.traits.includes('gatherer') ? 1 : 0;
      const toolBonus = Math.floor((toolEff - 1) * 1.6);
      const childScale = agent.age < 10 ? 0.5 : 1;
      const baseAmount = Math.max(
        1,
        Math.round((config.forageBaseYield + traitBonus + toolBonus) * childScale),
      );

      if (state.season === 'winter') {
        const totalOptions =
          catalog.woodIds.length * 2 + catalog.lithicIds.length + catalog.fiberIds.length;
        if (totalOptions > 0) {
          let idx = rng.int(0, totalOptions - 1);
          let picked: string | undefined;
          if (idx < catalog.woodIds.length * 2) {
            picked = catalog.woodIds[idx % catalog.woodIds.length];
          } else {
            idx -= catalog.woodIds.length * 2;
            if (idx < catalog.lithicIds.length) {
              picked = catalog.lithicIds[idx];
            } else {
              picked = catalog.fiberIds[idx - catalog.lithicIds.length];
            }
          }
          if (picked) addStock(state, picked, Math.max(1, baseAmount - 1), config);
        }
      } else {
        const totalFood = cache.stockFood + cache.storeFoodCount;
        const foodMult = totalFood < aliveAgents.length * 2 ? 3 : 1;
        const plantW =
          state.weather === 'drought' ? 0 : catalog.plantFoodIds.length * foodMult;
        const woodW = catalog.woodIds.length * 2;
        const fiberW = catalog.fiberIds.length;
        const lithicW = catalog.lithicIds.length;
        const totalW = plantW + woodW + fiberW + lithicW;

        if (totalW > 0) {
          const pickFromPool = (r: number): string => {
            if (r < plantW) return catalog.plantFoodIds[r % catalog.plantFoodIds.length]!;
            r -= plantW;
            if (r < woodW) return catalog.woodIds[r % catalog.woodIds.length]!;
            r -= woodW;
            if (r < fiberW) return catalog.fiberIds[r]!;
            return catalog.lithicIds[r - fiberW]!;
          };

          const pickedId = pickFromPool(rng.int(0, totalW - 1));
          addStock(state, pickedId, baseAmount, config);
          if (totalW > 1 && rng.chance(0.5)) {
            addStock(
              state,
              pickFromPool(rng.int(0, totalW - 1)),
              Math.max(1, Math.floor(baseAmount / 2)),
              config,
            );
          }

          if (catalog.woodIds.includes(pickedId) && state.map && state.settlements?.[0]) {
            const s0 = state.settlements[0]!;
            const tile = state.map.tiles[s0.y * state.map.width + s0.x];
            if (tile) {
              tile.woodDensity = Math.max(
                0.15,
                Math.round((tile.woodDensity - 0.015) * 100) / 100,
              );
            }
          }
        }
      }

      const farmTool = getBestToolCached(agent, state, cache, 'farming');
      const farmEff = farmTool ? farmTool.score : 1.0;

      if (
        farmTool !== null &&
        state.season === 'spring' &&
        (state.biome.stocks['wild_grain'] ?? 0) >= 2 &&
        (state.biome.plantedCrops ?? 0) < Math.max(4, aliveAgents.length)
      ) {
        const plotsToSow =
          farmEff >= 1.45 && (state.biome.stocks['wild_grain'] ?? 0) >= 3 ? 2 : 1;
        consumeStock(state, 'wild_grain', plotsToSow);
        state.biome.plantedCrops = (state.biome.plantedCrops ?? 0) + plotsToSow;
      } else if (
        state.season === 'summer' &&
        (state.biome.plantedCrops ?? 0) > 0 &&
        farmEff >= 1.45 &&
        (state.biome.cropCareBonus ?? 0) < 2 &&
        rng.chance(0.35)
      ) {
        state.biome.cropCareBonus = (state.biome.cropCareBonus ?? 0) + 1;
      }

      if (tool && rng.chance(0.45)) {
        degradeTool(agent, state, tool, cache);
      }
      break;
    }

    case 'hunt': {
      agent.energy = Math.max(0, agent.energy - 16);
      const tool = getBestToolCached(agent, state, cache, 'hunting');
      const huntEff = tool ? tool.score : 1;
      const isCooperativeBand = huntingBandCount >= 2;
      const mainTile =
        state.map && state.settlements?.[0]
          ? state.map.tiles[state.settlements[0].y * state.map.width + state.settlements[0].x]
          : undefined;
      const wildlifeFactor = mainTile ? mainTile.wildlifeDensity ?? 1.0 : 1.0;

      let successChance = config.huntBaseSuccessChance;
      if (agent.traits.includes('hunter')) successChance += 0.2;
      successChance += (huntEff - 1) * 0.2;
      if (isCooperativeBand) successChance += config.huntCooperationBonus;
      if (state.season === 'winter') successChance *= config.huntWinterMultiplier;
      if (wildlifeFactor < 0.65) {
        successChance *= Math.max(0.4, wildlifeFactor + 0.3);
      }
      if (agent.energy < 20) successChance *= 0.7;
      successChance *= getPhysicalAgeMultiplier(agent.age);
      successChance = Math.min(0.95, Math.max(0.1, successChance));

      if (rng.chance(successChance)) {
        const meatYield =
          rng.int(1, 2) +
          (huntEff >= 1.8 ? 1 : 0) +
          (isCooperativeBand && rng.chance(0.5) ? 1 : 0);
        const fleshId = catalog.fleshIds[0];
        const hideId = catalog.hideIds[0];
        if (fleshId) addStock(state, fleshId, meatYield, config);
        if (hideId) addStock(state, hideId, 1, config);
        if (catalog.baseById.has('bone')) addStock(state, 'bone', 1, config);

        if (mainTile) {
          mainTile.wildlifeDensity = Math.max(
            0.1,
            Math.round(((mainTile.wildlifeDensity ?? 1.0) - 0.04) * 100) / 100,
          );
        }

        // Rzadka szansa na schwytanie i udomowienie młodych zwierząt (pasterstwo)
        const maxHerd = Math.max(6, (state.biome.shelterCount + 1) * 4);
        const currentHerd = state.biome.livestockCount ?? 0;
        const hasSnare =
          (cache.storeCountsById.get('snare_trap') ?? 0) > 0 ||
          agent.inventory.some((i) => i.id === 'snare_trap');
        const knowsSnare =
          hasSnare || state.discoveries.some((d) => d.itemId === 'snare_trap' && d.isCurrentlyKnown);
        const tameChance = hasSnare ? 0.06 : 0.03;
        if (
          knowsSnare &&
          state.season !== 'winter' &&
          currentHerd < maxHerd &&
          catalog.baseById.has('milk') &&
          rng.chance(tameChance)
        ) {
          const grainFeed = state.biome.stocks['wild_grain'] ?? 0;
          const berryFeed = state.biome.stocks['berries'] ?? 0;
          if (grainFeed >= 2 || berryFeed >= 2) {
            if (grainFeed >= 2) consumeStock(state, 'wild_grain', 2);
            else consumeStock(state, 'berries', 2);
            state.biome.livestockCount = currentHerd + 1;
            emitEvent(
              'domestication',
              3,
              [agent.id],
              [agent.name],
              `${agent.name} schwytał podczas łowów młode zwierzę i oswoił je w zagrodzie (stado: ${state.biome.livestockCount} szt.).`,
              { populationAlive: aliveAgents.length },
            );
          }
        }

        if (isCooperativeBand) {
          const partners = huntingBandAgents.filter((p) => p.id !== agent.id);
          for (let i = 0; i < partners.length; i++) {
            const partner = partners[i]!;
            agent.relationships[partner.id] = Math.min(
              100,
              (agent.relationships[partner.id] ?? 0) + 5,
            );
          }
          if (
            partners.length > 0 &&
            state.totalTicks - trackers.lastCooperationSeasonTick >= 4 &&
            rng.chance(0.28)
          ) {
            trackers.lastCooperationSeasonTick = state.totalTicks;
            const partner = rng.pick(partners);
            emitEvent(
              'cooperation',
              2,
              [agent.id, partner.id],
              [agent.name, partner.name],
              `${agent.name} i ${partner.name} połączyli siły podczas łowów, przynosząc mięso i skóry do osady.`,
              { populationAlive: aliveAgents.length },
            );
          }
        }
      }

      if (tool) {
        degradeTool(agent, state, tool, cache);
      }

      const accidentProb =
        config.huntAccidentChance * (agent.traits.includes('resilient') ? 0.5 : 1);
      if (rng.chance(accidentProb)) {
        const dmg = rng.int(34, 72);
        agent.health = Math.max(0, agent.health - dmg);
        if (agent.health <= 0) {
          killAgent(agent, 'accident', state, catalog, trackers, config, emitEvent, cache);
        } else {
          inflictRandomAccidentInjury(agent, 'hunt', rng, state);
        }
      }
      break;
    }

    case 'mine': {
      agent.energy = Math.max(0, agent.energy - 15);
      const tool = getBestToolCached(agent, state, cache, 'mining');
      const mineEff = tool ? tool.score : 1;
      const baseYield = config.mineBaseYield + Math.floor((mineEff - 1) * 1.4);
      const yieldAmt = Math.max(1, Math.round(baseYield * getPhysicalAgeMultiplier(agent.age)));

      const clayW = catalog.clayIds.length * 36;
      const coalW = catalog.coalIds.length * 24;
      const sandW = catalog.baseById.has('quartz_sand') && (state.biome.hasKiln || mineEff >= 1.25) ? 14 : 0;
      const shallowUnit = state.biome.hasKiln ? Math.round(18 * mineEff) : mineEff >= 1.25 ? Math.round(12 * mineEff) : 6;
      const shallowW = catalog.shallowOreIds.length * shallowUnit;
      const deepUnlocked =
        state.highestTierReached >= 3 || mineEff >= config.deepOreMiningEfficiencyThreshold;
      const deepUnit = deepUnlocked ? Math.round(16 * mineEff) : 0;
      const deepW = catalog.deepOreIds.length * deepUnit;
      const totalW = clayW + coalW + sandW + shallowW + deepW;

      if (totalW > 0) {
        let roll = rng.range(0, totalW);
        let picked: string;
        if (roll < clayW) {
          picked = catalog.clayIds[Math.floor(roll / 36)]!;
        } else {
          roll -= clayW;
          if (roll < coalW) {
            picked = catalog.coalIds[Math.floor(roll / 24)]!;
          } else {
            roll -= coalW;
            if (roll < sandW) {
              picked = 'quartz_sand';
            } else {
              roll -= sandW;
              if (roll < shallowW) {
                picked = catalog.shallowOreIds[Math.floor(roll / shallowUnit)]!;
              } else {
                roll -= shallowW;
                picked = catalog.deepOreIds[Math.min(catalog.deepOreIds.length - 1, Math.floor(roll / deepUnit))]!;
              }
            }
          }
        }
        addStock(state, picked, yieldAmt, config);
      }

      if (tool && rng.chance(0.55)) {
        degradeTool(agent, state, tool, cache);
      }

      const accidentProb =
        config.mineAccidentChance * (agent.traits.includes('resilient') ? 0.5 : 1);
      if (rng.chance(accidentProb)) {
        const dmg = rng.int(32, 66);
        agent.health = Math.max(0, agent.health - dmg);
        if (agent.health <= 0) {
          killAgent(agent, 'accident', state, catalog, trackers, config, emitEvent, cache);
        } else {
          inflictRandomAccidentInjury(agent, 'mine', rng, state);
        }
      }
      break;
    }

  }
}
