import type { Agent, Blueprint, BlueprintKind, WorldState } from '../types';
import { addStock } from './world';
import { buryPendingDead } from './realism';
import type { BalanceConfig } from './config';

export interface BlueprintSpec {
  kind: BlueprintKind;
  requiredDiscoveryId: string;
  labelPl: string;
  labelEn: string;
  requiredMaterials: Record<string, number>;
  workRequired: number;
  defaultX: number;
  defaultY: number;
}

export const BLUEPRINT_SPECS: Record<BlueprintKind, BlueprintSpec> = {
  shelter_structure: {
    kind: 'shelter_structure',
    requiredDiscoveryId: 'shelter_structure',
    labelPl: 'Schronienie',
    labelEn: 'Shelter',
    requiredMaterials: { wood: 3, hide: 1, vine: 1 },
    workRequired: 100,
    defaultX: 22,
    defaultY: 26,
  },
  stone_hearth: {
    kind: 'stone_hearth',
    requiredDiscoveryId: 'stone_hearth',
    labelPl: 'Kamienne palenisko',
    labelEn: 'Stone hearth',
    requiredMaterials: { sharp_stone: 3, wood: 2 },
    workRequired: 80,
    defaultX: 50,
    defaultY: 48,
  },
  burial_mound: {
    kind: 'burial_mound',
    requiredDiscoveryId: 'burial_mound',
    labelPl: 'Kopiec grobowy',
    labelEn: 'Burial mound',
    requiredMaterials: { sharp_stone: 2, bone: 1 },
    workRequired: 60,
    defaultX: 16,
    defaultY: 80,
  },
  kiln_furnace: {
    kind: 'kiln_furnace',
    requiredDiscoveryId: 'kiln_furnace',
    labelPl: 'Piec hutniczy',
    labelEn: 'Kiln furnace',
    requiredMaterials: { clay: 3, sharp_stone: 2, wood: 2 },
    workRequired: 140,
    defaultX: 44,
    defaultY: 68,
  },
  stone_building: {
    kind: 'stone_building',
    requiredDiscoveryId: 'stone_building',
    labelPl: 'Kamienna budowla',
    labelEn: 'Stone building',
    requiredMaterials: { dressed_stone: 3, lime_mortar: 2, wood: 2 },
    workRequired: 180,
    defaultX: 28,
    defaultY: 22,
  },
  granary_structure: {
    kind: 'granary_structure',
    requiredDiscoveryId: 'granary_structure',
    labelPl: 'Spichlerz',
    labelEn: 'Granary',
    requiredMaterials: { wood: 4, sharp_stone: 2 },
    workRequired: 150,
    defaultX: 38,
    defaultY: 20,
  },
};

export function isBlueprintUnlocked(state: WorldState, kind: BlueprintKind): boolean {
  const spec = BLUEPRINT_SPECS[kind];
  if (!spec) return false;
  return state.discoveries.some(
    (d) => d.itemId === spec.requiredDiscoveryId && d.isCurrentlyKnown,
  );
}

export function getUnlockedBlueprintSpecs(state: WorldState): BlueprintSpec[] {
  return Object.values(BLUEPRINT_SPECS).filter((spec) =>
    isBlueprintUnlocked(state, spec.kind),
  );
}

/**
 * Queues a construction blueprint ONLY if the colony has actually discovered it.
 */
