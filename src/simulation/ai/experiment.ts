import type { Agent, PhysicalAction } from '../../types';
import {
  agentKnowsCombo,
  collectAvailableOrigins,
  hasEnoughStocksForOrigins,
} from './experimentOrigins';
import type { ExperimentCandidate, InputOrigin, SimulationContext } from './types';

export function pickExperimentCandidate(
  agent: Agent,
  ctx: SimulationContext,
  availableHeat: number,
): ExperimentCandidate | null {
  const { state, rng, catalog, trackers, cache, nextInstanceId } = ctx;
  const collected = collectAvailableOrigins(agent, ctx);
  if (!collected) return null;
  const {
    availableItems, lithics, woods, fibers, rawFibers, clays, fleshes, plants,
    hides, ores, cupreousOres, stannicOres, metals, cupreousMetals, stannicMetals,
    bladeHeads, shafts, containers, fuels, bones, grains, sands, flours, herbsPool,
    tinders, shapedClays, bellowsPool, curedHides, doughs, dressedStones, mortars,
    wheels, whetstones, styluses, tablets, ironBlooms, milks,
  } = collected;


  const tryAccept = (
    action: PhysicalAction,
    rawOrigins: InputOrigin[],
  ): ExperimentCandidate | null => {
    if (!hasEnoughStocksForOrigins(rawOrigins, state)) return null;
    if (agentKnowsCombo(agent, action, rawOrigins, trackers)) return null;

    const materialized: InputOrigin[] = [];
    for (let i = 0; i < rawOrigins.length; i++) {
      const o = rawOrigins[i]!;
      if (o.source === 'stock' && o.stockId) {
        const realItem = catalog.createStockItem(o.stockId, nextInstanceId);
        if (!realItem) return null;
        materialized.push({ item: realItem, source: 'stock', stockId: o.stockId });
      } else {
        materialized.push(o);
      }
    }
    return { action, origins: materialized };
  };

  // Try up to 2 attempts so already-known recipes don't stall, while avoiding multi-roll Year-1 fire guarantees
  for (let attempt = 0; attempt < 2; attempt++) {
    // Gradual fire discovery when unknown (scales with experimentBaseChance and winter cold desperation)
    const isColdDesperate = state.temperature <= ctx.config.winterColdDesperationTemp;
    const fireTryChance = Math.min(
      0.92,
      ctx.config.experimentBaseChance * 1.35 + (isColdDesperate ? 0.22 : 0),
    );
    const isLegacyMock = !catalog.baseById.has('herbs');
    if (!cache.fireKnown && rng.chance(fireTryChance)) {
      if (tinders.length > 0) {
        if (lithics.length > 0 && (woods.length === 0 || rng.chance(0.55))) {
          const res = tryAccept('strike', [rng.pick(lithics), rng.pick(tinders)]);
          if (res) return res;
        }
        if (woods.length > 0) {
          const res = tryAccept('rub', [rng.pick(tinders), rng.pick(woods)]);
          if (res) return res;
        }
      }
      if (isLegacyMock) {
        if (woods.length > 0 && (lithics.length === 0 || rng.chance(0.55))) {
          const res = tryAccept('rub', [rng.pick(woods), rng.pick(woods)]);
          if (res) return res;
        }
        if (lithics.length > 0 && woods.length > 0) {
          const res = tryAccept('strike', [rng.pick(lithics), rng.pick(woods)]);
          if (res) return res;
        }
      }
      const lightWoods = woods.filter((w) => w.item.properties.weight <= 3);
      if (lightWoods.length > 0 && rawFibers.length > 0) {
        const res = tryAccept('rub', [rng.pick(lightWoods), rng.pick(rawFibers)]);
        if (res) return res;
      }
      if (woods.length > 0 && rawFibers.length > 0) {
        const res = tryAccept('rub', [rng.pick(woods), rng.pick(rawFibers)]);
        if (res) return res;
      }
    }

    // High-heat metallurgy (smelting & alloying & forging & Tier 5 glass/masonry/cart/writing)
    if (state.biome.hasKiln && availableHeat >= 6.5 && rng.chance(0.55)) {
      const hasBronze = ctx.trackers.bronzeDiscoveredYear !== undefined;
      if (ironBlooms.length > 0 && fuels.length > 0 && rng.chance(0.65)) {
        const res = tryAccept('smelt', [rng.pick(ironBlooms), rng.pick(fuels)]);
        if (res) return res;
      }
      if (hasBronze && sands.length > 0 && rng.chance(0.3)) {
        const sand = rng.pick(sands);
        const res =
          availableHeat < 9 && fuels.length > 0
            ? tryAccept('smelt', [sand, rng.pick(fuels)])
            : tryAccept('smelt', [sand]);
        if (res) return res;
      }
      if (cupreousMetals.length > 0 && stannicMetals.length > 0 && rng.chance(0.75)) {
        const res = tryAccept('smelt', [rng.pick(cupreousMetals), rng.pick(stannicMetals)]);
        if (res) return res;
      }
      if (isLegacyMock && cupreousOres.length > 0 && stannicOres.length > 0 && rng.chance(hasBronze ? 0.65 : 0.95)) {
        const res = tryAccept('smelt', [rng.pick(cupreousOres), rng.pick(stannicOres)]);
        if (res) return res;
      }
      const preBronzeOres = [...cupreousOres, ...stannicOres];
      const deepOres = ores.filter((o) => o.item.traits.includes('ferrous'));
      const orePool =
        hasBronze && deepOres.length > 0 && rng.chance(0.65)
          ? deepOres
          : !hasBronze && preBronzeOres.length > 0 && rng.chance(0.75)
            ? preBronzeOres
            : state.highestTierReached >= 3 || preBronzeOres.length === 0
              ? ores
              : preBronzeOres;
      if (orePool.length > 0) {
        const oreA = rng.pick(orePool);
        if (availableHeat < 9 && fuels.length > 0) {
          const res = tryAccept('smelt', [oreA, rng.pick(fuels)]);
          if (res) return res;
        }
        const res = tryAccept('smelt', [oreA]);
        if (res) return res;
      }
    }

    if (metals.length > 0 && rng.chance(0.45)) {
      const m = rng.pick(metals);
      const metalBlades = metals.filter((item) => item.item.traits.includes('blade_head'));
      const blade = metalBlades.length > 0 ? rng.pick(metalBlades) : m;
      if (ctx.trackers.bronzeDiscoveredYear !== undefined && catalog.baseById.has('quartz_sand')) {
        if (wheels.length > 0 && rng.chance(0.45)) {
          const w = rng.pick(wheels);
          const res = tryAccept('bind', [w, w, m]);
          if (res) return res;
        }
        if (woods.length > 0 && rng.chance(0.35)) {
          const heavyWoods = woods.filter((w) => w.item.properties.weight >= 4);
          if (heavyWoods.length > 0) {
            const res = tryAccept('strike', [rng.pick(heavyWoods), blade]);
            if (res) return res;
          }
        }
        if (lithics.length > 0 && rng.chance(0.35)) {
          const res = tryAccept('strike', [rng.pick(lithics), blade]);
          if (res) return res;
        }
        if (whetstones.length > 0 && rng.chance(0.35)) {
          const res = tryAccept('strike', [m, rng.pick(whetstones)]);
          if (res) return res;
        }
      }
      const res =
        lithics.length > 0 && rng.chance(0.6)
          ? tryAccept('strike', [m, rng.pick(lithics)])
          : tryAccept('strike', [m]);
      if (res) return res;
    }

    // Medium-heat pyrolysis, ceramics, kiln, cooking, food preservation, granary
    if (availableHeat > 0 && rng.chance(0.6)) {
      if (!state.biome.hasKiln && isLegacyMock && lithics.length > 0 && rng.chance(0.6)) {
        if (containers.length > 0 && rng.chance(0.65)) {
          const res = tryAccept('heat', [rng.pick(containers), rng.pick(lithics)]);
          if (res) return res;
        }
        if (clays.length > 0) {
          const res = tryAccept('heat', [rng.pick(clays), rng.pick(lithics)]);
          if (res) return res;
        }
      } else if (!state.biome.hasKiln && !isLegacyMock && rng.chance(0.7)) {
        if (containers.length > 0 && bellowsPool.length > 0) {
          const res = tryAccept('heat', [rng.pick(containers), rng.pick(bellowsPool)]);
          if (res) return res;
        }
        if (shapedClays.length > 0) {
          const res = tryAccept('heat', [rng.pick(shapedClays)]);
          if (res) return res;
        }
        if (clays.length > 0 && woods.length > 0 && containers.length === 0) {
          const res = tryAccept('rub', [rng.pick(clays), rng.pick(woods)]);
          if (res) return res;
        }
        if (curedHides.length > 0 && woods.length > 0 && bellowsPool.length === 0) {
          const heavyWoods = woods.filter((w) => w.item.properties.weight >= 4);
          if (heavyWoods.length > 0) {
            const res = tryAccept('bind', [rng.pick(curedHides), rng.pick(heavyWoods)]);
            if (res) return res;
          }
        }
        if (hides.length > 0 && lithics.length > 0 && curedHides.length === 0) {
          const res = tryAccept('rub', [rng.pick(hides), rng.pick(lithics)]);
          if (res) return res;
        }
      }
      if (
        catalog.baseById.has('wild_grain') &&
        containers.length > 0 &&
        woods.length > 0 &&
        rng.chance(0.35)
      ) {
        const heavyWoods = woods.filter((w) => w.item.properties.weight >= 4);
        if (heavyWoods.length > 0) {
          const res = tryAccept('bind', [rng.pick(containers), rng.pick(heavyWoods)]);
          if (res) return res;
        }
      }
      const hasPreservation = catalog.baseById.has('wild_grain');
      const maxBranch = doughs.length > 0 ? 5 : hasPreservation ? 4 : 3;
      const branch = rng.int(0, maxBranch);
      if (branch === 0 && (isLegacyMock ? clays.length > 0 : shapedClays.length > 0)) {
        const res = tryAccept('heat', [rng.pick(isLegacyMock ? clays : shapedClays)]);
        if (res) return res;
      } else if (branch === 1 && woods.length > 0) {
        const res = tryAccept('heat', [rng.pick(woods)]);
        if (res) return res;
      } else if (branch === 2 && fleshes.length > 0) {
        if (hasPreservation && rng.chance(0.45)) {
          const res = tryAccept('heat', [rng.pick(fleshes)]);
          if (res) return res;
        }
        if (containers.length > 0 && plants.length > 0 && rng.chance(0.5)) {
          const res = tryAccept('cook', [rng.pick(fleshes), rng.pick(plants), rng.pick(containers)]);
          if (res) return res;
        }
        const res =
          plants.length > 0 && rng.chance(0.4)
            ? tryAccept('cook', [rng.pick(fleshes), rng.pick(plants)])
            : tryAccept('cook', [rng.pick(fleshes)]);
        if (res) return res;
      } else if (branch === 5 && doughs.length > 0) {
        const res = tryAccept('cook', [rng.pick(doughs)]);
        if (res) return res;
      } else if (branch === 4 && plants.length > 0) {
        if (herbsPool.length > 0 && containers.length > 0 && rng.chance(0.45)) {
          const res = tryAccept('cook', [rng.pick(herbsPool), rng.pick(containers)]);
          if (res) return res;
        }
        const res = tryAccept('heat', [rng.pick(plants)]);
        if (res) return res;
      } else if (clays.length > 0 && state.biome.hasKiln && rng.chance(0.35)) {
        const res = tryAccept('heat', [rng.pick(clays)]);
        if (res) return res;
      } else if (sands.length > 0 && state.biome.hasKiln && rng.chance(0.25)) {
        const res = tryAccept('heat', [rng.pick(sands)]);
        if (res) return res;
      }
    }

    // Cold / mechanical crafting (stone/bone tools, bow, flour, masonry, cordage, garments, shelter)
    const hasExtraMech =
      !isLegacyMock &&
      (grains.length > 0 ||
        bones.length > 0 ||
        clays.length > 0 ||
        flours.length > 0 ||
        (state.highestTierReached >= 3 && catalog.baseById.has('quartz_sand')));
    const mech = rng.int(0, hasExtraMech ? 12 : 5);
    if (mech === 0 && bladeHeads.length > 0 && shafts.length > 0 && fibers.length > 0) {
      const res = tryAccept('bind', [rng.pick(bladeHeads), rng.pick(shafts), rng.pick(fibers)]);
      if (res) return res;
    } else if (mech === 1 && hides.length > 0 && fibers.length > 0) {
      const res = tryAccept('bind', [rng.pick(hides), rng.pick(fibers)]);
      if (res) return res;
    } else if (mech === 2 && woods.length > 0 && fibers.length > 0) {
      const res = tryAccept('bind', [rng.pick(woods), rng.pick(woods), rng.pick(fibers)]);
      if (res) return res;
    } else if (mech === 3 && rawFibers.length > 0) {
      const res = tryAccept('rub', [rng.pick(rawFibers), rng.pick(rawFibers)]);
      if (res) return res;
    } else if (mech === 4 && lithics.length > 0) {
      const res = rng.chance(0.75)
        ? tryAccept('strike', [rng.pick(lithics), rng.pick(lithics)])
        : tryAccept('strike', [rng.pick(lithics)]);
      if (res) return res;
    } else if (mech === 5 && woods.length > 0) {
      if (isLegacyMock) {
        if (rng.chance(0.28 + ctx.config.experimentBaseChance * 0.7)) {
          const res = tryAccept('rub', [rng.pick(woods), rng.pick(woods)]);
          if (res) return res;
        }
      } else if (rawFibers.length > 0) {
        const res = tryAccept('rub', [rng.pick(woods), rng.pick(rawFibers)]);
        if (res) return res;
      }
    } else if (mech === 6 && grains.length > 0 && lithics.length > 0) {
      const res = tryAccept('rub', [rng.pick(grains), rng.pick(lithics)]);
      if (res) return res;
    } else if (mech === 7 && bones.length > 0 && lithics.length > 0) {
      const hasUnburied = state.biome.graves?.some((g) => g.buried === false);
      if (hasUnburied && rng.chance(0.55)) {
        const res = tryAccept('bind', [rng.pick(lithics), rng.pick(bones)]);
        if (res) return res;
      }
      const heavyWoods = woods.filter((w) => w.item.properties.weight >= 4);
      if (heavyWoods.length > 0 && rng.chance(0.35)) {
        const res = tryAccept('bind', [rng.pick(heavyWoods), rng.pick(bones)]);
        if (res) return res;
      }
      if (bladeHeads.length > 0 && fibers.length > 0 && rng.chance(0.45)) {
        const res = tryAccept('bind', [rng.pick(bladeHeads), rng.pick(bones), rng.pick(fibers)]);
        if (res) return res;
      }
      const res = tryAccept('strike', [rng.pick(bones), rng.pick(lithics)]);
      if (res) return res;
    } else if (mech === 8) {
      if (clays.length > 0 && woods.length > 0 && rng.chance(0.5)) {
        const res = tryAccept('rub', [rng.pick(clays), rng.pick(woods)]);
        if (res) return res;
      }
      if (curedHides.length > 0 && woods.length > 0) {
        const res = tryAccept('bind', [rng.pick(curedHides), rng.pick(woods)]);
        if (res) return res;
      }
      if (lithics.length >= 1 && woods.length > 0) {
        const l = rng.pick(lithics);
        const res = tryAccept('bind', [l, l, rng.pick(woods)]);
        if (res) return res;
      }
    } else if (mech === 9 && flours.length > 0 && plants.length > 0) {
      const res = tryAccept('rub', [rng.pick(flours), rng.pick(plants)]);
      if (res) return res;
    } else if (mech === 10 && (plants.length > 0 || milks.length > 0)) {
      if (milks.length > 0 && containers.length > 0 && rng.chance(0.65)) {
        const res = tryAccept('rub', [rng.pick(milks), rng.pick(containers)]);
        if (res) return res;
      }
      if (plants.length > 0 && containers.length > 0 && rng.chance(0.5)) {
        const res = tryAccept('rub', [rng.pick(plants), rng.pick(containers)]);
        if (res) return res;
      }
      if (plants.length > 0) {
        const res = tryAccept('rub', [rng.pick(plants), rng.pick(plants)]);
        if (res) return res;
      }
    } else if (mech === 11 && sands.length > 0) {
      if (clays.length > 0 && rng.chance(0.5)) {
        const res = tryAccept('rub', [rng.pick(clays), rng.pick(sands)]);
        if (res) return res;
      }
      if (lithics.length > 0) {
        const res = tryAccept('rub', [rng.pick(lithics), rng.pick(sands)]);
        if (res) return res;
      }
    } else if (mech === 12) {
      if (dressedStones.length > 0 && mortars.length > 0 && rng.chance(0.5)) {
        const ds = rng.pick(dressedStones);
        const res = tryAccept('bind', [ds, ds, rng.pick(mortars)]);
        if (res) return res;
      }
      if (clays.length > 0 && styluses.length > 0 && rng.chance(0.5)) {
        const res = tryAccept('strike', [rng.pick(clays), rng.pick(styluses)]);
        if (res) return res;
      }
      if (curedHides.length > 0 && tablets.length > 0) {
        const res = tryAccept('bind', [rng.pick(curedHides), rng.pick(tablets)]);
        if (res) return res;
      }
    }
  }

  // Wildcard exploratory fallback
  const actions: PhysicalAction[] = state.biome.hasKiln
    ? ['strike', 'rub', 'bind', 'heat', 'cook', 'smelt']
    : availableHeat > 0
      ? ['strike', 'rub', 'bind', 'heat', 'cook']
      : ['strike', 'rub', 'bind'];
  const act = rng.pick(actions);
  const count = rng.int(1, Math.min(3, availableItems.length));
  const picked: InputOrigin[] = [];
  for (let i = 0; i < count; i++) {
    picked.push(rng.pick(availableItems));
  }
  return tryAccept(act, picked);
}

