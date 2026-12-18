import type {
  DirectivePresetId,
  SettlementDirectives,
  SettlementPriorityWeights,
} from '../types';

export interface DirectivePresetDefinition {
  id: DirectivePresetId;
  namePl: string;
  descriptionPl: string;
  weights: SettlementPriorityWeights;
  allowExpansion: boolean;
}

export const DIRECTIVE_PRESETS: Record<DirectivePresetId, DirectivePresetDefinition> = {
  balanced: {
    id: 'balanced',
    namePl: 'Zrównoważony rozwój',
    descriptionPl: 'Osada samodzielnie dzieli wysiłek między przetrwanie, rzemiosło i odkrycia.',
    weights: {
      food: 1.0,
      fuel: 1.0,
      crafting: 1.0,
      research: 1.0,
      building: 1.0,
      diplomacyAndTrade: 1.0,
    },
    allowExpansion: true,
  },
  survive_winter: {
    id: 'survive_winter',
    namePl: 'Przetrwanie zimy',
    descriptionPl: 'Priorytet dla gromadzenia opału, żywności i naprawy schronień przed mrozem.',
    weights: {
      food: 1.5,
      fuel: 1.8,
      crafting: 1.1,
      research: 0.6,
      building: 1.4,
      diplomacyAndTrade: 0.7,
    },
    allowExpansion: false,
  },
  age_of_discovery: {
    id: 'age_of_discovery',
    namePl: 'Gorączka odkryć',
    descriptionPl: 'Mędrcy i rzemieślnicy skupiają się na eksperymentach materiałowych i archiwizacji wiedzy.',
    weights: {
      food: 0.9,
      fuel: 1.0,
      crafting: 1.4,
      research: 1.9,
      building: 1.1,
      diplomacyAndTrade: 0.9,
    },
    allowExpansion: false,
  },
  prosperity_and_trade: {
    id: 'prosperity_and_trade',
    namePl: 'Dobrobyt i szlaki',
    descriptionPl: 'Nacisk na rolnictwo, konserwację zapasów, rzemiosło oraz karawany do sąsiadów.',
    weights: {
      food: 1.3,
      fuel: 1.0,
      crafting: 1.4,
      research: 1.0,
      building: 1.2,
      diplomacyAndTrade: 1.8,
    },
    allowExpansion: true,
  },
  expansion: {
    id: 'expansion',
    namePl: 'Ekspansja rodu',
    descriptionPl: 'Budowa siły osady, produkcja narzędzi i wysyłanie nowych kolonistów na sąsiednie ziemie.',
    weights: {
      food: 1.4,
      fuel: 1.1,
      crafting: 1.3,
      research: 0.9,
      building: 1.5,
      diplomacyAndTrade: 1.2,
    },
    allowExpansion: true,
  },
};

export function clampPriorityWeight(value: number): number {
  if (!Number.isFinite(value)) return 1.0;
  return Math.max(0.5, Math.min(2.0, Math.round(value * 100) / 100));
}

export function createDefaultDirectives(
  settlementId: string,
  preset: DirectivePresetId = 'balanced',
): SettlementDirectives {
  const def = DIRECTIVE_PRESETS[preset];
  return {
    settlementId,
    preset: def.id,
    weights: { ...def.weights },
    roleOverrides: {},
    allowExpansion: def.allowExpansion,
  };
}

export function applyDirectivePreset(
  current: SettlementDirectives,
  preset: DirectivePresetId,
): SettlementDirectives {
  const def = DIRECTIVE_PRESETS[preset];
  return {
    ...current,
    preset: def.id,
    weights: { ...def.weights },
    allowExpansion: def.allowExpansion,
  };
}
