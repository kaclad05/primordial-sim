import { getItemName } from '../i18n';
import type { Locale, PhysicalAction, TechTier } from '../types';

export type TechBranch =
  | 'survival'
  | 'tools'
  | 'food'
  | 'pottery'
  | 'metallurgy'
  | 'culture';

export interface TechCatalogNode {
  itemId: string;
  itemNamePl: string;
  itemNameEn?: string;
  tier: TechTier;
  branch: TechBranch;
  action: PhysicalAction;
  inputIds: string[];
  requiresFire?: boolean;
  requiresKiln?: boolean;
}

const RAW_TECH_NODES: TechCatalogNode[] = [
  // Survival & Fire & Clothing & Shelters
  { itemId: 'tinder', itemNamePl: 'hubka', tier: 1, branch: 'survival', action: 'rub', inputIds: ['stick', 'vine'] },
  { itemId: 'fire', itemNamePl: 'ogień', tier: 1, branch: 'survival', action: 'rub', inputIds: ['tinder', 'stick'] },
  { itemId: 'cordage', itemNamePl: 'sznur roślinny', tier: 1, branch: 'survival', action: 'rub', inputIds: ['vine'] },
  { itemId: 'torch', itemNamePl: 'pochodnia', tier: 1, branch: 'survival', action: 'bind', inputIds: ['stick', 'charcoal'] },
  { itemId: 'hide_garment', itemNamePl: 'skórzane okrycie', tier: 1, branch: 'survival', action: 'bind', inputIds: ['hide', 'vine'] },
  { itemId: 'cured_hide', itemNamePl: 'wyprawiona skóra', tier: 1, branch: 'survival', action: 'rub', inputIds: ['hide', 'sharp_stone'] },
  { itemId: 'fur_cloak', itemNamePl: 'ciepły płaszcz futrzany', itemNameEn: 'fur cloak', tier: 2, branch: 'survival', action: 'bind', inputIds: ['cured_hide', 'cordage'] },
  { itemId: 'shelter_structure', itemNamePl: 'schronienie', tier: 1, branch: 'survival', action: 'bind', inputIds: ['wood', 'hide', 'vine'] },
  { itemId: 'stone_hearth', itemNamePl: 'kamienne palenisko', tier: 1, branch: 'survival', action: 'bind', inputIds: ['sharp_stone', 'fire'] },
  { itemId: 'woven_basket', itemNamePl: 'pleciony kosz', tier: 1, branch: 'survival', action: 'bind', inputIds: ['stick', 'vine'] },
  { itemId: 'snare_trap', itemNamePl: 'sidła łowieckie', tier: 1, branch: 'survival', action: 'bind', inputIds: ['stick', 'cordage'] },
  { itemId: 'herbal_poultice', itemNamePl: 'maść ziołowa', tier: 1, branch: 'survival', action: 'rub', inputIds: ['herbs', 'sharp_stone'] },
  { itemId: 'herbal_tea', itemNamePl: 'wywar ziołowy', tier: 1, branch: 'survival', action: 'cook', inputIds: ['herbs', 'ceramic_vessel'], requiresFire: true },

  // Food & Agriculture
  { itemId: 'roasted_meat', itemNamePl: 'pieczone mięso', tier: 1, branch: 'food', action: 'cook', inputIds: ['meat'], requiresFire: true },
  { itemId: 'roasted_berries', itemNamePl: 'prażone jagody', itemNameEn: 'roasted berries', tier: 1, branch: 'food', action: 'cook', inputIds: ['berries'], requiresFire: true },
  { itemId: 'dried_berries', itemNamePl: 'suszone owoce', tier: 1, branch: 'food', action: 'heat', inputIds: ['berries'], requiresFire: true },
  { itemId: 'smoked_meat', itemNamePl: 'wędzone mięso', tier: 1, branch: 'food', action: 'heat', inputIds: ['meat'], requiresFire: true },
  { itemId: 'fermented_berries', itemNamePl: 'napój owocowy', tier: 1, branch: 'food', action: 'rub', inputIds: ['berries', 'ceramic_vessel'] },
  { itemId: 'wooden_hoe', itemNamePl: 'motyka kościana', tier: 1, branch: 'food', action: 'bind', inputIds: ['wood', 'bone'] },
  { itemId: 'stone_quern', itemNamePl: 'kamienne żarna', tier: 1, branch: 'food', action: 'bind', inputIds: ['sharp_stone', 'wood'] },
  { itemId: 'flour', itemNamePl: 'mąka', tier: 2, branch: 'food', action: 'rub', inputIds: ['wild_grain', 'stone_quern'] },
  { itemId: 'bread_dough', itemNamePl: 'ciasto chlebowe', tier: 2, branch: 'food', action: 'rub', inputIds: ['flour', 'ceramic_vessel'] },
  { itemId: 'bread', itemNamePl: 'chleb', tier: 2, branch: 'food', action: 'cook', inputIds: ['bread_dough'], requiresFire: true },
  { itemId: 'hearty_stew', itemNamePl: 'pożywny gulasz', tier: 2, branch: 'food', action: 'cook', inputIds: ['meat', 'berries', 'ceramic_vessel'], requiresFire: true },
  { itemId: 'cheese', itemNamePl: 'ser dojrzewający', tier: 2, branch: 'food', action: 'rub', inputIds: ['milk', 'ceramic_vessel'] },
  { itemId: 'granary_structure', itemNamePl: 'spichlerz', tier: 4, branch: 'food', action: 'bind', inputIds: ['stone_building', 'wood'] },

  // Pottery & Construction & Logistics
  { itemId: 'shaped_clay', itemNamePl: 'uformowana glina', tier: 2, branch: 'pottery', action: 'rub', inputIds: ['clay'] },
  { itemId: 'ceramic_vessel', itemNamePl: 'naczynie ceramiczne', tier: 2, branch: 'pottery', action: 'heat', inputIds: ['shaped_clay'], requiresFire: true },
  { itemId: 'charcoal', itemNamePl: 'węgiel drzewny', tier: 2, branch: 'pottery', action: 'heat', inputIds: ['wood'], requiresFire: true },
  { itemId: 'leather_bellows', itemNamePl: 'miech skórzany', tier: 2, branch: 'pottery', action: 'bind', inputIds: ['cured_hide', 'wood'] },
  { itemId: 'kiln_furnace', itemNamePl: 'piec hutniczy', tier: 2, branch: 'pottery', action: 'heat', inputIds: ['ceramic_vessel', 'leather_bellows'], requiresFire: true },
  { itemId: 'fired_brick', itemNamePl: 'wypalana cegła', tier: 2, branch: 'pottery', action: 'heat', inputIds: ['clay', 'quartz_sand'], requiresFire: true },
  { itemId: 'dressed_stone', itemNamePl: 'ciosany kamień', tier: 2, branch: 'pottery', action: 'strike', inputIds: ['sharp_stone'] },
  { itemId: 'lime_mortar', itemNamePl: 'zaprawa murarska', tier: 2, branch: 'pottery', action: 'rub', inputIds: ['clay', 'sharp_stone'] },
  { itemId: 'stone_building', itemNamePl: 'kamienna budowla', tier: 3, branch: 'pottery', action: 'bind', inputIds: ['dressed_stone', 'lime_mortar'] },
  { itemId: 'wooden_wheel', itemNamePl: 'drewniane koło', itemNameEn: 'wooden wheel', tier: 3, branch: 'pottery', action: 'strike', inputIds: ['wood', 'stone_axe'] },
  { itemId: 'wheeled_cart', itemNamePl: 'wóz kołowy', tier: 4, branch: 'pottery', action: 'bind', inputIds: ['wooden_wheel', 'wood'] },
  { itemId: 'glass_vessel', itemNamePl: 'szklane naczynie', tier: 5, branch: 'pottery', action: 'smelt', inputIds: ['quartz_sand', 'kiln_furnace'], requiresKiln: true },
  { itemId: 'oil_lamp', itemNamePl: 'gliniana lampka', tier: 3, branch: 'pottery', action: 'bind', inputIds: ['ceramic_vessel', 'cordage'] },

  // Tools & Weapons (Stone / Bone / Metals)
  { itemId: 'stone_blade', itemNamePl: 'ostrze kamienne', itemNameEn: 'stone blade', tier: 1, branch: 'tools', action: 'strike', inputIds: ['sharp_stone'] },
  { itemId: 'flint_blade', itemNamePl: 'krzemienne ostrze', itemNameEn: 'flint blade', tier: 1, branch: 'tools', action: 'strike', inputIds: ['flint', 'sharp_stone'] },
  { itemId: 'bone_blade', itemNamePl: 'kościane ostrze', itemNameEn: 'bone blade', tier: 1, branch: 'tools', action: 'strike', inputIds: ['bone', 'sharp_stone'] },
  { itemId: 'bound_haft', itemNamePl: 'oprawiony drzewiec', tier: 1, branch: 'tools', action: 'bind', inputIds: ['stick', 'vine'] },
  { itemId: 'whetstone', itemNamePl: 'osełka', tier: 1, branch: 'tools', action: 'rub', inputIds: ['sharp_stone', 'quartz_sand'] },
  { itemId: 'stone_spear', itemNamePl: 'kamienna włócznia', tier: 1, branch: 'tools', action: 'bind', inputIds: ['flint_blade', 'stick', 'vine'] },
  { itemId: 'stone_axe', itemNamePl: 'kamienna siekiera', tier: 1, branch: 'tools', action: 'bind', inputIds: ['flint_blade', 'wood', 'vine'] },
  { itemId: 'stone_pickaxe', itemNamePl: 'kamienny kilof', itemNameEn: 'stone pickaxe', tier: 1, branch: 'tools', action: 'bind', inputIds: ['flint_blade', 'bound_haft'] },
  { itemId: 'stone_sickle', itemNamePl: 'kamienny sierp', itemNameEn: 'stone sickle', tier: 1, branch: 'tools', action: 'bind', inputIds: ['flint_blade', 'bone', 'vine'] },
  { itemId: 'hunting_bow', itemNamePl: 'łuk i strzały', tier: 2, branch: 'tools', action: 'bind', inputIds: ['stick', 'cordage'] },
  { itemId: 'copper_axe', itemNamePl: 'miedziana siekiera', tier: 3, branch: 'tools', action: 'bind', inputIds: ['copper_blade', 'wood', 'cordage'] },
  { itemId: 'copper_spear', itemNamePl: 'miedziana włócznia', tier: 3, branch: 'tools', action: 'bind', inputIds: ['copper_blade', 'stick', 'cordage'] },
  { itemId: 'bronze_axe', itemNamePl: 'siekiera z brązu', tier: 3, branch: 'tools', action: 'bind', inputIds: ['bronze_blade', 'wood', 'cordage'] },
  { itemId: 'bronze_spear', itemNamePl: 'włócznia z brązu', tier: 3, branch: 'tools', action: 'bind', inputIds: ['bronze_blade', 'stick', 'cordage'] },
  { itemId: 'bronze_pickaxe', itemNamePl: 'kilof z brązu', itemNameEn: 'bronze pickaxe', tier: 3, branch: 'tools', action: 'bind', inputIds: ['bronze_blade', 'bound_haft'] },
  { itemId: 'iron_axe', itemNamePl: 'żelazna siekiera', tier: 4, branch: 'tools', action: 'bind', inputIds: ['iron_blade', 'wood', 'cordage'] },
  { itemId: 'iron_spear', itemNamePl: 'żelazna włócznia', tier: 4, branch: 'tools', action: 'bind', inputIds: ['iron_blade', 'stick', 'cordage'] },
  { itemId: 'iron_pickaxe', itemNamePl: 'żelazny kilof', itemNameEn: 'iron pickaxe', tier: 4, branch: 'tools', action: 'bind', inputIds: ['iron_blade', 'bound_haft'] },
  { itemId: 'steel_axe', itemNamePl: 'stalowa siekiera', tier: 5, branch: 'tools', action: 'bind', inputIds: ['steel_ingot', 'wood', 'cordage'] },
  { itemId: 'steel_spear', itemNamePl: 'stalowa włócznia', itemNameEn: 'steel spear', tier: 5, branch: 'tools', action: 'bind', inputIds: ['steel_ingot', 'stick', 'cordage'] },
  { itemId: 'steel_pickaxe', itemNamePl: 'stalowy kilof', itemNameEn: 'steel pickaxe', tier: 5, branch: 'tools', action: 'bind', inputIds: ['steel_ingot', 'bound_haft'] },

  // Metallurgy (Smelting & Forging)
  { itemId: 'copper_ingot', itemNamePl: 'miedź', tier: 3, branch: 'metallurgy', action: 'smelt', inputIds: ['copper_ore', 'kiln_furnace'], requiresKiln: true },
  { itemId: 'tin_ingot', itemNamePl: 'cyna', tier: 3, branch: 'metallurgy', action: 'smelt', inputIds: ['tin_ore', 'kiln_furnace'], requiresKiln: true },
  { itemId: 'bronze_ingot', itemNamePl: 'brąz', tier: 3, branch: 'metallurgy', action: 'smelt', inputIds: ['copper_ingot', 'tin_ingot'], requiresKiln: true },
  { itemId: 'copper_blade', itemNamePl: 'kute ostrze miedziane', itemNameEn: 'forged copper blade', tier: 3, branch: 'metallurgy', action: 'strike', inputIds: ['copper_ingot', 'sharp_stone'] },
  { itemId: 'bronze_blade', itemNamePl: 'kute ostrze z brązu', tier: 3, branch: 'metallurgy', action: 'strike', inputIds: ['bronze_ingot', 'sharp_stone'] },
  { itemId: 'iron_bloom', itemNamePl: 'żelazo dymarskie', tier: 4, branch: 'metallurgy', action: 'smelt', inputIds: ['iron_ore', 'charcoal', 'kiln_furnace'], requiresKiln: true },
  { itemId: 'iron_blade', itemNamePl: 'kute ostrze żelazne', tier: 4, branch: 'metallurgy', action: 'strike', inputIds: ['iron_bloom', 'sharp_stone'] },
  { itemId: 'steel_ingot', itemNamePl: 'stal', tier: 5, branch: 'metallurgy', action: 'smelt', inputIds: ['iron_bloom', 'coal', 'kiln_furnace'], requiresKiln: true },

  // Culture, Writing & Archives
  { itemId: 'bone_amulet', itemNamePl: 'kościany amulet', tier: 1, branch: 'culture', action: 'bind', inputIds: ['bone', 'cordage'] },
  { itemId: 'burial_mound', itemNamePl: 'kopiec grobowy', itemNameEn: 'burial mound', tier: 1, branch: 'culture', action: 'bind', inputIds: ['sharp_stone', 'bone'] },
  { itemId: 'stylus', itemNamePl: 'rylec', tier: 3, branch: 'culture', action: 'strike', inputIds: ['bone', 'whetstone'] },
  { itemId: 'clay_tablet', itemNamePl: 'gliniana tabliczka', tier: 4, branch: 'culture', action: 'strike', inputIds: ['shaped_clay', 'stylus'] },
  { itemId: 'leather_scroll', itemNamePl: 'zwój skórzany', tier: 4, branch: 'culture', action: 'bind', inputIds: ['cured_hide', 'stylus'] },
  { itemId: 'glass_beads', itemNamePl: 'szklane paciorki', tier: 5, branch: 'culture', action: 'bind', inputIds: ['glass_vessel', 'cordage'] },
];

