import type { CauseOfDeath, PhysicalAction, Season, TechTier } from '../types';

/**
 * Polskie nazwy pór roku.
 */
export const SEASON_PL: Record<Season, string> = {
  spring: 'Wiosna',
  summer: 'Lato',
  autumn: 'Jesień',
  winter: 'Zima',
};

/**
 * Polskie formy okolicznikowe pór roku (kiedy?).
 */
export const SEASON_ADVERB_PL: Record<Season, string> = {
  spring: 'wiosną',
  summer: 'latem',
  autumn: 'jesienią',
  winter: 'zimą',
};

/**
 * Kolejność pór roku w ramach roku symulacji.
 */
export const SEASON_ORDER: Record<Season, number> = {
  spring: 0,
  summer: 1,
  autumn: 2,
  winter: 3,
};

/**
 * Polskie etykiety przyczyn śmierci do podsumowań i tabel statystycznych.
 */
export const CAUSE_OF_DEATH_PL: Record<CauseOfDeath, string> = {
  starvation: 'Głód i niedostatek',
  hypothermia: 'Mróz i wychłodzenie',
  old_age: 'Podeszły wiek',
  conflict: 'Krwawy spór / walka o żywność',
  accident: 'Nieszczęśliwy wypadek',
};

/**
 * Polskie nazwy epok technologicznych według poziomu TechTier (0–5).
 */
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

/**
 * Deterministyczny hash FNV-1a (32-bit) do powtarzalnego wyboru szablonów narracyjnych.
 */
