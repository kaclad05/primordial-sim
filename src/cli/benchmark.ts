import { realpathSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { scoreDramaticInterest } from '../chronicle';
import { CAUSE_OF_DEATH_PL, getEraNamePl, pluralizePl } from '../chronicle/polish';
import { runSimulation } from '../simulation';
import type { CauseOfDeath, SimulationResult, TechTier } from '../types';

export interface BenchmarkConfig {
  runs: number;
  years: number;
  seedPrefix: string;
  help: boolean;
}

export interface TechMilestoneStats {
  label: string;
  discoveredCount: number;
  discoveryRatePct: number;
  averageYear: number | null;
}

export interface DeathCauseStat {
  cause: CauseOfDeath;
  label: string;
  count: number;
  sharePct: number;
}

export interface TopSeedEntry {
  seed: string;
  score: number;
  survived: boolean;
  extinctionYear?: number;
  highestTier: TechTier;
  peakPopulation: number;
  finalAlivePopulation: number;
  technologiesLostCount: number;
  technologiesRediscoveredCount: number;
}

export interface BenchmarkReportStats {
  runs: number;
  yearsPerRun: number;
  durationMs: number;
  survivedCount: number;
  survivedPct: number;
  extinctCount: number;
  extinctPct: number;
  earlyExtinctionCount: number;
  earlyExtinctionPct: number;
  averageExtinctionYear: number | null;
  averagePeakPopulation: number;
  averageFinalPopulation: number;
  milestones: TechMilestoneStats[];
  metalTier3PlusCount: number;
  metalTier3PlusPct: number;
  deathCauses: DeathCauseStat[];
  totalDeaths: number;
  totalTechnologiesLost: number;
  averageTechnologiesLostPerRun: number;
  totalTechnologiesRediscovered: number;
  recoveryRatePct: number;
  topSeeds: TopSeedEntry[];
}

export const DEFAULT_BENCHMARK_RUNS = 100;
export const DEFAULT_BENCHMARK_YEARS = 100;
export const DEFAULT_BENCHMARK_PREFIX = 'sim-';

export function formatBenchmarkHelp(): string {
  return [
    'primordial-sim benchmark — test balansu i statystyka N×Y symulacji',
    '',
    'Użycie:',
    '  npm run benchmark -- [opcje]',
    '  npx tsx src/cli/benchmark.ts [opcje]',
    '',
    'Opcje:',
    `  --runs <N>      Liczba niezależnych symulacji (domyślnie: ${DEFAULT_BENCHMARK_RUNS})`,
    `  --years <N>     Liczba lat na każdą symulację (domyślnie: ${DEFAULT_BENCHMARK_YEARS})`,
    `  --prefix <S>    Prefiks ziarna seed (domyślnie: "${DEFAULT_BENCHMARK_PREFIX}")`,
    '  -h, --help      Wyświetla tę pomoc',
  ].join('\n');
}

function parsePositiveInt(raw: string, flag: string): number {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`Nieprawidłowa wartość flagi ${flag} ("${raw}"): oczekiwano dodatniej liczby całkowitej.`);
  }
  const value = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`Nieprawidłowa wartość flagi ${flag} ("${raw}"): wartość musi być większa od zera.`);
  }
  return value;
}

export function parseBenchmarkArgs(argv: readonly string[]): BenchmarkConfig {
  const config: BenchmarkConfig = {
    runs: DEFAULT_BENCHMARK_RUNS,
    years: DEFAULT_BENCHMARK_YEARS,
    seedPrefix: DEFAULT_BENCHMARK_PREFIX,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const rawArg = argv[i];
    if (rawArg === '-h' || rawArg === '--help') {
      config.help = true;
      continue;
    }
    if (!rawArg.startsWith('--')) {
      throw new Error(`Nieznany argument: "${rawArg}". Użyj --help, aby zobaczyć opcje.`);
    }

    const eqIndex = rawArg.indexOf('=');
    const flagName = eqIndex >= 0 ? rawArg.slice(0, eqIndex) : rawArg;
    let value = eqIndex >= 0 ? rawArg.slice(eqIndex + 1) : undefined;

    if (value === undefined) {
      value = argv[i + 1];
      if (value === undefined) {
        throw new Error(`Flaga ${flagName} wymaga podania wartości.`);
      }
      i++;
    }

    switch (flagName) {
      case '--runs':
        config.runs = parsePositiveInt(value, '--runs');
        break;
      case '--years':
        config.years = parsePositiveInt(value, '--years');
        break;
      case '--prefix':
        if (value.trim().length === 0) {
          throw new Error('Wartość flagi --prefix nie może być pusta.');
        }
        config.seedPrefix = value;
        break;
      default:
        throw new Error(`Nieznana flaga: "${flagName}". Użyj --help, aby zobaczyć opcje.`);
    }
  }

  return config;
}

