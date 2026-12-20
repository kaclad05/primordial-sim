import type { Agent, Blueprint, StockpileCategory, StockpileZone, WorldState } from '../types';

export const DEFAULT_STOCKPILE_ZONES: readonly StockpileZone[] = [
  {
    id: 'zone-food',
    labelPl: 'Strefa żywności',
    labelEn: 'Food stockpile',
    category: 'food',
    campX: 36,
    campY: 36,
    radius: 6,
    enabled: true,
  },
  {
    id: 'zone-fuel',
    labelPl: 'Skład opału',
    labelEn: 'Fuel stockpile',
    category: 'fuel',
    campX: 60,
    campY: 42,
    radius: 6,
    enabled: true,
  },
  {
    id: 'zone-materials',
    labelPl: 'Skład surowców',
    labelEn: 'Materials stockpile',
    category: 'materials',
    campX: 54,
    campY: 66,
    radius: 6.5,
    enabled: true,
  },
  {
    id: 'zone-gear',
    labelPl: 'Skład narzędzi',
    labelEn: 'Gear stockpile',
    category: 'gear',
    campX: 38,
    campY: 60,
    radius: 5.5,
    enabled: true,
  },
];

const FOOD_IDS = new Set([
  'berries', 'meat', 'wild_grain', 'milk', 'flour', 'bread',
  'roasted_meat', 'roasted_berries', 'smoked_meat', 'dried_berries', 'cheese', 'hearty_stew',
]);
const FUEL_IDS = new Set(['stick', 'wood', 'charcoal', 'coal', 'tinder']);

const SOURCE_COORDS: Record<string, { x: number; y: number }> = {
  berries: { x: 79, y: 27 },
  herbs: { x: 79, y: 27 },
  wild_grain: { x: 79, y: 27 },
  stick: { x: 66, y: 32 },
  wood: { x: 66, y: 32 },
  sharp_stone: { x: 70, y: 76 },
  flint: { x: 70, y: 76 },
  clay: { x: 70, y: 76 },
  meat: { x: 82, y: 49 },
  hide: { x: 82, y: 49 },
  bone: { x: 82, y: 49 },
};

const ITEM_LABELS: Record<string, { pl: string; en: string }> = {
  wood: { pl: 'drewno', en: 'wood' },
  stick: { pl: 'gałęzie', en: 'sticks' },
  sharp_stone: { pl: 'kamień', en: 'stone' },
  flint: { pl: 'krzemień', en: 'flint' },
  clay: { pl: 'glina', en: 'clay' },
  vine: { pl: 'pnącza', en: 'vine' },
  hide: { pl: 'skóra', en: 'hide' },
  bone: { pl: 'kość', en: 'bone' },
  berries: { pl: 'jagody', en: 'berries' },
  meat: { pl: 'mięso', en: 'meat' },
  wild_grain: { pl: 'ziarno', en: 'grain' },
  dressed_stone: { pl: 'ciosany kamień', en: 'dressed stone' },
  lime_mortar: { pl: 'zaprawa', en: 'lime mortar' },
};

export function classifyStockpileCategory(itemId: string): StockpileCategory {
  if (FOOD_IDS.has(itemId)) return 'food';
  if (FUEL_IDS.has(itemId)) return 'fuel';
  if (itemId.includes('axe') || itemId.includes('spear') || itemId.includes('pickaxe') || itemId.includes('bow')) {
    return 'gear';
  }
  return 'materials';
}

export function ensureStockpileZones(state: WorldState): StockpileZone[] {
  if (!state.biome.stockpileZones || state.biome.stockpileZones.length === 0) {
    state.biome.stockpileZones = DEFAULT_STOCKPILE_ZONES.map((z) => ({ ...z }));
  }
  return state.biome.stockpileZones;
}

export function toggleStockpileZone(state: WorldState, zoneId: string, enabled: boolean): boolean {
  const zones = ensureStockpileZones(state);
  const zone = zones.find((z) => z.id === zoneId);
  if (!zone) return false;
  zone.enabled = enabled;
  return true;
}

function getSourceCoords(itemId: string): { x: number; y: number } {
  return SOURCE_COORDS[itemId] ?? { x: 54, y: 66 };
}

function getItemLabel(itemId: string): { pl: string; en: string } {
  return ITEM_LABELS[itemId] ?? { pl: itemId, en: itemId };
}

/**
 * Assigns a realistic hauling task:
 * 1. Priority: deliver missing materials to an active blueprint (`needs_materials`).
 * 2. Fallback: haul loose gathered resources into an enabled matching stockpile zone.
 */
