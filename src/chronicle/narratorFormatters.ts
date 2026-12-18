import type { CauseOfDeath, ChronicleEvent, Season, TechTier } from '../types';
import {
  computeDeathCount,
  ensureSentenceEnd,
  extractMaxTemp,
  extractMinTemp,
  extractVictimNames,
  isColdWeatherCrisis,
  isDroughtWeatherCrisis,
  isFireDiscovery,
} from './narratorHelpers';
import {
  ERA_NAME_PL,
  declinePolishMaterial,
  formatChildrenAcc,
  formatCraftingActionPl,
  formatPeopleAcc,
  formatPolishList,
  formatResidentsGen,
  isFemalePolishName,
  pickTemplate,
  verbPast,
} from './polish';

export function formatDeathGroupLine(
  prefix: string,
  year: number,
  season: Season,
  cause: CauseOfDeath,
  groupEvents: readonly ChronicleEvent[],
  coupledWeatherEvents: readonly ChronicleEvent[],
): string {
  const count = computeDeathCount(groupEvents);
  const names = extractVictimNames(groupEvents);
  const nameList = formatPolishList(names);
  const key = `${year}-${season}-death-${cause}-${count}-${groupEvents[0]?.id ?? ''}`;

  if (cause === 'starvation') {
    if (count === 1) {
      const victim = names[0];
      if (victim) {
        return `${prefix} Głód okazał się bezlitosny — z niedostatku ${verbPast(victim, 'zmarł', 'zmarła')} ${victim}.`;
      }
      return `${prefix} Głód zabrał 1 mieszkańca osady.`;
    }
    const variants = [
      `${prefix} Głód zebrał krwawe żniwo — odeszło ${formatResidentsGen(count)}${nameList ? `: ${nameList}` : ''}.`,
      `${prefix} Niedostatek i brak żywności zabrały ${formatPeopleAcc(count)}${nameList ? `: ${nameList}` : ''}.`,
    ];
    return pickTemplate(key, variants);
  }

  if (cause === 'hypothermia') {
    const minTemp = extractMinTemp([...groupEvents, ...coupledWeatherEvents]);
    const tempNote = minTemp !== undefined ? ` (${minTemp}°C)` : '';
    const hasBlizzard = coupledWeatherEvents.some((e) =>
      /zamieć|śnieżyc|blizzard/i.test(e.description),
    );
    const weatherSubject = hasBlizzard
      ? `Arktyczna zamieć i mróz${tempNote}`
      : `Przejmujący mróz${tempNote}`;
    const weatherBrought = hasBlizzard ? 'przyniosły' : 'przyniósł';
    const weatherTook = hasBlizzard ? 'zabrały' : 'zabrał';

    if (count === 1) {
      const victim = names[0];
      if (victim) {
        return `${prefix} ${weatherSubject} ${weatherBrought} zgubę — z wyziębienia ${verbPast(victim, 'zmarł', 'zmarła')} ${victim}.`;
      }
      return `${prefix} ${weatherSubject} ${weatherTook} 1 osobę.`;
    }

    const variants = [
      `${prefix} ${weatherSubject} ${weatherTook} ${formatPeopleAcc(count)}${nameList ? `: ${nameList}` : ''}.`,
      `${prefix} Wychłodzenie${tempNote} zdziesiątkowało obóz — odeszło ${formatResidentsGen(count)}${nameList ? `: ${nameList}` : ''}.`,
    ];
    return pickTemplate(key, variants);
  }

  if (cause === 'old_age') {
    if (count === 1) {
      const victim = names[0];
      if (victim) {
        const mourned = verbPast(victim, 'żegnany', 'żegnana');
        return `${prefix} W podeszłym wieku ${verbPast(victim, 'odszedł', 'odeszła')} ${victim}, ${mourned} przez całe plemię.`;
      }
      return `${prefix} W podeszłym wieku odszedł jeden ze starszych mieszkańców.`;
    }
    return `${prefix} Podeszły wiek zabrał ${count} starszych mieszkańców${nameList ? `: ${nameList}` : ''}.`;
  }

  if (cause === 'conflict') {
    if (count === 1) {
      const victim = names[0];
      if (victim) {
        return `${prefix} Krwawy spór o żywność zakończył się tragicznie — ${verbPast(victim, 'zginął', 'zginęła')} ${victim}.`;
      }
      return `${prefix} W krwawym sporze o zapasy zginął jeden z mieszkańców.`;
    }
    return `${prefix} Walka o kurczące się zapasy pochłonęła ${formatPeopleAcc(count)}${nameList ? `: ${nameList}` : ''}.`;
  }

  if (count === 1) {
    const victim = names[0];
    if (victim) {
      return `${prefix} Nieszczęśliwy wypadek przerwał życie osadnika — ${verbPast(victim, 'zginął', 'zginęła')} ${victim}.`;
    }
    return `${prefix} Wskutek nieszczęśliwego wypadku zmarła 1 osoba.`;
  }
  return `${prefix} Nieszczęśliwe wypadki pochłonęły ${formatPeopleAcc(count)}${nameList ? `: ${nameList}` : ''}.`;
}

