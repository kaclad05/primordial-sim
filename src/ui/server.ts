import { existsSync, readFileSync } from 'node:fs';
import { type IncomingMessage, type ServerResponse, createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatChronicle, scoreDramaticInterest } from '../chronicle';
import { getCauseOfDeathName, getDictionary, getEraName, getItemName } from '../i18n';
import { runSimulation } from '../simulation';
import type { CauseOfDeath, Locale, SimulationMode } from '../types';
import { appendErrorLog } from './demoAndLogging';
import { buildPhysicsEncyclopedia } from './encyclopedia';
import { applyDraftToggle, triggerCampFireHazard } from './campApi';
import { UiSessionManager } from './sessionManager';
import { buildFullTechCatalog } from './techCatalog';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(__dirname, 'public');
const PORT = Number(process.env.PORT ?? 4173);

function parseLocale(raw: string | null): Locale {
  return raw === 'en' ? 'en' : 'pl';
}

function sendJson(res: ServerResponse, status: number, data: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

function handleSimulateApi(url: URL) {
  const seed = url.searchParams.get('seed')?.trim() || 'saga-11';
  const yearsRaw = Number.parseInt(url.searchParams.get('years') ?? '50', 10);
  const years = Number.isFinite(yearsRaw) ? Math.min(1000, Math.max(1, yearsRaw)) : 50;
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
      count: result.summary.deathsByCause[cause] ?? 0,
    }),
  );

  return {
    seed,
    years,
    locale,
    dictionary: getDictionary(locale),
    summary: {
      ...result.summary,
      eraName: getEraName(result.summary.highestTier, locale),
      dramaScore: Math.round(dramaScore * 10) / 10,
      deathsSummary,
    },
    map: result.finalState.map ?? null,
    discoveries: result.finalState.discoveries.map((d) => ({
      itemId: d.itemId,
      itemName: getItemName(d.itemId, locale, d.itemNamePl),
      tier: d.tier,
      firstDiscoveredYear: d.firstDiscoveredYear,
      firstDiscovererName: d.firstDiscovererName,
      isCurrentlyKnown: d.isCurrentlyKnown,
      action: d.recipe.action,
      inputIds: d.recipe.inputIds,
      inputNames: d.recipe.inputIds.map((id) => getItemName(id, locale, id)),
      requiresFire: d.recipe.requiredHeat > 0,
      requiresKiln: d.recipe.requiredHeat >= 900,
    })),
    techCatalog: buildFullTechCatalog(locale),
    chronicleLines,
  };
}

