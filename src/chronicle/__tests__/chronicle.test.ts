import { describe, expect, it } from 'vitest';
import {
  formatChronicle,
  formatChronicleMarkdown,
  formatSeasonNarrative,
  scoreDramaticInterest,
} from '../index';
import { parseCliArgs } from '../../cli/args';
import { runCli } from '../../cli/index';
import { computeBenchmarkStats, formatBenchmarkReport } from '../../cli/benchmark';
import type {
  ChronicleEvent,
  Season,
  SimulationResult,
  WorldState,
} from '../../types';

function makeEvent(
  overrides: Partial<ChronicleEvent> & {
    id: string;
    year?: number;
    season?: Season;
    tickInSeason?: number;
  },
): ChronicleEvent {
  const year = overrides.year ?? 1;
  const season = overrides.season ?? 'spring';
  const tickInSeason = overrides.tickInSeason ?? 1;

  return {
    id: overrides.id,
    timestamp: overrides.timestamp ?? {
      year,
      season,
      tickInSeason,
      totalTicks: (year - 1) * 12 + tickInSeason,
    },
    type: overrides.type ?? 'milestone',
    importance: overrides.importance ?? 3,
    involvedAgents: overrides.involvedAgents ?? [],
    involvedAgentNames: overrides.involvedAgentNames ?? [],
    description: overrides.description ?? 'Zdarzenie testowe.',
    metadata: overrides.metadata,
  };
}

function makeWorldState(overrides: Partial<WorldState> = {}): WorldState {
  return {
    seed: 'test-seed-1',
    year: 25,
    season: 'autumn',
    tickInSeason: 3,
    totalTicks: 300,
    weather: 'clear',
    temperature: 12,
    biome: {
      stocks: { wood: 40, stone: 30 },
      communalStore: [],
      activeFireTicks: 6,
      campHeatLevel: 5,
      shelterCount: 2,
      hasKiln: true,
    },
    population: [],
    discoveries: [
      {
        recipe: {
          id: 'rub:flint+wood->fire',
          action: 'rub',
          inputIds: ['flint', 'wood'],
          outputId: 'fire',
          outputNamePl: 'ogień',
          outputTier: 1,
          requiredHeat: 0,
        },
        itemId: 'fire',
        itemNamePl: 'ogień',
        tier: 1,
        firstDiscoveredYear: 4,
        firstDiscoveredSeason: 'winter',
        firstDiscovererName: 'Marek',
        isCurrentlyKnown: true,
        lostCount: 0,
        rediscoveredCount: 0,
      },
      {
        recipe: {
          id: 'heat:clay->clay_pot',
          action: 'heat',
          inputIds: ['clay'],
          outputId: 'clay_pot',
          outputNamePl: 'gliniany dzban',
          outputTier: 2,
          requiredHeat: 4,
        },
        itemId: 'clay_pot',
        itemNamePl: 'gliniany dzban',
        tier: 2,
        firstDiscoveredYear: 11,
        firstDiscoveredSeason: 'summer',
        firstDiscovererName: 'Dobrawa',
        isCurrentlyKnown: true,
        lostCount: 1,
        rediscoveredCount: 1,
      },
      {
        recipe: {
          id: 'smelt:copper_ore+tin_ore->bronze',
          action: 'smelt',
          inputIds: ['copper_ore', 'tin_ore'],
          outputId: 'bronze',
          outputNamePl: 'brąz',
          outputTier: 3,
          requiredHeat: 8,
        },
        itemId: 'bronze',
        itemNamePl: 'brąz',
        tier: 3,
        firstDiscoveredYear: 19,
        firstDiscoveredSeason: 'autumn',
        firstDiscovererName: 'Gniewomir',
        isCurrentlyKnown: false,
        lostCount: 1,
        rediscoveredCount: 0,
      },
    ],
    events: [],
    highestTierReached: 3,
    isExtinct: false,
    ...overrides,
  };
}