function buildMilestoneStat(
  label: string,
  years: readonly (number | undefined)[],
  totalRuns: number,
): TechMilestoneStats {
  const discoveredYears = years.filter((y): y is number => y !== undefined);
  const discoveredCount = discoveredYears.length;
  const discoveryRatePct = totalRuns > 0 ? (discoveredCount / totalRuns) * 100 : 0;
  const averageYear =
    discoveredCount > 0
      ? discoveredYears.reduce((sum, y) => sum + y, 0) / discoveredCount
      : null;

  return {
    label,
    discoveredCount,
    discoveryRatePct,
    averageYear,
  };
}

export function computeBenchmarkStats(
  results: readonly SimulationResult[],
  yearsPerRun: number,
  durationMs: number,
): BenchmarkReportStats {
  const runs = results.length;
  let survivedCount = 0;
  let extinctCount = 0;
  let earlyExtinctionCount = 0;
  let extinctionYearSum = 0;
  let peakPopSum = 0;
  let finalPopSum = 0;
  let metalTier3PlusCount = 0;
  let totalTechnologiesLost = 0;
  let totalTechnologiesRediscovered = 0;

  const fireYears: (number | undefined)[] = [];
  const ceramicsYears: (number | undefined)[] = [];
  const bronzeYears: (number | undefined)[] = [];
  const ironYears: (number | undefined)[] = [];

  const deathTotals: Record<CauseOfDeath, number> = {
    starvation: 0,
    hypothermia: 0,
    old_age: 0,
    conflict: 0,
    accident: 0,
  };

  const scoredRuns: TopSeedEntry[] = [];

  for (const result of results) {
    const { summary } = result;
    if (summary.survived) {
      survivedCount++;
    } else {
      extinctCount++;
      const extYear = summary.extinctionYear ?? summary.yearsSimulated;
      extinctionYearSum += extYear;
      if (extYear <= 3) {
        earlyExtinctionCount++;
      }
    }

    peakPopSum += summary.peakPopulation;
    finalPopSum += summary.finalAlivePopulation;

    fireYears.push(summary.fireDiscoveredYear);
    ceramicsYears.push(summary.ceramicsDiscoveredYear);
    bronzeYears.push(summary.bronzeDiscoveredYear);
    ironYears.push(summary.ironDiscoveredYear);

    if (summary.highestTier >= 3) {
      metalTier3PlusCount++;
    }

    totalTechnologiesLost += summary.technologiesLostCount;
    totalTechnologiesRediscovered += summary.technologiesRediscoveredCount;

    for (const cause of Object.keys(deathTotals) as CauseOfDeath[]) {
      deathTotals[cause] += summary.deathsByCause[cause] ?? 0;
    }

    scoredRuns.push({
      seed: summary.seed,
      score: scoreDramaticInterest(result),
      survived: summary.survived,
      extinctionYear: summary.extinctionYear,
      highestTier: summary.highestTier,
      peakPopulation: summary.peakPopulation,
      finalAlivePopulation: summary.finalAlivePopulation,
      technologiesLostCount: summary.technologiesLostCount,
      technologiesRediscoveredCount: summary.technologiesRediscoveredCount,
    });
  }

  const totalDeaths = (Object.values(deathTotals) as number[]).reduce(
    (sum, n) => sum + n,
    0,
  );

  const deathCauses: DeathCauseStat[] = (Object.keys(deathTotals) as CauseOfDeath[])
    .map((cause) => ({
      cause,
      label: CAUSE_OF_DEATH_PL[cause],
      count: deathTotals[cause],
      sharePct: totalDeaths > 0 ? (deathTotals[cause] / totalDeaths) * 100 : 0,
    }))
    .sort((a, b) => b.count - a.count || a.cause.localeCompare(b.cause));

  scoredRuns.sort((a, b) => b.score - a.score || a.seed.localeCompare(b.seed));

  return {
    runs,
    yearsPerRun,
    durationMs,
    survivedCount,
    survivedPct: runs > 0 ? (survivedCount / runs) * 100 : 0,
    extinctCount,
    extinctPct: runs > 0 ? (extinctCount / runs) * 100 : 0,
    earlyExtinctionCount,
    earlyExtinctionPct: runs > 0 ? (earlyExtinctionCount / runs) * 100 : 0,
    averageExtinctionYear: extinctCount > 0 ? extinctionYearSum / extinctCount : null,
    averagePeakPopulation: runs > 0 ? peakPopSum / runs : 0,
    averageFinalPopulation: runs > 0 ? finalPopSum / runs : 0,
    milestones: [
      buildMilestoneStat('Ogień (Tier 1)', fireYears, runs),
      buildMilestoneStat('Glina / Ceramika (Tier 2)', ceramicsYears, runs),
      buildMilestoneStat('Brąz / Metale (Tier 3)', bronzeYears, runs),
      buildMilestoneStat('Żelazo (Tier 4)', ironYears, runs),
    ],
    metalTier3PlusCount,
    metalTier3PlusPct: runs > 0 ? (metalTier3PlusCount / runs) * 100 : 0,
    deathCauses,
    totalDeaths,
    totalTechnologiesLost,
    averageTechnologiesLostPerRun: runs > 0 ? totalTechnologiesLost / runs : 0,
    totalTechnologiesRediscovered,
    recoveryRatePct:
      totalTechnologiesLost > 0
        ? (totalTechnologiesRediscovered / totalTechnologiesLost) * 100
        : 0,
    topSeeds: scoredRuns.slice(0, 3),
  };
}

