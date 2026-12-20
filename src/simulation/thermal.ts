import type { Agent, ThermalReport, WorldState } from '../types';

/**
 * Computes realistic indoor thermal insulation and temperature for the settlement's shelters.
 * - Open air (no shelters): 0% insulation, indoor === outdoor.
 * - Basic bark/hide shelter (`shelter_structure`): ~38% insulation against wind & frost.
 * - Stone building (`stone_building`): ~72% insulation (strong thermal mass).
 * - Active hearth fire, kiln, and oil lamps add real radiant warmth inside insulated rooms.
 */
export function computeShelterThermalReport(state: WorldState): ThermalReport {
  const outdoorTemp = state.temperature;
  const shelters = state.biome.shelterCount ?? 0;
  const stoneBuildings = state.biome.stoneBuildingCount ?? 0;

  let shelterTier: ThermalReport['shelterTier'] = 'none';
  let insulation = 0;

  if (stoneBuildings > 0) {
    shelterTier = 'stone';
    insulation = Math.min(0.8, 0.68 + Math.min(3, stoneBuildings - 1) * 0.04);
  } else if (shelters > 0) {
    shelterTier = 'basic';
    insulation = Math.min(0.5, 0.36 + Math.min(4, shelters - 1) * 0.035);
  }

  // Real radiant heat bonus inside structures from discovered & active heat sources
  let heatBonus = 0;
  if (insulation > 0) {
    if (state.biome.activeFireTicks > 0) {
      heatBonus += Math.round((state.biome.campHeatLevel ?? 4) * (shelterTier === 'stone' ? 2.4 : 1.6));
    }
    if (state.biome.hasKiln) {
      heatBonus += shelterTier === 'stone' ? 5 : 3;
    }
    const hasLamp = state.biome.communalStore.some((i) => i.id === 'oil_lamp');
    if (hasLamp) {
      heatBonus += 2;
    }
  }

  // Blizzard increases effective wind chill outdoors
  const windChill = state.weather === 'blizzard' ? -6 : state.weather === 'frost' ? -2 : 0;
  const effectiveOutdoor = outdoorTemp + windChill;

  // Target equilibrium indoor temp: insulated room dampens extremes toward ~14–18°C
  const comfortableCore = 15;
  const rawIndoor =
    insulation > 0
      ? effectiveOutdoor + (comfortableCore - effectiveOutdoor) * insulation + heatBonus
      : effectiveOutdoor;

  const indoorTemp = Math.round(Math.max(effectiveOutdoor, Math.min(28, rawIndoor)));

  const report: ThermalReport = {
    outdoorTemp,
    indoorTemp,
    insulation: Math.round(insulation * 100) / 100,
    shelterTier,
    heatBonus,
  };
  state.biome.thermal = report;
  return report;
}

/**
 * Returns the actual ambient temperature felt by an agent depending on whether they are inside a shelter.
 */
export function getAgentAmbientTemperature(agent: Agent, state: WorldState): number {
  const cached = state.biome.thermal;
  const report =
    cached && cached.outdoorTemp === state.temperature
      ? cached
      : computeShelterThermalReport(state);
  if (agent.inShelter && report.insulation > 0) {
    return report.indoorTemp;
  }
  return report.outdoorTemp;
}