function makeRichSimulationResult(seed = 'epoka-42'): SimulationResult {
  const events: ChronicleEvent[] = [
    makeEvent({
      id: 'evt-noise-1',
      year: 1,
      season: 'spring',
      type: 'cooperation',
      importance: 1,
      involvedAgentNames: ['Marek'],
      description: 'Marek zebrał kilka gałęzi.',
    }),
    makeEvent({
      id: 'evt-frost-death-1',
      year: 4,
      season: 'winter',
      tickInSeason: 1,
      type: 'death',
      importance: 4,
      involvedAgentNames: ['Zofia', 'Jan'],
      description: 'Zofia i Jan zamarzli podczas mrozu.',
      metadata: {
        causeOfDeath: 'hypothermia',
        deathCount: 2,
        temperature: -15,
      },
    }),
    makeEvent({
      id: 'evt-fire-discovery',
      year: 4,
      season: 'winter',
      tickInSeason: 2,
      type: 'discovery',
      importance: 5,
      involvedAgentNames: ['Marek'],
      description: 'Marek rozpalił ogień.',
      metadata: {
        itemId: 'fire',
        itemNamePl: 'ogień',
        action: 'bind',
        inputNamesPl: ['krzemień', 'drewno'],
        tier: 1,
      },
    }),
    makeEvent({
      id: 'evt-era-2',
      year: 11,
      season: 'summer',
      tickInSeason: 2,
      type: 'era_dawn',
      importance: 5,
      description: 'Epoka Ceramiki.',
      metadata: { tier: 2, itemNamePl: 'gliniany dzban' },
    }),
    makeEvent({
      id: 'evt-loss-pot',
      year: 15,
      season: 'winter',
      tickInSeason: 1,
      type: 'knowledge_lost',
      importance: 4,
      involvedAgentNames: ['Dobrawa'],
      description: 'Utracono ceramikę.',
      metadata: { itemId: 'clay_pot', itemNamePl: 'gliniany dzban', tier: 2 },
    }),
    makeEvent({
      id: 'evt-rediscovery-pot',
      year: 18,
      season: 'spring',
      tickInSeason: 2,
      type: 'rediscovery',
      importance: 4,
      involvedAgentNames: ['Anna'],
      description: 'Anna odzyskała dzban.',
      metadata: {
        itemId: 'clay_pot',
        itemNamePl: 'gliniany dzban',
        action: 'heat',
        inputNamesPl: ['glina'],
        tier: 2,
      },
    }),
    makeEvent({
      id: 'evt-bronze',
      year: 19,
      season: 'autumn',
      tickInSeason: 2,
      type: 'discovery',
      importance: 5,
      involvedAgentNames: ['Gniewomir'],
      description: 'Gniewomir wytopił brąz.',
      metadata: {
        itemId: 'bronze',
        itemNamePl: 'brąz',
        action: 'smelt',
        inputNamesPl: ['ruda miedzi', 'ruda cyny'],
        tier: 3,
      },
    }),
  ];

  const finalState = makeWorldState({ seed, events });

  return {
    finalState,
    events,
    summary: {
      seed,
      yearsSimulated: 25,
      survived: true,
      peakPopulation: 14,
      finalAlivePopulation: 9,
      highestTier: 3,
      fireDiscoveredYear: 4,
      ceramicsDiscoveredYear: 11,
      bronzeDiscoveredYear: 19,
      deathsByCause: {
        starvation: 3,
        hypothermia: 2,
        old_age: 4,
        conflict: 1,
        accident: 0,
      },
      technologiesLostCount: 2,
      technologiesRediscoveredCount: 1,
    },
  };
}

