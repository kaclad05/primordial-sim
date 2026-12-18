import type {
  Agent,
  ChronicleEventMetadata,
  ChronicleEventType,
  DiplomaticStatus,
  EventImportance,
  Settlement,
  WorldState,
} from '../types';
import type { SummaryTrackers } from './cache';
import type { BalanceConfig } from './config';
import type { SeededRNG } from './rng';
import { addStock, consumeStock } from './world';

function getDiplomaticStatus(a: Settlement, b: Settlement): DiplomaticStatus {
  if (b.vassalOfId === a.id) return 'vassal';
  return a.diplomacy?.[b.id] ?? 'neutral';
}

function setDiplomaticStatus(a: Settlement, b: Settlement, status: DiplomaticStatus): void {
  if (!a.diplomacy) a.diplomacy = {};
  if (!b.diplomacy) b.diplomacy = {};
  a.diplomacy[b.id] = status;
  b.diplomacy[a.id] = status;
}

/**
 * Rzadka dyfuzja technologii między odległymi osadami:
 * zachodzi wyłącznie wtedy, gdy obie osady posiadają archiwum lub wysłannika-mędrca (starszyznę).
 */
function tryRareTechDiffusion(
  state: WorldState,
  main: Settlement,
  partner: Settlement,
  aliveAgents: Agent[],
  rng: SeededRNG,
  emitEvent: (
    type: ChronicleEventType,
    importance: EventImportance,
    involvedAgents: string[],
    involvedAgentNames: string[],
    description: string,
    metadata?: ChronicleEventMetadata,
  ) => void,
  trackers?: SummaryTrackers,
): void {
  const mainHasArchiveOrEnvoy =
    Boolean(state.biome.hasWrittenRecords) ||
    (state.biome.archive?.length ?? 0) > 0 ||
    aliveAgents.some((a) => a.role === 'elder');
  const partnerHasArchiveOrEnvoy =
    Boolean(partner.biome.hasWrittenRecords) ||
    (partner.biome.archive?.length ?? 0) > 0 ||
    partner.highestTierReached >= 2;

  if (!mainHasArchiveOrEnvoy || !partnerHasArchiveOrEnvoy) return;
  if (!rng.chance(0.12)) return;

  if (!partner.knownRecipes) partner.knownRecipes = [];
  const mainKnown = state.discoveries.filter((d) => d.isCurrentlyKnown);

  // 1. Dyfuzja z Osady Głównej do osady sąsiedniej
  const transferableToPartner = mainKnown.filter((d) => !partner.knownRecipes!.includes(d.recipe.id));
  if (transferableToPartner.length > 0 && (partner.knownRecipes.length === 0 || rng.chance(0.5))) {
    const rec = rng.pick(transferableToPartner);
    partner.knownRecipes.push(rec.recipe.id);
    if (rec.tier > partner.highestTierReached) {
      partner.highestTierReached = rec.tier;
    }
    if (trackers) trackers.diffusedTechnologiesCount += 1;
    emitEvent(
      'tech_diffusion',
      3,
      [],
      [],
      `Wysłannicy i skrybowie przenieśli z ${main.name} do ${partner.name} wiedzę o wyrobie: ${rec.itemNamePl}.`,
      { itemId: rec.itemId, itemNamePl: rec.itemNamePl, tier: rec.tier, populationAlive: aliveAgents.length },
    );
    return;
  }

  // 2. Dyfuzja z osady sąsiedniej do Osady Głównej (jeśli partner zna recepturę nieznaną obecnie w głównej)
  const unknownInMain = state.discoveries.filter(
    (d) => !d.isCurrentlyKnown && partner.knownRecipes!.includes(d.recipe.id),
  );
  if (unknownInMain.length > 0) {
    const rec = rng.pick(unknownInMain);
    const scholar =
      aliveAgents.find((a) => a.role === 'elder') ??
      aliveAgents.find((a) => a.traits.includes('inventive')) ??
      aliveAgents[0];
    if (scholar && !scholar.knownRecipes.includes(rec.recipe.id)) {
      scholar.knownRecipes.push(rec.recipe.id);
      rec.isCurrentlyKnown = true;
      rec.rediscoveredCount += 1;
      if (trackers) trackers.diffusedTechnologiesCount += 1;
      emitEvent(
        'tech_diffusion',
        4,
        [scholar.id],
        [scholar.name],
        `Kupcy i uczeni z ${partner.name} przywieźli do ${main.name} zapomnianą sztukę: ${rec.itemNamePl} (uczył się ${scholar.name}).`,
        { itemId: rec.itemId, itemNamePl: rec.itemNamePl, tier: rec.tier, populationAlive: aliveAgents.length },
      );
    }
  }
}

