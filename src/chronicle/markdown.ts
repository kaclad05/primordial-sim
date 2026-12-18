import type { CauseOfDeath, ChronicleEvent, Locale, Season, SimulationResult } from '../types';
import { formatSeasonNarrative } from './narrator';
import {
  CAUSE_OF_DEATH_PL,
  SEASON_ORDER,
  getEraNamePl,
  pluralizePl,
} from './polish';

interface SeasonGroup {
  year: number;
  season: Season;
  events: ChronicleEvent[];
}

function compareChronicleEvents(a: ChronicleEvent, b: ChronicleEvent): number {
  if (a.timestamp.year !== b.timestamp.year) {
    return a.timestamp.year - b.timestamp.year;
  }
  const seasonDiff = SEASON_ORDER[a.timestamp.season] - SEASON_ORDER[b.timestamp.season];
  if (seasonDiff !== 0) {
    return seasonDiff;
  }
  if (a.timestamp.tickInSeason !== b.timestamp.tickInSeason) {
    return a.timestamp.tickInSeason - b.timestamp.tickInSeason;
  }
  if (a.timestamp.totalTicks !== b.timestamp.totalTicks) {
    return a.timestamp.totalTicks - b.timestamp.totalTicks;
  }
  return a.id.localeCompare(b.id);
}

function groupEventsBySeason(events: readonly ChronicleEvent[]): SeasonGroup[] {
  if (events.length === 0) return [];
  const sorted = [...events].sort(compareChronicleEvents);
  const groups: SeasonGroup[] = [];

  for (const event of sorted) {
    const last = groups[groups.length - 1];
    if (
      last &&
      last.year === event.timestamp.year &&
      last.season === event.timestamp.season
    ) {
      last.events.push(event);
    } else {
      groups.push({
        year: event.timestamp.year,
        season: event.timestamp.season,
        events: [event],
      });
    }
  }

  return groups;
}

/**
 * Grupuje chronologicznie zdarzenia według (rok, pora roku) i generuje
 * przefiltrowane, zsyntetyzowane wpisy kroniki w języku polskim.
 */
export function formatChronicle(events: ChronicleEvent[], locale: Locale = 'pl'): string[] {
  const groups = groupEventsBySeason(events);
  const lines: string[] = [];

  for (const group of groups) {
    const narrative = formatSeasonNarrative(group.year, group.season, group.events, locale);
    lines.push(...narrative);
  }

  return lines;
}

function formatMilestoneYear(year: number | undefined): string {
  return year !== undefined ? `Rok ${year}` : 'Nie odkryto';
}

function formatPercentage(part: number, total: number): string {
  if (total <= 0) return '0.0%';
  return `${((part / total) * 100).toFixed(1)}%`;
}

function buildEpilogue(result: SimulationResult): string {
  const { summary, finalState } = result;
  const eraName = getEraNamePl(summary.highestTier);
  const yearsLabel = `${summary.yearsSimulated} ${pluralizePl(summary.yearsSimulated, 'roku', 'lat', 'lat')}`;

  if (summary.survived) {
    const popPart = `Na koniec ${yearsLabel} osada liczyła ${summary.finalAlivePopulation} żywych ${pluralizePl(summary.finalAlivePopulation, 'mieszkańca', 'mieszkańców', 'mieszkańców')} (szczytowo ${summary.peakPopulation})`;
    const techPart =
      summary.highestTier >= 3
        ? ` i zdołała wspiąć się aż na poziom: ${eraName}.`
        : summary.highestTier >= 1
          ? `, osiągając etap określany jako ${eraName}.`
          : `, opierając przetrwanie na prostych darach natury.`;

    let memoryPart = '';
    if (summary.technologiesRediscoveredCount > 0) {
      memoryPart = ` Choć pamięć o ${summary.technologiesLostCount} ${pluralizePl(summary.technologiesLostCount, 'technologii', 'technologiach', 'technologiach')} gasła wraz ze starszyzną, kolejne pokolenia zdołały odzyskać ${summary.technologiesRediscoveredCount} z nich.`;
    } else if (summary.technologiesLostCount > 0) {
      memoryPart = ` Część wiedzy (${summary.technologiesLostCount}) przepadła wraz z odejściem dawnych mistrzów, pozostawiając miejsce na przyszłe odkrycia.`;
    } else if (finalState.discoveries.length > 0) {
      memoryPart = ` Przekazywana z pokolenia na pokolenie wiedza przetrwała w pamięci ocalałych bez strat.`;
    }

    return `${popPart}${techPart}${memoryPart} Płomień osady nie zgasł i jej dzieje trwają nadal.`;
  }

  const fallYear = summary.extinctionYear ?? summary.yearsSimulated;
  const fallEra =
    summary.highestTier >= 2
      ? `Mimo osiągnięcia etapu (${eraName}), ciężkie próby okazały się silniejsze niż wola przetrwania.`
      : `Młodemu plemieniu nie udało się okiełznać surowego świata na tyle długo, by przetrwać kryzysy.`;

  return `Dzieje osady dobiegły końca w ${fallYear}. roku, choć w czasach rozkwitu liczyła ona ${summary.peakPopulation} ${pluralizePl(summary.peakPopulation, 'mieszkańca', 'mieszkańców', 'mieszkańców')}. ${fallEra} Po wymarłej społeczności pozostały jedynie ślady dawnych ognisk i porzucone narzędzia.`;
}