describe('formatSeasonNarrative & formatChronicle', () => {
  it('odfiltrowuje szum o niskiej wadze (importance < 3)', () => {
    const events: ChronicleEvent[] = [
      makeEvent({
        id: 'noise-1',
        year: 1,
        season: 'spring',
        importance: 1,
        type: 'cooperation',
        description: 'Rutynowe zbieractwo jagód.',
      }),
      makeEvent({
        id: 'noise-2',
        year: 1,
        season: 'spring',
        importance: 2,
        type: 'birth',
        involvedAgentNames: ['Kalina'],
        description: 'Narodziny w spokojnym roku.',
      }),
    ];

    expect(formatSeasonNarrative(1, 'spring', events)).toEqual([]);
    expect(formatChronicle(events)).toEqual([]);
  });

  it('syntetyzuje zimowe zgony z mrozu oraz odkrycie ognia w jedno dramatyczne zdanie', () => {
    const events: ChronicleEvent[] = [
      makeEvent({
        id: 'cold-death-1',
        year: 4,
        season: 'winter',
        tickInSeason: 1,
        type: 'death',
        importance: 4,
        involvedAgentNames: ['Zofia', 'Jan'],
        description: 'Mróz zabił dwie osoby.',
        metadata: { causeOfDeath: 'hypothermia', deathCount: 2, temperature: -14 },
      }),
      makeEvent({
        id: 'fire-disc',
        year: 4,
        season: 'winter',
        tickInSeason: 2,
        type: 'discovery',
        importance: 5,
        involvedAgentNames: ['Marek'],
        description: 'Odkryto ogień.',
        metadata: {
          itemId: 'fire',
          itemNamePl: 'ogień',
          action: 'bind',
          inputNamesPl: ['krzemień', 'drewno'],
          tier: 1,
        },
      }),
    ];

    const lines = formatSeasonNarrative(4, 'winter', events);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^\[Rok 4, Zima\] /);
    expect(lines[0]).toContain('2 osoby');
    expect(lines[0]).toContain('Marek');
    expect(lines[0]).toContain('krzemień');
    expect(lines[0]).toContain('drewnem');
    expect(lines[0]).toContain('ogień');
    expect(lines[0]).toContain('wioska przetrwała');
  });

  it('syntetyzuje kryzys pogodowy mrozu i odkrycie schronienia lub odzieży ze skóry', () => {
    const events: ChronicleEvent[] = [
      makeEvent({
        id: 'weather-frost',
        year: 2,
        season: 'winter',
        tickInSeason: 1,
        type: 'weather_crisis',
        importance: 4,
        description: 'Silny mróz nadciągnął nad osadę.',
        metadata: { temperature: -16 },
      }),
      makeEvent({
        id: 'hide-garment',
        year: 2,
        season: 'winter',
        tickInSeason: 2,
        type: 'discovery',
        importance: 4,
        involvedAgentNames: ['Dobrawa'],
        description: 'Dobrawa uszyła odzież ze skóry.',
        metadata: {
          itemId: 'hide_garment',
          itemNamePl: 'odzież ze skóry',
          action: 'bind',
          inputNamesPl: ['surowa skóra', 'sznur roślinny'],
          tier: 1,
        },
      }),
    ];

    const lines = formatSeasonNarrative(2, 'winter', events);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^\[Rok 2, Zima\] /);
    expect(lines[0]).toContain('Dobrawa');
    expect(lines[0]).toContain('odzież ze skóry');
  });

  it('agreguje wiele zgonów z tej samej przyczyny w jednej porze roku do jednego wpisu', () => {
    const events: ChronicleEvent[] = [
      makeEvent({
        id: 'starv-1',
        year: 7,
        season: 'autumn',
        tickInSeason: 1,
        type: 'death',
        importance: 3,
        involvedAgentNames: ['Anna'],
        description: 'Anna zmarła z głodu.',
        metadata: { causeOfDeath: 'starvation', victimName: 'Anna' },
      }),
      makeEvent({
        id: 'starv-2',
        year: 7,
        season: 'autumn',
        tickInSeason: 2,
        type: 'death',
        importance: 3,
        involvedAgentNames: ['Piotr'],
        description: 'Piotr zmarł z głodu.',
        metadata: { causeOfDeath: 'starvation', victimName: 'Piotr' },
      }),
      makeEvent({
        id: 'starv-3',
        year: 7,
        season: 'autumn',
        tickInSeason: 3,
        type: 'death',
        importance: 3,
        involvedAgentNames: ['Kasia'],
        description: 'Kasia zmarła z głodu.',
        metadata: { causeOfDeath: 'starvation', victimName: 'Kasia' },
      }),
    ];

    const lines = formatSeasonNarrative(7, 'autumn', events);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^\[Rok 7, Jesień\] /);
    expect(lines[0]).toContain('3');
    expect(lines[0]).toContain('Anna');
    expect(lines[0]).toContain('Piotr');
    expect(lines[0]).toContain('Kasia');
  });

  it('generuje deterministyczną prozę dla utraty wiedzy, przełomu epoki i zagłady osady', () => {
    const events: ChronicleEvent[] = [
      makeEvent({
        id: 'loss-bronze',
        year: 22,
        season: 'winter',
        tickInSeason: 1,
        type: 'knowledge_lost',
        importance: 4,
        involvedAgentNames: ['Gniewomir'],
        description: 'Gniewomir zabrał tajemnicę brązu.',
        metadata: { itemId: 'bronze', itemNamePl: 'brąz', tier: 3 },
      }),
      makeEvent({
        id: 'era-bronze',
        year: 19,
        season: 'autumn',
        tickInSeason: 1,
        type: 'era_dawn',
        importance: 5,
        description: 'Rozpoczęła się Epoka Brązu.',
        metadata: { tier: 3 },
      }),
      makeEvent({
        id: 'extinct-end',
        year: 22,
        season: 'winter',
        tickInSeason: 3,
        type: 'extinction',
        importance: 5,
        involvedAgentNames: ['Gniewomir'],
        description: 'Osada wymarła.',
      }),
    ];

    const firstRun = formatChronicle(events);
    const secondRun = formatChronicle(events);

    expect(firstRun).toEqual(secondRun);
    expect(firstRun).toHaveLength(3);
    expect(firstRun[0]).toContain('[Rok 19, Jesień]');
    expect(firstRun[0]).toContain('Epoka Brązu');
    expect(firstRun[1]).toContain('[Rok 22, Zima]');
    expect(firstRun[1]).toContain('Gniewomir');
    expect(firstRun[1]).toContain('brązu');
    expect(firstRun[2]).toContain('[Rok 22, Zima]');
    expect(firstRun[2]).toContain('przestała istnieć');
  });
});

