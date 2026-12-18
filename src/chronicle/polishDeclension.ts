export interface NounForms {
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
  'gliniana tabliczka': {
    acc: 'glinianą tabliczkę',
    instr: 'glinianą tabliczką',
    gen: 'glinianej tabliczki',
  },
  'zwój skórzany': {
    acc: 'zwój skórzany',
    instr: 'zwojem skórzanym',
    gen: 'zwoju skórzanego',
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
  if (lower.endsWith('a')) return lower.slice(0, -1) + 'y';
  if (lower.endsWith('o')) return lower.slice(0, -1) + 'a';
  if (lower.endsWith('e')) return lower.slice(0, -1) + 'a';
  return lower + 'u';
}

function declineTwoWordAdjectivePhrase(phrase: string, targetCase: keyof NounForms): string | null {
  const parts = phrase.split(/\s+/);
  if (parts.length !== 2) return null;
  const [adj, noun] = parts;

  if (adj.endsWith('a') && noun.endsWith('a')) {
    if (targetCase === 'acc') return `${adj.slice(0, -1)}ą ${noun.slice(0, -1)}ę`;
    if (targetCase === 'instr') return `${adj.slice(0, -1)}ą ${noun.slice(0, -1)}ą`;
    return `${adj.slice(0, -1)}ej ${noun.slice(0, -1)}y`;
  }

  if (adj.endsWith('e') && (noun.endsWith('o') || noun.endsWith('e'))) {
    const soft = adj.endsWith('ie') || (adj.endsWith('ne') === false && /[kg]ie$/.test(adj));
    if (targetCase === 'acc') return phrase;
    if (targetCase === 'instr') {
      const adjInstr = soft ? `${adj.slice(0, -1)}m` : `${adj.slice(0, -1)}ym`;
      return `${adjInstr} ${noun}m`;
    }
    const adjGen = `${adj.slice(0, -1)}ego`;
    return `${adjGen} ${noun.slice(0, -1)}a`;
  }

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
