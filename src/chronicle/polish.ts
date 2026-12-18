import type { CauseOfDeath, PhysicalAction, Season, TechTier } from '../types';
import { declinePolishMaterial } from './polishDeclension';

export { declinePolishMaterial, type NounForms } from './polishDeclension';

export const SEASON_PL: Record<Season, string> = {
  spring: 'Wiosna',
  summer: 'Lato',
  autumn: 'Jesień',
  winter: 'Zima',
};

export const SEASON_ADVERB_PL: Record<Season, string> = {
  spring: 'wiosną',
  summer: 'latem',
  autumn: 'jesienią',
  winter: 'zimą',
};

export const SEASON_ORDER: Record<Season, number> = {
  spring: 0,
  summer: 1,
  autumn: 2,
  winter: 3,
};

export const CAUSE_OF_DEATH_PL: Record<CauseOfDeath, string> = {
  starvation: 'Głód i niedostatek',
  hypothermia: 'Mróz i wychłodzenie',
  old_age: 'Podeszły wiek',
  conflict: 'Krwawy spór / walka o żywność',
  accident: 'Nieszczęśliwy wypadek',
};

export const ERA_NAME_PL: Record<TechTier, string> = {
  0: 'Epoka Pierwotna',
  1: 'Epoka Kamienia i Ognia',
  2: 'Epoka Ceramiki',
  3: 'Epoka Brązu',
  4: 'Epoka Żelaza',
  5: 'Epoka Klasyczna',
};

export function getSeasonNamePl(season: Season): string {
  return SEASON_PL[season];
}

export function getCauseOfDeathLabel(cause: CauseOfDeath): string {
  return CAUSE_OF_DEATH_PL[cause];
}

export function getEraNamePl(tier: TechTier): string {
  return ERA_NAME_PL[tier];
}

export function hashString(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function pickTemplate<T>(seedKey: string, templates: readonly T[]): T {
  const index = hashString(seedKey) % templates.length;
  return templates[index];
}

const MALE_NAMES_ENDING_IN_A = new Set([
  'kuba',
  'barnaba',
  'jarema',
  'dyzma',
  'zawisza',
  'kosma',
  'bonifacy',
  'mieszko',
]);

export function isFemalePolishName(name: string): boolean {
  const firstToken = name.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  if (!firstToken) return false;
  if (MALE_NAMES_ENDING_IN_A.has(firstToken)) return false;
  return firstToken.endsWith('a');
}

export function verbPast(name: string, maleForm: string, femaleForm: string): string {
  return isFemalePolishName(name) ? femaleForm : maleForm;
}

export function pluralizePl(
  count: number,
  singular: string,
  plural234: string,
  plural5plus: string,
): string {
  const abs = Math.abs(Math.trunc(count));
  if (abs === 1) return singular;
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return plural234;
  }
  return plural5plus;
}

export function formatPeopleAcc(count: number): string {
  return `${count} ${pluralizePl(count, 'osobę', 'osoby', 'osób')}`;
}

export function formatPeopleNom(count: number): string {
  return `${count} ${pluralizePl(count, 'osoba', 'osoby', 'osób')}`;
}

export function formatResidentsGen(count: number): string {
  return `${count} ${pluralizePl(count, 'mieszkańca', 'mieszkańców', 'mieszkańców')}`;
}

export function formatChildrenAcc(count: number): string {
  return `${count} ${pluralizePl(count, 'dziecko', 'dzieci', 'dzieci')}`;
}