/**
 * Generuje kompletny, sformatowany raport kroniki w formacie Markdown po polsku.
 */
export function formatChronicleMarkdown(result: SimulationResult): string {
  const { summary, events, finalState } = result;
  const sections: string[] = [];

  sections.push(`# Kronika Osady (Seed: ${summary.seed})`);
  sections.push('');

  const statusText = summary.survived
    ? `Przetrwała (${summary.yearsSimulated} ${pluralizePl(summary.yearsSimulated, 'rok', 'lata', 'lat')})`
    : `Wymarła w roku ${summary.extinctionYear ?? summary.yearsSimulated}`;

  const eraLabel = `${getEraNamePl(summary.highestTier)} (Poziom ${summary.highestTier})`;

  sections.push(
    `Zapis dziejów pierwotnej społeczności z ziarna **\`${summary.seed}\`**. Osada osiągnęła poziom rozwoju **${eraLabel}** i w szczytowym momencie liczyła **${summary.peakPopulation}** ${pluralizePl(summary.peakPopulation, 'mieszkańca', 'mieszkańców', 'mieszkańców')}.`,
  );
  sections.push('');

  sections.push('## Podsumowanie cywilizacji');
  sections.push('');
  sections.push('| Parametr | Wartość |');
  sections.push('| --- | --- |');
  sections.push(`| Lata symulacji | ${summary.yearsSimulated} |`);
  sections.push(`| Status cywilizacji | ${statusText} |`);
  sections.push(`| Szczytowa populacja | ${summary.peakPopulation} |`);
  sections.push(`| Końcowa populacja | ${summary.finalAlivePopulation} |`);
  sections.push(`| Najwyższa epoka | ${eraLabel} |`);
  sections.push(`| Rok odkrycia ognia | ${formatMilestoneYear(summary.fireDiscoveredYear)} |`);
  sections.push(`| Rok odkrycia ceramiki | ${formatMilestoneYear(summary.ceramicsDiscoveredYear)} |`);
  sections.push(`| Rok odkrycia brązu | ${formatMilestoneYear(summary.bronzeDiscoveredYear)} |`);
  sections.push(`| Rok odkrycia żelaza | ${formatMilestoneYear(summary.ironDiscoveredYear)} |`);
  sections.push(`| Utracone technologie | ${summary.technologiesLostCount} |`);
  sections.push(`| Ponownie odkryte technologie | ${summary.technologiesRediscoveredCount} |`);
  const optionalStats: Array<[string, number | undefined]> = [
    ['Zapisy w archiwum', summary.archivedTechnologiesCount],
    ['Zimowe rytuały przy palenisku', summary.winterRitualsCount],
    ['Rozłamy plemienne', summary.schismsCount],
    ['Epidemie zarazy', summary.epidemicsCount],
    ['Traktaty i sojusze', summary.treatiesCount],
    ['Podboje osad', summary.conquestsCount],
    ['Dyfuzja technologii', summary.diffusedTechnologiesCount],
  ];
  for (const [label, val] of optionalStats) {
    if ((val ?? 0) > 0) sections.push(`| ${label} | ${val} |`);
  }
  sections.push('');

  // Zgony według przyczyn
  const causes: CauseOfDeath[] = [
    'starvation',
    'hypothermia',
    'old_age',
    'conflict',
    'accident',
  ];
  const totalDeaths = causes.reduce(
    (acc, cause) => acc + (summary.deathsByCause[cause] ?? 0),
    0,
  );
  const sortedCauses = [...causes].sort((a, b) => {
    const diff = (summary.deathsByCause[b] ?? 0) - (summary.deathsByCause[a] ?? 0);
    return diff !== 0 ? diff : a.localeCompare(b);
  });

  sections.push('### Zgony według przyczyn');
  sections.push('');
  sections.push('| Przyczyna śmierci | Liczba zgonów | Udział |');
  sections.push('| --- | ---: | ---: |');
  for (const cause of sortedCauses) {
    const count = summary.deathsByCause[cause] ?? 0;
    sections.push(
      `| ${CAUSE_OF_DEATH_PL[cause]} | ${count} | ${formatPercentage(count, totalDeaths)} |`,
    );
  }
  sections.push(`| **Łącznie** | **${totalDeaths}** | **100.0%** |`);
  sections.push('');

  // Odkrycia technologiczne (jeśli występują)
  if (finalState.discoveries.length > 0) {
    sections.push('### Dziedzictwo technologiczne');
    sections.push('');
    sections.push('| Technologia / Przedmiot | Poziom | Rok odkrycia | Odkrywca | Status |');
    sections.push('| --- | :---: | :---: | --- | --- |');
    const sortedDiscoveries = [...finalState.discoveries].sort(
      (a, b) => a.firstDiscoveredYear - b.firstDiscoveredYear || a.tier - b.tier,
    );
    for (const d of sortedDiscoveries) {
      const status = d.isCurrentlyKnown
        ? d.rediscoveredCount > 0
          ? `Odzyskana (${d.rediscoveredCount}×)`
          : 'Znana'
        : 'Utracona';
      sections.push(
        `| ${d.itemNamePl} | ${d.tier} | Rok ${d.firstDiscoveredYear} | ${d.firstDiscovererName} | ${status} |`,
      );
    }
    sections.push('');
  }

  // Przebieg dziejów pogrupowany dekadami
  sections.push('## Przebieg dziejów');
  sections.push('');

  const seasonGroups = groupEventsBySeason(events);
  const decadeBuckets = new Map<number, string[]>();

  for (const group of seasonGroups) {
    const entries = formatSeasonNarrative(group.year, group.season, group.events);
    if (entries.length === 0) continue;
    const decadeIndex = Math.floor((Math.max(1, group.year) - 1) / 10);
    const bucket = decadeBuckets.get(decadeIndex) ?? [];
    for (const line of entries) {
      const formatted = line.replace(/^(\[Rok \d+, [^\]]+\])\s*/, '**$1** ');
      bucket.push(`- ${formatted}`);
    }
    decadeBuckets.set(decadeIndex, bucket);
  }

  if (decadeBuckets.size === 0) {
    sections.push(
      '*Kronika nie odnotowała przełomowych wydarzeń w dziejach tej osady.*',
    );
    sections.push('');
  } else {
    const sortedDecades = [...decadeBuckets.keys()].sort((a, b) => a - b);
    for (const decadeIdx of sortedDecades) {
      const startYear = decadeIdx * 10 + 1;
      const endYear = (decadeIdx + 1) * 10;
      sections.push(`### Lata ${startYear}–${endYear}`);
      sections.push('');
      for (const bullet of decadeBuckets.get(decadeIdx) ?? []) {
        sections.push(bullet);
      }
      sections.push('');
    }
  }

  sections.push('## Epilog');
  sections.push('');
  sections.push(buildEpilogue(result));
  sections.push('');

  return sections.join('\n');
}

