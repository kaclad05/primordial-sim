import type {
  Agent,
  ChronicleEventMetadata,
  ChronicleEventType,
  EventImportance,
  WorldState,
} from '../types';
import type { SummaryTrackers } from './cache';
import type { SeededRNG } from './rng';
import { ensureAgentExperience, updateAgentRole } from './society';

/**
 * Oblicza współczynnik higieny i ochrony medycznej osady (0.0 – 0.85).
 * Chroni przed wybuchem oraz rozprzestrzenianiem epidemii:
 * - stone_building (lepsze warunki bytowe)
 * - ceramic_vessel (gotowanie i czysta woda)
 * - herbal_poultice / herbal_tea / herbs (medycyna ziołowa)
 */
export function computeSettlementHygiene(state: WorldState): number {
  const stoneBonus = Math.min(0.42, (state.biome.stoneBuildingCount ?? 0) * 0.14);
  const hasCeramic = state.biome.communalStore.some((i) => i.id === 'ceramic_vessel');
  const ceramicBonus = hasCeramic ? 0.14 : 0;

  const hasPoultice = state.biome.communalStore.some((i) => i.id === 'herbal_poultice');
  const hasTea = state.biome.communalStore.some((i) => i.id === 'herbal_tea');
  const herbsCount = state.biome.stocks['herbs'] ?? 0;

  let medicineBonus = 0;
  if (hasPoultice) medicineBonus += 0.14;
  if (hasTea) medicineBonus += 0.12;
  if (herbsCount >= 3) medicineBonus += 0.08;

  return Math.min(0.85, stoneBonus + ceramicBonus + medicineBonus);
}

function consumeMedicineItem(
  state: WorldState,
  healer: Agent,
  itemIds: string[],
): string | null {
  for (const id of itemIds) {
    const invIdx = healer.inventory.findIndex((i) => i.id === id);
    if (invIdx >= 0) {
      healer.inventory.splice(invIdx, 1);
      return id;
    }
    const storeIdx = state.biome.communalStore.findIndex((i) => i.id === id);
    if (storeIdx >= 0) {
      state.biome.communalStore.splice(storeIdx, 1);
      return id;
    }
  }
  return null;
}

/**
 * Zarządza chorobami, umiarkowanymi epidemiami zależnymi od zagęszczenia/kontaktów zewnętrznych
 * oraz leczeniem przy użyciu ziół, okładów i naparów.
 */
