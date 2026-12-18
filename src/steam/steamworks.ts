import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { InteractiveSimulationSession } from '../simulation/interactive';
import { STEAM_ACHIEVEMENTS } from './achievements';

export interface SteamworksClientLike {
  achievement?: {
    activate?: (name: string) => boolean;
    isActivated?: (name: string) => boolean;
  };
  cloud?: {
    writeFile?: (name: string, content: string) => boolean;
    readFile?: (name: string) => string;
  };
}

export interface SteamworksAdapter {
  readonly isSteamConnected: boolean;
  unlockAchievement(id: string): boolean;
  getUnlockedAchievements(): string[];
  evaluateSessionAchievements(session: InteractiveSimulationSession): string[];
  syncCloudSave(slotId: string, jsonContent: string): boolean;
  readCloudSave(slotId: string): string | null;
}

export interface SteamworksAdapterOptions {
  appId?: number;
  cloudFallbackDir?: string;
  clientOverride?: SteamworksClientLike | null;
}

export function createSteamworksAdapter(options?: SteamworksAdapterOptions): SteamworksAdapter {
  const client = options?.clientOverride ?? null;
  const isSteamConnected = Boolean(client);
  const unlocked = new Set<string>();
  const cloudMemory = new Map<string, string>();
  const fallbackDir = options?.cloudFallbackDir;

  return {
    isSteamConnected,

    unlockAchievement(id: string): boolean {
      if (unlocked.has(id)) return false;
      unlocked.add(id);
      if (client?.achievement?.activate) {
        try {
          client.achievement.activate(id);
        } catch {
          // Offline safe fallback
        }
      }
      return true;
    },

    getUnlockedAchievements(): string[] {
      return [...unlocked];
    },

    evaluateSessionAchievements(session: InteractiveSimulationSession): string[] {
      const newlyUnlocked: string[] = [];
      for (const ach of STEAM_ACHIEVEMENTS) {
        if (!unlocked.has(ach.id) && ach.isUnlocked(session)) {
          if (this.unlockAchievement(ach.id)) {
            newlyUnlocked.push(ach.id);
          }
        }
      }
      return newlyUnlocked;
    },

    syncCloudSave(slotId: string, jsonContent: string): boolean {
      const fileName = `primordial_${slotId}.json`;
      if (client?.cloud?.writeFile) {
        try {
          return client.cloud.writeFile(fileName, jsonContent);
        } catch {
          // Fallback below
        }
      }
      cloudMemory.set(fileName, jsonContent);
      if (fallbackDir) {
        mkdirSync(fallbackDir, { recursive: true });
        writeFileSync(join(fallbackDir, fileName), jsonContent, 'utf8');
      }
      return true;
    },

    readCloudSave(slotId: string): string | null {
      const fileName = `primordial_${slotId}.json`;
      if (client?.cloud?.readFile) {
        try {
          const data = client.cloud.readFile(fileName);
          if (data) return data;
        } catch {
          // Fallback below
        }
      }
      if (cloudMemory.has(fileName)) {
        return cloudMemory.get(fileName) ?? null;
      }
      if (fallbackDir) {
        const p = join(fallbackDir, fileName);
        if (existsSync(p)) return readFileSync(p, 'utf8');
      }
      return null;
    },
  };
}
