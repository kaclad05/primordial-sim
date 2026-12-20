export type StockpileCategory = 'food' | 'fuel' | 'materials' | 'gear';

export interface StockpileZone {
  id: string;
  labelPl: string;
  labelEn: string;
  category: StockpileCategory;
  campX: number;
  campY: number;
  radius: number;
  enabled: boolean;
}

export interface HaulingTask {
  itemId: string;
  labelPl: string;
  labelEn: string;
  quantity: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  phase: 'pickup' | 'deliver';
  targetType: 'stockpile' | 'blueprint';
  targetId: string;
}

export type BlueprintKind =
  | 'shelter_structure'
  | 'stone_hearth'
  | 'kiln_furnace'
  | 'stone_building'
  | 'granary_structure'
  | 'burial_mound';

export interface Blueprint {
  id: string;
  kind: BlueprintKind;
  labelPl: string;
  labelEn: string;
  campX: number;
  campY: number;
  requiredMaterials: Record<string, number>;
  deliveredMaterials: Record<string, number>;
  progress: number;
  workRequired: number;
  status: 'needs_materials' | 'building' | 'completed';
  createdYear: number;
}

export interface CampRaider {
  id: string;
  name: string;
  campX: number;
  campY: number;
  targetX: number;
  targetY: number;
  health: number;
  maxHealth: number;
  weaponLabelPl: string;
  weaponLabelEn: string;
  damage: number;
  morale: number;
  state: 'approaching' | 'fighting' | 'looting' | 'fleeing';
  lootItemId?: string;
}

export interface ThermalReport {
  outdoorTemp: number;
  indoorTemp: number;
  insulation: number;
  shelterTier: 'none' | 'basic' | 'stone';
  heatBonus: number;
}

export interface CampFireHazard {
  id: string;
  campX: number;
  campY: number;
  intensity: number; // 0..100
  labelPl: string;
  labelEn: string;
}