export function formatPolishList(items: readonly string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} i ${items[1]}`;
  return `${items.slice(0, -1).join(', ')} i ${items[items.length - 1]}`;
}

function withInstrPrep(instrPhrase: string): string {
  const lower = instrPhrase.trim().toLowerCase();
  if (/^(szn|sk|sp|st|sm|sl|ś|z[bcdfghjklmnprstvwz]|w[sz])/.test(lower)) {
    return `ze ${instrPhrase}`;
  }
  return `z ${instrPhrase}`;
}

export function formatCraftingActionPl(
  actorName: string,
  action: PhysicalAction | undefined,
  inputs: readonly string[] | undefined,
  variantKey: string,
): string {
  const cleanInputs = (inputs ?? []).map((s) => s.trim()).filter(Boolean);
  const female = isFemalePolishName(actorName);
  const verb = (male: string, fem: string): string => (female ? fem : male);

  if (cleanInputs.length === 0) {
    switch (action) {
      case 'strike':
        return verb('rozłupał surowy kamień', 'rozłupała surowy kamień');
      case 'rub':
        return verb('skrzesał iskry tarciem', 'skrzesała iskry tarciem');
      case 'bind':
        return verb('połączył znalezione surowce', 'połączyła znalezione surowce');
      case 'heat':
        return verb('wypalił materiał w żarze', 'wypaliła materiał w żarze');
      case 'cook':
        return verb('przyrządził pożywienie nad ogniem', 'przyrządziła pożywienie nad ogniem');
      case 'smelt':
        return verb('wytopił kruszec w piecu', 'wytopiła kruszec w piecu');
      default:
        return verb('eksperymentował z surowcami', 'eksperymentowała z surowcami');
    }
  }

  if (cleanInputs.length === 1) {
    const acc = declinePolishMaterial(cleanInputs[0], 'acc');
    switch (action) {
      case 'strike':
        return `${verb('rozłupał', 'rozłupała')} ${acc}`;
      case 'rub':
        return `${verb('skręcił', 'skręciła')} ${acc}`;
      case 'heat':
        return `${verb('wypalił', 'wypaliła')} ${acc} w żarze`;
      case 'cook':
        return `${verb('upiekł', 'upiekła')} ${acc} nad ogniem`;
      case 'smelt':
        return `${verb('wytopił', 'wytopiła')} ${acc} w piecu`;
      default:
        return `${verb('przekształcił', 'przekształciła')} ${acc}`;
    }
  }

  if (cleanInputs.length === 2) {
    const sameInput = cleanInputs[0].toLowerCase() === cleanInputs[1].toLowerCase();
    const firstAcc = declinePolishMaterial(cleanInputs[0], 'acc');
    const secondInstr = declinePolishMaterial(cleanInputs[1], 'instr');
    const withSecond = withInstrPrep(secondInstr);

    switch (action) {
      case 'strike':
        return `${verb('uderzył', 'uderzyła')} ${firstAcc} o ${declinePolishMaterial(cleanInputs[1], 'acc')}`;
      case 'rub': {
        if (sameInput) {
          return `${verb('tarł', 'tarła')} ${firstAcc} o ${declinePolishMaterial(cleanInputs[1], 'acc')}`;
        }
        const templates = [
          `${verb('potarł', 'potarła')} ${firstAcc} o ${declinePolishMaterial(cleanInputs[1], 'acc')}`,
          `${verb('połączył', 'połączyła')} ${firstAcc} ${withSecond}`,
        ];
        return pickTemplate(variantKey, templates);
      }
      case 'bind':
        return `${verb('połączył', 'połączyła')} ${firstAcc} ${withSecond}`;
      case 'heat':
        return `${verb('rozgrzał', 'rozgrzała')} ${firstAcc} wraz ${withSecond}`;
      case 'cook':
        return `${verb('przyrządził', 'przyrządziła')} ${firstAcc} ${withSecond} nad żarem`;
      case 'smelt':
        return `${verb('stopił', 'stopiła')} ${firstAcc} ${withSecond} w piecu`;
      default:
        return `${verb('połączył', 'połączyła')} ${firstAcc} ${withSecond}`;
    }
  }

  const dedupedAcc: string[] = [];
  const counts = new Map<string, number>();
  for (const item of cleanInputs) {
    const key = item.toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const emitted = new Set<string>();
  for (const item of cleanInputs) {
    const key = item.toLowerCase();
    if (emitted.has(key)) continue;
    emitted.add(key);
    const cnt = counts.get(key) ?? 1;
    if (cnt >= 2 && key === 'drewno') {
      dedupedAcc.push('bale drewna');
    } else if (cnt >= 2) {
      dedupedAcc.push(`${cnt}× ${declinePolishMaterial(item, 'acc')}`);
    } else {
      dedupedAcc.push(declinePolishMaterial(item, 'acc'));
    }
  }
  const accList = formatPolishList(dedupedAcc);
  switch (action) {
    case 'bind':
      return `${verb('złączył', 'złączyła')} ${accList}`;
    case 'smelt':
      return `${verb('wytopił', 'wytopiła')} razem ${accList}`;
    default:
      return `${verb('połączył', 'połączyła')} ${accList}`;
  }
}