export function formatBenchmarkReport(stats: BenchmarkReportStats): string {
  const durationSec = (stats.durationMs / 1000).toFixed(2);
  const totalSimYears = stats.runs * stats.yearsPerRun;
  const lines: string[] = [];

  lines.push('========================================================================');
  lines.push(`  BENCHMARK BALANSU PRIMORDIAL-SIM (${stats.runs} symulacji × ${stats.yearsPerRun} lat)`);
  lines.push('========================================================================');
  lines.push(
    `  Czas wykonania: ${durationSec} s (${totalSimYears} zasymulowanych lat | ${(stats.durationMs / Math.max(1, stats.runs)).toFixed(2)} ms/sym)`,
  );
  lines.push('');

  lines.push('1. PRZEŻYWALNOŚĆ CYWILIZACJI');
  lines.push('------------------------------------------------------------------------');
  lines.push(
    `  Wymarłe cywilizacje:            ${String(stats.extinctPct.toFixed(1) + '%').padStart(7)} (${stats.extinctCount}/${stats.runs})`,
  );
  lines.push(
    `  Przetrwałe do ${stats.yearsPerRun}. roku:        ${String(stats.survivedPct.toFixed(1) + '%').padStart(7)} (${stats.survivedCount}/${stats.runs})`,
  );
  lines.push(
    `  Wymarłe wcześnie (lata 1–3):    ${String(stats.earlyExtinctionPct.toFixed(1) + '%').padStart(7)} (${stats.earlyExtinctionCount}/${stats.runs})`,
  );
  lines.push(
    `  Średni rok upadku (wymarłych):  ${stats.averageExtinctionYear !== null ? `${stats.averageExtinctionYear.toFixed(1)} rok` : 'brak upadków'}`,
  );
  lines.push(
    `  Średnia populacja (szczyt/kon): ${stats.averagePeakPopulation.toFixed(1)} / ${stats.averageFinalPopulation.toFixed(1)}`,
  );
  lines.push('');

  lines.push('2. POSTĘP TECHNOLOGICZNY (ODKRYCIA)');
  lines.push('------------------------------------------------------------------------');
  lines.push('  Technologia                  | % odkryć | Liczba | Śr. rok odkrycia');
  lines.push('  -----------------------------+----------+--------+------------------');
  for (const m of stats.milestones) {
    const label = m.label.padEnd(28);
    const pct = `${m.discoveryRatePct.toFixed(1)}%`.padStart(8);
    const count = `${m.discoveredCount}/${stats.runs}`.padStart(6);
    const avg = m.averageYear !== null ? `rok ${m.averageYear.toFixed(1)}` : 'nie odkryto';
    lines.push(`  ${label} | ${pct} | ${count} | ${avg}`);
  }
  lines.push(
    `  Osiągnięty Poziom >= 3 (metale): ${stats.metalTier3PlusPct.toFixed(1)}% (${stats.metalTier3PlusCount}/${stats.runs})`,
  );
  lines.push('');

  lines.push('3. NAJCZĘSTSZE PRZYCZYNY ŚMIERCI');
  lines.push('------------------------------------------------------------------------');
  if (stats.totalDeaths === 0) {
    lines.push('  Nie odnotowano żadnych zgonów we wszystkich przebiegach.');
  } else {
    lines.push('  Przyczyna śmierci                  |  Zgony | Udział');
    lines.push('  -----------------------------------+--------+--------');
    for (const d of stats.deathCauses) {
      const label = d.label.padEnd(34);
      const count = String(d.count).padStart(6);
      const share = `${d.sharePct.toFixed(1)}%`.padStart(6);
      lines.push(`  ${label} | ${count} | ${share}`);
    }
    lines.push(`  Łącznie zgonów: ${stats.totalDeaths}`);
  }
  lines.push('');

  lines.push('4. UTRACONE I PONOWNIE ODKRYTE TECHNOLOGIE');
  lines.push('------------------------------------------------------------------------');
  lines.push(
    `  Łącznie utraconych technologii:     ${stats.totalTechnologiesLost} (śr. ${stats.averageTechnologiesLostPerRun.toFixed(2)} na symulację)`,
  );
  lines.push(
    `  Ponownie odkryte technologie:       ${stats.totalTechnologiesRediscovered} (odzyskano ${stats.recoveryRatePct.toFixed(1)}% utraconych)`,
  );
  lines.push('');

  lines.push('5. TOP 3 NAJCIEKAWSZE SEEDY (OCENA DRAMATURGII)');
  lines.push('------------------------------------------------------------------------');
  if (stats.topSeeds.length === 0) {
    lines.push('  Brak danych.');
  } else {
    stats.topSeeds.forEach((entry, index) => {
      const rank = `#${index + 1}`;
      const status = entry.survived
        ? `przetrwała (${entry.finalAlivePopulation} os.)`
        : `wymarła w ${entry.extinctionYear ?? stats.yearsPerRun}. r.`;
      const era = `${getEraNamePl(entry.highestTier)} (T${entry.highestTier})`;
      lines.push(
        `  ${rank} ${entry.seed.padEnd(12)} | ${entry.score.toFixed(1).padStart(5)} pkt | ${era.padEnd(28)} | szczyt: ${String(entry.peakPopulation).padStart(2)} os. | ${status} | utrata/odzysk: ${entry.technologiesLostCount}/${entry.technologiesRediscoveredCount}`,
      );
    });
  }
  lines.push('========================================================================');

  return lines.join('\n');
}

