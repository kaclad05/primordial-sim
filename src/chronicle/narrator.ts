import type { CauseOfDeath, ChronicleEvent, Season, TechTier } from '../types';
import {
  ERA_NAME_PL,
  SEASON_PL,
  declinePolishMaterial,
  formatChildrenAcc,
  formatCraftingActionPl,
  formatPeopleAcc,
  formatPolishList,
  formatResidentsGen,
  isFemalePolishName,
  pickTemplate,
  pluralizePl,
  verbPast,
} from './polish';

function sortSeasonEvents(events: readonly ChronicleEvent[]): ChronicleEvent[] {
  return [...events].sort((a, b) => {
    if (a.timestamp.tickInSeason !== b.timestamp.tickInSeason) {
      return a.timestamp.tickInSeason - b.timestamp.tickInSeason;
    }
    if (a.timestamp.totalTicks !== b.timestamp.totalTicks) {
      return a.timestamp.totalTicks - b.timestamp.totalTicks;
    }
    return a.id.localeCompare(b.id);
  });
}

function isColdWeatherCrisis(event: ChronicleEvent, season: Season): boolean {
  if (event.type !== 'weather_crisis') return false;
  const temp = event.metadata?.temperature;
  if (temp !== undefined && temp <= 2) return true;
  if (/mróz|zamieć|śnieg|chłód|zima|lod|frost|blizzard/i.test(event.description)) return true;
  if (/susz|upał|skwar|drought|heatwave/i.test(event.description)) return false;
  return season === 'winter' && (temp === undefined || temp < 15);
}

function isDroughtWeatherCrisis(event: ChronicleEvent): boolean {
  if (event.type !== 'weather_crisis') return false;
  const temp = event.metadata?.temperature;
  if (temp !== undefined && temp >= 28) return true;
  return /susz|upał|skwar|drought|heatwave/i.test(event.description);
}

function isFireDiscovery(event: ChronicleEvent): boolean {
  if (event.type !== 'discovery' && event.type !== 'rediscovery') return false;
  const itemId = event.metadata?.itemId ?? '';
  const recipeId = event.metadata?.recipeId ?? '';
  const itemName = event.metadata?.itemNamePl ?? '';
  return (
    /fire|ogien|hearth|torch|ognisko/i.test(itemId) ||
    /fire|ogien|hearth|torch/i.test(recipeId) ||
    /ogień|ognisk|pochodni/i.test(itemName)
  );
}

function isColdProtectiveDiscovery(event: ChronicleEvent): boolean {
  if (event.type !== 'discovery' && event.type !== 'rediscovery') return false;
  if (isFireDiscovery(event)) return true;
  const itemId = event.metadata?.itemId ?? '';
  const itemName = event.metadata?.itemNamePl ?? '';
  return (
    /garment|shelter|cloak|hut|hide_|clothing|odziez|schronieni|szalas/i.test(itemId) ||
    /odzież|ubrani|okryci|futr|schronien|szałas|chata|płaszcz/i.test(itemName)
  );
}

function isFoodSurvivalDiscovery(event: ChronicleEvent): boolean {
  if (event.type !== 'discovery' && event.type !== 'rediscovery') return false;
  const itemId = event.metadata?.itemId ?? '';
  const itemName = event.metadata?.itemNamePl ?? '';
  return (
    event.metadata?.action === 'cook' ||
    /cook|meat|spear|bow|trap|pot|kiln|food|pieczon|wloczn|naczyni/i.test(itemId) ||
    /pieczon|gotowan|mięso|włóczni|łuk|sidła|dzban|garnek|naczyni/i.test(itemName)
  );
}

function extractVictimNames(events: readonly ChronicleEvent[]): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const event of events) {
    const candidates = [
      ...(event.metadata?.victimName ? [event.metadata.victimName] : []),
      ...event.involvedAgentNames,
    ];
    for (const raw of candidates) {
      const name = raw.trim();
      if (name && !seen.has(name)) {
        seen.add(name);
        names.push(name);
      }
    }
  }
  return names;
}

