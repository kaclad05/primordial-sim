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
  // Time & population (15 days/season × 4 phases/day = 60 ticks/season, 240 ticks/year)
  ticksPerSeason: 60,
  defaultInitialPopulation: 8,
  startingAgeMin: 17,
  startingAgeMax: 33,
  startingCuriosityMin: 3,
  startingCuriosityMax: 9,

  // Starting stocks around camp (pure Stone Age start; ores and coal must be mined)
  startingStocks: {
    stick: 36,
    wood: 40,
    sharp_stone: 8,
    flint: 8,
    vine: 12,
    clay: 6,
    berries: 64,
  },
  stockCaps: {
    stick: 200,
    wood: 220,
    sharp_stone: 90,
    flint: 80,
    vine: 110,
    clay: 100,
    berries: 140,
    meat: 90,
    hide: 48,
    coal: 90,
    copper_ore: 60,
    tin_ore: 50,
    iron_ore: 50,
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
  fireDurationPerLight: 14,
  fireDurationPerFuel: 10,
  baseCampfireHeat: 5.0,
  fueledCampfireHeat: 5.5,
  kilnWoodHeat: 8.0,
  kilnCarbonHeat: 10.0,
  highHeatFuelThreshold: 7.0,

  // Physiology & vitals
  // hunger: 0 = full, 100 = starvation death
  // warmth: 100 = warm, 0 = hypothermia death
  // energy: 100 = rested, 0 = exhausted
  baseHungerGainPerTick: 3.5,
  activeHungerBonus: 1.2,
  restingHungerReduction: 1.8,
  starvationThreshold: 85,
  severeStarvationDamage: 7,
  criticalStarvationDamage: 20,
  comfortTemperature: 16,
  coldLossMultiplier: 0.35,
  warmthRecoveryWarmTemp: 15,
  firePassiveWarmthBonus: 6.0,
  fireWarmUpRecovery: 30,
  fireExposureMitigation: 0.55,
  maxShelterMitigation: 0.5,
  garmentWarmthMultiplier: 0.55,
  hypothermiaThreshold: 19,
  hypothermiaDamage: 7,
  lethalHypothermiaDamage: 20,
  restEnergyRecovery: 38,
  restHealthRecovery: 6,
  naturalHealthRecovery: 3.0,
  fallbackBerriesFoodValue: 28,

  // Gathering, hunting & mining
  forageBaseYield: 2,
  huntBaseSuccessChance: 0.38,
  huntWinterMultiplier: 0.72,
  huntCooperationBonus: 0.22,
  mineBaseYield: 1,
  deepOreMiningEfficiencyThreshold: 2.0,
  huntAccidentChance: 0.002,
  mineAccidentChance: 0.0015,

  // Experimentation & knowledge
  experimentBaseChance: 0.055,
  inventiveExperimentBonus: 8,
  winterColdDesperationTemp: 2,
  winterColdDesperationBonus: 28,
  knowledgeTransmissionBase: 0.22,
  knowledgeTierDecay: 1.75,
  mentorTransmissionBonus: 0.14,
  maxObserversPerCraft: 3,

  // Aging, birth & social conflict
  oldAgeStart: 50,
  oldAgeMid: 59,
  oldAgeHigh: 68,
  oldAgeLowTickDeathChance: 0.0004,
  oldAgeMidTickDeathChance: 0.0014,
  oldAgeHighTickDeathChance: 0.0038,
  fertileMinAge: 17,
  fertileMaxAgeFemale: 45,
  fertileMaxAgeMale: 48,
  birthBaseChancePerSeason: 0.25,
  birthMaxHunger: 52,
  birthMinWarmth: 48,
  baseCarryingCapacity: 11,
  capacityPerShelter: 3,
  conflictHungerThreshold: 66,
  conflictBaseChance: 0.08,
  conflictDamageMin: 12,
  conflictDamageMax: 26,

  // Archives, winter rituals & schisms
  archiveDecayClayPerYear: 1,
  archiveDecayLeatherPerYear: 2,
  winterRitualMinPop: 2,
  winterRitualRelationshipGain: 6,
  winterRitualVigilRelationshipGain: 3,
  schismMinPop: 5,
  schismCooldownTicks: 960,
  schismBaseChance: 0.12,
};