/**
 * Deterministyczna ocena wartości dramatycznej i fabularnej symulacji.
 * Premiuje długie przetrwanie (lub późny dramatyczny upadek), przełomy technologiczne,
 * utratę i odzyskiwanie wiedzy, przetrwane kryzysy oraz sezonowe kontrasty.
 * Puste, szybkie wymarcia (lata 1–3) otrzymują bardzo niską punktację.
 */
export function scoreDramaticInterest(result: SimulationResult): number {
  const { summary, events, finalState } = result;

  let score = 0;

  // 1. Długowieczność i dramaturgia przetrwania / późnego upadku
  const effectiveYears = summary.survived
    ? summary.yearsSimulated
    : (summary.extinctionYear ?? summary.yearsSimulated);

  if (!summary.survived && effectiveYears <= 3) {
    // Wczesne wymarcie bez rozbudowanej historii nie powinno trafiać do czołówki
    return Math.max(0, Math.round((effectiveYears * 2 + finalState.discoveries.length * 3) * 10) / 10);
  }

  score += Math.min(effectiveYears, 100) * 0.45;
  if (summary.survived) {
    score += 22;
  } else if (effectiveYears >= 25 && summary.highestTier >= 2) {
    // Tragiczny upadek rozwiniętej cywilizacji po dekadach walki
    score += 24;
  } else if (effectiveYears >= 15) {
    score += 10;
  }

  // 2. Postęp technologiczny
  if (summary.fireDiscoveredYear !== undefined) score += 14;
  if (summary.ceramicsDiscoveredYear !== undefined) score += 20;
  if (summary.bronzeDiscoveredYear !== undefined) score += 30;
  if (summary.ironDiscoveredYear !== undefined) score += 45;
  score += summary.highestTier * 10;
  score += Math.min(finalState.discoveries.length, 25) * 1.5;

  // 3. Cykl utraty i odzyskania wiedzy
  score += Math.min(summary.technologiesLostCount, 6) * 8;
  score += Math.min(summary.technologiesRediscoveredCount, 6) * 20;

  // 4. Wydarzenia fabularne i sezony kontrastów
  let weatherCrises = 0;
  let conflicts = 0;
  let cooperations = 0;
  let births = 0;
  let eraDawns = 0;
  let preserved = 0;
  let rituals = 0;
  let schisms = 0;

  for (const e of events) {
    if (e.importance < 3) continue;
    switch (e.type) {
      case 'weather_crisis':
        weatherCrises++;
        break;
      case 'conflict':
        conflicts++;
        break;
      case 'cooperation':
        cooperations++;
        break;
      case 'birth':
        births++;
        break;
      case 'era_dawn':
        eraDawns++;
        break;
      case 'knowledge_preserved':
        preserved++;
        break;
      case 'winter_ritual':
        rituals++;
        break;
      case 'schism':
        schisms++;
        break;
      default:
        break;
    }
  }

  score += Math.min(weatherCrises, 6) * 4;
  score += Math.min(conflicts, 6) * 4.5;
  score += Math.min(cooperations, 6) * 3.5;
  score += Math.min(births, 6) * 3;
  score += Math.min(eraDawns, 4) * 6;
  score += Math.min(preserved, 4) * 8;
  score += Math.min(rituals, 5) * 2.5;
  score += Math.min(schisms, 3) * 10;

  // Bonus za sezony o silnym kontraście (kryzys zimna / głodu + odkrycie w tej samej porze)
  const seasonGroups = groupEventsBySeason(events);
  let contrastSeasons = 0;
  for (const group of seasonGroups) {
    const hasCrisisOrDeath = group.events.some(
      (e) =>
        e.importance >= 3 &&
        (e.type === 'weather_crisis' ||
          (e.type === 'death' &&
            (e.metadata?.causeOfDeath === 'hypothermia' ||
              e.metadata?.causeOfDeath === 'starvation'))),
    );
    const hasDiscovery = group.events.some(
      (e) =>
        e.importance >= 3 &&
        (e.type === 'discovery' || e.type === 'rediscovery'),
    );
    if (hasCrisisOrDeath && hasDiscovery) {
      contrastSeasons++;
    }
  }
  score += Math.min(contrastSeasons, 3) * 14;

  // 5. Dynamika demograficzna
  const totalDeaths = Object.values(summary.deathsByCause).reduce(
    (sum, n) => sum + (n ?? 0),
    0,
  );
  if (totalDeaths > 0) {
    score += Math.min(totalDeaths, 30) * 0.7;
  }
  if (summary.peakPopulation > 0) {
    score += Math.min(summary.peakPopulation, 40) * 0.5;
  }
  if (summary.peakPopulation >= 10 && totalDeaths > 0 && births > 0) {
    score += 10;
  }

  return Math.max(0, Math.round(score * 10) / 10);
}
