import { getEnglishItemName } from '../i18n/itemsEn';
import type { CauseOfDeath, ChronicleEvent, Season } from '../types';
import {
  ERA_EN,
  SEASON_EN,
  formatCraftingActionEn,
  formatEnglishList,
  formatSoulsCount,
} from './english';
import {
  computeDeathCount,
  extractMaxTemp,
  extractMinTemp,
  isColdProtectiveDiscovery,
  isColdWeatherCrisis,
  isDroughtWeatherCrisis,
  isFireDiscovery,
  isFoodSurvivalDiscovery,
  sortSeasonEvents,
} from './narratorHelpers';
import { pickTemplate } from './polish';

function formatDeathGroupEn(prefix: string, cause: CauseOfDeath, count: number, events: ChronicleEvent[]): string {
  const names = events.flatMap((e) => e.involvedAgentNames).filter(Boolean);
  const who = names.length > 0 && names.length <= 2 ? formatEnglishList(names) : formatSoulsCount(count);
  switch (cause) {
    case 'hypothermia':
      return `${prefix} Bitter frost claimed ${who} before the hearth could be fed.`;
    case 'starvation':
      return `${prefix} Famine swept the camp, taking ${who} in silence.`;
    case 'old_age':
      return `${prefix} ${names.length > 0 ? formatEnglishList(names) : formatSoulsCount(count)} passed peacefully in old age, mourned by the kin.`;
    case 'conflict':
      return `${prefix} A fierce quarrel spilled blood; ${who} fell in the strife.`;
    case 'accident':
      return `${prefix} Misfortune struck during daily toil, claiming ${who}.`;
  }
}