export function formatStandaloneDiscoveryLine(
  prefix: string,
  event: ChronicleEvent,
  isRediscovery: boolean,
): string {
  const actor = event.involvedAgentNames[0]?.trim() || 'Jeden z mieszkańców';
  const itemNamePl =
    event.metadata?.itemNamePl?.trim() || event.metadata?.itemId?.trim() || 'nowe narzędzie';
  const itemAcc = declinePolishMaterial(itemNamePl, 'acc');
  const inputs = event.metadata?.inputNamesPl;
  const action = event.metadata?.action;
  const actionPhrase = formatCraftingActionPl(actor, action, inputs, event.id);
  const female = isFemalePolishName(actor);

  if (isRediscovery) {
    if (inputs && inputs.length > 0) {
      const variants = [
        `${prefix} Po latach zapomnienia ${actor} ${actionPhrase} i na nowo ${female ? 'odkryła' : 'odkrył'} ${itemAcc} — utracone rzemiosło powróciło do osady!`,
        `${prefix} ${actor} ${female ? 'odzyskała' : 'odzyskał'} zapomnianą sztukę: po wielu próbach ${actionPhrase} i ${female ? 'odtworzyła' : 'odtworzył'} ${itemAcc}!`,
      ];
      return pickTemplate(event.id, variants);
    }
    const variants = [
      `${prefix} Po latach niewiedzy ${actor} ponownie ${female ? 'odkryła' : 'odkrył'} tajemnicę wytwarzania (${itemNamePl}) — utracona sztuka powróciła!`,
      `${prefix} Zapomniana wiedza odżyła: ${actor} na nowo ${female ? 'opanowała' : 'opanował'} wyrób przedmiotu (${itemNamePl})!`,
    ];
    return pickTemplate(event.id, variants);
  }

  if (isFireDiscovery(event)) {
    if (inputs && inputs.length > 0) {
      return `${prefix} ${actor} ${actionPhrase} i ${female ? 'rozpaliła' : 'rozpalił'} ${itemAcc} — w osadzie po raz pierwszy zapłonęło ognisko!`;
    }
    return `${prefix} ${actor} ${female ? 'opanowała' : 'opanował'} żywioł i ${female ? 'roznieciła' : 'rozniecił'} pierwszy ${itemNamePl}!`;
  }

  const tier = event.metadata?.tier;
  if (tier !== undefined && tier >= 3) {
    return `${prefix} Przełom w rzemiośle: ${actor} ${actionPhrase} i ${female ? 'uzyskała' : 'uzyskał'} ${itemAcc}!`;
  }

  if (inputs && inputs.length > 0) {
    const variants = [
      `${prefix} ${actor} ${actionPhrase}, tworząc ${itemAcc}.`,
      `${prefix} Eksperymenty przyniosły owoc: ${actor} ${actionPhrase} i ${female ? 'wytworzyła' : 'wytworzył'} ${itemAcc}.`,
    ];
    return pickTemplate(event.id, variants);
  }

  return `${prefix} ${actor} ${female ? 'dokonała' : 'dokonał'} odkrycia — w osadzie powstała nowa technologia: ${itemNamePl}.`;
}

