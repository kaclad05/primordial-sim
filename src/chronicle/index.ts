import type { ChronicleEvent, Season, SimulationResult } from '../types';

export function formatSeasonNarrative(
  _year: number,
  _season: Season,
  _events: ChronicleEvent[],
): string[] {
  return [];
}

export function formatChronicle(_events: ChronicleEvent[]): string[] {
  return [];
}

export function formatChronicleMarkdown(_result: SimulationResult): string {
  return '';
}
