import type { Agent, PhysicalAction, WorldState } from '../../types';
import type { SummaryTrackers } from '../world';
import type { InputOrigin, SimulationContext } from './types';

export function sameMultisetIds(recipeIds: string[], origins: InputOrigin[]): boolean {
  const n = recipeIds.length;
  if (n !== origins.length) return false;
  if (n === 1) return recipeIds[0] === origins[0]!.item.id;
  if (n === 2) {
    const a0 = recipeIds[0]!;
    const a1 = recipeIds[1]!;
    const b0 = origins[0]!.item.id;
    const b1 = origins[1]!.item.id;
    return (a0 === b0 && a1 === b1) || (a0 === b1 && a1 === b0);
  }
  let usedMask = 0;
  for (let i = 0; i < n; i++) {
    const id = recipeIds[i]!;
    let matched = false;
    for (let j = 0; j < n; j++) {
      if ((usedMask & (1 << j)) === 0 && origins[j]!.item.id === id) {
        usedMask |= 1 << j;
        matched = true;
        break;
      }
    }
    if (!matched) return false;
  }
  return true;
}

export function agentKnowsCombo(
  agent: Agent,
  action: PhysicalAction,
  origins: InputOrigin[],
  trackers: SummaryTrackers,
): boolean {
  for (let i = 0; i < agent.knownRecipes.length; i++) {
    const rec = trackers.discoveryByRecipeId.get(agent.knownRecipes[i]!);
    if (!rec) continue;
    if (rec.recipe.action !== action || rec.recipe.inputIds.length !== origins.length) continue;
    if (sameMultisetIds(rec.recipe.inputIds, origins)) return true;
  }
  return false;
}

export function hasEnoughStocksForOrigins(origins: InputOrigin[], state: WorldState): boolean {
  if (origins.length <= 1) return true;
  for (let i = 0; i < origins.length; i++) {
    const oi = origins[i]!;
    if (oi.source === 'stock' && oi.stockId) {
      let needed = 1;
      for (let j = i + 1; j < origins.length; j++) {
        if (origins[j]!.stockId === oi.stockId) needed += 1;
      }
      if (needed > (state.biome.stocks[oi.stockId] ?? 0)) return false;
    }
  }
  return true;
}


export interface CollectedOrigins {
  availableItems: InputOrigin[];
  lithics: InputOrigin[];
  woods: InputOrigin[];
  fibers: InputOrigin[];
  rawFibers: InputOrigin[];
  clays: InputOrigin[];
  fleshes: InputOrigin[];
  plants: InputOrigin[];
  hides: InputOrigin[];
  ores: InputOrigin[];
  cupreousOres: InputOrigin[];
  stannicOres: InputOrigin[];
  metals: InputOrigin[];
  cupreousMetals: InputOrigin[];
  stannicMetals: InputOrigin[];
  bladeHeads: InputOrigin[];
  shafts: InputOrigin[];
  containers: InputOrigin[];
  fuels: InputOrigin[];
  bones: InputOrigin[];
  grains: InputOrigin[];
  sands: InputOrigin[];
  flours: InputOrigin[];
  herbsPool: InputOrigin[];
  tinders: InputOrigin[];
  shapedClays: InputOrigin[];
  bellowsPool: InputOrigin[];
  curedHides: InputOrigin[];
  doughs: InputOrigin[];
  dressedStones: InputOrigin[];
  mortars: InputOrigin[];
  wheels: InputOrigin[];
  whetstones: InputOrigin[];
  styluses: InputOrigin[];
  tablets: InputOrigin[];
  ironBlooms: InputOrigin[];
  milks: InputOrigin[];
}