export function hashString(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Deterministyczny wybór wariantu literackiego bez użycia Math.random().
 */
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

/**
 * Rozpoznaje prawdopodobny rodzaj żeński polskiego imienia.
 */
export function isFemalePolishName(name: string): boolean {
  const firstToken = name.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  if (!firstToken) return false;
  if (MALE_NAMES_ENDING_IN_A.has(firstToken)) return false;
  return firstToken.endsWith('a');
}

/**
 * Dobiera formę czasownika w czasie przeszłym według rodzaju imienia.
 */
export function verbPast(name: string, maleForm: string, femaleForm: string): string {
  return isFemalePolishName(name) ? femaleForm : maleForm;
}

/**
 * Polska odmiana liczebnikowa: 1 / 2–4 (oprócz 12–14) / 5+.
 */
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

interface NounForms {
  acc: string;
  instr: string;
  gen: string;
}

const KNOWN_MATERIAL_FORMS: Record<string, NounForms> = {
  krzemień: { acc: 'krzemień', instr: 'krzemieniem', gen: 'krzemienia' },
  kamień: { acc: 'kamień', instr: 'kamieniem', gen: 'kamienia' },
  łupek: { acc: 'łupek', instr: 'łupkiem', gen: 'łupka' },
  obsydian: { acc: 'obsydian', instr: 'obsydianem', gen: 'obsydianu' },
  drewno: { acc: 'drewno', instr: 'drewnem', gen: 'drewna' },
  'suche drewno': { acc: 'suche drewno', instr: 'suchym drewnem', gen: 'suchego drewna' },
  patyk: { acc: 'patyk', instr: 'patykiem', gen: 'patyka' },
  kij: { acc: 'kij', instr: 'kijem', gen: 'kija' },
  drzewce: { acc: 'drzewce', instr: 'drzewcem', gen: 'drzewca' },
  gałąź: { acc: 'gałąź', instr: 'gałęzią', gen: 'gałęzi' },
  kora: { acc: 'korę', instr: 'korą', gen: 'kory' },
  'włókno roślinne': {
    acc: 'włókno roślinne',
    instr: 'włóknem roślinnym',
    gen: 'włókna roślinnego',
  },
  włókno: { acc: 'włókno', instr: 'włóknem', gen: 'włókna' },
  włókna: { acc: 'włókna', instr: 'włóknami', gen: 'włókien' },
  'sznur roślinny': {
    acc: 'sznur roślinny',
    instr: 'sznurem roślinnym',
    gen: 'sznura roślinnego',
  },
  sznur: { acc: 'sznur', instr: 'sznurem', gen: 'sznura' },
  glina: { acc: 'glinę', instr: 'gliną', gen: 'gliny' },
  'mokra glina': { acc: 'mokrą glinę', instr: 'mokrą gliną', gen: 'mokrej gliny' },
  ceramika: { acc: 'ceramikę', instr: 'ceramiką', gen: 'ceramiki' },
  'gliniane naczynie': {
    acc: 'gliniane naczynie',
    instr: 'glinianym naczyniem',
    gen: 'glinianego naczynia',
  },
  'naczynie gliniane': {
    acc: 'naczynie gliniane',
    instr: 'naczyniem glinianym',
    gen: 'naczynia glinianego',
  },
  'gliniany dzban': {
    acc: 'gliniany dzban',
    instr: 'glinianym dzbanem',
    gen: 'glinianego dzbana',
  },
  'gliniany garnek': {
    acc: 'gliniany garnek',
    instr: 'glinianym garnkiem',
    gen: 'glinianego garnka',
  },
  skóra: { acc: 'skórę', instr: 'skórą', gen: 'skóry' },
  'surowa skóra': { acc: 'surową skórę', instr: 'surową skórą', gen: 'surowej skóry' },
  'wyprawiona skóra': {
    acc: 'wyprawioną skórę',
    instr: 'wyprawioną skórą',
    gen: 'wyprawionej skóry',
  },
  'odzież ze skóry': {
    acc: 'odzież ze skóry',
    instr: 'odzieżą ze skóry',
    gen: 'odzieży ze skóry',
  },
  'skórzane okrycie': {
    acc: 'skórzane okrycie',
    instr: 'skórzanym okryciem',
    gen: 'skórzanego okrycia',
  },
  futro: { acc: 'futro', instr: 'futrem', gen: 'futra' },
  mięso: { acc: 'mięso', instr: 'mięsem', gen: 'mięsa' },
  'surowe mięso': { acc: 'surowe mięso', instr: 'surowym mięsem', gen: 'surowego mięsa' },
  'pieczone mięso': { acc: 'pieczone mięso', instr: 'pieczonym mięsem', gen: 'pieczonego mięsa' },
  'gotowane mięso': { acc: 'gotowane mięso', instr: 'gotowanym mięsem', gen: 'gotowanego mięsa' },
  jagody: { acc: 'jagody', instr: 'jagodami', gen: 'jagód' },
  korzenie: { acc: 'korzenie', instr: 'korzeniami', gen: 'korzeni' },
  kość: { acc: 'kość', instr: 'kością', gen: 'kości' },
  ogień: { acc: 'ogień', instr: 'ogniem', gen: 'ognia' },
  ognisko: { acc: 'ognisko', instr: 'ogniskiem', gen: 'ogniska' },
  'węgiel drzewny': {
    acc: 'węgiel drzewny',
    instr: 'węglem drzewnym',
    gen: 'węgla drzewnego',
  },
  'ruda miedzi': { acc: 'rudę miedzi', instr: 'rudą miedzi', gen: 'rudy miedzi' },
  'ruda cyny': { acc: 'rudę cyny', instr: 'rudą cyny', gen: 'rudy cyny' },
  'ruda żelaza': { acc: 'rudę żelaza', instr: 'rudą żelaza', gen: 'rudy żelaza' },
  miedź: { acc: 'miedź', instr: 'miedzią', gen: 'miedzi' },
  cyna: { acc: 'cynę', instr: 'cyną', gen: 'cyny' },
  brąz: { acc: 'brąz', instr: 'brązem', gen: 'brązu' },
  żelazo: { acc: 'żelazo', instr: 'żelazem', gen: 'żelaza' },
  'kamienne ostrze': {
    acc: 'kamienne ostrze',
    instr: 'kamiennym ostrzem',
    gen: 'kamiennego ostrza',
  },
  'krzemienne ostrze': {
    acc: 'krzemienne ostrze',
    instr: 'krzemiennym ostrzem',
    gen: 'krzemiennego ostrza',
  },
  'miedziane ostrze': {
    acc: 'miedziane ostrze',
    instr: 'miedzianym ostrzem',
    gen: 'miedzianego ostrza',
  },
  'brązowe ostrze': {
    acc: 'brązowe ostrze',
    instr: 'brązowym ostrzem',
    gen: 'brązowego ostrza',
  },
  'żelazne ostrze': {
    acc: 'żelazne ostrze',
    instr: 'żelaznym ostrzem',
    gen: 'żelaznego ostrza',
  },
  'kamienna włócznia': {
    acc: 'kamienną włócznię',
    instr: 'kamienną włócznią',
    gen: 'kamiennej włóczni',
  },
  'kamienny topór': {
    acc: 'kamienny topór',
    instr: 'kamiennym toporem',
    gen: 'kamiennego topora',
  },
  'miedziany topór': {
    acc: 'miedziany topór',
    instr: 'miedzianym toporem',
    gen: 'miedzianego topora',
  },
  'brązowy topór': {
    acc: 'brązowy topór',
    instr: 'brązowym toporem',
    gen: 'brązowego topora',
  },
  'żelazny topór': {
    acc: 'żelazny topór',
    instr: 'żelaznym toporem',
    gen: 'żelaznego topora',
  },
  'miedziana włócznia': {
    acc: 'miedzianą włócznię',
    instr: 'miedzianą włócznią',
    gen: 'miedzianej włóczni',
  },
  'brązowa włócznia': {
    acc: 'brązową włócznię',
    instr: 'brązową włócznią',
    gen: 'brązowej włóczni',
  },
  'żelazna włócznia': {
    acc: 'żelazną włócznię',
    instr: 'żelazną włócznią',
    gen: 'żelaznej włóczni',
  },
  'kamienny nóż': {
    acc: 'kamienny nóż',
    instr: 'kamiennym nożem',
    gen: 'kamiennego noża',
  },
  'brązowy nóż': {
    acc: 'brązowy nóż',
    instr: 'brązowym nożem',
    gen: 'brązowego noża',
  },
  'żelazny nóż': {
    acc: 'żelazny nóż',
    instr: 'żelaznym nożem',
    gen: 'żelaznego noża',
  },
  'piec hutniczy': {
    acc: 'piec hutniczy',
    instr: 'piecem hutniczym',
    gen: 'pieca hutniczego',
  },
  'naczynie ceramiczne': {
    acc: 'naczynie ceramiczne',
    instr: 'naczyniem ceramicznym',
    gen: 'naczynia ceramicznego',
  },
  'ostry kamień': {
    acc: 'ostry kamień',
    instr: 'ostrym kamieniem',
    gen: 'ostrego kamienia',
  },
  'liana/włókno': {
    acc: 'lianę',
    instr: 'lianą',
    gen: 'liany',
  },
  'ostrze kamienne': {
    acc: 'ostrze kamienne',
    instr: 'ostrzem kamiennym',
    gen: 'ostrza kamiennego',
  },
  'kute ostrze miedziane': {
    acc: 'kute ostrze miedziane',
    instr: 'kutym ostrzem miedzianym',
    gen: 'kutego ostrza miedzianego',
  },
  'kute ostrze z brązu': {
    acc: 'kute ostrze z brązu',
    instr: 'kutym ostrzem z brązu',
    gen: 'kutego ostrza z brązu',
  },
  'kute ostrze żelazne': {
    acc: 'kute ostrze żelazne',
    instr: 'kutym ostrzem żelaznym',
    gen: 'kutego ostrza żelaznego',
  },
  'włócznia z brązu': {
    acc: 'włócznię z brązu',
    instr: 'włócznią z brązu',
    gen: 'włóczni z brązu',
  },
  'oprawiony drzewiec': {
    acc: 'oprawiony drzewiec',
    instr: 'oprawionym drzewcem',
    gen: 'oprawionego drzewca',
  },
  'pożywny gulasz': {
    acc: 'pożywny gulasz',
    instr: 'pożywnym gulaszem',
    gen: 'pożywnego gulaszu',
  },
  'prażone jagody': {
    acc: 'prażone jagody',
    instr: 'prażonymi jagodami',
    gen: 'prażonych jagód',
  },
  'żelazo dymarskie': {
    acc: 'żelazo dymarskie',
    instr: 'żelazem dymarskim',
    gen: 'żelaza dymarskiego',
  },
  węgiel: { acc: 'węgiel', instr: 'węglem', gen: 'węgla' },
  pochodnia: { acc: 'pochodnię', instr: 'pochodnią', gen: 'pochodni' },
  szałas: { acc: 'szałas', instr: 'szałasem', gen: 'szałasu' },
  schronienie: { acc: 'schronienie', instr: 'schronieniem', gen: 'schronienia' },
};

function matchOriginalCasing(original: string, declined: string): string {
  if (!original) return declined;
  const first = original.charAt(0);
  if (first === first.toUpperCase() && first !== first.toLowerCase()) {
    return declined.charAt(0).toUpperCase() + declined.slice(1);
  }
  return declined;
}

function declineSingleWordFallback(word: string, targetCase: keyof NounForms): string {
  const lower = word.toLowerCase();
  if (targetCase === 'acc') {
    if (lower.endsWith('a')) return lower.slice(0, -1) + 'ę';
    return lower;
  }
  if (targetCase === 'instr') {
    if (lower.endsWith('a')) return lower.slice(0, -1) + 'ą';
    if (lower.endsWith('o') || lower.endsWith('e')) return lower + 'm';
    if (lower.endsWith('k') || lower.endsWith('g')) return lower + 'iem';
    if (lower.endsWith('ień')) return lower.slice(0, -3) + 'ieniem';
    if (lower.endsWith('ść')) return lower + 'ą';
    return lower + 'em';
  }
  // genitive
  if (lower.endsWith('a')) return lower.slice(0, -1) + 'y';
  if (lower.endsWith('o')) return lower.slice(0, -1) + 'a';
  if (lower.endsWith('e')) return lower.slice(0, -1) + 'a';
  return lower + 'u';
}

function declineTwoWordAdjectivePhrase(phrase: string, targetCase: keyof NounForms): string | null {
  const parts = phrase.split(/\s+/);
  if (parts.length !== 2) return null;
  const [adj, noun] = parts;

  // Żeński przymiotnik + rzeczownik na -a (np. "gliniana misa")
  if (adj.endsWith('a') && noun.endsWith('a')) {
    if (targetCase === 'acc') return `${adj.slice(0, -1)}ą ${noun.slice(0, -1)}ę`;
    if (targetCase === 'instr') return `${adj.slice(0, -1)}ą ${noun.slice(0, -1)}ą`;
    return `${adj.slice(0, -1)}ej ${noun.slice(0, -1)}y`;
  }

  // Nijaki przymiotnik + rzeczownik na -o/-e (np. "surowe włókno")
  if (adj.endsWith('e') && (noun.endsWith('o') || noun.endsWith('e'))) {
    const soft = adj.endsWith('ie') || adj.endsWith('ne') === false && /[kg]ie$/.test(adj);
    if (targetCase === 'acc') return phrase;
    if (targetCase === 'instr') {
      const adjInstr = soft ? `${adj.slice(0, -1)}m` : `${adj.slice(0, -1)}ym`;
      return `${adjInstr} ${noun}m`;
    }
    const adjGen = soft ? `${adj.slice(0, -1)}ego` : `${adj.slice(0, -1)}ego`;
    return `${adjGen} ${noun.slice(0, -1)}a`;
  }

  // Męski nieżywotny przymiotnik (-y/-i) + rzeczownik spółgłoskowy (np. "żelazny młot")
  if ((adj.endsWith('y') || adj.endsWith('i')) && !/[aeiouyąę]$/.test(noun)) {
    if (targetCase === 'acc') return phrase;
    if (targetCase === 'instr') {
      return `${adj}m ${declineSingleWordFallback(noun, 'instr')}`;
    }
    return `${adj.slice(0, -1)}ego ${declineSingleWordFallback(noun, 'gen')}`;
  }

  return null;
}

/**
 * Odmienia nazwę materiału lub przedmiotu na wybrany przypadek (biernik / narzędnik / dopełniacz).
 */
export function declinePolishMaterial(name: string, targetCase: keyof NounForms): string {
  const trimmed = name.trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  const known = KNOWN_MATERIAL_FORMS[lower];
  if (known) {
    return matchOriginalCasing(trimmed, known[targetCase]);
  }
  if (!lower.includes(' ')) {
    return matchOriginalCasing(trimmed, declineSingleWordFallback(lower, targetCase));
  }
  const adjDeclined = declineTwoWordAdjectivePhrase(lower, targetCase);
  if (adjDeclined) {
    return matchOriginalCasing(trimmed, adjDeclined);
  }
  return trimmed;
}

function withInstrPrep(instrPhrase: string): string {
  const lower = instrPhrase.trim().toLowerCase();
  if (/^(szn|sk|sp|st|sm|sl|ś|z[bcdfghjklmnprstvwz]|w[sz])/.test(lower)) {
    return `ze ${instrPhrase}`;
  }
  return `z ${instrPhrase}`;
}

/**
 * Tworzy naturalną polską frazę opisującą akcję fizyczną na surowcach wejściowych.
 */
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
