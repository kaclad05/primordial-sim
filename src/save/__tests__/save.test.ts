import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SimulationEngine } from '../../simulation/engine';
import { DEFAULT_SETTLEMENT_ID } from '../../simulation/directivesSupport';
import { SAVE_SCHEMA_VERSION } from '../../types';
import {
  AUTOSAVE_SLOT_ID,
  FileSystemSaveStorage,
  MemorySaveStorage,
  attachAutosaveToStorage,
  exportSaveGame,
  importSaveGame,
  loadSessionFromSlot,
  parseAndMigrateSaveGame,
  updateMetaProgressionFromSession,
} from '../index';

describe('Save / Load system', () => {
  it('continues simulation identically after JSON save and load (100% determinism)', () => {
    const config = {
      years: 30,
      seed: 'save-determinism-42',
      initialPopulation: 10,
      mode: 'world' as const,
    };

    const sessionA = new SimulationEngine(config).createSession({
      gameMode: 'epochs',
      initialSpeed: '2x',
      pauseOnDilemma: false,
      enableDilemmas: true,
    });

    // Run 7 years (28 seasons) with directives
    for (let s = 0; s < 28; s++) {
      if (s === 4) {
        sessionA.setDirectives(DEFAULT_SETTLEMENT_ID, { preset: 'age_of_discovery' });
      }
      sessionA.stepSeason();
      if (sessionA.getState().isExtinct) break;
    }

    const saveJson = JSON.stringify(
      exportSaveGame(sessionA, 'slot-1', 'Zapis w roku 7', {
        savedAtIso: '2026-12-18T10:00:00.000Z',
      }),
    );

    const sessionB = importSaveGame(saveJson);

    // Continue both sessions for 8 more years (32 seasons)
    for (let s = 0; s < 32; s++) {
      sessionA.stepSeason();
      sessionB.stepSeason();
    }

    const stateA = sessionA.getState();
    const stateB = sessionB.getState();

    expect(stateB.totalTicks).toBe(stateA.totalTicks);
    expect(stateB.year).toBe(stateA.year);
    expect(stateB.season).toBe(stateA.season);
    expect(stateB.isExtinct).toBe(stateA.isExtinct);
    expect(stateB.highestTierReached).toBe(stateA.highestTierReached);
    expect(stateB.discoveries.length).toBe(stateA.discoveries.length);
    expect(stateB.biome.stocks).toEqual(stateA.biome.stocks);
    expect(stateB.events.length).toBe(stateA.events.length);
    expect(stateB.events.map((e) => e.description)).toEqual(
      stateA.events.map((e) => e.description),
    );
    expect(sessionB.getSummary()).toEqual(sessionA.getSummary());
  });

  it('triggers autosave automatically every 5 years', () => {
    const storage = new MemorySaveStorage();
    const session = new SimulationEngine({
      years: 20,
      seed: 'autosave-seed',
      initialPopulation: 10,
      mode: 'classic',
    }).createSession({
      gameMode: 'sandbox',
      initialSpeed: '4x',
      enableDilemmas: false,
      autosaveIntervalYears: 5,
      onAutosave: attachAutosaveToStorage(storage),
    });

    // Run 4 years -> no autosave yet
    for (let s = 0; s < 16; s++) {
      session.stepSeason();
    }
    expect(storage.loadSlot(AUTOSAVE_SLOT_ID)).toBeNull();

    // Run 5th year -> autosave at year 5
    for (let s = 0; s < 4; s++) {
      session.stepSeason();
    }
    const autosave = storage.loadSlot(AUTOSAVE_SLOT_ID);
    expect(autosave).not.toBeNull();
    expect(autosave!.metadata.isAutosave).toBe(true);
    expect(autosave!.metadata.year).toBe(5);
  });

  it('supports multiple save slots and meta-progression on FileSystemSaveStorage', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'primordial-save-test-'));
    try {
      const storage = new FileSystemSaveStorage(tempDir);
      const session = new SimulationEngine({
        years: 20,
        seed: 'fs-slot-seed',
        initialPopulation: 8,
        mode: 'classic',
      }).createSession({
        enableDilemmas: false,
        initialSpeed: '1x',
      });

      for (let s = 0; s < 4; s++) session.stepSeason();
      storage.saveSlot(
        exportSaveGame(session, 'slot_a', 'Rok 1', {
          savedAtIso: '2026-12-18T10:00:00.000Z',
        }),
      );

      for (let s = 0; s < 8; s++) session.stepSeason();
      storage.saveSlot(
        exportSaveGame(session, 'slot_b', 'Rok 3', {
          savedAtIso: '2026-12-18T11:00:00.000Z',
        }),
      );

      const slots = storage.listSlots();
      expect(slots.map((s) => s.slotId)).toEqual(['slot_b', 'slot_a']);

      const loaded = loadSessionFromSlot(storage, 'slot_b');
      expect(loaded).not.toBeNull();
      expect(loaded!.getState().year).toBe(session.getState().year);

      expect(storage.deleteSlot('slot_a')).toBe(true);
      expect(storage.listSlots().map((s) => s.slotId)).toEqual(['slot_b']);

      const meta0 = storage.loadMetaProgression();
      const meta1 = updateMetaProgressionFromSession(meta0, session);
      storage.saveMetaProgression(meta1);
      const metaReloaded = storage.loadMetaProgression();
      expect(metaReloaded.totalGamesPlayed).toBe(1);
      expect(metaReloaded.bestSurvivalYears).toBe(session.getState().year);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('rejects invalid or unsupported future schemaVersion', () => {
    expect(() => parseAndMigrateSaveGame('null')).toThrow();
    expect(() =>
      parseAndMigrateSaveGame({
        schemaVersion: SAVE_SCHEMA_VERSION + 1,
      }),
    ).toThrow(/Nieobsługiwana nowsza wersja zapisu/);
  });
});