/**
 * Pełna geopolityka, stałe szlaki handlowe (specjalizacja biomów + wóz kołowy),
 * sojusze, pakty o nieagresji, trybuty, podboje i rzadka dyfuzja wiedzy.
 */
export function processDiplomacyAndTrade(
  state: WorldState,
  main: Settlement,
  activeSettlements: Settlement[],
  aliveAgents: Agent[],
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
  trackers?: SummaryTrackers,
): void {
  const neighbors = activeSettlements.slice(1);
  if (neighbors.length === 0) return;

  // 1. Daniny z osad podbitych / wasalnych
  for (const vassal of neighbors) {
    if (vassal.vassalOfId !== main.id) continue;
    if (rng.chance(0.45)) {
      const tributeOre = (vassal.biome.stocks['copper_ore'] ?? 0) >= 2;
      if (tributeOre) {
        consumeStock({ ...state, biome: vassal.biome }, 'copper_ore', 2);
        addStock(state, 'copper_ore', 2, config);
      } else if ((vassal.biome.stocks['wild_grain'] ?? 0) >= 2) {
        consumeStock({ ...state, biome: vassal.biome }, 'wild_grain', 2);
        addStock(state, 'wild_grain', 2, config);
      } else if ((vassal.biome.stocks['wood'] ?? 0) >= 3) {
        consumeStock({ ...state, biome: vassal.biome }, 'wood', 3);
        addStock(state, 'wood', 3, config);
      }
    }
  }

  if (state.weather === 'blizzard') return;

  const partner = rng.pick(neighbors);
  const rel = main.relations[partner.id] ?? 0;
  const status = getDiplomaticStatus(main, partner);
  const cartCount = state.biome.cartCount ?? 0;
  const cartBonus = Math.min(3, cartCount);

  // 2. Kształtowanie długofalowych traktatów (pakt o nieagresji, sojusz)
  if (status === 'neutral' && rel >= 20 && rng.chance(0.35)) {
    setDiplomaticStatus(main, partner, 'non_aggression');
    if (trackers) trackers.treatiesCount += 1;
    emitEvent(
      'diplomacy',
      3,
      [],
      [],
      `Osady ${main.name} i ${partner.name} zawarły pakt o nieagresji, otwierając bezpieczne szlaki.`,
      { populationAlive: aliveAgents.length },
    );
  } else if (status === 'non_aggression' && rel >= 50 && rng.chance(0.3)) {
    setDiplomaticStatus(main, partner, 'alliance');
    if (trackers) trackers.treatiesCount += 1;
    emitEvent(
      'diplomacy',
      4,
      [],
      [],
      `Starszyzny ${main.name} i ${partner.name} przypieczętowały trwały sojusz handlowy i obronny.`,
      { populationAlive: aliveAgents.length },
    );
  }

  // 3. Stałe szlaki handlowe i specjalizacja regionalna
  const tradeChance = status === 'alliance' ? 0.65 : status === 'non_aggression' ? 0.52 : 0.4;
  if (rel >= -10 && rng.chance(tradeChance)) {
    const allianceBonus = status === 'alliance' ? 1 : 0;
    const totalBonus = cartBonus + allianceBonus;

    const partnerHasOre =
      (partner.biome.stocks['copper_ore'] ?? 0) >= 2 ||
      (partner.biome.stocks['tin_ore'] ?? 0) >= 2 ||
      (partner.biome.stocks['iron_ore'] ?? 0) >= 2;
    const mainHasWoodOrFood =
      (state.biome.stocks['wood'] ?? 0) >= 8 || (state.biome.stocks['berries'] ?? 0) >= 8;

    let traded = false;
    if (partnerHasOre && mainHasWoodOrFood) {
      const oreId =
        (partner.biome.stocks['iron_ore'] ?? 0) >= 2
          ? 'iron_ore'
          : (partner.biome.stocks['copper_ore'] ?? 0) >= 2
            ? 'copper_ore'
            : 'tin_ore';
      const oreAmount = Math.min(partner.biome.stocks[oreId] ?? 0, 2 + totalBonus);
      consumeStock({ ...state, biome: partner.biome }, oreId, oreAmount);
      addStock(state, oreId, oreAmount, config);

      if ((state.biome.stocks['wood'] ?? 0) >= 8) {
        const woodAmount = Math.min(state.biome.stocks['wood'] ?? 0, 4 + totalBonus * 2);
        consumeStock(state, 'wood', woodAmount);
        addStock({ ...state, biome: partner.biome }, 'wood', woodAmount, config);
      } else {
        const berryAmount = Math.min(state.biome.stocks['berries'] ?? 0, 4 + totalBonus * 2);
        consumeStock(state, 'berries', berryAmount);
        addStock({ ...state, biome: partner.biome }, 'berries', berryAmount, config);
      }

      main.relations[partner.id] = Math.min(100, rel + 6);
      partner.relations[main.id] = Math.min(100, rel + 6);
      traded = true;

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
      const grainAmount = Math.min(partner.biome.stocks['wild_grain'] ?? 0, 3 + totalBonus);
      const stoneAmount = Math.min(state.biome.stocks['sharp_stone'] ?? 0, 2 + totalBonus);
      consumeStock({ ...state, biome: partner.biome }, 'wild_grain', grainAmount);
      addStock(state, 'wild_grain', grainAmount, config);
      consumeStock(state, 'sharp_stone', stoneAmount);
      addStock({ ...state, biome: partner.biome }, 'sharp_stone', stoneAmount, config);

      main.relations[partner.id] = Math.min(100, rel + 5);
      partner.relations[main.id] = Math.min(100, rel + 5);
      traded = true;

      emitEvent(
        'trade',
        3,
        [],
        [],
        `Osady ${main.name} i ${partner.name} zawarły wymianę handlową (ziarno za krzemień i kamień).`,
        { populationAlive: aliveAgents.length },
      );
    }

    if (traded) {
      if (rng.chance(0.08)) {
        state.lastExternalContactEpidemicRisk = Math.max(state.lastExternalContactEpidemicRisk ?? 0, 0.04);
      }
      tryRareTechDiffusion(state, main, partner, aliveAgents, rng, emitEvent, trackers);
    }
    return;
  }

  // 4. Trybut za pokój przy napiętych relacjach
  if (rel <= -10 && rel > -35 && status !== 'vassal' && rng.chance(0.28)) {
    const tributePaid =
      (state.biome.stocks['berries'] ?? 0) >= 4
        ? (() => {
            consumeStock(state, 'berries', 4);
            addStock({ ...state, biome: partner.biome }, 'berries', 4, config);
            return true;
          })()
        : (state.biome.stocks['wood'] ?? 0) >= 5
          ? (() => {
              consumeStock(state, 'wood', 5);
              addStock({ ...state, biome: partner.biome }, 'wood', 5, config);
              return true;
            })()
          : false;

    if (tributePaid) {
      setDiplomaticStatus(main, partner, 'tribute');
      main.relations[partner.id] = Math.min(100, rel + 10);
      partner.relations[main.id] = Math.min(100, rel + 10);
      if (trackers) trackers.treatiesCount += 1;
      emitEvent(
        'diplomacy',
        3,
        [],
        [],
        `${main.name} przekazała osadzie ${partner.name} trybut w zapasach, zażegnując groźbę najazdu.`,
        { populationAlive: aliveAgents.length },
      );
    }
    return;
  }

  // 5. Najazd i podbój przy głębokiej wrogości (blokowane przez pakt o nieagresji / sojusz)
  if (rel < -35 && status !== 'non_aggression' && status !== 'alliance' && status !== 'vassal' && rng.chance(0.25)) {
    state.lastExternalContactEpidemicRisk = Math.max(state.lastExternalContactEpidemicRisk ?? 0, 0.07);

    const canConquer = aliveAgents.length >= 10 && state.highestTierReached >= 3 && rng.chance(0.35);
    if (canConquer) {
      partner.vassalOfId = main.id;
      setDiplomaticStatus(main, partner, 'vassal');
      main.relations[partner.id] = -20;
      partner.relations[main.id] = -20;

      const spoilsOre = Math.min(partner.biome.stocks['copper_ore'] ?? 0, 4);
      if (spoilsOre > 0) {
        consumeStock({ ...state, biome: partner.biome }, 'copper_ore', spoilsOre);
        addStock(state, 'copper_ore', spoilsOre, config);
      }
      if (trackers) trackers.conquestsCount += 1;
      emitEvent(
        'conquest',
        5,
        [],
        [],
        `Wojownicy z ${main.name} pokonali siły ${partner.name} i podporządkowali ją jako osadę trybutarną!`,
        { populationAlive: aliveAgents.length },
      );
    } else {
      main.relations[partner.id] = Math.max(-100, rel - 5);
      setDiplomaticStatus(main, partner, 'hostile');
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
