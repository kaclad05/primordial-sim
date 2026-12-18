import { getEnglishItemName } from '../i18n/itemsEn';
import type { CauseOfDeath, PhysicalAction, Season, TechTier } from '../types';
import { pickTemplate } from './polish';

export const SEASON_EN: Record<Season, string> = {
  spring: 'Spring',
  summer: 'Summer',
  autumn: 'Autumn',
  winter: 'Winter',
};

export const ERA_EN: Record<TechTier, string> = {
  0: 'Primordial Band (Tier 0)',
  1: 'Age of Stone & Fire (Tier 1)',
  2: 'Age of Ceramics (Tier 2)',
  3: 'Bronze Age (Tier 3)',
  4: 'Iron Age (Tier 4)',
  5: 'Classical Age (Tier 5)',
};

export const CAUSE_OF_DEATH_EN: Record<CauseOfDeath, string> = {
  starvation: 'Starvation & Famine',
  hypothermia: 'Frost & Hypothermia',
  old_age: 'Old Age',
  conflict: 'Bloody Feud',
  accident: 'Fatal Accident',
};

export function formatEnglishList(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0]!;
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

export function formatSoulsCount(count: number): string {
  return count === 1 ? 'one soul' : `${count} souls`;
}

const PL_TO_EN_INPUT: Record<string, string> = {
  patyk: 'stick',
  drewno: 'timber',
  'ostry kamień': 'sharp stone',
  krzemień: 'flint',
  'liana/włókno': 'plant fiber',
  glina: 'raw clay',
  jagody: 'wild berries',
  mięso: 'raw meat',
  skóra: 'raw hide',
  'ruda miedzi': 'copper ore',
  'ruda cyny': 'tin ore',
  'ruda żelaza': 'iron ore',
  węgiel: 'coal',
  kość: 'bone',
  'dzikie ziarno': 'wild grain',
  'piasek kwarcowy': 'quartz sand',
  zioła: 'medicinal herbs',
  mleko: 'fresh milk',
  hubka: 'dry tinder',
  ogień: 'hearth fire',
  'uformowana glina': 'shaped clay',
  'naczynie ceramiczne': 'fired pottery',
  'skórzane miechy': 'leather bellows',
  'piec hutniczy': 'kiln furnace',
  'węgiel drzewny': 'charcoal',
  mąka: 'stone-ground flour',
};

export function translateInputNameEn(namePl?: string): string {
  if (!namePl) return 'raw stone';
  const trimmed = namePl.trim().toLowerCase();
  if (PL_TO_EN_INPUT[trimmed]) return PL_TO_EN_INPUT[trimmed]!;
  return getEnglishItemName(trimmed);
}

export function formatCraftingActionEn(
  action: PhysicalAction | undefined,
  inputNamesPl: string[] | undefined,
  seed: string,
): string {
  const inputs = (inputNamesPl ?? []).map(translateInputNameEn);
  const a = inputs[0] ?? 'raw stone';
  const b = inputs[1] ?? a;

  switch (action) {
    case 'strike':
      return pickTemplate(seed, [
        `struck ${a} against ${b}`,
        `knapped ${a} with ${b}`,
      ]);
    case 'rub':
      return pickTemplate(seed, [
        `worked ${a} against ${b}`,
        `rubbed ${a} with ${b}`,
      ]);
    case 'bind':
      return pickTemplate(seed, [
        `bound ${a} to ${b}`,
        `lashed ${a} and ${b} together`,
      ]);
    case 'heat':
      return pickTemplate(seed, [
        `fired ${a} in the embers`,
        `hardened ${a} over the hearth`,
      ]);
    case 'cook':
      return pickTemplate(seed, [
        `prepared ${a} over the fire`,
        `roasted ${a} by the hearth`,
      ]);
    case 'smelt':
      return pickTemplate(seed, [
        `smelted ${a} in the kiln’s roar`,
        `drew molten metal from ${a}`,
      ]);
    default:
      return 'shaped raw materials with steady hands';
  }
}
