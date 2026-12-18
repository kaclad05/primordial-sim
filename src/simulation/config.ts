import type { Season, WeatherType } from '../types';

export interface WeatherDistribution {
  weather: WeatherType;
  weight: number;
  tempDelta: number;
}

export interface BalanceConfig {
  // Time & population
  ticksPerSeason: number;
  defaultInitialPopulation: number;
  startingAgeMin: number;
  startingAgeMax: number;
  startingCuriosityMin: number;
  startingCuriosityMax: number;

  // Starting stocks
  startingStocks: Record<string, number>;
  stockCaps: Record<string, number>;
  defaultStockCap: number;
  communalStoreCap: number;

  // Seasons & weather
  seasonBaseTemperatures: Record<Season, number>;
  weatherBySeason: Record<Season, WeatherDistribution[]>;
  temperatureJitter: number;

  // Fire & kiln physics
  fireDurationPerLight: number;
  fireDurationPerFuel: number;
  baseCampfireHeat: number;
  fueledCampfireHeat: number;
  kilnWoodHeat: number;
  kilnCarbonHeat: number;
  highHeatFuelThreshold: number;

  // Physiology & vitals
  baseHungerGainPerTick: number;
  activeHungerBonus: number;
  restingHungerReduction: number;
  starvationThreshold: number;
  criticalStarvationDamage: number;
  severeStarvationDamage: number;
  comfortTemperature: number;
  coldLossMultiplier: number;
  warmthRecoveryWarmTemp: number;
  firePassiveWarmthBonus: number;
  fireWarmUpRecovery: number;
  fireExposureMitigation: number;
  maxShelterMitigation: number;
  garmentWarmthMultiplier: number;
  hypothermiaThreshold: number;
  hypothermiaDamage: number;
  lethalHypothermiaDamage: number;
  restEnergyRecovery: number;
  restHealthRecovery: number;
  naturalHealthRecovery: number;
  fallbackBerriesFoodValue: number;

  // Gathering, hunting & mining
  forageBaseYield: number;
  huntBaseSuccessChance: number;
  huntWinterMultiplier: number;
  huntCooperationBonus: number;
  mineBaseYield: number;
  deepOreMiningEfficiencyThreshold: number;
  huntAccidentChance: number;
  mineAccidentChance: number;

  // Experimentation & knowledge
  experimentBaseChance: number;
  inventiveExperimentBonus: number;
  winterColdDesperationTemp: number;
  winterColdDesperationBonus: number;
  knowledgeTransmissionBase: number;
  knowledgeTierDecay: number;
  mentorTransmissionBonus: number;
  maxObserversPerCraft: number;

  // Aging, birth & social conflict
  oldAgeStart: number;
  oldAgeMid: number;
  oldAgeHigh: number;
  oldAgeLowTickDeathChance: number;
  oldAgeMidTickDeathChance: number;
  oldAgeHighTickDeathChance: number;
  fertileMinAge: number;
  fertileMaxAgeFemale: number;
  fertileMaxAgeMale: number;
  birthBaseChancePerSeason: number;
  birthMaxHunger: number;
  birthMinWarmth: number;
  baseCarryingCapacity: number;
  capacityPerShelter: number;
  conflictHungerThreshold: number;
  conflictBaseChance: number;
  conflictDamageMin: number;
  conflictDamageMax: number;

  // Archives, winter rituals & schisms
  archiveDecayClayPerYear: number;
  archiveDecayLeatherPerYear: number;
  winterRitualMinPop: number;
  winterRitualRelationshipGain: number;
  winterRitualVigilRelationshipGain: number;
  schismMinPop: number;
  schismCooldownTicks: number;
  schismBaseChance: number;
}