export function runBenchmark(argv: readonly string[] = process.argv.slice(2)): number {
  let config: BenchmarkConfig;
  try {
    config = parseBenchmarkArgs(argv);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`Błąd argumentów benchmarku: ${message}`);
    return 1;
  }

  if (config.help) {
    console.log(formatBenchmarkHelp());
    return 0;
  }

  console.log(
    `Uruchamianie benchmarku: ${config.runs} ${pluralizePl(config.runs, 'symulacja', 'symulacje', 'symulacji')} × ${config.years} ${pluralizePl(config.years, 'rok', 'lata', 'lat')} (prefiks "${config.seedPrefix}")...`,
  );

  const results: SimulationResult[] = [];
  const start = performance.now();

  try {
    for (let i = 1; i <= config.runs; i++) {
      const seed = `${config.seedPrefix}${i}`;
      const result = runSimulation({
        years: config.years,
        seed,
      });
      results.push(result);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`Benchmark przerwany z powodu błędu silnika symulacji: ${message}`);
    return 1;
  }

  const durationMs = performance.now() - start;
  const stats = computeBenchmarkStats(results, config.years, durationMs);
  console.log('');
  console.log(formatBenchmarkReport(stats));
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
  const code = runBenchmark();
  if (code !== 0) {
    process.exitCode = code;
  }
}