describe('formatChronicleMarkdown & scoreDramaticInterest', () => {
  it('generuje poprawny dokument Markdown z nagłówkami, tabelą statystyk i wpisami dekadowymi', () => {
    const result = makeRichSimulationResult('epoka-42');
    const md = formatChronicleMarkdown(result);

    expect(md).toContain('# Kronika Osady (Seed: epoka-42)');
    expect(md).toContain('## Podsumowanie cywilizacji');
    expect(md).toContain('### Zgony według przyczyn');
    expect(md).toContain('### Dziedzictwo technologiczne');
    expect(md).toContain('## Przebieg dziejów');
    expect(md).toContain('### Lata 1–10');
    expect(md).toContain('### Lata 11–20');
    expect(md).toContain('## Epilog');
    expect(md).toContain('Epoka Brązu (Poziom 3)');
    expect(md).toContain('| Rok odkrycia ognia | Rok 4 |');
    expect(md).toContain('| Rok odkrycia brązu | Rok 19 |');
    expect(md).toContain('[Rok 4, Zima]');
    expect(md).toContain('[Rok 19, Jesień]');
    expect(md).toContain('Głód i niedostatek');
  });

  it('przyznaje wyższą ocenę dramaturgii bogatej cywilizacji niż pustemu wczesnemu wymarciu', () => {
    const rich = makeRichSimulationResult('rich-1');
    const emptyEarly: SimulationResult = {
      finalState: makeWorldState({
        seed: 'dead-1',
        year: 1,
        season: 'winter',
        discoveries: [],
        events: [],
        highestTierReached: 0,
        isExtinct: true,
        extinctionYear: 1,
      }),
      events: [
        makeEvent({
          id: 'dead-end',
          year: 1,
          season: 'winter',
          type: 'extinction',
          importance: 5,
          description: 'Wymarcie w 1. roku.',
        }),
      ],
      summary: {
        seed: 'dead-1',
        yearsSimulated: 1,
        survived: false,
        extinctionYear: 1,
        peakPopulation: 5,
        finalAlivePopulation: 0,
        highestTier: 0,
        deathsByCause: {
          starvation: 5,
          hypothermia: 0,
          old_age: 0,
          conflict: 0,
          accident: 0,
        },
        technologiesLostCount: 0,
        technologiesRediscoveredCount: 0,
      },
    };

    expect(scoreDramaticInterest(rich)).toBeGreaterThan(scoreDramaticInterest(emptyEarly));
    expect(scoreDramaticInterest(emptyEarly)).toBeLessThan(15);
    expect(scoreDramaticInterest(rich)).toBe(scoreDramaticInterest(rich));
  });
});