export function assignHaulingTask(agent: Agent, state: WorldState): boolean {
  if (agent.hauling) return true;
  const zones = ensureStockpileZones(state);

  // 1. Check active blueprints that still need materials from colony stocks
  const blueprints: Blueprint[] = state.biome.blueprints ?? [];
  for (const bp of blueprints) {
    if (bp.status !== 'needs_materials') continue;
    for (const [matId, needed] of Object.entries(bp.requiredMaterials)) {
      const delivered = bp.deliveredMaterials[matId] ?? 0;
      const avail = state.biome.stocks[matId] ?? 0;
      if (delivered < needed && avail > 0) {
        const from = getSourceCoords(matId);
        const lbl = getItemLabel(matId);
        agent.hauling = {
          itemId: matId,
          labelPl: lbl.pl,
          labelEn: lbl.en,
          quantity: 1,
          fromX: from.x,
          fromY: from.y,
          toX: bp.campX,
          toY: bp.campY,
          phase: 'pickup',
          targetType: 'blueprint',
          targetId: bp.id,
        };
        return true;
      }
    }
  }

  // 2. Otherwise haul available raw materials into an enabled stockpile zone
  const candidates = ['berries', 'meat', 'wood', 'stick', 'sharp_stone', 'clay', 'bone', 'hide'];
  for (const itemId of candidates) {
    if ((state.biome.stocks[itemId] ?? 0) < 2) continue;
    const cat = classifyStockpileCategory(itemId);
    const zone = zones.find((z) => z.enabled && z.category === cat);
    if (!zone) continue;
    const from = getSourceCoords(itemId);
    const lbl = getItemLabel(itemId);
    agent.hauling = {
      itemId,
      labelPl: lbl.pl,
      labelEn: lbl.en,
      quantity: 1,
      fromX: from.x,
      fromY: from.y,
      toX: zone.campX,
      toY: zone.campY,
      phase: 'pickup',
      targetType: 'stockpile',
      targetId: zone.id,
    };
    return true;
  }

  return false;
}

/**
 * Advances an agent's active hauling trip by one tick/minute.
 * Returns true if the trip finished (or was cancelled because target disappeared).
 */
export function stepAgentHauling(
  agent: Agent,
  state: WorldState,
  moveStep = 2.6,
): boolean {
  const task = agent.hauling;
  if (!task) return false;

  const targetX = task.phase === 'pickup' ? task.fromX : task.toX;
  const targetY = task.phase === 'pickup' ? task.fromY : task.toY;
  const ax = agent.campX ?? 50;
  const ay = agent.campY ?? 50;
  const dx = targetX - ax;
  const dy = targetY - ay;
  const dist = Math.hypot(dx, dy);

  if (dist > 2.2) {
    const ratio = Math.min(1, moveStep / Math.max(0.01, dist));
    agent.campX = Math.round((ax + dx * ratio) * 10) / 10;
    agent.campY = Math.round((ay + dy * ratio) * 10) / 10;
    agent.currentAction = 'haul';
    agent.actionLabelPl = task.phase === 'pickup' ? `Idzie po ${task.labelPl}` : `Niesie ${task.labelPl}`;
    agent.actionLabelEn = task.phase === 'pickup' ? `Fetching ${task.labelEn}` : `Hauling ${task.labelEn}`;
    return false;
  }

  if (task.phase === 'pickup') {
    task.phase = 'deliver';
    return false;
  }

  // Arrived at drop-off
  if (task.targetType === 'blueprint') {
    const bp = (state.biome.blueprints ?? []).find((b) => b.id === task.targetId);
    if (bp && bp.status === 'needs_materials') {
      const avail = state.biome.stocks[task.itemId] ?? 0;
      const needed = (bp.requiredMaterials[task.itemId] ?? 0) - (bp.deliveredMaterials[task.itemId] ?? 0);
      if (avail > 0 && needed > 0) {
        state.biome.stocks[task.itemId] = Math.max(0, avail - 1);
        bp.deliveredMaterials[task.itemId] = (bp.deliveredMaterials[task.itemId] ?? 0) + 1;
      }
      const allDelivered = Object.entries(bp.requiredMaterials).every(
        ([k, req]) => (bp.deliveredMaterials[k] ?? 0) >= req,
      );
      if (allDelivered) {
        bp.status = 'building';
      }
    }
  }

  agent.hauling = null;
  return true;
}