function computeDeathCount(events: readonly ChronicleEvent[]): number {
  let count = 0;
  for (const event of events) {
    const metaCount = event.metadata?.deathCount;
    if (metaCount !== undefined && metaCount > 0) {
      count += metaCount;
    } else {
      count += Math.max(1, event.involvedAgentNames.length);
    }
  }
  const uniqueNamesCount = extractVictimNames(events).length;
  return Math.max(count, uniqueNamesCount);
}

function extractMinTemp(events: readonly ChronicleEvent[]): number | undefined {
  let minTemp: number | undefined;
  for (const e of events) {
    const t = e.metadata?.temperature;
    if (t !== undefined && (minTemp === undefined || t < minTemp)) {
      minTemp = t;
    }
  }
  return minTemp;
}

function extractMaxTemp(events: readonly ChronicleEvent[]): number | undefined {
  let maxTemp: number | undefined;
  for (const e of events) {
    const t = e.metadata?.temperature;
    if (t !== undefined && (maxTemp === undefined || t > maxTemp)) {
      maxTemp = t;
    }
  }
  return maxTemp;
}

function ensureSentenceEnd(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  if (/[.!?…]$/.test(trimmed)) return trimmed;
  return `${trimmed}.`;
}

function formatDeathGroupLine(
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

  // accident
  if (count === 1) {
    const victim = names[0];
    if (victim) {
      return `${prefix} Nieszczęśliwy wypadek przerwał życie osadnika — ${verbPast(victim, 'zginął', 'zginęła')} ${victim}.`;
    }
    return `${prefix} Wskutek nieszczęśliwego wypadku zmarła 1 osoba.`;
  }
  return `${prefix} Nieszczęśliwe wypadki pochłonęły ${formatPeopleAcc(count)}${nameList ? `: ${nameList}` : ''}.`;
}