export function formatSeasonNarrativeEn(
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
  if (seasonEvents.length === 0) return [];

  const prefix = `[Year ${year}, ${SEASON_EN[season]}]`;
  const consumedIds = new Set<string>();
  const lines: string[] = [];
  const hasExtinction = seasonEvents.some((e) => e.type === 'extinction');

  // 1. Dramatic cold crisis + fire/shelter/garment synthesis
  const coldDeaths = seasonEvents.filter(
    (e) => e.type === 'death' && e.metadata?.causeOfDeath === 'hypothermia',
  );
  const coldCrises = seasonEvents.filter((e) => isColdWeatherCrisis(e, season));
  const protective = seasonEvents.filter((e) => isColdProtectiveDiscovery(e));

  if ((coldDeaths.length > 0 || coldCrises.length > 0) && protective.length > 0) {
    const chosen = protective.find((e) => isFireDiscovery(e)) ?? protective[0]!;
    coldDeaths.forEach((e) => consumedIds.add(e.id));
    coldCrises.forEach((e) => consumedIds.add(e.id));
    consumedIds.add(chosen.id);

    const deathCount = computeDeathCount(coldDeaths);
    const discoverer = chosen.involvedAgentNames[0]?.trim() || 'one survivor';
    const itemEn = getEnglishItemName(chosen.metadata?.itemId ?? 'fire');
    const actionPhrase = formatCraftingActionEn(
      chosen.metadata?.action,
      chosen.metadata?.inputNamesPl,
      chosen.id,
    );

    if (deathCount > 0) {
      const opener = season === 'winter'
        ? pickTemplate(`${year}-${season}-en-cold`, ['Relentless frost claimed', 'Cruel winter claimed'])
        : 'An untimely frost claimed';
      const ending = hasExtinction ? 'yet the spark came too late for the fading camp.' : 'the settlement endured.';
      const verb = isFireDiscovery(chosen) ? `kindled ${itemEn}` : `crafted ${itemEn}`;
      lines.push(`${prefix} ${opener} ${formatSoulsCount(deathCount)}, yet ${discoverer} ${actionPhrase} and ${verb} — ${ending}`);
    } else {
      const minTemp = extractMinTemp(coldCrises);
      const tempText = minTemp !== undefined ? ` (${minTemp}°C)` : '';
      const verb = isFireDiscovery(chosen) ? `kindled ${itemEn}` : `fashioned ${itemEn}`;
      lines.push(`${prefix} Piercing cold${tempText} gripped the land, but ${discoverer} ${actionPhrase} and ${verb}, shielding the clan.`);
    }
  }

  // 2. Drought/famine + food preservation synthesis
  const famineDeaths = seasonEvents.filter(
    (e) => e.type === 'death' && e.metadata?.causeOfDeath === 'starvation',
  );
  const droughtCrises = seasonEvents.filter((e) => isDroughtWeatherCrisis(e));
  const foodDisc = seasonEvents.filter((e) => isFoodSurvivalDiscovery(e));

  if ((famineDeaths.length > 0 || droughtCrises.length > 0) && foodDisc.length > 0) {
    const chosen = foodDisc[0]!;
    famineDeaths.forEach((e) => consumedIds.add(e.id));
    droughtCrises.forEach((e) => consumedIds.add(e.id));
    consumedIds.add(chosen.id);

    const discoverer = chosen.involvedAgentNames[0]?.trim() || 'one of the clan';
    const itemEn = getEnglishItemName(chosen.metadata?.itemId ?? 'roasted_meat');
    const maxTemp = extractMaxTemp(droughtCrises);
    const tempText = maxTemp !== undefined ? ` (+${maxTemp}°C)` : '';
    lines.push(`${prefix} Parched heat${tempText} withered the wilds, yet ${discoverer} mastered ${itemEn}, sparing the survivors from starvation.`);
  }

  // 3. Remaining deaths grouped by cause
  const deathsByCause = new Map<CauseOfDeath, ChronicleEvent[]>();
  for (const e of seasonEvents) {
    if (consumedIds.has(e.id) || e.type !== 'death') continue;
    const cause = e.metadata?.causeOfDeath ?? 'accident';
    const list = deathsByCause.get(cause) ?? [];
    list.push(e);
    deathsByCause.set(cause, list);
  }
  for (const [cause, group] of deathsByCause.entries()) {
    group.forEach((e) => consumedIds.add(e.id));
    lines.push(formatDeathGroupEn(prefix, cause, computeDeathCount(group), group));
  }

  // 4. Individual remaining events
  for (const e of seasonEvents) {
    if (consumedIds.has(e.id)) continue;
    consumedIds.add(e.id);
    const who = e.involvedAgentNames[0]?.trim() || 'an artisan';
    const itemEn = e.metadata?.itemId ? getEnglishItemName(e.metadata.itemId) : 'a new craft';

    switch (e.type) {
      case 'discovery':
      case 'rediscovery': {
        const verb = e.type === 'rediscovery' ? 'reclaimed the forgotten art of' : 'discovered';
        const action = formatCraftingActionEn(e.metadata?.action, e.metadata?.inputNamesPl, e.id);
        lines.push(`${prefix} ${who} ${action} and ${verb} ${itemEn}.`);
        break;
      }
      case 'knowledge_lost':
        lines.push(`${prefix} With the passing of ${e.metadata?.victimName || who}, the clan lost the art of ${itemEn}.`);
        break;
      case 'archive_recorded':
      case 'knowledge_preserved':
        lines.push(`${prefix} ${who} inscribed ${itemEn} onto lasting records, guarding the lore against oblivion.`);
        break;
      case 'birth':
        lines.push(`${prefix} A child was born in camp — ${e.involvedAgentNames[0] ?? 'a new soul'} — bringing fresh hope to the kin.`);
        break;
      case 'era_dawn':
        lines.push(`${prefix} A new dawn broke over the settlement: the clan entered the ${ERA_EN[e.metadata?.tier ?? 1]}.`);
        break;
      case 'winter_ritual':
        lines.push(`${prefix} Around the winter hearth, the kin shared a solemn feast and passed down ancestral songs.`);
        break;
      case 'schism':
        lines.push(`${prefix} Deep hardship tore at the camp’s unity — ${formatEnglishList(e.involvedAgentNames)} departed to seek their own fate.`);
        break;
      case 'weather_crisis':
        lines.push(`${prefix} Harsh weather swept the region, testing the endurance of every hearth and shelter.`);
        break;
      case 'cooperation':
        lines.push(`${prefix} Side by side, ${formatEnglishList(e.involvedAgentNames)} shared labor and provisions for the common good.`);
        break;
      case 'conflict':
        lines.push(`${prefix} Bitter rivalry erupted between ${formatEnglishList(e.involvedAgentNames)} over dwindling stores.`);
        break;
      case 'epidemic':
      case 'disease':
        lines.push(`${prefix} Fever crept through the huts, forcing healers to tend the stricken day and night.`);
        break;
      case 'healing':
        lines.push(`${prefix} Herbal infusions and steady care restored strength to the ailing.`);
        break;
      case 'trade':
        lines.push(`${prefix} Caravans met along the border, exchanging wares and goodwill between settlements.`);
        break;
      case 'diplomacy':
        lines.push(`${prefix} Envoys sealed a formal pact, reshaping the balance of neighboring clans.`);
        break;
      case 'tech_diffusion':
        lines.push(`${prefix} Travelers and scribes carried knowledge of ${itemEn} across settlement borders.`);
        break;
      case 'settlement_founded':
        lines.push(`${prefix} Pioneers raised new hearths beyond the horizon, founding a daughter settlement.`);
        break;
      case 'domestication':
        lines.push(`${prefix} Herders tamed wild beasts into a steady flock, securing milk, hide, and meat.`);
        break;
      case 'extinction':
        lines.push(`${prefix} The last hearth grew cold. After ${year} years of struggle, the settlement fell silent forever.`);
        break;
      default:
        lines.push(`${prefix} ${e.description}`);
        break;
    }
  }

  return lines;
}