export function formatKnowledgeLostLine(prefix: string, events: readonly ChronicleEvent[]): string {
  const first = events[0];
  const master = first.involvedAgentNames[0]?.trim() || first.metadata?.victimName?.trim();
  const items: string[] = [];
  for (const e of events) {
    const item = e.metadata?.itemNamePl?.trim() || e.metadata?.itemId?.trim();
    if (item && !items.includes(item)) {
      items.push(item);
    }
  }

  if (items.length === 1) {
    const itemGen = declinePolishMaterial(items[0], 'gen');
    if (master) {
      const specialistGen = verbPast(master, 'ostatniego znawcy', 'ostatniej znawczyni');
      const variants = [
        `${prefix} ${master} ${verbPast(master, 'zabrał', 'zabrała')} ze sobą do grobu tajemnicę wytwarzania ${itemGen} — nikt z ocalałych nie potrafi jej odtworzyć.`,
        `${prefix} Wraz ze śmiercią ${specialistGen} (${master}) zgasła w osadzie wiedza o wyrobie ${itemGen}.`,
      ];
      return pickTemplate(first.id, variants);
    }
    return `${prefix} Odszedł ostatni mistrz rzemiosła — wiedza o wytwarzaniu ${itemGen} została utracona.`;
  }

  const itemList = formatPolishList(items.map((i) => declinePolishMaterial(i, 'gen')));
  if (master) {
    return `${prefix} ${master} ${verbPast(master, 'zabrał', 'zabrała')} do grobu cenną wiedzę — osada utraciła umiejętność wyrobu ${itemList}.`;
  }
  return `${prefix} Wraz z odejściem starszyzny przepadła wiedza o wyrobie ${itemList}.`;
}

export function formatEraDawnLine(prefix: string, event: ChronicleEvent): string {
  const tier: TechTier = event.metadata?.tier ?? 1;
  const eraName = ERA_NAME_PL[tier];

  switch (tier) {
    case 1:
      return `${prefix} Świt nowej ery: ${eraName}! Opanowanie ognia i obróbki kamienia zmieniło los plemienia.`;
    case 2:
      return `${prefix} Przełom cywilizacyjny — nastała ${eraName}! Wypalana glina i żar palenisk otworzyły nowe możliwości.`;
    case 3:
      return `${prefix} Nastała ${eraName}! Wytop miedzi i cyny wyniósł rzemiosło osady na niespotykany dotąd poziom.`;
    case 4:
      return `${prefix} Triumf myśli i ognia — nastała ${eraName}! Kute żelazo stało się fundamentem siły osady.`;
    case 5:
      return `${prefix} Świt wielkiej cywilizacji — nastała ${eraName}! Szkło, koło, kamienne budowle i pismo wyniosły plemię ponad dawne wieki.`;
    default:
      return `${prefix} ${ensureSentenceEnd(event.description)}`;
  }
}

export function formatWeatherLine(
  prefix: string,
  year: number,
  season: Season,
  events: readonly ChronicleEvent[],
): string {
  const cold = events.filter((e) => isColdWeatherCrisis(e, season));
  const drought = events.filter((e) => isDroughtWeatherCrisis(e));
  const key = `${year}-${season}-weather-${events[0]?.id ?? ''}`;

  if (cold.length > 0) {
    const minTemp = extractMinTemp(cold);
    const tempText = minTemp !== undefined ? ` (${minTemp}°C)` : '';
    const hasBlizzard = cold.some((e) => /zamieć|śnieżyc|blizzard/i.test(e.description));
    if (hasBlizzard) {
      return pickTemplate(key, [
        `${prefix} Bezlitosna zamieć${tempText} skuła okolicę lodem, lecz mieszkańcy przetrwali przy wspólnym schronieniu.`,
        `${prefix} Gwałtowna śnieżyca${tempText} odcięła osadę od świata, zmuszając plemię do czuwania przy ogniu.`,
        `${prefix} Lodowata wichura${tempText} szalała nad obozem, jednak osadnicy przetrzymali najgorszą noc.`,
      ]);
    }
    return pickTemplate(key, [
      `${prefix} Siarczysty mróz${tempText} wystawił osadę na ciężką próbę, ale plemię zdołało przetrwać chłody.`,
      `${prefix} Tęgie mrozy${tempText} zmroziły okoliczne lasy, lecz wspólnota nie uległa zimie.`,
    ]);
  }

  if (drought.length > 0) {
    const maxTemp = extractMaxTemp(drought);
    const tempText = maxTemp !== undefined ? ` (+${maxTemp}°C)` : '';
    if (maxTemp !== undefined && maxTemp < 31) {
      return `${prefix} Letnia posucha${tempText} wysuszyła runo leśne, zmuszając osadę do oszczędnego dzielenia zapasów.`;
    }
    return pickTemplate(key, [
      `${prefix} Długotrwała susza i skwar${tempText} spustoszyły okolicę, zmuszając osadę do oszczędnego dzielenia zapasów.`,
      `${prefix} Bezlitosna fala upałów${tempText} wypaliła okoliczne zbiory — mieszkańcy oszczędzali każdą rację żywności.`,
    ]);
  }

  return `${prefix} Gwałtowna niepogoda i ulewy utrudniły mieszkańcom zdobywanie pożywienia.`;
}