function formatStandaloneDiscoveryLine(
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

function formatKnowledgeLostLine(prefix: string, events: readonly ChronicleEvent[]): string {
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

function formatEraDawnLine(prefix: string, event: ChronicleEvent): string {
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

function formatWeatherLine(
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

function formatCooperationLine(prefix: string, events: readonly ChronicleEvent[]): string {
  const allNames: string[] = [];
  for (const e of events) {
    for (const n of e.involvedAgentNames) {
      const clean = n.trim();
      if (clean && !allNames.includes(clean)) allNames.push(clean);
    }
  }
  const combinedDesc = events.map((e) => e.description).join(' ');
  const itemHints = events.map((e) => `${e.metadata?.itemId ?? ''} ${e.metadata?.itemNamePl ?? ''}`).join(' ');
  const joinedActors = formatPolishList(allNames);
  const subjectPrefix =
    allNames.length === 1
      ? `${allNames[0]} wraz z towarzyszami`
      : joinedActors;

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

function formatConflictLine(prefix: string, events: readonly ChronicleEvent[]): string {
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

function formatBirthLine(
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

/**
 * Filtruje szum (importance < 3) i syntetyzuje wydarzenia z danej pory roku
 * w zwięzłe, literackie wpisy kroniki w języku polskim.
 */
export function formatSeasonNarrative(
  year: number,
  season: Season,
  events: ChronicleEvent[],
): string[] {
  const seasonEvents = sortSeasonEvents(
    events.filter(
      (e) =>
        e.timestamp.year === year &&
        e.timestamp.season === season &&
        e.importance >= 3,
    ),
  );

  if (seasonEvents.length === 0) {
    return [];
  }

  const prefix = `[Rok ${year}, ${SEASON_PL[season]}]`;
  const consumedIds = new Set<string>();
  const lines: string[] = [];

  const extinctionEvents = seasonEvents.filter((e) => e.type === 'extinction');
  const hasExtinction = extinctionEvents.length > 0;

  // 1. Synteza dramatycznych kontrastów (kryzys chłodu/mrozu + odkrycie ognia / odzieży / schronienia)
  const coldDeaths = seasonEvents.filter(
    (e) => e.type === 'death' && e.metadata?.causeOfDeath === 'hypothermia',
  );
  const coldCrises = seasonEvents.filter((e) => isColdWeatherCrisis(e, season));
  const protectiveDiscoveries = seasonEvents.filter((e) => isColdProtectiveDiscovery(e));

  if ((coldDeaths.length > 0 || coldCrises.length > 0) && protectiveDiscoveries.length > 0) {
    const chosenDiscovery =
      protectiveDiscoveries.find((e) => isFireDiscovery(e)) ?? protectiveDiscoveries[0];

    for (const e of coldDeaths) consumedIds.add(e.id);
    for (const e of coldCrises) consumedIds.add(e.id);
    consumedIds.add(chosenDiscovery.id);

    const deathCount = computeDeathCount(coldDeaths);
    const discoverer = chosenDiscovery.involvedAgentNames[0]?.trim() || 'jeden z ocalałych';
    const female = isFemalePolishName(discoverer);
    const itemNamePl = chosenDiscovery.metadata?.itemNamePl?.trim() || 'ogień';
    const itemAcc = declinePolishMaterial(itemNamePl, 'acc');
    const actionPhrase = formatCraftingActionPl(
      discoverer,
      chosenDiscovery.metadata?.action,
      chosenDiscovery.metadata?.inputNamesPl,
      chosenDiscovery.id,
    );

    if (deathCount > 0) {
      const coldOpener =
        season === 'winter'
          ? pickTemplate(`${year}-${season}-cold-opener`, [
              'Pierwszy mróz zabrał',
              'Bezlitosny mróz zabrał',
              'Srogi mróz zabrał',
            ])
          : 'Nagły przymrozek zabrał';

      if (isFireDiscovery(chosenDiscovery)) {
        const ending = hasExtinction
          ? 'lecz iskra przyszła zbyt późno dla gasnącej osady.'
          : 'wioska przetrwała.';
        lines.push(
          `${prefix} ${coldOpener} ${formatPeopleAcc(deathCount)}, ale ${discoverer} przypadkiem ${actionPhrase} i ${female ? 'rozpaliła' : 'rozpalił'} ${itemAcc} — ${ending}`,
        );
      } else {
        const ending = hasExtinction
          ? 'lecz pomoc przyszła zbyt późno.'
          : 'ocalali przetrwali mrozy.';
        lines.push(
          `${prefix} ${coldOpener} ${formatPeopleAcc(deathCount)}, lecz ${discoverer} ${actionPhrase} i ${female ? 'stworzyła' : 'stworzył'} ${itemAcc} — ${ending}`,
        );
      }
    } else {
      const minTemp = extractMinTemp(coldCrises);
      const tempText = minTemp !== undefined ? ` (${minTemp}°C)` : '';
      if (isFireDiscovery(chosenDiscovery)) {
        lines.push(
          `${prefix} Siarczysty mróz${tempText} ścisnął okolicę, ale ${discoverer} ${actionPhrase} i ${female ? 'rozpaliła' : 'rozpalił'} ${itemAcc} — wioska przetrwała.`,
        );
      } else {
        lines.push(
          `${prefix} Groźny mróz${tempText} zagroził plemieniu, lecz ${discoverer} ${actionPhrase} i ${female ? 'wykonała' : 'wykonał'} ${itemAcc}, ratując osadę.`,
        );
      }
    }
  }

  // 2. Synteza głodu / suszy + odkrycia żywnościowego / łowieckiego / ceramicznego
  const starvationDeaths = seasonEvents.filter(
    (e) =>
      !consumedIds.has(e.id) &&
      e.type === 'death' &&
      e.metadata?.causeOfDeath === 'starvation',
  );
  const droughtCrises = seasonEvents.filter(
    (e) => !consumedIds.has(e.id) && isDroughtWeatherCrisis(e),
  );
  const foodDiscoveries = seasonEvents.filter(
    (e) => !consumedIds.has(e.id) && isFoodSurvivalDiscovery(e),
  );

  if ((starvationDeaths.length > 0 || droughtCrises.length > 0) && foodDiscoveries.length > 0) {
    const chosenDiscovery = foodDiscoveries[0];
    for (const e of starvationDeaths) consumedIds.add(e.id);
    for (const e of droughtCrises) consumedIds.add(e.id);
    consumedIds.add(chosenDiscovery.id);

    const deathCount = computeDeathCount(starvationDeaths);
    const discoverer = chosenDiscovery.involvedAgentNames[0]?.trim() || 'jeden z ocalałych';
    const female = isFemalePolishName(discoverer);
    const itemNamePl = chosenDiscovery.metadata?.itemNamePl?.trim() || 'nowe pożywienie';
    const itemAcc = declinePolishMaterial(itemNamePl, 'acc');
    const actionPhrase = formatCraftingActionPl(
      discoverer,
      chosenDiscovery.metadata?.action,
      chosenDiscovery.metadata?.inputNamesPl,
      chosenDiscovery.id,
    );

    if (deathCount > 0) {
      const ending = hasExtinction
        ? 'lecz ratunek przyszedł za późno.'
        : 'dając osadzie szansę na przetrwanie.';
      lines.push(
        `${prefix} Głód zabrał ${formatPeopleAcc(deathCount)}, ale ${discoverer} ${actionPhrase} i ${female ? 'uzyskała' : 'uzyskał'} ${itemAcc} — ${ending}`,
      );
    } else {
      const maxTemp = extractMaxTemp(droughtCrises);
      const tempText = maxTemp !== undefined ? ` (+${maxTemp}°C)` : '';
      lines.push(
        `${prefix} Dotkliwa susza${tempText} zagroziła zapasom, lecz ${discoverer} ${actionPhrase} i ${female ? 'zdobyła' : 'zdobył'} ${itemAcc}, ratując plemię przed głodem.`,
      );
    }
  }

  // 3. Agregacja pozostałych zgonów według przyczyny
  const remainingDeaths = seasonEvents.filter((e) => !consumedIds.has(e.id) && e.type === 'death');
  const deathsByCause = new Map<CauseOfDeath, ChronicleEvent[]>();
  for (const e of remainingDeaths) {
    const cause: CauseOfDeath = e.metadata?.causeOfDeath ?? 'accident';
    const bucket = deathsByCause.get(cause) ?? [];
    bucket.push(e);
    deathsByCause.set(cause, bucket);
    consumedIds.add(e.id);
  }

  const remainingWeather = seasonEvents.filter(
    (e) => !consumedIds.has(e.id) && e.type === 'weather_crisis',
  );

  for (const [cause, group] of deathsByCause.entries()) {
    let coupledWeather: ChronicleEvent[] = [];
    if (cause === 'hypothermia') {
      coupledWeather = remainingWeather.filter((w) => isColdWeatherCrisis(w, season));
      for (const w of coupledWeather) consumedIds.add(w.id);
    } else if (cause === 'starvation') {
      coupledWeather = remainingWeather.filter((w) => isDroughtWeatherCrisis(w));
      for (const w of coupledWeather) consumedIds.add(w.id);
    }
    lines.push(formatDeathGroupLine(prefix, year, season, cause, group, coupledWeather));
  }

  // 4. Pozostałe kryzysy pogodowe (odfiltrowanie powtarzalnej rutyny bez zgonów i przełomów)
  const unconsumedWeather = seasonEvents.filter(
    (e) => !consumedIds.has(e.id) && e.type === 'weather_crisis',
  );
  if (unconsumedWeather.length > 0) {
    for (const w of unconsumedWeather) consumedIds.add(w.id);
    const hasExtremeWeather = unconsumedWeather.some((w) => {
      const temp = w.metadata?.temperature;
      return (
        (w.importance >= 4 && temp !== undefined && temp <= -21) ||
        (temp !== undefined && temp >= 35)
      );
    });
    if (hasExtremeWeather) {
      lines.push(formatWeatherLine(prefix, year, season, unconsumedWeather));
    }
  }

  // 5. Odkrycia i ponowne odkrycia
  for (const e of seasonEvents) {
    if (consumedIds.has(e.id)) continue;
    if (e.type === 'discovery') {
      consumedIds.add(e.id);
      lines.push(formatStandaloneDiscoveryLine(prefix, e, false));
    } else if (e.type === 'rediscovery') {
      consumedIds.add(e.id);
      lines.push(formatStandaloneDiscoveryLine(prefix, e, true));
    }
  }

  // 6. Utrata wiedzy (agregacja w ramach sezonu)
  const knowledgeLost = seasonEvents.filter(
    (e) => !consumedIds.has(e.id) && e.type === 'knowledge_lost',
  );
  if (knowledgeLost.length > 0) {
    for (const e of knowledgeLost) consumedIds.add(e.id);
    lines.push(formatKnowledgeLostLine(prefix, knowledgeLost));
  }

  // 7. Przełomy epok (deduplikacja po tier)
  const seenTiers = new Set<number>();
  for (const e of seasonEvents) {
    if (consumedIds.has(e.id) || e.type !== 'era_dawn') continue;
    consumedIds.add(e.id);
    const tier = e.metadata?.tier ?? 1;
    if (seenTiers.has(tier)) continue;
    seenTiers.add(tier);
    lines.push(formatEraDawnLine(prefix, e));
  }

  // 8. Współpraca (agregacja sezonowa)
  const cooperations = seasonEvents.filter(
    (e) => !consumedIds.has(e.id) && e.type === 'cooperation',
  );
  if (cooperations.length > 0) {
    for (const e of cooperations) consumedIds.add(e.id);
    lines.push(formatCooperationLine(prefix, cooperations));
  }

  // 9. Konflikty (agregacja sezonowa; pomija duplikaty już opisane śmiercią z konfliktu)
  const conflicts = seasonEvents.filter(
    (e) => !consumedIds.has(e.id) && e.type === 'conflict',
  );
  if (conflicts.length > 0) {
    for (const e of conflicts) consumedIds.add(e.id);
    const nonFatalConflicts = conflicts.filter((c) => c.metadata?.causeOfDeath !== 'conflict');
    if (nonFatalConflicts.length > 0) {
      lines.push(formatConflictLine(prefix, nonFatalConflicts));
    }
  }

  // 10. Narodziny o wysokiej wadze (importance >= 3)
  const births = seasonEvents.filter(
    (e) => !consumedIds.has(e.id) && e.type === 'birth',
  );
  if (births.length > 0) {
    for (const e of births) consumedIds.add(e.id);
    lines.push(formatBirthLine(prefix, year, season, births));
  }

  // 11. Kamienie milowe
  for (const e of seasonEvents) {
    if (consumedIds.has(e.id) || e.type !== 'milestone') continue;
    consumedIds.add(e.id);
    lines.push(`${prefix} ${ensureSentenceEnd(e.description)}`);
  }

  // 12. Zagłada osady (zawsze na końcu wpisów sezonu)
  if (extinctionEvents.length > 0) {
    for (const e of extinctionEvents) consumedIds.add(e.id);
    const lastSurvivor = extinctionEvents[0].involvedAgentNames[0]?.trim();
    const yearUnit = pluralizePl(year, 'roku', 'latach', 'latach');
    if (lastSurvivor) {
      lines.push(
        `${prefix} Wraz z odejściem ostatniego z rodu (${lastSurvivor}) zgasło ostatnie ognisko. Po ${year} ${yearUnit} zmagań osada przestała istnieć.`,
      );
    } else {
      lines.push(
        `${prefix} Zgasło ostatnie ognisko. Po ${year} ${yearUnit} zmagań osada opustoszała na zawsze — pozostały po niej jedynie popiół i nieme narzędzia.`,
      );
    }
  }

  return lines;
}
