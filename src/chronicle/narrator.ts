import type { CauseOfDeath, ChronicleEvent, Locale, Season } from '../types';
import { formatSeasonNarrativeEn } from './narratorEn';
import {
  formatBirthLine,
  formatConflictLine,
  formatCooperationLine,
  formatDeathGroupLine,
  formatEraDawnLine,
  formatKnowledgeLostLine,
  formatStandaloneDiscoveryLine,
  formatWeatherLine,
} from './narratorFormatters';
import {
  computeDeathCount,
  ensureSentenceEnd,
  extractMaxTemp,
  extractMinTemp,
  isColdProtectiveDiscovery,
  isColdWeatherCrisis,
  isDroughtWeatherCrisis,
  isFireDiscovery,
  isFoodSurvivalDiscovery,
  sortSeasonEvents,
} from './narratorHelpers';
import {
  SEASON_PL,
  declinePolishMaterial,
  formatCraftingActionPl,
  formatPeopleAcc,
  formatPolishList,
  isFemalePolishName,
  pickTemplate,
  pluralizePl,
  verbPast,
} from './polish';

/**
 * Filtruje szum (importance < 3) i syntetyzuje wydarzenia z danej pory roku
 * w zwięzłe, literackie wpisy kroniki w języku polskim.
 */
export function formatSeasonNarrative(
  year: number,
  season: Season,
  events: ChronicleEvent[],
  locale: Locale = 'pl',
): string[] {
  if (locale === 'en') {
    return formatSeasonNarrativeEn(year, season, events);
  }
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
      const victimNames = formatPolishList(
        starvationDeaths
          .map((e) => e.metadata?.victimName ?? e.involvedAgentNames[0])
          .filter((n): n is string => Boolean(n && n.trim())),
      );
      const ending = hasExtinction
        ? 'lecz ratunek przyszedł za późno.'
        : 'dając osadzie szansę na przetrwanie.';
      lines.push(
        `${prefix} Głód zabrał ${formatPeopleAcc(deathCount)}${victimNames ? ` (${victimNames})` : ''}, ale ${discoverer} ${actionPhrase} i ${female ? 'uzyskała' : 'uzyskał'} ${itemAcc} — ${ending}`,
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

  // 4. Pozostałe kryzysy pogodowe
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

  // 6. Utrata i ocalenie wiedzy
  const knowledgeLost = seasonEvents.filter(
    (e) => !consumedIds.has(e.id) && e.type === 'knowledge_lost',
  );
  if (knowledgeLost.length > 0) {
    for (const e of knowledgeLost) consumedIds.add(e.id);
    lines.push(formatKnowledgeLostLine(prefix, knowledgeLost));
  }

  for (const e of seasonEvents) {
    if (consumedIds.has(e.id) || e.type !== 'knowledge_preserved') continue;
    consumedIds.add(e.id);
    const master = e.involvedAgentNames[0]?.trim() || 'ostatni znawca';
    const itemName = e.metadata?.itemNamePl?.trim() || 'dawna sztuka';
    const itemGen = declinePolishMaterial(itemName, 'gen');
    const mediumLoc =
      e.metadata?.mediumItemId === 'clay_tablet' ? 'glinianej tabliczce' : 'zwoju skórzanym';
    lines.push(
      `${prefix} Choć ${verbPast(master, 'odszedł', 'odeszła')} ${master}, zapis na ${mediumLoc} ocalił wiedzę o wyrobie ${itemGen} dla przyszłych pokoleń.`,
    );
  }

  for (const e of seasonEvents) {
    if (consumedIds.has(e.id) || e.type !== 'archive_recorded') continue;
    consumedIds.add(e.id);
    const actor = e.involvedAgentNames[0]?.trim() || 'Kronikarz osady';
    const itemName = e.metadata?.itemNamePl?.trim() || 'rzemiosło';
    const itemGen = declinePolishMaterial(itemName, 'gen');
    const mediumLoc =
      e.metadata?.mediumItemId === 'clay_tablet' ? 'glinianej tabliczce' : 'zwoju skórzanym';
    lines.push(
      `${prefix} ${actor} ${verbPast(actor, 'utrwalił', 'utrwaliła')} na ${mediumLoc} tajemnicę wyrobu ${itemGen}, wzbogacając archiwum osady.`,
    );
  }

  // 7. Przełomy epok
  const seenTiers = new Set<number>();
  for (const e of seasonEvents) {
    if (consumedIds.has(e.id) || e.type !== 'era_dawn') continue;
    consumedIds.add(e.id);
    const tier = e.metadata?.tier ?? 1;
    if (seenTiers.has(tier)) continue;
    seenTiers.add(tier);
    lines.push(formatEraDawnLine(prefix, e));
  }

  // 8. Współpraca i zimowe rytuały przy palenisku
  const cooperations = seasonEvents.filter(
    (e) => !consumedIds.has(e.id) && e.type === 'cooperation',
  );
  if (cooperations.length > 0) {
    for (const e of cooperations) consumedIds.add(e.id);
    lines.push(formatCooperationLine(prefix, cooperations));
  }

  for (const e of seasonEvents) {
    if (consumedIds.has(e.id) || e.type !== 'winter_ritual') continue;
    consumedIds.add(e.id);
    if (e.metadata?.ritualKind === 'feast') {
      lines.push(
        pickTemplate(`${year}-${season}-ritual-feast-${e.id}`, [
          `${prefix} Przy płonącym palenisku plemię wyprawiło zimową ucztę i rytuał jedności, przekazując młodym pieśni oraz opowieści przodków.`,
          `${prefix} W blasku zimowego ogniska mieszkańcy podzielili się strawą podczas uroczystej uczty, umacniając więzi w osadzie.`,
        ]),
      );
    } else {
      lines.push(
        `${prefix} W mroźną zimową noc plemię skupiło się przy palenisku na wspólnym czuwaniu i obrzędzie jedności.`,
      );
    }
  }

  // 9. Konflikty i rozłamy plemienne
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

  for (const e of seasonEvents) {
    if (consumedIds.has(e.id) || e.type !== 'schism') continue;
    consumedIds.add(e.id);
    const names = e.involvedAgentNames.map((n) => n.trim()).filter(Boolean);
    if (names.length > 0) {
      lines.push(
        `${prefix} Głęboki kryzys doprowadził do rozłamu w plemieniu — ${formatPolishList(names)} opuścili obóz, szukając własnego losu.`,
      );
    } else {
      lines.push(`${prefix} Głęboki kryzys doprowadził do rozłamu — część mieszkańców opuściła osadę.`);
    }
  }

  // 10. Narodziny o wysokiej wadze
  const births = seasonEvents.filter(
    (e) => !consumedIds.has(e.id) && e.type === 'birth',
  );
  if (births.length > 0) {
    for (const e of births) consumedIds.add(e.id);
    lines.push(formatBirthLine(prefix, year, season, births));
  }

  // 11. Kamienie milowe, epidemie i geopolityka
  for (const e of seasonEvents) {
    if (consumedIds.has(e.id)) continue;
    if (
      e.type === 'milestone' ||
      e.type === 'epidemic' ||
      e.type === 'diplomacy' ||
      e.type === 'conquest' ||
      e.type === 'tech_diffusion'
    ) {
      consumedIds.add(e.id);
      lines.push(`${prefix} ${ensureSentenceEnd(e.description)}`);
    }
  }

  // 12. Zagłada osady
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