describe('parseCliArgs', () => {
  it('zwraca domyślne wartości bez przekazanych flag', () => {
    expect(parseCliArgs([])).toEqual({
      years: 50,
      seed: 'primordial-1',
      speed: 'instant',
      mode: 'world',
      help: false,
    });
  });

  it('poprawnie parsuje --years, --seed, --speed, --mode, --export oraz składnię z "="', () => {
    expect(
      parseCliArgs([
        '--years',
        '100',
        '--seed',
        'zima-77',
        '--speed',
        'story',
        '--mode',
        'classic',
        '--export',
        'out/kronika.md',
      ]),
    ).toEqual({
      years: 100,
      seed: 'zima-77',
      speed: 'story',
      mode: 'classic',
      exportPath: 'out/kronika.md',
      help: false,
    });

    expect(
      parseCliArgs(['--years=30', '--seed=alpha', '--speed=instant', '--help']),
    ).toEqual({
      years: 30,
      seed: 'alpha',
      speed: 'instant',
      mode: 'world',
      help: true,
    });
  });

  it('odrzuca nieprawidłowe wartości --speed oraz --years', () => {
    expect(() => parseCliArgs(['--speed', 'turbo'])).toThrow(/--speed/);
    expect(() => parseCliArgs(['--years', '0'])).toThrow(/--years/);
    expect(() => parseCliArgs(['--years', '-5'])).toThrow(/--years/);
    expect(() => parseCliArgs(['--years', '12.5'])).toThrow(/--years/);
    expect(() => parseCliArgs(['--years', 'abc'])).toThrow(/--years/);
    expect(() => parseCliArgs(['--years'])).toThrow(/--years/);
    expect(() => parseCliArgs(['--unknown'])).toThrow(/Nieznana flaga/);
  });
});

describe('benchmark statistics helpers', () => {
  it('agreguje wyniki symulacji i formatuje raport balansu po polsku', () => {
    const rich = makeRichSimulationResult('sim-1');
    const stats = computeBenchmarkStats([rich], 25, 125);
    const report = formatBenchmarkReport(stats);

    expect(stats.runs).toBe(1);
    expect(stats.survivedPct).toBe(100);
    expect(stats.extinctPct).toBe(0);
    expect(stats.totalDeaths).toBe(10);
    expect(stats.topSeeds[0]?.seed).toBe('sim-1');
    expect(report).toContain('BENCHMARK BALANSU PRIMORDIAL-SIM');
    expect(report).toContain('PRZEŻYWALNOŚĆ CYWILIZACJI');
    expect(report).toContain('POSTĘP TECHNOLOGICZNY');
    expect(report).toContain('NAJCZĘSTSZE PRZYCZYNY ŚMIERCI');
    expect(report).toContain('TOP 3 NAJCIEKAWSZE SEEDY');
  });
});

