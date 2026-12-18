import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { WorldState } from '../types';

export const STEAM_DEMO_MAX_YEARS = 100;
export const STEAM_DEMO_MAX_TIER = 3;

export function isSteamDemoMode(): boolean {
  const val = process.env.STEAM_DEMO;
  return val === '1' || val === 'true';
}

export function isDemoLimitReached(state: WorldState, enabled: boolean = isSteamDemoMode()): boolean {
  if (!enabled) return false;
  return state.year >= STEAM_DEMO_MAX_YEARS || state.highestTierReached >= STEAM_DEMO_MAX_TIER;
}

export function appendErrorLog(logDir: string, context: string, err: unknown): void {
  try {
    mkdirSync(logDir, { recursive: true });
    const timestamp = new Date().toISOString();
    const message = err instanceof Error ? (err.stack ?? err.message) : String(err);
    const line = `[${timestamp}] [${context}] ${message}\n`;
    appendFileSync(join(logDir, 'primordial-errors.log'), line, 'utf8');
  } catch {
    // Never throw from error logger
  }
}
