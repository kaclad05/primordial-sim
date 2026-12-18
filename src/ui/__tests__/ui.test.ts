import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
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

      const afterSpeed = manager.setSpeed('2x', 'en');
      expect(afterSpeed.speed).toBe('2x');
      expect(afterSpeed.locale).toBe('en');

      const afterStep = manager.step('season', 'en');
      expect(afterStep.summary.eraName).toContain('Tier');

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
});
