import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { InteractiveSimulationSession } from '../simulation/interactive';
import {
  type MetaProgressionState,
  SAVE_SCHEMA_VERSION,
  type SaveGameFile,
  type SaveGameMetadata,
} from '../types';
import {
  type ImportSaveOptions,
  exportSaveGame,
  importSaveGame,
  parseAndMigrateSaveGame,
} from './serializer';

export const AUTOSAVE_SLOT_ID = 'autosave';

export interface SaveStorage {
  saveSlot(saveFile: SaveGameFile): void;
  loadSlot(slotId: string): SaveGameFile | null;
  listSlots(): SaveGameMetadata[];
  deleteSlot(slotId: string): boolean;
  loadMetaProgression(): MetaProgressionState;
  saveMetaProgression(meta: MetaProgressionState): void;
}

export function createInitialMetaProgression(): MetaProgressionState {
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    totalGamesPlayed: 0,
    totalYearsSimulated: 0,
    highestTierEverReached: 0,
    bestSurvivalYears: 0,
    unlockedMilestones: [],
    discoveredRecipeIds: [],
  };
}

export function updateMetaProgressionFromSession(
  meta: MetaProgressionState,
  session: InteractiveSimulationSession,
): MetaProgressionState {
  const state = session.getState();
  const progress = session.getEpochProgress();
  const milestones = new Set([...meta.unlockedMilestones, ...progress.completedGoalIds]);
  const recipes = new Set([
    ...meta.discoveredRecipeIds,
    ...state.discoveries.map((d) => d.recipe.id),
  ]);

  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    totalGamesPlayed: meta.totalGamesPlayed + 1,
    totalYearsSimulated: meta.totalYearsSimulated + state.year,
    highestTierEverReached: Math.max(
      meta.highestTierEverReached,
      state.highestTierReached,
    ) as MetaProgressionState['highestTierEverReached'],
    bestSurvivalYears: Math.max(meta.bestSurvivalYears, state.year),
    unlockedMilestones: [...milestones],
    discoveredRecipeIds: [...recipes],
  };
}

function sanitizeSlotId(slotId: string): string {
  const clean = slotId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return clean.length > 0 ? clean : 'slot';
}

export class FileSystemSaveStorage implements SaveStorage {
  private readonly slotsDir: string;
  private readonly metaPath: string;

  constructor(baseDir: string) {
    this.slotsDir = join(baseDir, 'slots');
    this.metaPath = join(baseDir, 'meta.json');
  }

  private ensureDirs(): void {
    if (!existsSync(this.slotsDir)) {
      mkdirSync(this.slotsDir, { recursive: true });
    }
  }

  private getSlotPath(slotId: string): string {
    return join(this.slotsDir, `${sanitizeSlotId(slotId)}.json`);
  }

  saveSlot(saveFile: SaveGameFile): void {
    this.ensureDirs();
    const filePath = this.getSlotPath(saveFile.metadata.slotId);
    writeFileSync(filePath, JSON.stringify(saveFile, null, 2), 'utf8');
  }

  loadSlot(slotId: string): SaveGameFile | null {
    const filePath = this.getSlotPath(slotId);
    if (!existsSync(filePath)) return null;
    const raw = readFileSync(filePath, 'utf8');
    return parseAndMigrateSaveGame(raw);
  }

  listSlots(): SaveGameMetadata[] {
    if (!existsSync(this.slotsDir)) return [];
    const files = readdirSync(this.slotsDir).filter((f) => f.endsWith('.json'));
    const metas: SaveGameMetadata[] = [];
    for (const file of files) {
      try {
        const raw = readFileSync(join(this.slotsDir, file), 'utf8');
        const parsed = parseAndMigrateSaveGame(raw);
        metas.push(parsed.metadata);
      } catch {
        // Ignore corrupted or non-save files
      }
    }
    return metas.sort((a, b) => b.savedAtIso.localeCompare(a.savedAtIso));
  }

  deleteSlot(slotId: string): boolean {
    const filePath = this.getSlotPath(slotId);
    if (!existsSync(filePath)) return false;
    rmSync(filePath);
    return true;
  }

  loadMetaProgression(): MetaProgressionState {
    if (!existsSync(this.metaPath)) {
      return createInitialMetaProgression();
    }
    try {
      const raw = readFileSync(this.metaPath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<MetaProgressionState>;
      return {
        ...createInitialMetaProgression(),
        ...parsed,
      };
    } catch {
      return createInitialMetaProgression();
    }
  }

  saveMetaProgression(meta: MetaProgressionState): void {
    this.ensureDirs();
    writeFileSync(this.metaPath, JSON.stringify(meta, null, 2), 'utf8');
  }
}

export class MemorySaveStorage implements SaveStorage {
  private readonly slots = new Map<string, string>();
  private meta: MetaProgressionState = createInitialMetaProgression();

  saveSlot(saveFile: SaveGameFile): void {
    this.slots.set(sanitizeSlotId(saveFile.metadata.slotId), JSON.stringify(saveFile));
  }

  loadSlot(slotId: string): SaveGameFile | null {
    const raw = this.slots.get(sanitizeSlotId(slotId));
    return raw ? parseAndMigrateSaveGame(raw) : null;
  }

  listSlots(): SaveGameMetadata[] {
    const metas: SaveGameMetadata[] = [];
    for (const raw of this.slots.values()) {
      metas.push(parseAndMigrateSaveGame(raw).metadata);
    }
    return metas.sort((a, b) => b.savedAtIso.localeCompare(a.savedAtIso));
  }

  deleteSlot(slotId: string): boolean {
    return this.slots.delete(sanitizeSlotId(slotId));
  }

  loadMetaProgression(): MetaProgressionState {
    return structuredClone(this.meta);
  }

  saveMetaProgression(meta: MetaProgressionState): void {
    this.meta = structuredClone(meta);
  }
}

export function attachAutosaveToStorage(
  storage: SaveStorage,
): (session: InteractiveSimulationSession, year: number) => void {
  return (session: InteractiveSimulationSession, year: number): void => {
    const save = exportSaveGame(session, AUTOSAVE_SLOT_ID, `Autozapis — Rok ${year}`, {
      isAutosave: true,
    });
    storage.saveSlot(save);
  };
}

export function loadSessionFromSlot(
  storage: SaveStorage,
  slotId: string,
  options?: ImportSaveOptions,
): InteractiveSimulationSession | null {
  const saveFile = storage.loadSlot(slotId);
  if (!saveFile) return null;
  return importSaveGame(saveFile, {
    ...options,
    onAutosave: options?.onAutosave ?? attachAutosaveToStorage(storage),
  });
}
