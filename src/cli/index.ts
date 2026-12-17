import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  formatChronicle,
  formatChronicleMarkdown,
  formatSeasonNarrative,
  scoreDramaticInterest,
} from '../chronicle';
import { CAUSE_OF_DEATH_PL, getEraNamePl, pluralizePl } from '../chronicle/polish';
import { runSimulation } from '../simulation';
import type { CauseOfDeath, SimulationResult } from '../types';
import { formatCliHelp, parseCliArgs } from './args';

const STORY_SEASON_DELAY_MS = 85;

function sleep(ms: number): Promise<void> {
  return new Promise((resolveTimer) => setTimeout(resolveTimer, ms));
}

function formatMilestone(year: number | undefined): string {
  return year !== undefined ? `rok ${year}` : 'nie odkryto';
}

function printHeader(seed: string, years: number, speed: string): void {
  console.log('====================================================================');
  console.log('  PRIMORDIAL-SIM — Kronika Narodzin i Rozwoju Cywilizacji');
  console.log('====================================================================');
  console.log(`  Ziarno (seed): ${seed}`);
  console.log(`  Horyzont:      ${years} ${pluralizePl(years, 'rok', 'lata', 'lat')}`);
  console.log(`  Tryb narracji: ${speed === 'story' ? 'story (opowieść na żywo)' : 'instant (natychmiastowy)'}`);
  console.log('--------------------------------------------------------------------');
  console.log('');
}

function printSummary(result: SimulationResult): void {
  const { summary, finalState } = result;
  const totalDeaths = (Object.values(summary.deathsByCause) as number[]).reduce(
    (sum, n) => sum + (n ?? 0),
    0,
  );
  const statusText = summary.survived
    ? `Przetrwała (${summary.yearsSimulated} ${pluralizePl(summary.yearsSimulated, 'rok', 'lata', 'lat')})`
    : `Wymarła w roku ${summary.extinctionYear ?? summary.yearsSimulated}`;

  console.log('');
  console.log('--------------------------------------------------------------------');
  console.log('  PODSUMOWANIE DZIEJÓW OSADY');
  console.log('--------------------------------------------------------------------');
  console.log(`  Status cywilizacji:      ${statusText}`);
  console.log(
    `  Populacja (szczyt/koniec): ${summary.peakPopulation} / ${summary.finalAlivePopulation}`,
  );
  console.log(
    `  Najwyższa epoka:         ${getEraNamePl(summary.highestTier)} (Poziom ${summary.highestTier})`,
  );
  console.log(
    `  Odkryte technologie:     ${finalState.discoveries.length} (utracone: ${summary.technologiesLostCount}, odzyskane: ${summary.technologiesRediscoveredCount})`,
  );
  console.log(
    `  Przełomy:                ogień (${formatMilestone(summary.fireDiscoveredYear)}), ceramika (${formatMilestone(summary.ceramicsDiscoveredYear)}), brąz (${formatMilestone(summary.bronzeDiscoveredYear)}), żelazo (${formatMilestone(summary.ironDiscoveredYear)})`,
  );
  console.log(`  Łączna liczba zgonów:    ${totalDeaths}`);

  const causes: CauseOfDeath[] = [
    'starvation',
    'hypothermia',
    'old_age',
    'conflict',
    'accident',
  ];
  for (const cause of causes) {
    const count = summary.deathsByCause[cause] ?? 0;
    if (count > 0) {
      console.log(`    - ${CAUSE_OF_DEATH_PL[cause].padEnd(32)} ${count}`);
    }
  }

  console.log(`  Ocena dramaturgii:       ${scoreDramaticInterest(result).toFixed(1)} pkt`);
  console.log('====================================================================');
}

function exportMarkdown(result: SimulationResult, exportPath: string): void {
  const absolutePath = resolve(exportPath);
  mkdirSync(dirname(absolutePath), { recursive: true });
  const markdown = formatChronicleMarkdown(result);
  writeFileSync(absolutePath, markdown, 'utf8');
  console.log(`Zapisano pełną kronikę Markdown do pliku: ${absolutePath}`);
}

export async function runCli(argv: readonly string[] = process.argv.slice(2)): Promise<number> {
  let options;
  try {
    options = parseCliArgs(argv);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`Błąd argumentów: ${message}`);
    console.error('Użyj flagi --help, aby poznać poprawne wywołanie.');
    return 1;
  }

  if (options.help) {
    console.log(formatCliHelp());
    return 0;
  }

  printHeader(options.seed, options.years, options.speed);

  let result: SimulationResult;
  const seasonBatches: string[][] = [];

  try {
    if (options.speed === 'story') {
      result = runSimulation({
        years: options.years,
        seed: options.seed,
        mode: options.mode,
        onSeasonEnd: (state, seasonEvents) => {
          const lines = formatSeasonNarrative(state.year, state.season, seasonEvents);
          if (lines.length > 0) {
            seasonBatches.push(lines);
          }
        },
      });
    } else {
      result = runSimulation({
        years: options.years,
        seed: options.seed,
        mode: options.mode,
      });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`Błąd podczas uruchamiania symulacji: ${message}`);
    return 1;
  }

  if (options.speed === 'story') {
    if (seasonBatches.length > 0) {
      for (let i = 0; i < seasonBatches.length; i++) {
        for (const line of seasonBatches[i]) {
          console.log(line);
        }
        if (i < seasonBatches.length - 1) {
          await sleep(STORY_SEASON_DELAY_MS);
        }
      }
    } else {
      const fallbackLines = formatChronicle(result.events);
      if (fallbackLines.length === 0) {
        console.log('(Brak przełomowych wydarzeń do opowiedzenia w kronice.)');
      } else {
        for (let i = 0; i < fallbackLines.length; i++) {
          console.log(fallbackLines[i]);
          if (i < fallbackLines.length - 1) {
            await sleep(STORY_SEASON_DELAY_MS);
          }
        }
      }
    }
  } else {
    const lines = formatChronicle(result.events);
    if (lines.length === 0) {
      console.log('(Brak przełomowych wydarzeń do opowiedzenia w kronice.)');
    } else {
      for (const line of lines) {
        console.log(line);
      }
    }
  }

  printSummary(result);

  if (options.exportPath) {
    exportMarkdown(result, options.exportPath);
  }

  return 0;
}

function isExecutedDirectly(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return import.meta.url === pathToFileURL(realpathSync(entry)).href;
  } catch {
    return false;
  }
}

if (isExecutedDirectly()) {
  runCli().then((code) => {
    if (code !== 0) {
      process.exitCode = code;
    }
  });
}