const BASE_PL_NAMES: Record<string, string> = {
  stick: 'patyk',
  wood: 'drewno',
  sharp_stone: 'ostry kamień',
  flint: 'krzemień',
  vine: 'pnącze',
  clay: 'glina',
  berries: 'jagody',
  meat: 'mięso',
  hide: 'skóra',
  bone: 'kość',
  wild_grain: 'dzikie zboże',
  herbs: 'zioła',
  milk: 'mleko',
  quartz_sand: 'piasek kwarcowy',
  coal: 'węgiel',
  copper_ore: 'ruda miedzi',
  tin_ore: 'ruda cyny',
  iron_ore: 'ruda żelaza',
};

const ALL_PL_NAMES: Record<string, string> = { ...BASE_PL_NAMES };
for (const n of RAW_TECH_NODES) ALL_PL_NAMES[n.itemId] = n.itemNamePl;

export function buildFullTechCatalog(locale: Locale) {
  return RAW_TECH_NODES.map((n) => ({
    itemId: n.itemId,
    itemName:
      locale === 'en' && n.itemNameEn
        ? n.itemNameEn
        : getItemName(n.itemId, locale, n.itemNamePl),
    tier: n.tier,
    branch: n.branch,
    action: n.action,
    inputIds: n.inputIds,
    inputNames: n.inputIds.map((id) => getItemName(id, locale, ALL_PL_NAMES[id] ?? id)),
    requiresFire: Boolean(n.requiresFire),
    requiresKiln: Boolean(n.requiresKiln),
  }));
}
