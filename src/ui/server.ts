import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatChronicle, scoreDramaticInterest } from '../chronicle';
import {
  getCauseOfDeathName,
  getDictionary,
  getEraName,
  getItemName,
} from '../i18n';
import { runSimulation } from '../simulation';
import type { CauseOfDeath, Locale, SimulationMode } from '../types';

const __dirname = dirname(fileURLToPath(import.meta.url));
const HTML_PATH = join(__dirname, 'public', 'index.html');
const PORT = Number(process.env.PORT ?? 4173);

function parseLocale(raw: string | null): Locale {
  return raw === 'en' ? 'en' : 'pl';
}

function handleSimulateApi(url: URL) {
  const seed = url.searchParams.get('seed')?.trim() || 'saga-11';
  const yearsRaw = Number.parseInt(url.searchParams.get('years') ?? '50', 10);
  const years = Number.isFinite(yearsRaw) ? Math.min(250, Math.max(1, yearsRaw)) : 50;
  const modeParam = url.searchParams.get('mode');
  const mode: SimulationMode = modeParam === 'classic' ? 'classic' : 'world';
  const locale = parseLocale(url.searchParams.get('lang'));

  const result = runSimulation({ seed, years, mode });
  const chronicleLines = formatChronicle(result.events, locale);
  const dramaScore = scoreDramaticInterest(result);

  const deathsSummary = (Object.keys(result.summary.deathsByCause) as CauseOfDeath[]).map(
    (cause) => ({
      cause,
      label: getCauseOfDeathName(cause, locale),
      labelPl: getCauseOfDeathName(cause, 'pl'),
      count: result.summary.deathsByCause[cause] ?? 0,
    }),
  );

  return {
    locale,
    dictionary: getDictionary(locale),
    summary: {
      ...result.summary,
      eraName: getEraName(result.summary.highestTier, locale),
      eraNamePl: getEraName(result.summary.highestTier, 'pl'),
      dramaScore: Math.round(dramaScore * 10) / 10,
      deathsSummary,
    },
    map: result.finalState.map ?? null,
    settlements: (result.finalState.settlements ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      x: s.x,
      y: s.y,
      tileBiome: s.tileBiome,
      foundedYear: s.foundedYear,
      highestTierReached: s.highestTierReached,
      relations: s.relations,
      isAbandoned: s.isAbandoned,
      stocks: s.biome.stocks,
      shelterCount: s.biome.shelterCount,
      granaryCount: s.biome.granaryCount ?? 0,
      stoneBuildingCount: s.biome.stoneBuildingCount ?? 0,
      hasKiln: s.biome.hasKiln,
      hasWrittenRecords: s.biome.hasWrittenRecords ?? false,
    })),
    biome: {
      stocks: result.finalState.biome.stocks,
      shelterCount: result.finalState.biome.shelterCount,
      granaryCount: result.finalState.biome.granaryCount ?? 0,
      stoneBuildingCount: result.finalState.biome.stoneBuildingCount ?? 0,
      cartCount: result.finalState.biome.cartCount ?? 0,
      hasKiln: result.finalState.biome.hasKiln,
      hasWrittenRecords: result.finalState.biome.hasWrittenRecords ?? false,
    },
    discoveries: result.finalState.discoveries.map((d) => ({
      itemId: d.itemId,
      itemName: getItemName(d.itemId, locale, d.itemNamePl),
      itemNamePl: d.itemNamePl,
      tier: d.tier,
      firstDiscoveredYear: d.firstDiscoveredYear,
      firstDiscoveredSeason: d.firstDiscoveredSeason,
      firstDiscovererName: d.firstDiscovererName,
      isCurrentlyKnown: d.isCurrentlyKnown,
      lostCount: d.lostCount,
      rediscoveredCount: d.rediscoveredCount,
    })),
    alivePopulation: result.finalState.population
      .filter((a) => a.status === 'alive')
      .map((a) => ({
        id: a.id,
        name: a.name,
        age: Math.floor(a.age),
        gender: a.gender,
        role: a.role ?? 'generalist',
        isSick: Boolean(a.isSick),
        settlementId: a.settlementId ?? 'settlement-1',
        traits: a.traits,
        knownRecipesCount: a.knownRecipes.length,
      })),
    chronicleLines,
    events: result.events
      .filter((e) => e.importance >= 2)
      .slice(-300)
      .map((e) => ({
        id: e.id,
        year: e.timestamp.year,
        season: e.timestamp.season,
        type: e.type,
        importance: e.importance,
        description: e.description,
      })),
  };
}

const server = createServer((req, res) => {
  const reqUrl = new URL(req.url ?? '/', `http://localhost:${PORT}`);

  if (reqUrl.pathname === '/api/i18n') {
    const locale = parseLocale(reqUrl.searchParams.get('lang'));
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ locale, dictionary: getDictionary(locale) }));
    return;
  }

  if (reqUrl.pathname === '/api/simulate') {
    try {
      const payload = handleSimulateApi(reqUrl);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(payload));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: message }));
    }
    return;
  }

  if (reqUrl.pathname === '/' || reqUrl.pathname === '/index.html') {
    const html = readFileSync(HTML_PATH, 'utf8');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

server.listen(PORT, () => {
  console.log(`primordial-sim UI uruchomiony na http://localhost:${PORT}`);
});
