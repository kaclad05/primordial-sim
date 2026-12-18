import { scoreDramaticInterest } from '../chronicle';
import { CAUSE_OF_DEATH_PL } from '../chronicle/polish';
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
