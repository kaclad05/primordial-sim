import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SimulationEngine } from '../../simulation';
import { appendErrorLog, isDemoLimitReached } from '../demoAndLogging';
import { buildPhysicsEncyclopedia } from '../encyclopedia';
import { UiSessionManager } from '../sessionManager';

describe('UiSessionManager', () => {
  it('runs interactive game lifecycle, directives, saves, loads, and PL/EN snapshots', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'primordial-ui-test-'));
    try {
      const manager = new UiSessionManager(tempDir);
      const initial = manager.startNewGame({
        seed: 'ui-test-1',
        years: 30,
        mode: 'world',
        gameMode: 'epochs',
        lang: 'pl',
      });

      expect(initial.summary.year).toBe(1);
      expect(initial.isPaused).toBe(true);
      expect(initial.map).not.toBeNull();
      expect(initial.biome.shelterCount).toBe(0);
      expect(initial.biome.activeFireTicks).toBe(0);
      expect(initial.biome.soilHealth).toBeGreaterThan(0);
      expect(initial.biome.soilHealth).toBeLessThanOrEqual(150);
      expect(initial.techCatalog.length).toBeGreaterThanOrEqual(65);
      expect(initial.techCatalog.some((t: { tier: number }) => t.tier === 5)).toBe(true);

      const afterSpeed = manager.setSpeed('2x', 'en');
      expect(afterSpeed.speed).toBe('2x');
      expect(afterSpeed.locale).toBe('en');
      expect(afterSpeed.summary.timeString).toBe('06:00');

      const afterHour = manager.step('hour', 'en');
      expect(afterHour.summary.timeString).toBe('07:00');
      expect(afterHour.alivePopulation[0]?.actionLabel.length).toBeGreaterThan(0);

      const afterStep = manager.step('day', 'en');
      expect(afterStep.summary.eraName).toContain('Tier');
      expect(afterStep.alivePopulation.some((a) => a.dailyLog.length > 0)).toBe(true);

      const afterDir = manager.setDirectives('settlement-0', { preset: 'age_of_discovery' }, 'en');
      expect(afterDir.directivesBySettlement['settlement-0']?.preset).toBe('age_of_discovery');

      const meta = manager.saveGame('ui-slot', 'UI Test Save');
      expect(meta.slotId).toBe('ui-slot');
      expect(manager.listSaves().length).toBe(1);

      const loaded = manager.loadGame('ui-slot', 'pl');
      expect(loaded.summary.year).toBe(afterDir.summary.year);
      expect(loaded.locale).toBe('pl');
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('builds localized Material Physics Encyclopedia with 6 operators and all base materials', () => {
    const pl = buildPhysicsEncyclopedia('pl');
    const en = buildPhysicsEncyclopedia('en');

    expect(pl.operators).toHaveLength(6);
    expect(en.operators).toHaveLength(6);
    expect(pl.materials.length).toBeGreaterThanOrEqual(18);
    expect(en.materials.length).toBe(pl.materials.length);
  });

  it('enforces STEAM_DEMO limits, writes local error logs, and steps 50+ villagers under 16ms/tick', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'primordial-demo-test-'));
    try {
      const session = new SimulationEngine({
        years: 50,
        seed: 'perf-50',
        initialPopulation: 55,
        mode: 'world',
      }).createSession({ enableDilemmas: false, initialSpeed: '4x' });

      expect(isDemoLimitReached(session.getState(), true)).toBe(false);
      session.getState().highestTierReached = 3;
      expect(isDemoLimitReached(session.getState(), true)).toBe(true);
      expect(isDemoLimitReached(session.getState(), false)).toBe(false);

      appendErrorLog(tempDir, '/api/test', new Error('Sample error'));
      const logPath = join(tempDir, 'primordial-errors.log');
      expect(existsSync(logPath)).toBe(true);
      expect(readFileSync(logPath, 'utf8')).toContain('Sample error');

      const t0 = performance.now();
      for (let i = 0; i < 20; i++) session.stepTick();
      const elapsedPerTickMs = (performance.now() - t0) / 20;
      expect(elapsedPerTickMs).toBeLessThan(16.6);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