export function collectAvailableOrigins(
  agent: Agent,
  ctx: SimulationContext,
): CollectedOrigins | null {
  const { state, catalog } = ctx;

  const seenIds = new Set<string>();
  const availableItems: InputOrigin[] = [];
  const lithics: InputOrigin[] = [];
  const woods: InputOrigin[] = [];
  const fibers: InputOrigin[] = [];
  const rawFibers: InputOrigin[] = [];
  const clays: InputOrigin[] = [];
  const fleshes: InputOrigin[] = [];
  const plants: InputOrigin[] = [];
  const hides: InputOrigin[] = [];
  const ores: InputOrigin[] = [];
  const cupreousOres: InputOrigin[] = [];
  const stannicOres: InputOrigin[] = [];
  const metals: InputOrigin[] = [];
  const cupreousMetals: InputOrigin[] = [];
  const stannicMetals: InputOrigin[] = [];
  const bladeHeads: InputOrigin[] = [];
  const shafts: InputOrigin[] = [];
  const containers: InputOrigin[] = [];
  const fuels: InputOrigin[] = [];
  const bones: InputOrigin[] = [];
  const grains: InputOrigin[] = [];
  const sands: InputOrigin[] = [];
  const flours: InputOrigin[] = [];
  const herbsPool: InputOrigin[] = [];
  const tinders: InputOrigin[] = [];
  const shapedClays: InputOrigin[] = [];
  const bellowsPool: InputOrigin[] = [];
  const curedHides: InputOrigin[] = [];
  const doughs: InputOrigin[] = [];
  const dressedStones: InputOrigin[] = [];
  const mortars: InputOrigin[] = [];
  const wheels: InputOrigin[] = [];
  const whetstones: InputOrigin[] = [];
  const styluses: InputOrigin[] = [];
  const tablets: InputOrigin[] = [];
  const ironBlooms: InputOrigin[] = [];
  const milks: InputOrigin[] = [];

  const registerOrigin = (origin: InputOrigin): void => {
    availableItems.push(origin);
    const { traits, properties, id } = origin.item;
    if (traits.includes('lithic')) lithics.push(origin);
    if (traits.includes('ligneous')) woods.push(origin);
    if (traits.includes('fibrous') || traits.includes('bound_haft')) fibers.push(origin);
    if (traits.includes('fibrous')) rawFibers.push(origin);
    if (traits.includes('mineral_clay')) clays.push(origin);
    if (traits.includes('organic_flesh')) fleshes.push(origin);
    if (traits.includes('organic_plant')) plants.push(origin);
    if (traits.includes('hide')) hides.push(origin);
    if (traits.includes('osseous') && !traits.includes('blade_head')) bones.push(origin);
    if (traits.includes('grain') && !traits.includes('preserved_food')) grains.push(origin);
    if (id === 'flour') flours.push(origin);
    if (id === 'bread_dough') doughs.push(origin);
    if (id === 'shaped_clay') shapedClays.push(origin);
    if (id === 'cured_hide') curedHides.push(origin);
    if (id === 'dressed_stone') dressedStones.push(origin);
    if (id === 'lime_mortar') mortars.push(origin);
    if (id === 'wooden_wheel') wheels.push(origin);
    if (id === 'whetstone') whetstones.push(origin);
    if (id === 'stylus') styluses.push(origin);
    if (id === 'clay_tablet') tablets.push(origin);
    if (id === 'iron_bloom') ironBlooms.push(origin);
    if (id === 'milk') milks.push(origin);
    if (traits.includes('bellows')) bellowsPool.push(origin);
    if (properties.flammability >= 8.5 && !traits.includes('thermal_source')) tinders.push(origin);
    if (traits.includes('siliceous')) sands.push(origin);
    if (traits.includes('medicinal') && id === 'herbs') herbsPool.push(origin);
    if (traits.includes('metallic_ore')) {
      ores.push(origin);
      if (traits.includes('cupreous')) cupreousOres.push(origin);
      if (traits.includes('stannic')) stannicOres.push(origin);
    }
    if (traits.includes('refined_metal')) {
      metals.push(origin);
      if (!traits.includes('blade_head')) {
        if (traits.includes('cupreous')) cupreousMetals.push(origin);
        if (traits.includes('stannic')) stannicMetals.push(origin);
      }
    }
    if (traits.includes('blade_head') || (traits.includes('lithic') && properties.sharpness >= 3)) {
      bladeHeads.push(origin);
    }
    if (traits.includes('shaft') || traits.includes('ligneous')) shafts.push(origin);
    if (traits.includes('container')) containers.push(origin);
    if (traits.includes('carbon_fuel')) fuels.push(origin);
  };

  for (const stockId in state.biome.stocks) {
    if ((state.biome.stocks[stockId] ?? 0) <= 0 || seenIds.has(stockId)) continue;
    const sample = catalog.getSampleItem(stockId);
    if (sample) {
      seenIds.add(stockId);
      registerOrigin({ item: sample, source: 'stock', stockId });
    }
  }
  for (let i = 0; i < state.biome.communalStore.length; i++) {
    const item = state.biome.communalStore[i]!;
    if (!seenIds.has(item.id)) {
      seenIds.add(item.id);
      registerOrigin({ item, source: 'communalStore' });
    }
  }
  for (let i = 0; i < agent.inventory.length; i++) {
    const item = agent.inventory[i]!;
    if (!item.traits.includes('garment') && !seenIds.has(item.id)) {
      seenIds.add(item.id);
      registerOrigin({ item, source: 'inventory' });
    }
  }

  if (availableItems.length === 0) return null;

  return {
    availableItems,
    lithics,
    woods,
    fibers,
    rawFibers,
    clays,
    fleshes,
    plants,
    hides,
    ores,
    cupreousOres,
    stannicOres,
    metals,
    cupreousMetals,
    stannicMetals,
    bladeHeads,
    shafts,
    containers,
    fuels,
    bones,
    grains,
    sands,
    flours,
    herbsPool,
    tinders,
    shapedClays,
    bellowsPool,
    curedHides,
    doughs,
    dressedStones,
    mortars,
    wheels,
    whetstones,
    styluses,
    tablets,
    ironBlooms,
    milks,
  };
}
