import type {
  Agent,
  BiomeResources,
  ChronicleEventMetadata,
  ChronicleEventType,
  EventImportance,
  Settlement,
  TileBiome,
  WorldMap,
  WorldState,
  WorldTile,
} from '../types';
import type { BalanceConfig } from './config';
import { SeededRNG } from './rng';
import { addStock, consumeStock } from './world';

const SETTLEMENT_NAMES = [
  'Grodzisko',
  'Kamienna Grań',
  'Leśna Polana',
  'Rzeczny Bród',
  'Słoneczna Dolina',
  'Żelazne Wzgórze',
  'Dębowy Ostrów',
  'Miedziana Kotlina',
];

function createEmptyBiome(startingStocks: Record<string, number>): BiomeResources {
  return {
    stocks: { ...startingStocks },
    communalStore: [],
    activeFireTicks: 0,
    campHeatLevel: 0,
    shelterCount: 0,
    hasKiln: false,
    plantedCrops: 0,
    granaryCount: 0,
    stoneBuildingCount: 0,
    cartCount: 0,
    hasWrittenRecords: false,
    livestockCount: 0,
    cropCareBonus: 0,
  };
}

/**
 * Generuje deterministyczną mapę 2D (domyślnie 20×20) z płynnymi regionami biomów.
 */
export function generateWorldMap(rng: SeededRNG, width = 20, height = 20): WorldMap {
  const tiles: WorldTile[] = [];
  const riverX = rng.int(5, width - 6);
  const mountainCenterX = rng.int(2, width - 3);
  const mountainCenterY = rng.int(2, Math.floor(height / 2) - 1);

  for (let y = 0; y < height; y++) {
    const riverWiggle = riverX + Math.round(Math.sin(y * 0.45) * 1.5);
    for (let x = 0; x < width; x++) {
      const distMountain = Math.hypot(x - mountainCenterX, y - mountainCenterY);
      const distRiver = Math.abs(x - riverWiggle);

      let biome: TileBiome = 'plains';
      let fertility = rng.range(0.75, 1.0);
      let woodDensity = rng.range(0.4, 0.7);
      let oreRichness = rng.range(0.2, 0.45);
      let sandRichness = rng.range(0.2, 0.4);
      let wildlifeDensity = rng.range(0.75, 1.1);

      if (distRiver <= 0.8) {
        biome = 'river';
        fertility = rng.range(1.1, 1.4);
        woodDensity = rng.range(0.6, 0.85);
        sandRichness = rng.range(0.8, 1.2);
        wildlifeDensity = rng.range(0.85, 1.2);
      } else if (distMountain <= 3.2) {
        biome = 'mountains';
        fertility = rng.range(0.3, 0.55);
        woodDensity = rng.range(0.25, 0.5);
        oreRichness = rng.range(1.1, 1.5);
        wildlifeDensity = rng.range(0.35, 0.65);
      } else if (distMountain <= 5.5 || rng.chance(0.18)) {
        biome = 'hills';
        fertility = rng.range(0.6, 0.85);
        woodDensity = rng.range(0.5, 0.75);
        oreRichness = rng.range(0.75, 1.15);
        wildlifeDensity = rng.range(0.65, 0.95);
      } else if (rng.chance(0.42)) {
        biome = 'forest';
        fertility = rng.range(0.8, 1.05);
        woodDensity = rng.range(1.0, 1.35);
        wildlifeDensity = rng.range(1.0, 1.4);
      }

      const roundedFertility = Math.round(fertility * 100) / 100;
      tiles.push({
        x,
        y,
        biome,
        fertility: roundedFertility,
        woodDensity: Math.round(woodDensity * 100) / 100,
        oreRichness: Math.round(oreRichness * 100) / 100,
        sandRichness: Math.round(sandRichness * 100) / 100,
        wildlifeDensity: Math.round(wildlifeDensity * 100) / 100,
        soilHealth: roundedFertility,
      });
    }
  }

  return { width, height, tiles };
}

export function getTileAt(map: WorldMap, x: number, y: number): WorldTile | undefined {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return undefined;
  return map.tiles[y * map.width + x];
}

