import type { ICraftingEngine, Item, Material, MaterialTrait } from '../types';

export type ItemRole =
  | 'campfire'
  | 'kiln'
  | 'shelter'
  | 'written_record'
  | 'cooked_food'
  | 'garment'
  | 'hafted_tool'
  | 'blade_head'
  | 'refined_metal'
  | 'carbon_fuel'
  | 'container'
  | 'bound_haft'
  | 'other';

export interface MaterialCatalog {
  baseMaterials: Material[];
  baseById: Map<string, Material>;
  sampleItems: Map<string, Item>;
  roleById: Map<string, ItemRole>;
  plantFoodIds: string[];
  woodIds: string[];
  lithicIds: string[];
  fiberIds: string[];
  clayIds: string[];
  coalIds: string[];
  oreIds: string[];
  shallowOreIds: string[];
  deepOreIds: string[];
  fleshIds: string[];
  hideIds: string[];
  getSampleItem(id: string): Item | undefined;
  getItemRole(item: Item): ItemRole;
  getItemRoleById(id: string): ItemRole;
  createStockItem(id: string, nextInstanceId: () => string): Item | undefined;
  resolveStockKey(preferredKey: string): string | null;
}

function hasTrait(mat: Material, trait: MaterialTrait): boolean {
  return mat.traits.includes(trait);
}

export function isKilnItem(item: Item): boolean {
  const idLower = item.id.toLowerCase();
  if (idLower.includes('kiln') || idLower.includes('furnace') || idLower.includes('piec')) {
    return true;
  }
  return (
    item.traits.includes('thermal_source') &&
    !item.traits.includes('carbon_fuel') &&
    item.tier >= 2 &&
    item.efficiency.heatOutput >= 8
  );
}

export function isCampfireItem(item: Item): boolean {
  return (
    item.traits.includes('thermal_source') &&
    !item.traits.includes('carbon_fuel') &&
    !item.traits.includes('container') &&
    !isKilnItem(item)
  );
}

function classifyItemRole(item: Item): ItemRole {
  if (item.traits.includes('shelter')) return 'shelter';
  if (item.traits.includes('written_record')) return 'written_record';
  if (isKilnItem(item)) return 'kiln';
  if (isCampfireItem(item)) return 'campfire';
  if (
    item.traits.includes('garment') ||
    (item.efficiency.winterSurvival > 0 &&
      !item.traits.includes('lighting') &&
      !item.traits.includes('thermal_source'))
  ) {
    return 'garment';
  }
  if (item.traits.includes('hafted_tool')) return 'hafted_tool';
  if (item.traits.includes('blade_head')) return 'blade_head';
  if (item.traits.includes('refined_metal')) return 'refined_metal';
  if (item.traits.includes('carbon_fuel')) return 'carbon_fuel';
  if (item.traits.includes('container') || item.traits.includes('ceramic')) return 'container';
  if (item.traits.includes('bound_haft')) return 'bound_haft';
  if (item.efficiency.foodValue > 25) return 'cooked_food';
  return 'other';
}