export function createUiServer(saveDir?: string) {
  const manager = new UiSessionManager(saveDir);

  return createServer(async (req, res) => {
    const reqUrl = new URL(req.url ?? '/', `http://localhost:${PORT}`);
    const lang = parseLocale(reqUrl.searchParams.get('lang'));

    try {
      if (reqUrl.pathname === '/api/i18n') {
        return sendJson(res, 200, { locale: lang, dictionary: getDictionary(lang) });
      }
      if (reqUrl.pathname === '/api/encyclopedia') {
        return sendJson(res, 200, buildPhysicsEncyclopedia(lang));
      }
      if (reqUrl.pathname === '/api/simulate') {
        return sendJson(res, 200, handleSimulateApi(reqUrl));
      }
      if (reqUrl.pathname === '/api/game/state' && req.method === 'GET') {
        return sendJson(res, 200, manager.getOrCreateSession(lang));
      }
      if (reqUrl.pathname === '/api/game/new' && req.method === 'POST') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, manager.startNewGame(body as never));
      }
      if (reqUrl.pathname === '/api/game/step' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const action =
          body.action === 'tick'
            ? 'tick'
            : body.action === 'hour'
              ? 'hour'
              : body.action === 'day'
                ? 'day'
                : 'season';
        const count = typeof body.count === 'number' ? body.count : 1;
        return sendJson(res, 200, manager.step(action, (body.lang as Locale) ?? lang, count));
      }
      if (reqUrl.pathname === '/api/game/speed' && req.method === 'POST') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, manager.setSpeed(body.speed as never, (body.lang as Locale) ?? lang));
      }
      if (reqUrl.pathname === '/api/game/directives' && req.method === 'POST') {
        const body = await readJsonBody(req);
        return sendJson(
          res,
          200,
          manager.setDirectives(
            String(body.settlementId ?? ''),
            { preset: body.preset as never, weights: body.weights as never },
            (body.lang as Locale) ?? lang,
          ),
        );
      }
      if (reqUrl.pathname === '/api/game/work-priority' && req.method === 'POST') {
        const body = await readJsonBody(req);
        return sendJson(
          res,
          200,
          manager.setWorkPriority(
            String(body.agentId ?? ''),
            body.category as never,
            Number(body.priority ?? 3) as never,
            (body.lang as Locale) ?? lang,
          ),
        );
      }
      if (reqUrl.pathname === '/api/game/blueprint' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const result = manager.queueBlueprint(
          body.kind as never,
          typeof body.campX === 'number' ? body.campX : undefined,
          typeof body.campY === 'number' ? body.campY : undefined,
          (body.lang as Locale) ?? lang,
        );
        return sendJson(res, result.ok ? 200 : 400, result);
      }
      if (reqUrl.pathname === '/api/game/blueprint/cancel' && req.method === 'POST') {
        const body = await readJsonBody(req);
        return sendJson(
          res,
          200,
          manager.cancelBlueprint(String(body.blueprintId ?? ''), (body.lang as Locale) ?? lang),
        );
      }
      if (reqUrl.pathname === '/api/game/stockpile' && req.method === 'POST') {
        const body = await readJsonBody(req);
        return sendJson(
          res,
          200,
          manager.toggleStockpileZone(
            String(body.zoneId ?? ''),
            Boolean(body.enabled),
            (body.lang as Locale) ?? lang,
          ),
        );
      }
      if (reqUrl.pathname === '/api/game/raid' && req.method === 'POST') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, manager.triggerRaid((body.lang as Locale) ?? lang));
      }
      if (reqUrl.pathname === '/api/game/draft' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const snap = manager.getOrCreateSession((body.lang as Locale) ?? lang);
        const state = manager.getActiveState();
        if (state) applyDraftToggle(state, String(body.agentId ?? 'all'), Boolean(body.drafted));
        return sendJson(res, 200, state ? manager.buildSnapshot((body.lang as Locale) ?? lang) : snap);
      }
      if (reqUrl.pathname === '/api/game/fire' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const state = manager.getActiveState();
        if (state) triggerCampFireHazard(state);
        return sendJson(res, 200, manager.buildSnapshot((body.lang as Locale) ?? lang));
      }
      if (reqUrl.pathname === '/api/game/role' && req.method === 'POST') {
        const body = await readJsonBody(req);
        return sendJson(
          res,
          200,
          manager.assignRole(
            String(body.settlementId ?? ''),
            String(body.agentId ?? ''),
            (body.role as never) ?? null,
            (body.lang as Locale) ?? lang,
          ),
        );
      }
      if (reqUrl.pathname === '/api/game/dilemma' && req.method === 'POST') {
        const body = await readJsonBody(req);
        return sendJson(
          res,
          200,
          manager.resolveDilemma(
            String(body.instanceId ?? ''),
            String(body.choiceId ?? ''),
            (body.lang as Locale) ?? lang,
          ),
        );
      }
      if (reqUrl.pathname === '/api/game/saves' && req.method === 'GET') {
        return sendJson(res, 200, { slots: manager.listSaves() });
      }
      if (reqUrl.pathname === '/api/game/save' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const meta = manager.saveGame(String(body.slotId ?? 'slot-1'), String(body.namePl ?? 'Zapis gry'));
        return sendJson(res, 200, { metadata: meta });
      }
      if (reqUrl.pathname === '/api/game/load' && req.method === 'POST') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, manager.loadGame(String(body.slotId ?? ''), (body.lang as Locale) ?? lang));
      }

      if (reqUrl.pathname === '/styles.css') {
        res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' });
        res.end(readFileSync(join(PUBLIC_DIR, 'styles.css'), 'utf8'));
        return;
      }
      if (reqUrl.pathname === '/mapRenderer.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        res.end(readFileSync(join(PUBLIC_DIR, 'mapRenderer.js'), 'utf8'));
        return;
      }
      if (reqUrl.pathname.startsWith('/assets/')) {
        const assetName = reqUrl.pathname.slice('/assets/'.length);
        if (/^[a-z0-9_.-]+\.(png|jpg|jpeg|webp)$/i.test(assetName)) {
          const assetPath = join(PUBLIC_DIR, 'assets', assetName);
          if (existsSync(assetPath)) {
            const mime = assetName.endsWith('.png')
              ? 'image/png'
              : assetName.endsWith('.webp')
                ? 'image/webp'
                : 'image/jpeg';
            res.writeHead(200, {
              'Content-Type': mime,
              'Cache-Control': 'public, max-age=86400',
            });
            res.end(readFileSync(assetPath));
            return;
          }
        }
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      if (reqUrl.pathname === '/campSprites.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        res.end(readFileSync(join(PUBLIC_DIR, 'campSprites.js'), 'utf8'));
        return;
      }
      if (reqUrl.pathname === '/campAssets.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        res.end(readFileSync(join(PUBLIC_DIR, 'campAssets.js'), 'utf8'));
        return;
      }
      if (reqUrl.pathname === '/campPawns.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        res.end(readFileSync(join(PUBLIC_DIR, 'campPawns.js'), 'utf8'));
        return;
      }
      if (reqUrl.pathname === '/colonyWork.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        res.end(readFileSync(join(PUBLIC_DIR, 'colonyWork.js'), 'utf8'));
        return;
      }
      if (reqUrl.pathname === '/campCombat.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        res.end(readFileSync(join(PUBLIC_DIR, 'campCombat.js'), 'utf8'));
        return;
      }
      if (reqUrl.pathname === '/colonyBuild.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        res.end(readFileSync(join(PUBLIC_DIR, 'colonyBuild.js'), 'utf8'));
        return;
      }
      if (reqUrl.pathname === '/pawnInspector.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        res.end(readFileSync(join(PUBLIC_DIR, 'pawnInspector.js'), 'utf8'));
        return;
      }
      if (reqUrl.pathname === '/campRenderer.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        res.end(readFileSync(join(PUBLIC_DIR, 'campRenderer.js'), 'utf8'));
        return;
      }
      if (reqUrl.pathname === '/tutorial.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        res.end(readFileSync(join(PUBLIC_DIR, 'tutorial.js'), 'utf8'));
        return;
      }
      if (reqUrl.pathname === '/audio.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        res.end(readFileSync(join(PUBLIC_DIR, 'audio.js'), 'utf8'));
        return;
      }
      if (reqUrl.pathname === '/chronicle.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        res.end(readFileSync(join(PUBLIC_DIR, 'chronicle.js'), 'utf8'));
        return;
      }
      if (reqUrl.pathname === '/manifest.webmanifest') {
        res.writeHead(200, { 'Content-Type': 'application/manifest+json; charset=utf-8' });
        res.end(readFileSync(join(PUBLIC_DIR, 'manifest.webmanifest'), 'utf8'));
        return;
      }
      if (reqUrl.pathname === '/app.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        res.end(readFileSync(join(PUBLIC_DIR, 'app.js'), 'utf8'));
        return;
      }

      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(readFileSync(join(PUBLIC_DIR, 'index.html'), 'utf8'));
    } catch (err) {
      appendErrorLog(saveDir ?? join(process.cwd(), '.primordial-saves'), reqUrl.pathname, err);
      const message = err instanceof Error ? err.message : String(err);
      sendJson(res, 500, { error: message });
    }
  });
}

export function startUiServer(
  port: number = PORT,
  saveDir?: string,
): Promise<{ port: number; close: () => Promise<void> }> {
  const host = process.env.HOST ?? '0.0.0.0';
  return new Promise((resolve, reject) => {
    const server = createUiServer(saveDir);
    server.once('error', reject);
    server.listen(port, host, () => {
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : port;
      resolve({
        port: actualPort,
        close: () =>
          new Promise<void>((res, rej) =>
            server.close((err) => (err ? rej(err) : res())),
          ),
      });
    });
  });
}

if (process.env.NODE_ENV !== 'test' && !process.env.VITEST) {
  startUiServer(PORT).then(({ port }) => {
    // eslint-disable-next-line no-console
    console.log(`primordial-sim UI dostępne lokalnie: http://localhost:${port}`);
    const nets = networkInterfaces();
    for (const addrs of Object.values(nets)) {
      for (const net of addrs ?? []) {
        if (net.family === 'IPv4' && !net.internal) {
          // eslint-disable-next-line no-console
          console.log(`primordial-sim UI na telefonie (Wi-Fi/LAN): http://${net.address}:${port}`);
        }
      }
    }
  });
}