export function processEpidemicsAndHealth(
  state: WorldState,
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
  if (aliveAgents.length === 0) return;

  // Zbieranie dzikich ziół w ciepłych porach roku
  if (state.season !== 'winter' && state.tickInSeason === 1 && rng.chance(0.45)) {
    state.biome.stocks['herbs'] = Math.min(20, (state.biome.stocks['herbs'] ?? 0) + rng.int(1, 2));
  }

  const hygiene = computeSettlementHygiene(state);
  const crowdFactor = aliveAgents.length > 20 ? 2.2 : aliveAgents.length > 15 ? 1.6 : 1.0;
  const winterFactor = state.season === 'winter' || state.weather === 'rain' ? 1.35 : 0.75;
  const externalRisk = state.lastExternalContactEpidemicRisk ?? 0;
  state.lastExternalContactEpidemicRisk = 0;

  // 1. Umiarkowana epidemia w dużych osadach (>15 mieszkańców, Tier 3-5) lub po handlu/najeździe
  const isLargeOrTiered =
    aliveAgents.length > 15 || (state.highestTierReached >= 3 && aliveAgents.length >= 12);
  const epidemicChance =
    state.tickInSeason === 1 && (isLargeOrTiered || externalRisk > 0)
      ? Math.min(0.18, ((isLargeOrTiered ? 0.025 * crowdFactor : 0) + externalRisk) * (1 - hygiene * 0.85))
      : 0;

  if (epidemicChance > 0 && rng.chance(epidemicChance)) {
    const healthy = aliveAgents.filter((a) => !a.isSick);
    if (healthy.length >= 2) {
      const maxInfected = Math.max(2, Math.min(5, Math.ceil(aliveAgents.length * 0.22 * (1 - hygiene * 0.5))));
      const victims = rng.shuffle(healthy).slice(0, Math.min(healthy.length, maxInfected));
      for (const v of victims) {
        v.isSick = true;
        v.diseaseTicks = 1;
      }
      if (trackers) {
        trackers.epidemicsCount += 1;
      }
      const sourceNote =
        externalRisk > 0
          ? 'zawleczona przez przybyszów z zewnątrz'
          : 'wywołana zagęszczeniem osady';
      emitEvent(
        'epidemic',
        4,
        victims.map((v) => v.id),
        victims.map((v) => v.name),
        `W osadzie wybuchła zaraza (${sourceNote}) — zachorowało ${victims.length} mieszkańców.`,
        { populationAlive: aliveAgents.length },
      );
    }
  } else if (state.year >= 3 && state.tickInSeason === 1) {
    // Pojedyncze zachorowanie sezonowe
    const singleChance = 0.008 * crowdFactor * winterFactor * (1 - hygiene * 0.75);
    if (rng.chance(singleChance)) {
      const healthy = aliveAgents.filter((a) => !a.isSick);
      if (healthy.length > 0) {
        const patient = rng.pick(healthy);
        patient.isSick = true;
        patient.diseaseTicks = 1;
        emitEvent(
          'disease',
          3,
          [patient.id],
          [patient.name],
          `${patient.name} zapadł na gorączkę w osadzie.`,
          { populationAlive: aliveAgents.length },
        );
      }
    }
  }

  // 2. Zakażenia między chorymi i zdrowymi (ograniczane przez higienę)
  const sickAgents = aliveAgents.filter((a) => a.isSick);
  if (sickAgents.length === 0) return;

  if (sickAgents.length > 0 && aliveAgents.length > sickAgents.length) {
    const spreadChance = Math.min(0.22, sickAgents.length * 0.035 * crowdFactor) * (1 - hygiene);
    if (rng.chance(spreadChance)) {
      const target = rng.pick(aliveAgents.filter((a) => !a.isSick));
      if (target) {
        target.isSick = true;
        target.diseaseTicks = 1;
      }
    }
  }

  // 3. Leczenie przez zielarza/mentora: najpierw okłady i napary, potem surowe zioła
  const healer =
    aliveAgents.find((a) => !a.isSick && a.role === 'herbalist') ??
    aliveAgents.find((a) => !a.isSick && (a.traits.includes('mentor') || a.traits.includes('cooperative')));

  for (const patient of sickAgents) {
    patient.diseaseTicks = (patient.diseaseTicks ?? 0) + 1;

    if (healer) {
      const medId = consumeMedicineItem(state, healer, ['herbal_poultice', 'herbal_tea']);
      if (medId && rng.chance(0.85)) {
        patient.isSick = false;
        patient.diseaseTicks = 0;
        patient.health = Math.min(100, patient.health + 24);
        const exp = ensureAgentExperience(healer);
        exp.healing += 3;
        updateAgentRole(healer);

        const medName = medId === 'herbal_poultice' ? 'okładu z ziół' : 'naparu ziołowego';
        emitEvent(
          'healing',
          2,
          [healer.id, patient.id],
          [healer.name, patient.name],
          `${healer.name} użył ${medName} i wyleczył ${patient.name} z choroby.`,
          { populationAlive: aliveAgents.length },
        );
        continue;
      }

      if ((state.biome.stocks['herbs'] ?? 0) > 0 && rng.chance(0.65)) {
        state.biome.stocks['herbs'] = Math.max(0, (state.biome.stocks['herbs'] ?? 0) - 1);
        patient.isSick = false;
        patient.diseaseTicks = 0;
        patient.health = Math.min(100, patient.health + 15);
        const exp = ensureAgentExperience(healer);
        exp.healing += 2;
        updateAgentRole(healer);

        emitEvent(
          'healing',
          2,
          [healer.id, patient.id],
          [healer.name, patient.name],
          `${healer.name} sporządził napar z ziół i wyleczył ${patient.name} z choroby.`,
          { populationAlive: aliveAgents.length },
        );
        continue;
      }
    }

    // Przebieg choroby: umiarkowany spadek zdrowia i energii, z szansą na wyzdrowienie
    patient.health = Math.max(1, patient.health - (patient.traits.includes('resilient') ? 3 : 5));
    patient.energy = Math.max(0, patient.energy - 7);

    const recoveryChance = (patient.traits.includes('resilient') ? 0.35 : 0.24) + hygiene * 0.15;
    if ((patient.diseaseTicks ?? 0) >= 4 || rng.chance(recoveryChance)) {
      patient.isSick = false;
      patient.diseaseTicks = 0;
    }
  }
}