export function initializeWorldSettlements(
  state: WorldState,
  _rng: SeededRNG,
  config: BalanceConfig,
): void {
  const mapRng = new SeededRNG(`${state.seed}:map`);
  const map = generateWorldMap(mapRng, 20, 20);
  state.map = map;

  // Znajdź żyzne pole dla Osady Głównej (river / plains / forest)
  const fertileTiles = map.tiles.filter(
    (t) => t.biome === 'river' || t.biome === 'plains' || t.biome === 'forest',
  );
  const homeTile = fertileTiles.length > 0 ? mapRng.pick(fertileTiles) : map.tiles[0]!;
  homeTile.settlementId = 'settlement-1';

  const mainSettlement: Settlement = {
    id: 'settlement-1',
    name: SETTLEMENT_NAMES[0]!,
    x: homeTile.x,
    y: homeTile.y,
    tileBiome: homeTile.biome,
    foundedYear: 1,
    biome: state.biome,
    highestTierReached: state.highestTierReached,
    relations: {},
    isAbandoned: false,
  };

  // Utwórz sąsiednie plemię w innym regionie (góry/wzgórza lub las) dla handlu i interakcji
  const distantTiles = map.tiles.filter(
    (t) =>
      !t.settlementId &&
      Math.hypot(t.x - homeTile.x, t.y - homeTile.y) >= 4 &&
      Math.hypot(t.x - homeTile.x, t.y - homeTile.y) <= 10 &&
      (t.biome === 'hills' || t.biome === 'forest' || t.biome === 'plains'),
  );
  const neighborTile = distantTiles.length > 0 ? mapRng.pick(distantTiles) : map.tiles[map.tiles.length - 1]!;
  neighborTile.settlementId = 'settlement-2';

  const neighborBiome = createEmptyBiome(config.startingStocks);
  if (neighborTile.biome === 'hills' || neighborTile.biome === 'mountains') {
    neighborBiome.stocks['copper_ore'] = 6;
    neighborBiome.stocks['tin_ore'] = 4;
  } else {
    neighborBiome.stocks['wild_grain'] = 6;
    neighborBiome.stocks['wood'] = 18;
  }

  const neighborSettlement: Settlement = {
    id: 'settlement-2',
    name: SETTLEMENT_NAMES[1]!,
    x: neighborTile.x,
    y: neighborTile.y,
    tileBiome: neighborTile.biome,
    foundedYear: 1,
    biome: neighborBiome,
    highestTierReached: 0,
    relations: { 'settlement-1': 15 },
    isAbandoned: false,
  };
  mainSettlement.relations['settlement-2'] = 15;

  state.settlements = [mainSettlement, neighborSettlement];

  // Przypisz wszystkich początkowych agentów do Osady Głównej (chyba że jest ich >= 10, wtedy 2 wędrowców zaczyna w sąsiedniej)
  for (const agent of state.population) {
    agent.settlementId = 'settlement-1';
  }
}

export function getMainSettlementTile(state: WorldState): WorldTile | undefined {
  if (!state.map || !state.settlements || state.settlements.length === 0) return undefined;
  const main = state.settlements[0]!;
  return getTileAt(state.map, main.x, main.y);
}

/**
 * Obsługuje migracje, zakładanie nowych obozów na mapie 2D, handel między osadami,
 * wymianę wiedzy oraz okazjonalne najazdy w razie głodu i wrogich relacji.
 */
