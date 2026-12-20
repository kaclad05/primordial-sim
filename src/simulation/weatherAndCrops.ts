import type {
  Agent,
  ChronicleEventMetadata,
  ChronicleEventType,
  EventImportance,
  WeatherType,
  WorldState,
} from '../types';
import { type SummaryTrackers, type TickCache, removeStoreAt } from './cache';
import type { MaterialCatalog } from './catalog';
import type { BalanceConfig } from './config';
import { applySeasonalFoodSpoilage } from './realism';
import {
  addStock,
  computeCampHeat,
  consumeAnyFireFuel,
  consumeCarbonFuel,
  consumeStock,
  countFoodAvailable,
} from './ecosystem';
import type { SeededRNG } from './rng';

export function advanceWeatherAndEcosystem(
  state: WorldState,
  catalog: MaterialCatalog,
  config: BalanceConfig,
  rng: SeededRNG,
  trackers: SummaryTrackers,
  emitEvent: (
    type: ChronicleEventType,
    importance: EventImportance,
    involvedAgents: string[],
    involvedAgentNames: string[],
    description: string,
    metadata?: ChronicleEventMetadata,
  ) => void,
  aliveAgents: Agent[],
  cache?: TickCache,
): void {
  const distributions = config.weatherBySeason[state.season];
  const isSeasonStart = state.tickInSeason === 1;
  const isMacro = config.ticksPerSeason < 10;
  const isDawn = isMacro || (state.dayPhase ?? 'dawn') === 'dawn';

  let chosen = distributions.find((d) => d.weather === state.weather);
  if (isSeasonStart || !chosen || (isDawn && rng.chance(0.45))) {
    const totalWeight = distributions.reduce((acc, d) => acc + d.weight, 0);
    let roll = rng.range(0, totalWeight);
    chosen = distributions[0]!;
    for (const entry of distributions) {
      roll -= entry.weight;
      if (roll <= 0) {
        chosen = entry;
        break;
      }
    }
  }

  state.weather = chosen.weather;
  const baseTemp = config.seasonBaseTemperatures[state.season];
  const phaseTempDelta = isMacro
    ? 0
    : state.dayPhase === 'night'
      ? -6
      : state.dayPhase === 'dawn'
        ? -2
        : state.dayPhase === 'day'
          ? 2
          : -1;
  const jitter = rng.int(-config.temperatureJitter, config.temperatureJitter);
  state.temperature = baseTemp + chosen.tempDelta + phaseTempDelta + jitter;

  const crisisKey = `${state.year}-${state.season}-${state.weather}`;
  const isCrisis =
    state.weather === 'blizzard' ||
    (state.weather === 'frost' && state.temperature <= -11) ||
    (state.weather === 'drought' && state.season === 'summer') ||
    (state.weather === 'heatwave' && state.temperature >= 32);

  if (isCrisis && trackers.lastCrisisSeasonWeather !== crisisKey) {
    trackers.lastCrisisSeasonWeather = crisisKey;
    const weatherPl: Record<WeatherType, string> = {
      clear: 'bezchmurne niebo',
      rain: 'ulewy',
      heatwave: 'skwar i fale upałów',
      frost: 'tęgi mróz',
      blizzard: 'gwałtowna zamieć śnieżna',
      drought: 'dotkliwa susza',
    };
    const importance: EventImportance = state.weather === 'blizzard' ? 4 : 3;
    emitEvent(
      'weather_crisis',
      importance,
      [],
      [],
      `Nad osadą zapanowała ${weatherPl[state.weather]} (${state.temperature}°C).`,
      {
        temperature: state.temperature,
        populationAlive: aliveAgents.length,
      },
    );
  }

  const droughtMult = state.weather === 'drought' ? 0.3 : 1;
  const blizzardMult = state.weather === 'blizzard' ? 0.45 : 1;

  if (isDawn) {
    if (state.season === 'spring') {
      for (const id of catalog.plantFoodIds) {
        const bonus = state.weather === 'frost' ? 1 : rng.int(2, 4);
        addStock(state, id, bonus, config);
      }
      for (const id of catalog.fiberIds) addStock(state, id, rng.int(2, 4), config);
      for (const id of catalog.woodIds) addStock(state, id, rng.int(2, 4), config);
    } else if (state.season === 'summer') {
      for (const id of catalog.plantFoodIds) {
        addStock(state, id, Math.max(0, Math.round(rng.int(3, 6) * droughtMult)), config);
      }
      for (const id of catalog.fiberIds) addStock(state, id, rng.int(2, 3), config);
      for (const id of catalog.woodIds) addStock(state, id, rng.int(2, 4), config);
    } else if (state.season === 'autumn') {
      for (const id of catalog.plantFoodIds) {
        const gain = state.weather === 'frost' ? 0 : rng.int(1, 3);
        addStock(state, id, gain, config);
      }
      for (const id of catalog.woodIds) addStock(state, id, rng.int(2, 4), config);
    } else {
      for (const id of catalog.woodIds) {
        addStock(state, id, Math.max(1, Math.round(rng.int(1, 2) * blizzardMult)), config);
      }
    }
  }

  if (state.tickInSeason === 1) {
    for (const id of catalog.lithicIds) addStock(state, id, 1, config);
    for (const id of catalog.clayIds) addStock(state, id, 1, config);
    applySeasonalFoodSpoilage(state);
  }

  if (state.biome.activeFireTicks > 0) {
    let fireDecay = 1;
    const fueled = state.biome.hasKiln
      ? consumeCarbonFuel(state, catalog, cache) || consumeAnyFireFuel(state, catalog, cache)
      : state.tickInSeason % 2 === 1
        ? consumeAnyFireFuel(state, catalog, cache)
        : true;
    if (!fueled) {
      fireDecay += 1;
    }
    if (state.biome.shelterCount === 0 && state.weather === 'blizzard') {
      fireDecay += 1;
    }
    state.biome.activeFireTicks = Math.max(0, state.biome.activeFireTicks - fireDecay);
  }

  // Ekologia kafelka głównej osady (regeneracja zwierzyny, lasu i gleby na początku pory roku)
  const mainTile =
    state.map && state.settlements && state.settlements[0]
      ? state.map.tiles[state.settlements[0].y * state.map.width + state.settlements[0].x]
      : undefined;

  if (state.tickInSeason === 1 && mainTile) {
    const maxWildlifeByBiome: Record<string, number> = {
      forest: 1.35,
      river: 1.2,
      plains: 1.1,
      hills: 0.95,
      mountains: 0.65,
    };
    const maxWildlife = maxWildlifeByBiome[mainTile.biome] ?? 1.1;
    if (
      (state.season === 'spring' || state.season === 'summer') &&
      state.weather !== 'drought' &&
      state.weather !== 'blizzard'
    ) {
      const reg = state.season === 'spring' ? 0.06 : 0.04;
      mainTile.wildlifeDensity = Math.min(
        maxWildlife,
        Math.round(((mainTile.wildlifeDensity ?? 0.9) + reg) * 100) / 100,
      );
      mainTile.woodDensity = Math.min(
        1.35,
        Math.round((mainTile.woodDensity + 0.03) * 100) / 100,
      );
    }

    const livestock = state.biome.livestockCount ?? 0;
    const isFallow = (state.biome.plantedCrops ?? 0) === 0;
    if (isFallow || livestock > 0) {
      const soilGain = (isFallow ? 0.04 : 0) + (livestock >= 2 ? 0.04 : 0);
      mainTile.soilHealth = Math.min(
        Math.min(1.5, mainTile.fertility * 1.15),
        Math.round(((mainTile.soilHealth ?? mainTile.fertility) + soilGain) * 100) / 100,
      );
    }
  }

  // Letnia pielęgnacja upraw i wpływ suszy
  if (
    state.season === 'summer' &&
    state.tickInSeason === 1 &&
    (state.biome.plantedCrops ?? 0) > 0
  ) {
    if (state.weather === 'rain') {
      state.biome.cropCareBonus = (state.biome.cropCareBonus ?? 0) + 1;
    } else if (state.weather === 'drought' && mainTile?.biome !== 'river') {
      const lostPlots = Math.max(1, Math.floor((state.biome.plantedCrops ?? 0) * 0.35));
      state.biome.plantedCrops = Math.max(0, (state.biome.plantedCrops ?? 0) - lostPlots);
    }
  }

  // Cykl pasterstwa i udomowionego stada na początku pory roku
  if (state.tickInSeason === 1 && (state.biome.livestockCount ?? 0) > 0) {
    const herd = state.biome.livestockCount ?? 0;
    const maxHerd = Math.max(6, (state.biome.shelterCount + 1) * 4);
    if (state.season === 'winter') {
      const fodderNeeded = Math.max(1, Math.ceil(herd / 3));
      const grainAvail = state.biome.stocks['wild_grain'] ?? 0;
      const berriesAvail = state.biome.stocks['berries'] ?? 0;
      if (grainAvail >= fodderNeeded) {
        consumeStock(state, 'wild_grain', fodderNeeded);
      } else if (berriesAvail >= fodderNeeded) {
        consumeStock(state, 'berries', fodderNeeded);
      } else {
        const lost = Math.max(1, Math.ceil(herd * 0.35));
        state.biome.livestockCount = Math.max(0, herd - lost);
        addStock(state, 'meat', lost * 2, config);
        addStock(state, 'hide', lost, config);
      }
    } else {
      if (catalog.baseById.has('milk')) {
        const milkYield = Math.max(1, Math.floor(herd / 2));
        addStock(state, 'milk', milkYield, config);
      }
      if (
        herd >= 2 &&
        herd < maxHerd &&
        (state.season === 'spring' || state.season === 'summer') &&
        rng.chance(0.35)
      ) {
        state.biome.livestockCount = herd + 1;
      } else if (herd > maxHerd) {
        const culled = herd - maxHerd;
        state.biome.livestockCount = maxHerd;
        addStock(state, 'meat', culled * 2, config);
        addStock(state, 'hide', culled, config);
      }
    }
  }

  // Jesienne żniwa zasianego zboża (zależne od żyzności gleby, narzędzi rolniczych, nawozu i wozów)
  if (
    state.season === 'autumn' &&
    state.tickInSeason === 1 &&
    (state.biome.plantedCrops ?? 0) > 0
  ) {
    const plots = state.biome.plantedCrops ?? 0;
    const cartBonus = Math.min(2, state.biome.cartCount ?? 0);
    let bestFarming = 1.0;
    for (let i = 0; i < state.biome.communalStore.length; i++) {
      const f = state.biome.communalStore[i]!.efficiency.farming ?? 1.0;
      if (f > bestFarming) bestFarming = f;
    }
    for (let i = 0; i < aliveAgents.length; i++) {
      const inv = aliveAgents[i]!.inventory;
      for (let j = 0; j < inv.length; j++) {
        const f = inv[j]!.efficiency.farming ?? 1.0;
        if (f > bestFarming) bestFarming = f;
      }
    }
    const toolBonus = bestFarming >= 2.0 ? 2 : bestFarming >= 1.45 ? 1 : 0;
    const manureBonus = (state.biome.livestockCount ?? 0) >= 2 ? 1 : 0;
    const careBonus = Math.min(2, state.biome.cropCareBonus ?? 0);
    const soilMult = mainTile
      ? Math.max(0.55, Math.min(1.4, mainTile.soilHealth ?? mainTile.fertility))
      : 1.0;

    const rawYieldPerPlot =
      (state.weather === 'drought' ? 2 : 3) + cartBonus + toolBonus + manureBonus + careBonus;
    const yieldPerPlot = Math.max(1, Math.round(rawYieldPerPlot * soilMult));
    const harvested = plots * yieldPerPlot;
    addStock(state, 'wild_grain', harvested, config);
    state.biome.plantedCrops = 0;
    state.biome.cropCareBonus = 0;

    if (mainTile) {
      const depletion = Math.min(0.14, plots * 0.018) * (manureBonus > 0 ? 0.5 : 1);
      mainTile.soilHealth = Math.max(
        0.2,
        Math.round(((mainTile.soilHealth ?? mainTile.fertility) - depletion) * 100) / 100,
      );
    }

    emitEvent(
      'harvest',
      3,
      [],
      [],
      `Jesienne żniwa przyniosły ${harvested} jedn. ziarna z ${plots} obsianych pól.`,
      {
        itemId: 'wild_grain',
        itemNamePl: 'dzikie ziarno',
      },
    );
  }

  // Sezonowe psucie się niekonserwowanej żywności (ograniczone przez spichlerze)
  const hasGranary = (state.biome.granaryCount ?? 0) > 0;
  if (state.tickInSeason === 1) {
    const summerMult = state.season === 'summer' || state.weather === 'heatwave' ? 1.4 : 1.0;
    const granaryMult = hasGranary ? 0.35 : 1.0;

    const rawMeat = state.biome.stocks['meat'] ?? 0;
    if (rawMeat > 5) {
      const spoiledMeat = Math.floor(rawMeat * 0.15 * summerMult * granaryMult);
      if (spoiledMeat > 0) {
        state.biome.stocks['meat'] = Math.max(0, rawMeat - spoiledMeat);
      }
    }

    const rawMilk = state.biome.stocks['milk'] ?? 0;
    if (rawMilk > 3) {
      const spoiledMilk = Math.floor(rawMilk * 0.25 * summerMult * granaryMult);
      if (spoiledMilk > 0) {
        state.biome.stocks['milk'] = Math.max(0, rawMilk - spoiledMilk);
      }
    }

    const rawBerries = state.biome.stocks['berries'] ?? 0;
    if (rawBerries > 8) {
      const spoiledBerries = Math.floor(rawBerries * 0.12 * summerMult * granaryMult);
      if (spoiledBerries > 0) {
        state.biome.stocks['berries'] = Math.max(0, rawBerries - spoiledBerries);
      }
    }
  }

  // Psucie się nietrwałych potraw w wspólnym magazynie (konserwowane jedzenie nie psuje się)
  const maxFreshTicks = hasGranary ? 18 : 9;
  for (let i = state.biome.communalStore.length - 1; i >= 0; i--) {
    const item = state.biome.communalStore[i]!;
    const isPerishableFood =
      (item.efficiency.foodValue > 0 || item.properties.edibility > 0) &&
      !item.traits.includes('preserved_food') &&
      !item.traits.includes('grain');
    if (isPerishableFood) {
      item.ageTicks = (item.ageTicks ?? 0) + 1;
      if (item.ageTicks >= maxFreshTicks) {
        removeStoreAt(state, i, cache);
      }
    }
  }

  if (state.biome.activeFireTicks === 0) {
    state.biome.campHeatLevel = 0;
  } else {
    state.biome.campHeatLevel = computeCampHeat(state, catalog, config, cache);
  }
}

