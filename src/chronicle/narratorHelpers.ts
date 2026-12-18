import type { ChronicleEvent, Season } from '../types';

export function sortSeasonEvents(events: readonly ChronicleEvent[]): ChronicleEvent[] {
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

export function isColdWeatherCrisis(event: ChronicleEvent, season: Season): boolean {
  if (event.type !== 'weather_crisis') return false;
  const temp = event.metadata?.temperature;
  if (temp !== undefined && temp <= 2) return true;
  if (/mróz|zamieć|śnieg|chłód|zima|lod|frost|blizzard/i.test(event.description)) return true;
  if (/susz|upał|skwar|drought|heatwave/i.test(event.description)) return false;
  return season === 'winter' && (temp === undefined || temp < 15);
}

export function isDroughtWeatherCrisis(event: ChronicleEvent): boolean {
  if (event.type !== 'weather_crisis') return false;
  const temp = event.metadata?.temperature;
  if (temp !== undefined && temp >= 28) return true;
  return /susz|upał|skwar|drought|heatwave/i.test(event.description);
}

export function isFireDiscovery(event: ChronicleEvent): boolean {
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

export function isColdProtectiveDiscovery(event: ChronicleEvent): boolean {
  if (event.type !== 'discovery' && event.type !== 'rediscovery') return false;
  if (isFireDiscovery(event)) return true;
  const itemId = event.metadata?.itemId ?? '';
  const itemName = event.metadata?.itemNamePl ?? '';
  return (
    /garment|shelter|cloak|hut|hide_|clothing|odziez|schronieni|szalas/i.test(itemId) ||
    /odzież|ubrani|okryci|futr|schronien|szałas|chata|płaszcz/i.test(itemName)
  );
}

export function isFoodSurvivalDiscovery(event: ChronicleEvent): boolean {
  if (event.type !== 'discovery' && event.type !== 'rediscovery') return false;
  const itemId = event.metadata?.itemId ?? '';
  const itemName = event.metadata?.itemNamePl ?? '';
  return (
    event.metadata?.action === 'cook' ||
    /cook|meat|spear|bow|trap|pot|kiln|food|pieczon|wloczn|naczyni/i.test(itemId) ||
    /pieczon|gotowan|mięso|włóczni|łuk|sidła|dzban|garnek|naczyni/i.test(itemName)
  );
}

export function extractVictimNames(events: readonly ChronicleEvent[]): string[] {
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

export function computeDeathCount(events: readonly ChronicleEvent[]): number {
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

export function extractMinTemp(events: readonly ChronicleEvent[]): number | undefined {
  let minTemp: number | undefined;
  for (const e of events) {
    const t = e.metadata?.temperature;
    if (t !== undefined && (minTemp === undefined || t < minTemp)) {
      minTemp = t;
    }
  }
  return minTemp;
}

export function extractMaxTemp(events: readonly ChronicleEvent[]): number | undefined {
  let maxTemp: number | undefined;
  for (const e of events) {
    const t = e.metadata?.temperature;
    if (t !== undefined && (maxTemp === undefined || t > maxTemp)) {
      maxTemp = t;
    }
  }
  return maxTemp;
}

export function ensureSentenceEnd(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  if (/[.!?…]$/.test(trimmed)) return trimmed;
  return `${trimmed}.`;
}