export function stepWorldMapAndSettlements(
  state: WorldState,
  rng: SeededRNG,
  config: BalanceConfig,
  emitEvent: (
    type: ChronicleEventType,
    importance: EventImportance,
    involvedAgents: string[],
    involvedAgentNames: string[],
    description: string,
    metadata?: ChronicleEventMetadata,
  ) => void,
): void {
  if (!state.map || !state.settlements || state.settlements.length === 0) return;

  const map = state.map;
  const settlements = state.settlements;
  const aliveAgents = state.population.filter((a) => a.status === 'alive');
  if (aliveAgents.length === 0) return;

  // Synchronizuj dane Osady Głównej
  const main = settlements[0]!;
  main.highestTierReached = state.highestTierReached;

  // 1. Pasywna produkcja w sąsiednich osadach zależna od biomu kafelka
  for (let i = 1; i < settlements.length; i++) {
    const s = settlements[i]!;
    if (s.isAbandoned) continue;
    const tile = getTileAt(map, s.x, s.y);
    if (!tile) continue;

    if (state.season !== 'winter' && rng.chance(0.55)) {
      addStock(s.biome === state.biome ? state : { ...state, biome: s.biome }, 'berries', Math.round(2 * tile.fertility), config);
      addStock({ ...state, biome: s.biome }, 'wild_grain', Math.round(1 * tile.fertility), config);
    }
    if (tile.oreRichness >= 0.7 && rng.chance(0.45)) {
      const ore = rng.pick(['copper_ore', 'tin_ore', 'iron_ore', 'coal']);
      addStock({ ...state, biome: s.biome }, ore, 1, config);
    }
    if (tile.woodDensity >= 0.8 && rng.chance(0.5)) {
      addStock({ ...state, biome: s.biome }, 'wood', 2, config);
    }
  }

  // 2. Zakładanie nowego obozu (migracja grupy przy przeludnieniu lub wyczerpaniu okolicy)
  const activeSettlements = settlements.filter((s) => !s.isAbandoned);
  const carryingCapacity =
    config.baseCarryingCapacity + state.biome.shelterCount * config.capacityPerShelter;
  const mainTile = getTileAt(map, main.x, main.y);
  const isEcologicallyDepleted =
    mainTile !== undefined &&
    ((mainTile.wildlifeDensity ?? 1) < 0.35 ||
      (mainTile.soilHealth ?? mainTile.fertility) < 0.45 ||
      mainTile.woodDensity < 0.25);

  const cartCount = state.biome.cartCount ?? 0;
  const migrationBonus = Math.min(0.2, cartCount * 0.1);
  const maxMigrationDist = 6 + Math.min(4, cartCount * 2);

  if (
    state.season === 'spring' &&
    activeSettlements.length < 6 &&
    ((aliveAgents.length >= Math.max(12, carryingCapacity - 1) && rng.chance(0.35 + migrationBonus)) ||
      (isEcologicallyDepleted && aliveAgents.length >= 7 && rng.chance(0.45 + migrationBonus)))
  ) {
    const source = main;
    const candidates = map.tiles.filter(
      (t) =>
        !t.settlementId &&
        Math.hypot(t.x - source.x, t.y - source.y) >= 2 &&
        Math.hypot(t.x - source.x, t.y - source.y) <= maxMigrationDist &&
        t.fertility >= 0.7,
    );

    if (candidates.length > 0) {
      candidates.sort((a, b) => b.fertility + b.oreRichness - (a.fertility + a.oreRichness));
      const targetTile = candidates[0]!;
      const newId = `settlement-${settlements.length + 1}`;
      const newName = SETTLEMENT_NAMES[settlements.length % SETTLEMENT_NAMES.length]!;
      targetTile.settlementId = newId;

      const pioneers = aliveAgents
        .filter((a) => a.age >= 17 && a.age <= 38)
        .slice(0, 3);
      for (const p of pioneers) {
        p.settlementId = newId;
      }

      const newBiome = createEmptyBiome({
        stick: 8,
        wood: 8,
        sharp_stone: 4,
        berries: 12,
        wild_grain: 4,
      });

      const newSettlement: Settlement = {
        id: newId,
        name: newName,
        x: targetTile.x,
        y: targetTile.y,
        tileBiome: targetTile.biome,
        foundedYear: state.year,
        biome: newBiome,
        highestTierReached: state.highestTierReached,
        relations: { [source.id]: 45 },
        isAbandoned: false,
      };
      source.relations[newId] = 45;
      settlements.push(newSettlement);

      emitEvent(
        'settlement_founded',
        4,
        pioneers.map((p) => p.id),
        pioneers.map((p) => p.name),
        `Grupa osadników założyła nowy obóz ${newName} na polu (${targetTile.x}, ${targetTile.y}, biom: ${targetTile.biome}).`,
        { populationAlive: aliveAgents.length },
      );
    }
  }

  // 3. Handel i wymiana między osadami (raz na sezon, jeśli nie trwa zamieć)
  if (state.weather !== 'blizzard' && activeSettlements.length >= 2 && rng.chance(0.4)) {
    const partner = rng.pick(activeSettlements.slice(1));
    const rel = main.relations[partner.id] ?? 0;

    if (rel >= -10) {
      // Wymiana nadwyżek: np. drewno/jagody za rudy/ziarno
      const partnerHasOre = (partner.biome.stocks['copper_ore'] ?? 0) >= 2 || (partner.biome.stocks['tin_ore'] ?? 0) >= 2;
      const mainHasWoodOrFood = (state.biome.stocks['wood'] ?? 0) >= 8 || (state.biome.stocks['berries'] ?? 0) >= 8;

      const cartBonus = Math.min(3, cartCount);
      if (partnerHasOre && mainHasWoodOrFood) {
        const oreId = (partner.biome.stocks['copper_ore'] ?? 0) >= 2 ? 'copper_ore' : 'tin_ore';
        const oreAmount = Math.min(partner.biome.stocks[oreId] ?? 0, 2 + cartBonus);
        consumeStock({ ...state, biome: partner.biome }, oreId, oreAmount);
        addStock(state, oreId, oreAmount, config);

        if ((state.biome.stocks['wood'] ?? 0) >= 8) {
          const woodAmount = Math.min(state.biome.stocks['wood'] ?? 0, 4 + cartBonus * 2);
          consumeStock(state, 'wood', woodAmount);
          addStock({ ...state, biome: partner.biome }, 'wood', woodAmount, config);
        } else {
          const berryAmount = Math.min(state.biome.stocks['berries'] ?? 0, 4 + cartBonus * 2);
          consumeStock(state, 'berries', berryAmount);
          addStock({ ...state, biome: partner.biome }, 'berries', berryAmount, config);
        }

        main.relations[partner.id] = Math.min(100, rel + 6);
        partner.relations[main.id] = Math.min(100, rel + 6);

        const cartNote = cartCount > 0 ? ' (wóz kołowy)' : '';
        emitEvent(
          'trade',
          3,
          [],
          [],
          `Karawana z osady ${partner.name} wymieniła zapasy z ${main.name} (${oreAmount} szt. rudy za drewno i żywność)${cartNote}.`,
          { populationAlive: aliveAgents.length },
        );
      } else if ((partner.biome.stocks['wild_grain'] ?? 0) >= 3 && (state.biome.stocks['sharp_stone'] ?? 0) >= 4) {
        const grainAmount = Math.min(partner.biome.stocks['wild_grain'] ?? 0, 3 + cartBonus);
        const stoneAmount = Math.min(state.biome.stocks['sharp_stone'] ?? 0, 2 + cartBonus);
        consumeStock({ ...state, biome: partner.biome }, 'wild_grain', grainAmount);
        addStock(state, 'wild_grain', grainAmount, config);
        consumeStock(state, 'sharp_stone', stoneAmount);
        addStock({ ...state, biome: partner.biome }, 'sharp_stone', stoneAmount, config);

        main.relations[partner.id] = Math.min(100, rel + 5);
        partner.relations[main.id] = Math.min(100, rel + 5);

        emitEvent(
          'trade',
          3,
          [],
          [],
          `Osady ${main.name} i ${partner.name} zawarły wymianę handlową (ziarno za krzemień i kamień).`,
          { populationAlive: aliveAgents.length },
        );
      }
    } else if (rel < -25 && rng.chance(0.25)) {
      // Najazd przy wrogich relacjach
      main.relations[partner.id] = Math.max(-100, rel - 5);
      emitEvent(
        'raid',
        4,
        [],
        [],
        `Napięcie między ${main.name} a ${partner.name} przerodziło się w graniczny najazd o zapasy.`,
        { populationAlive: aliveAgents.length },
      );
    }
  }
}
