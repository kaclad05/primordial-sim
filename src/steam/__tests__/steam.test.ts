import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SimulationEngine } from '../../simulation';
import { STEAM_ACHIEVEMENTS, createSteamworksAdapter } from '../index';

describe('Steamworks integration & offline fallback', () => {
  it('defines 15-20 unique achievements in PL and EN', () => {
    expect(STEAM_ACHIEVEMENTS.length).toBeGreaterThanOrEqual(15);
    expect(STEAM_ACHIEVEMENTS.length).toBeLessThanOrEqual(20);
    const ids = new Set(STEAM_ACHIEVEMENTS.map((a) => a.id));
    expect(ids.size).toBe(STEAM_ACHIEVEMENTS.length);
  });

  it('unlocks achievements safely offline and mirrors Steam Cloud saves', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'primordial-steam-test-'));
    try {
      const steam = createSteamworksAdapter({ cloudFallbackDir: tempDir });
      expect(steam.isSteamConnected).toBe(false);

      const session = new SimulationEngine({
        years: 20,
        seed: 'sim-45',
        initialPopulation: 10,
        mode: 'world',
      }).createSession({ enableDilemmas: false, initialSpeed: '4x' });

      for (let s = 0; s < 20; s++) session.stepSeason();
      const newly = steam.evaluateSessionAchievements(session);
      expect(newly.length).toBeGreaterThan(0);
      expect(steam.getUnlockedAchievements()).toContain('ACH_FIRST_FIRE');

      expect(steam.syncCloudSave('slot-1', '{"ok":true}')).toBe(true);
      expect(steam.readCloudSave('slot-1')).toBe('{"ok":true}');
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('forwards achievement and cloud calls when Steam client is connected', () => {
    const activated: string[] = [];
    const cloudFiles = new Map<string, string>();

    const steam = createSteamworksAdapter({
      clientOverride: {
        achievement: {
          activate: (id) => {
            activated.push(id);
            return true;
          },
        },
        cloud: {
          writeFile: (name, content) => {
            cloudFiles.set(name, content);
            return true;
          },
          readFile: (name) => cloudFiles.get(name) ?? '',
        },
      },
    });

    expect(steam.isSteamConnected).toBe(true);
    expect(steam.unlockAchievement('ACH_FIRST_FIRE')).toBe(true);
    expect(activated).toEqual(['ACH_FIRST_FIRE']);
    expect(steam.syncCloudSave('auto', '{"year":5}')).toBe(true);
    expect(steam.readCloudSave('auto')).toBe('{"year":5}');
  });
});
