/**
 * Poziomy technologiczne przedmiotów i materiałów:
 * - 0: surowce naturalne
 * - 1: narzędzia kamienne, drewno, skóra i ogień
 * - 2: ceramika, węgiel drzewny, piec hutniczy
 * - 3: miedź, cyna, brąz
 * - 4: żelazo dymarskie i kute narzędzia żelazne
 * - 5: szkło, koło, budownictwo kamienne i pismo (Epoka Klasyczna)
 */
export type TechTier = 0 | 1 | 2 | 3 | 4 | 5;

/**
 * Emergentne cechy fizyczne i strukturalne materiałów oraz artefaktów.
 */
export type MaterialTrait =
  | 'lithic'
  | 'ligneous'
  | 'fibrous'
  | 'mineral_clay'
  | 'ceramic'
  | 'organic_flesh'
  | 'organic_plant'
  | 'hide'
  | 'osseous'
  | 'siliceous'
  | 'grain'
  | 'preserved_food'
  | 'metallic_ore'
  | 'refined_metal'
  | 'cupreous'
  | 'stannic'
  | 'ferrous'
  | 'carbon_fuel'
  | 'thermal_source'
  | 'container'
  | 'shaft'
  | 'bound_haft'
  | 'blade_head'
  | 'hafted_tool'
  | 'ranged_weapon'
  | 'garment'
  | 'shelter'
  | 'granary'
  | 'masonry'
  | 'wheeled_transport'
  | 'written_record'
  | 'vitreous'
  | 'medicinal'
  | 'morale'
  | 'burial'
  | 'lighting'
  | 'bellows'
  | 'hearth';

/**
 * Wektor właściwości fizycznych materiału lub przedmiotu w skali 0–10.
 */
export interface PhysicalProperties {
  /** Twardość i odporność na zgniatanie / ścieranie (0–10) */
  hardness: number;
  /** Ostrość krawędzi tnącej / kłującej (0–10) */
  sharpness: number;
  /** Giętkość i zdolność do wiązania / wyginania (0–10) */
  flexibility: number;
  /** Palność i podatność na zapłon (0–10) */
  flammability: number;
  /** Przewodnictwo cieplne (0–10) */
  conductivity: number;
  /** Jadalność i wartość odżywcza po ewentualnej obróbce (0–10) */
  edibility: number;
  /** Masa i bezwładność uderzenia (0–10) */
  weight: number;
}

/**
 * Wyliczona użyteczność przedmiotu w działaniach symulacji.
 */
export interface ItemEfficiency {
  /** Mnożnik skuteczności polowania (>= 1.0) */
  hunting: number;
  /** Mnożnik skuteczności pozyskiwania drewna (>= 1.0) */
  woodcutting: number;
  /** Mnożnik skuteczności wydobycia rud i minerałów (>= 1.0) */
  mining: number;
  /** Mnożnik skuteczności rolnictwa i zbiorów (>= 1.0) */
  farming?: number;
  /** Punkty ochrony przed mrozem i wychłodzeniem (0–45) */
  winterSurvival: number;
  /** Redukcja głodu przy spożyciu (0–70) */
  foodValue: number;
  /** Generowany poziom temperatury źródła ognia / pieca (0–10) */
  heatOutput: number;
}

/**
 * Definicja materiału lub archetypu przedmiotu.
 */
export interface Material {
  id: string;
  name: string;
  namePl: string;
  properties: PhysicalProperties;
  tier: TechTier;
  traits: MaterialTrait[];
  /** Próg temperatury (0–10) wymagany do przemiany termicznej / wytopu */
  thermalPoint: number;
}

/**
 * Konkretna instancja przedmiotu lub narzędzia w świecie i ekwipunku agentów.
 */
export interface Item extends Material {
  instanceId?: string;
  durability: number;
  maxDurability: number;
  efficiency: ItemEfficiency;
  recipeId?: string;
  components?: string[];
  /** Wiek przedmiotu w tickach (do śledzenia psucia się żywności) */
  ageTicks?: number;
  /** Jakość wykonania przedmiotu */
  quality?: 'standard' | 'masterwork';
}