export function buildMaterialCatalog(craftingEngine: ICraftingEngine): MaterialCatalog {
  const baseMaterials = craftingEngine.getBaseMaterials();
  const baseById = new Map<string, Material>();
  const sampleItems = new Map<string, Item>();
  const roleById = new Map<string, ItemRole>();

  for (const mat of baseMaterials) {
    baseById.set(mat.id, mat);
    const existing = craftingEngine.getMaterialById(mat.id);
    if (existing) {
      sampleItems.set(mat.id, existing);
      roleById.set(mat.id, classifyItemRole(existing));
    } else {
      try {
        const created = craftingEngine.createBaseItem(mat.id);
        sampleItems.set(mat.id, created);
        roleById.set(mat.id, classifyItemRole(created));
      } catch {
        // Ignore if engine cannot instantiate yet
      }
    }
  }

  const filterIds = (pred: (m: Material) => boolean, fallback: string[]): string[] => {
    if (baseMaterials.length === 0) {
      return fallback;
    }
    const matched = baseMaterials.filter(pred).map((m) => m.id);
    return matched.length > 0 ? matched : fallback.filter((id) => baseById.has(id));
  };

  const plantFoodIds = filterIds(
    (m) => hasTrait(m, 'organic_plant') && m.properties.edibility > 0,
    ['berries'],
  );
  const woodIds = filterIds((m) => hasTrait(m, 'ligneous'), ['wood', 'stick']);
  const lithicIds = filterIds((m) => hasTrait(m, 'lithic'), ['sharp_stone', 'flint']);
  const fiberIds = filterIds((m) => hasTrait(m, 'fibrous'), ['vine']);
  const clayIds = filterIds((m) => hasTrait(m, 'mineral_clay'), ['clay']);
  const coalIds = filterIds((m) => hasTrait(m, 'carbon_fuel') && m.tier === 0, ['coal']);
  const oreIds = filterIds((m) => hasTrait(m, 'metallic_ore'), ['copper_ore', 'tin_ore', 'iron_ore']);
  const shallowOreIds = filterIds(
    (m) => hasTrait(m, 'metallic_ore') && (hasTrait(m, 'cupreous') || hasTrait(m, 'stannic')),
    ['copper_ore', 'tin_ore'],
  );
  const deepOreIds = filterIds(
    (m) => hasTrait(m, 'metallic_ore') && hasTrait(m, 'ferrous'),
    ['iron_ore'],
  );
  const fleshIds = filterIds((m) => hasTrait(m, 'organic_flesh'), ['meat']);
  const hideIds = filterIds((m) => hasTrait(m, 'hide'), ['hide']);

  const getSampleItem = (id: string): Item | undefined => {
    const cached = sampleItems.get(id);
    if (cached) {
      return cached;
    }
    const lookedUp = craftingEngine.getMaterialById(id);
    if (lookedUp) {
      sampleItems.set(id, lookedUp);
      if (!roleById.has(id)) {
        roleById.set(id, classifyItemRole(lookedUp));
      }
      return lookedUp;
    }
    return undefined;
  };

  const getItemRole = (item: Item): ItemRole => {
    let role = roleById.get(item.id);
    if (!role) {
      role = classifyItemRole(item);
      roleById.set(item.id, role);
      if (!sampleItems.has(item.id)) {
        sampleItems.set(item.id, item);
      }
    }
    return role;
  };

  const getItemRoleById = (id: string): ItemRole => {
    const cached = roleById.get(id);
    if (cached) return cached;
    if (id === 'fire' || id === 'campfire') {
      roleById.set(id, 'campfire');
      return 'campfire';
    }
    const sample = getSampleItem(id);
    if (sample) return getItemRole(sample);
    return 'other';
  };

  const createStockItem = (id: string, nextInstanceId: () => string): Item | undefined => {
    if (baseMaterials.length > 0 && !baseById.has(id) && !craftingEngine.getMaterialById(id)) {
      return undefined;
    }
    try {
      return craftingEngine.createBaseItem(id, nextInstanceId());
    } catch {
      return undefined;
    }
  };

  const resolveStockKey = (preferredKey: string): string | null => {
    if (baseMaterials.length === 0) {
      return preferredKey;
    }
    if (baseById.has(preferredKey)) {
      return preferredKey;
    }
    if (preferredKey === 'berries' && plantFoodIds.length > 0) return plantFoodIds[0] ?? null;
    if (preferredKey === 'stick') {
      const stickLike = baseMaterials.find(
        (m) => hasTrait(m, 'ligneous') && (hasTrait(m, 'shaft') || m.properties.weight <= 4),
      );
      return stickLike?.id ?? woodIds[0] ?? null;
    }
    if (preferredKey === 'wood') {
      const logLike = baseMaterials.find(
        (m) => hasTrait(m, 'ligneous') && m.properties.weight > 4,
      );
      return logLike?.id ?? woodIds[0] ?? null;
    }
    if (preferredKey === 'sharp_stone' || preferredKey === 'flint') {
      if (preferredKey === 'flint') {
        const flintLike = baseMaterials.find(
          (m) => hasTrait(m, 'lithic') && m.properties.sharpness >= 3,
        );
        return flintLike?.id ?? lithicIds[0] ?? null;
      }
      return lithicIds[0] ?? null;
    }
    if (preferredKey === 'vine' && fiberIds.length > 0) return fiberIds[0] ?? null;
    if (preferredKey === 'clay' && clayIds.length > 0) return clayIds[0] ?? null;
    if (preferredKey === 'coal' && coalIds.length > 0) return coalIds[0] ?? null;
    if (preferredKey === 'copper_ore') {
      const cu = baseMaterials.find((m) => hasTrait(m, 'metallic_ore') && hasTrait(m, 'cupreous'));
      return cu?.id ?? null;
    }
    if (preferredKey === 'tin_ore') {
      const sn = baseMaterials.find((m) => hasTrait(m, 'metallic_ore') && hasTrait(m, 'stannic'));
      return sn?.id ?? null;
    }
    if (preferredKey === 'iron_ore') {
      const fe = baseMaterials.find((m) => hasTrait(m, 'metallic_ore') && hasTrait(m, 'ferrous'));
      return fe?.id ?? null;
    }
    if (preferredKey === 'meat' && fleshIds.length > 0) return fleshIds[0] ?? null;
    if (preferredKey === 'hide' && hideIds.length > 0) return hideIds[0] ?? null;
    return null;
  };

  return {
    baseMaterials,
    baseById,
    sampleItems,
    roleById,
    plantFoodIds,
    woodIds,
    lithicIds,
    fiberIds,
    clayIds,
    coalIds,
    oreIds,
    shallowOreIds,
    deepOreIds,
    fleshIds,
    hideIds,
    getSampleItem,
    getItemRole,
    getItemRoleById,
    createStockItem,
    resolveStockKey,
  };
}

