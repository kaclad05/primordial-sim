import type {
  AgentRole,
  AgentTrait,
  CauseOfDeath,
  DiplomaticStatus,
  Locale,
  Season,
  TechTier,
  TileBiome,
  WeatherType,
} from '../types';
import { EN_DICTIONARY } from './en';
import { getEnglishItemName } from './itemsEn';
import { PL_DICTIONARY } from './pl';
import type { UiDictionary } from './types';

export type { UiDictionary } from './types';
export { EN_DICTIONARY } from './en';
export { PL_DICTIONARY } from './pl';
export { ITEM_NAME_EN, getEnglishItemName } from './itemsEn';
export {
  DILEMMA_EN,
  DIRECTIVE_PRESET_EN,
  EPOCH_GOAL_EN,
  GAME_MODE_EN,
  localizeDilemma,
  localizeDirectivePreset,
  localizeEpochGoal,
  localizeGameMode,
} from './gameplayEn';

export function getDictionary(locale: Locale = 'pl'): UiDictionary {
  return locale === 'en' ? EN_DICTIONARY : PL_DICTIONARY;
}

export function getEraName(tier: TechTier, locale: Locale = 'pl'): string {
  return getDictionary(locale).eras[tier];
}

export function getSeasonName(season: Season, locale: Locale = 'pl'): string {
  return getDictionary(locale).seasons[season];
}

export function getWeatherName(weather: WeatherType, locale: Locale = 'pl'): string {
  return getDictionary(locale).weather[weather];
}

export function getRoleName(role: AgentRole, locale: Locale = 'pl'): string {
  return getDictionary(locale).roles[role];
}

export function getTraitName(trait: AgentTrait, locale: Locale = 'pl'): string {
  return getDictionary(locale).traits[trait];
}

export function getCauseOfDeathName(cause: CauseOfDeath, locale: Locale = 'pl'): string {
  return getDictionary(locale).causesOfDeath[cause];
}

export function getBiomeName(biome: TileBiome, locale: Locale = 'pl'): string {
  return getDictionary(locale).biomes[biome];
}

export function getDiplomacyName(status: DiplomaticStatus, locale: Locale = 'pl'): string {
  return getDictionary(locale).diplomacy[status];
}

export function getItemName(
  itemId: string,
  locale: Locale = 'pl',
  fallbackPl?: string,
): string {
  if (locale === 'en') {
    return getEnglishItemName(itemId);
  }
  return fallbackPl?.trim() || itemId.replace(/_/g, ' ');
}