export const BALANCE_CONFIG: BalanceConfig = {
  // Time & population (macro simulation scale; realtime UI uses 288 micro-ticks/day)
  ticksPerSeason: 3,
  defaultInitialPopulation: 8,
  startingAgeMin: 17,
  startingAgeMax: 33,
  startingCuriosityMin: 3,
  startingCuriosityMax: 9,

  // Starting stocks around camp (pure Stone Age start; ores and coal must be mined)
  startingStocks: {
    stick: 14,
    wood: 14,
    sharp_stone: 6,
    flint: 6,
    vine: 8,
    clay: 4,
    berries: 26,
  },
  stockCaps: {
    stick: 140,
    wood: 130,
    sharp_stone: 90,
    flint: 80,
    vine: 90,
    clay: 100,
    berries: 60,
    meat: 28,
    hide: 36,
    coal: 70,
    copper_ore: 50,
    tin_ore: 45,
    iron_ore: 45,
  },
  defaultStockCap: 100,
  communalStoreCap: 45,

  // Seasons & weather
  seasonBaseTemperatures: {
    spring: 12,
    summer: 23,
    autumn: 7,
    winter: -8,
  },
  weatherBySeason: {
    spring: [
      { weather: 'clear', weight: 60, tempDelta: 0 },
      { weather: 'rain', weight: 32, tempDelta: -2 },
      { weather: 'frost', weight: 8, tempDelta: -8 },
    ],
    summer: [
      { weather: 'clear', weight: 50, tempDelta: 0 },
      { weather: 'heatwave', weight: 18, tempDelta: 10 },
      { weather: 'drought', weight: 18, tempDelta: 6 },
      { weather: 'rain', weight: 14, tempDelta: -3 },
    ],
    autumn: [
      { weather: 'clear', weight: 44, tempDelta: 0 },
      { weather: 'rain', weight: 32, tempDelta: -2 },
      { weather: 'frost', weight: 24, tempDelta: -7 },
    ],
    winter: [
      { weather: 'clear', weight: 28, tempDelta: 0 },
      { weather: 'frost', weight: 44, tempDelta: -7 },
      { weather: 'blizzard', weight: 28, tempDelta: -12 },
    ],
  },
  temperatureJitter: 2,

  // Fire & kiln physics
  fireDurationPerLight: 5,
  fireDurationPerFuel: 3,
  baseCampfireHeat: 5.0,
  fueledCampfireHeat: 5.5,
  kilnWoodHeat: 8.0,
  kilnCarbonHeat: 10.0,
  highHeatFuelThreshold: 7.0,

  // Physiology & vitals
  // hunger: 0 = full, 100 = starvation death
  // warmth: 100 = warm, 0 = hypothermia death
  // energy: 100 = rested, 0 = exhausted
  baseHungerGainPerTick: 11.1,
  activeHungerBonus: 1.9,
  restingHungerReduction: 2.0,
  starvationThreshold: 85,
  severeStarvationDamage: 16,
  criticalStarvationDamage: 44,
  comfortTemperature: 16,
  coldLossMultiplier: 1.04,
  warmthRecoveryWarmTemp: 15,
  firePassiveWarmthBonus: 5.0,
  fireWarmUpRecovery: 26,
  fireExposureMitigation: 0.42,
  maxShelterMitigation: 0.38,
  garmentWarmthMultiplier: 0.45,
  hypothermiaThreshold: 19,
  hypothermiaDamage: 16,
  lethalHypothermiaDamage: 44,
  restEnergyRecovery: 34,
  restHealthRecovery: 8,
  naturalHealthRecovery: 4.0,
  fallbackBerriesFoodValue: 20,

  // Gathering, hunting & mining
  forageBaseYield: 1,
  huntBaseSuccessChance: 0.35,
  huntWinterMultiplier: 0.55,
  huntCooperationBonus: 0.22,
  mineBaseYield: 1,
  deepOreMiningEfficiencyThreshold: 2.0,
  huntAccidentChance: 0.016,
  mineAccidentChance: 0.013,

  // Experimentation & knowledge
  experimentBaseChance: 0.055,
  inventiveExperimentBonus: 8,
  winterColdDesperationTemp: 2,
  winterColdDesperationBonus: 26,
  knowledgeTransmissionBase: 0.22,
  knowledgeTierDecay: 1.75,
  mentorTransmissionBonus: 0.14,
  maxObserversPerCraft: 3,

  // Aging, birth & social conflict
  oldAgeStart: 50,
  oldAgeMid: 59,
  oldAgeHigh: 68,
  oldAgeLowTickDeathChance: 0.008,
  oldAgeMidTickDeathChance: 0.028,
  oldAgeHighTickDeathChance: 0.075,
  fertileMinAge: 17,
  fertileMaxAgeFemale: 45,
  fertileMaxAgeMale: 48,
  birthBaseChancePerSeason: 0.25,
  birthMaxHunger: 52,
  birthMinWarmth: 48,
  baseCarryingCapacity: 11,
  capacityPerShelter: 3,
  conflictHungerThreshold: 66,
  conflictBaseChance: 0.28,
  conflictDamageMin: 18,
  conflictDamageMax: 38,

  // Archives, winter rituals & schisms
  archiveDecayClayPerYear: 1,
  archiveDecayLeatherPerYear: 2,
  winterRitualMinPop: 2,
  winterRitualRelationshipGain: 6,
  winterRitualVigilRelationshipGain: 3,
  schismMinPop: 5,
  schismCooldownTicks: 48,
  schismBaseChance: 0.12,
};