export function queueBlueprint(
  state: WorldState,
  kind: BlueprintKind,
  campX?: number,
  campY?: number,
): { ok: true; blueprint: Blueprint } | { ok: false; reason: string } {
  const spec = BLUEPRINT_SPECS[kind];
  if (!spec) return { ok: false, reason: 'unknown_blueprint' };
  if (!isBlueprintUnlocked(state, kind)) {
    return { ok: false, reason: 'not_discovered' };
  }
  if (!state.biome.blueprints) state.biome.blueprints = [];
  if (state.biome.blueprints.length >= 12) {
    return { ok: false, reason: 'queue_full' };
  }

  const slot = state.biome.blueprints.length;
  const bp: Blueprint = {
    id: `bp-${state.totalTicks}-${slot}-${kind}`,
    kind,
    labelPl: spec.labelPl,
    labelEn: spec.labelEn,
    campX: campX !== undefined ? Math.max(10, Math.min(90, campX)) : spec.defaultX + (slot % 3) * 4,
    campY: campY !== undefined ? Math.max(12, Math.min(88, campY)) : spec.defaultY + Math.floor(slot / 3) * 4,
    requiredMaterials: { ...spec.requiredMaterials },
    deliveredMaterials: {},
    progress: 0,
    workRequired: spec.workRequired,
    status: 'needs_materials',
    createdYear: state.year,
  };
  state.biome.blueprints.push(bp);
  return { ok: true, blueprint: bp };
}

/**
 * Cancels a queued blueprint and refunds any already-delivered materials to camp stocks.
 */
export function cancelBlueprint(
  state: WorldState,
  blueprintId: string,
  config: BalanceConfig,
): boolean {
  const list = state.biome.blueprints;
  if (!list) return false;
  const idx = list.findIndex((b) => b.id === blueprintId);
  if (idx < 0) return false;
  const [bp] = list.splice(idx, 1);
  if (bp) {
    for (const [matId, qty] of Object.entries(bp.deliveredMaterials)) {
      if (qty > 0) addStock(state, matId, qty, config);
    }
  }
  return true;
}

/**
 * Advances construction work on the first ready blueprint (`status === 'building'`).
 * Returns the completed blueprint if finished this step.
 */
export function stepBlueprintConstruction(
  agent: Agent,
  state: WorldState,
  workDelta: number,
): Blueprint | null {
  const list = state.biome.blueprints;
  if (!list || list.length === 0) return null;
  const bp = list.find((b) => b.status === 'building');
  if (!bp) return null;

  // Move builder toward blueprint site
  const ax = agent.campX ?? 50;
  const ay = agent.campY ?? 50;
  const dx = bp.campX - ax;
  const dy = bp.campY - ay;
  const dist = Math.hypot(dx, dy);
  if (dist > 3.5) {
    const ratio = Math.min(1, 2.4 / Math.max(0.01, dist));
    agent.campX = Math.round((ax + dx * ratio) * 10) / 10;
    agent.campY = Math.round((ay + dy * ratio) * 10) / 10;
  }

  bp.progress = Math.min(bp.workRequired, Math.round((bp.progress + workDelta) * 10) / 10);
  agent.currentAction = 'build';
  agent.actionLabelPl = `Buduje: ${bp.labelPl} (${Math.round((bp.progress / bp.workRequired) * 100)}%)`;
  agent.actionLabelEn = `Building: ${bp.labelEn} (${Math.round((bp.progress / bp.workRequired) * 100)}%)`;

  if (bp.progress >= bp.workRequired) {
    bp.status = 'completed';
    applyCompletedBlueprint(state, bp);
    state.biome.blueprints = list.filter((b) => b.id !== bp.id);
    return bp;
  }
  return null;
}

function applyCompletedBlueprint(state: WorldState, bp: Blueprint): void {
  switch (bp.kind) {
    case 'shelter_structure':
      state.biome.shelterCount = (state.biome.shelterCount ?? 0) + 1;
      break;
    case 'stone_hearth':
      state.biome.activeFireTicks = Math.max(state.biome.activeFireTicks, 8);
      break;
    case 'kiln_furnace':
      state.biome.hasKiln = true;
      break;
    case 'stone_building':
      state.biome.stoneBuildingCount = (state.biome.stoneBuildingCount ?? 0) + 1;
      state.biome.shelterCount = (state.biome.shelterCount ?? 0) + 1;
      break;
    case 'granary_structure':
      state.biome.granaryCount = (state.biome.granaryCount ?? 0) + 1;
      break;
    case 'burial_mound':
      buryPendingDead(state);
      break;
  }
}