export function formatCooperationLine(prefix: string, events: readonly ChronicleEvent[]): string {
  const allNames: string[] = [];
  for (const e of events) {
    for (const n of e.involvedAgentNames) {
      const clean = n.trim();
      if (clean && !allNames.includes(clean)) allNames.push(clean);
    }
  }
  const combinedDesc = events.map((e) => e.description).join(' ');
  const itemHints = events
    .map((e) => `${e.metadata?.itemId ?? ''} ${e.metadata?.itemNamePl ?? ''}`)
    .join(' ');
  const joinedActors = formatPolishList(allNames);
  const subjectPrefix =
    allNames.length === 1 ? `${allNames[0]} wraz z towarzyszami` : joinedActors;

  if (/polow|hunt|zwierz/i.test(combinedDesc)) {
    if (allNames.length > 0) {
      return `${prefix} ${subjectPrefix} połączyli siły we wspólnej wyprawie łowieckiej, przynosząc do obozu obfite zapasy mięsa.`;
    }
    return `${prefix} Mieszkańcy wyruszyli wspólnie na wielkie polowanie, zapewniając osadzie żywność.`;
  }

  if (/piec|kiln|hutnicz/i.test(combinedDesc + itemHints)) {
    if (allNames.length > 0) {
      return `${prefix} ${subjectPrefix} ramię w ramię wznieśli piec hutniczy, otwierając drogę do nowych technologii.`;
    }
    return `${prefix} Wspólnym wysiłkiem osadnicy zbudowali piec do wytopu i wypału.`;
  }

  if (/schron|shelter|szałas|chat/i.test(combinedDesc + itemHints)) {
    if (allNames.length > 0) {
      return `${prefix} ${subjectPrefix} wspólnie wznieśli mocne schronienia, przygotowując obóz na trudniejszy czas.`;
    }
    return `${prefix} Solidarna praca całego plemienia zaowocowała wzniesieniem nowych schronień.`;
  }

  if (allNames.length > 0) {
    return `${prefix} ${subjectPrefix} wspólnym wysiłkiem zadbali o zapasy i bezpieczeństwo całej osady.`;
  }
  return `${prefix} Zgodna współpraca mieszkańców pozwoliła wzmocnić osadę.`;
}

export function formatConflictLine(prefix: string, events: readonly ChronicleEvent[]): string {
  const allNames: string[] = [];
  for (const e of events) {
    for (const n of e.involvedAgentNames) {
      const clean = n.trim();
      if (clean && !allNames.includes(clean)) allNames.push(clean);
    }
  }

  if (allNames.length >= 2) {
    return `${prefix} W obliczu niedostatku wybuchł gwałtowny spór o zapasy z udziałem mieszkańców: ${formatPolishList(allNames)}.`;
  }
  if (allNames.length === 1) {
    const actor = allNames[0];
    return `${prefix} Desperacja sprawiła, że ${actor} ${verbPast(actor, 'sięgnął', 'sięgnęła')} po cudze racje żywnościowe — w osadzie zawrzało od niezgody.`;
  }
  return `${prefix} Kurczące się zapasy doprowadziły do ostrego konfliktu wśród mieszkańców osady.`;
}

export function formatBirthLine(
  prefix: string,
  year: number,
  season: Season,
  events: readonly ChronicleEvent[],
): string {
  const key = `${year}-${season}-birth-${events[0]?.id ?? ''}`;
  if (events.length === 1) {
    const names = events[0].involvedAgentNames.map((n) => n.trim()).filter(Boolean);
    if (names.length === 1) {
      return `${prefix} W osadzie rozległ się krzyk nowego życia — na świat przyszło dziecko (${names[0]}), niosąc plemieniu nadzieję.`;
    }
    if (names.length === 3) {
      const [child, mother, father] = names;
      return pickTemplate(key, [
        `${prefix} W osadzie narodziło się dziecko — ${child} (rodzice: ${mother} i ${father}), niosąc plemieniu nową nadzieję.`,
        `${prefix} Szczęśliwe narodziny w obozie: na świat ${verbPast(child, 'przyszedł', 'przyszła')} ${child} (rodzice: ${mother} i ${father}).`,
      ]);
    }
    if (names.length >= 2) {
      return `${prefix} Szczęśliwe narodziny w obozie (${formatPolishList(names)}) tchnęły w osadę nową nadzieję na przyszłość.`;
    }
    return `${prefix} W osadzie przyszło na świat nowe dziecko, umacniając przyszłość rodu.`;
  }

  return `${prefix} Pomyślny czas dla plemienia — na świat przyszło ${formatChildrenAcc(events.length)}, wzmacniając przyszłość osady.`;
}