describe('dodatkowe typy zdarzeń i runCli', () => {
  it('obsługuje współpracę, konflikt, narodziny o wysokiej wadze i ponowne odkrycie', () => {
    const events: ChronicleEvent[] = [
      makeEvent({
        id: 'coop-1',
        year: 6,
        season: 'summer',
        tickInSeason: 1,
        type: 'cooperation',
        importance: 3,
        involvedAgentNames: ['Marek', 'Anna'],
        description: 'Wspólne polowanie na zwierzynę.',
      }),
      makeEvent({
        id: 'conf-1',
        year: 8,
        season: 'winter',
        tickInSeason: 1,
        type: 'conflict',
        importance: 3,
        involvedAgentNames: ['Boruta'],
        description: 'Kradzież racji.',
      }),
      makeEvent({
        id: 'birth-low',
        year: 9,
        season: 'spring',
        tickInSeason: 1,
        type: 'birth',
        importance: 2,
        involvedAgentNames: ['Mały'],
        description: 'Zwykłe narodziny.',
      }),
      makeEvent({
        id: 'birth-high',
        year: 9,
        season: 'spring',
        tickInSeason: 2,
        type: 'birth',
        importance: 3,
        involvedAgentNames: ['Kalina'],
        description: 'Narodziny nadziei.',
      }),
      makeEvent({
        id: 'redisc-1',
        year: 14,
        season: 'autumn',
        tickInSeason: 1,
        type: 'rediscovery',
        importance: 4,
        involvedAgentNames: ['Anna'],
        description: 'Odzyskanie ceramiki.',
        metadata: {
          itemId: 'clay_pot',
          itemNamePl: 'gliniany dzban',
          action: 'heat',
          inputNamesPl: ['glina'],
          tier: 2,
        },
      }),
    ];

    const lines = formatChronicle(events);
    expect(lines).toHaveLength(4);
    expect(lines[0]).toContain('[Rok 6, Lato]');
    expect(lines[0]).toContain('Marek i Anna');
    expect(lines[1]).toContain('[Rok 8, Zima]');
    expect(lines[1]).toContain('Boruta');
    expect(lines[2]).toContain('[Rok 9, Wiosna]');
    expect(lines[2]).toContain('Kalina');
    expect(lines[2]).not.toContain('Mały');
    expect(lines[3]).toContain('[Rok 14, Jesień]');
    expect(lines[3]).toContain('gliniany dzban');
  });

  it('runCli obsługuje --help oraz zwraca kod błędu dla niepoprawnych flag', async () => {
    const helpCode = await runCli(['--help']);
    expect(helpCode).toBe(0);

    const errCode = await runCli(['--speed', 'niepoprawny']);
    expect(errCode).toBe(1);
  });

  it('narrator i markdown obsługują archiwa, zimowe rytuały i rozłamy plemienne', () => {
    const events: ChronicleEvent[] = [
      makeEvent({
        id: 'arch-1',
        year: 12,
        season: 'autumn',
        type: 'archive_recorded',
        importance: 3,
        involvedAgents: ['a1'],
        involvedAgentNames: ['Dobrawa'],
        description: 'Zapis na tabliczce.',
        metadata: {
          itemId: 'bronze_ingot',
          itemNamePl: 'brąz',
          mediumItemId: 'clay_tablet',
          mediumNamePl: 'gliniana tabliczka',
        },
      }),
      makeEvent({
        id: 'pres-1',
        year: 15,
        season: 'winter',
        type: 'knowledge_preserved',
        importance: 4,
        involvedAgents: ['a1'],
        involvedAgentNames: ['Dobrawa'],
        description: 'Ocalona wiedza.',
        metadata: {
          itemId: 'bronze_ingot',
          itemNamePl: 'brąz',
          mediumItemId: 'clay_tablet',
          mediumNamePl: 'gliniana tabliczka',
        },
      }),
      makeEvent({
        id: 'rit-1',
        year: 15,
        season: 'winter',
        type: 'winter_ritual',
        importance: 3,
        description: 'Zimowa uczta.',
        metadata: { ritualKind: 'feast', populationAlive: 8 },
      }),
      makeEvent({
        id: 'sch-1',
        year: 18,
        season: 'spring',
        type: 'schism',
        importance: 4,
        involvedAgents: ['a2', 'a3'],
        involvedAgentNames: ['Gniewomir', 'Boruta'],
        description: 'Rozłam.',
        metadata: { departedCount: 2, populationAlive: 6 },
      }),
    ];

    const lines = formatChronicle(events);
    expect(lines).toHaveLength(4);
    expect(lines[0]).toContain('glinianej tabliczce');
    expect(lines[1]).toContain('ocalił wiedzę');
    expect(lines[2]).toMatch(/ucztę|ogniska/);
    expect(lines[3]).toContain('rozłamu');
    expect(lines[3]).toContain('Gniewomir i Boruta');

    const md = formatChronicleMarkdown({
      finalState: makeWorldState(),
      events,
      summary: {
        seed: 'culture-seed',
        yearsSimulated: 25,
        survived: true,
        peakPopulation: 12,
        finalAlivePopulation: 6,
        highestTier: 3,
        deathsByCause: {
          starvation: 1,
          hypothermia: 0,
          old_age: 2,
          conflict: 0,
          accident: 0,
        },
        technologiesLostCount: 0,
        technologiesRediscoveredCount: 0,
        archivedTechnologiesCount: 2,
        winterRitualsCount: 4,
        schismsCount: 1,
      },
    });
    expect(md).toContain('Zapisy w archiwum | 2');
    expect(md).toContain('Zimowe rytuały przy palenisku | 4');
    expect(md).toContain('Rozłamy plemienne | 1');
  });
});

