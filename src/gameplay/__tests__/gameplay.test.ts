import { describe, expect, it } from 'vitest';
import { BASE_MATERIALS } from '../../crafting/materials';
import {
  DILEMMA_DEFINITIONS,
  DIRECTIVE_PRESETS,
  EPOCH_GOALS,
  GAME_MODES,
  applyDirectivePreset,
  clampPriorityWeight,
  createDefaultDirectives,
  getDilemmaById,
  getGameModeDefinition,
} from '../index';

const BASE_MATERIAL_IDS = new Set(BASE_MATERIALS.map((m) => m.id));

describe('gameplay definitions', () => {
  it('validates all chronicle dilemmas, choices, defaults, and resource IDs', () => {
    const seenIds = new Set<string>();

    for (const dilemma of DILEMMA_DEFINITIONS) {
      expect(seenIds.has(dilemma.id)).toBe(false);
      seenIds.add(dilemma.id);

      expect(dilemma.titlePl.length).toBeGreaterThan(3);
      expect(dilemma.promptPl.length).toBeGreaterThan(10);
      expect(dilemma.choices.length).toBeGreaterThanOrEqual(2);
      expect(dilemma.choices.length).toBeLessThanOrEqual(3);
      expect(dilemma.trigger.cooldownYears).toBeGreaterThan(0);

      const choiceIds = new Set(dilemma.choices.map((c) => c.id));
      expect(choiceIds.size).toBe(dilemma.choices.length);
      expect(choiceIds.has(dilemma.defaultChoiceId)).toBe(true);
      expect(getDilemmaById(dilemma.id)).toEqual(dilemma);

      for (const choice of dilemma.choices) {
        expect(choice.labelPl.length).toBeGreaterThan(2);
        expect(choice.descriptionPl.length).toBeGreaterThan(5);
        expect(choice.effect.chronicleSummaryPl.length).toBeGreaterThan(10);

        if (choice.effect.stockDelta) {
          for (const resourceId of Object.keys(choice.effect.stockDelta)) {
            expect(BASE_MATERIAL_IDS.has(resourceId)).toBe(true);
          }
        }
      }
    }
  });

  it('validates settlement directive presets and weight clamping', () => {
    for (const preset of Object.values(DIRECTIVE_PRESETS)) {
      for (const weight of Object.values(preset.weights)) {
        expect(weight).toBeGreaterThanOrEqual(0.5);
        expect(weight).toBeLessThanOrEqual(2.0);
      }
    }

    expect(clampPriorityWeight(0.1)).toBe(0.5);
    expect(clampPriorityWeight(5.0)).toBe(2.0);
    expect(clampPriorityWeight(Number.NaN)).toBe(1.0);
    expect(clampPriorityWeight(1.25)).toBe(1.25);

    const initial = createDefaultDirectives('settlement-1');
    expect(initial.settlementId).toBe('settlement-1');
    expect(initial.preset).toBe('balanced');
    expect(initial.allowExpansion).toBe(true);

    const winter = applyDirectivePreset(initial, 'survive_winter');
    expect(winter.preset).toBe('survive_winter');
    expect(winter.weights.fuel).toBeGreaterThan(1.5);
    expect(winter.allowExpansion).toBe(false);
  });

  it('validates game modes and monotonic epoch goals', () => {
    let previousTier = 0;
    for (const goal of EPOCH_GOALS) {
      expect(goal.titlePl.length).toBeGreaterThan(2);
      if (goal.requiredTier !== undefined) {
        expect(goal.requiredTier).toBeGreaterThanOrEqual(previousTier);
        previousTier = goal.requiredTier;
      }
    }

    expect(GAME_MODES.epochs.epochGoals.length).toBe(EPOCH_GOALS.length);
    expect(GAME_MODES.epochs.allowEndlessAfterVictory).toBe(true);
    expect(GAME_MODES.survival_challenge.targetYears).toBe(100);
    expect(GAME_MODES.sandbox.defaultControlStyle).toBe('observer');
    expect(GAME_MODES.sandbox.pauseOnDilemmaByDefault).toBe(false);
    expect(getGameModeDefinition('epochs')).toEqual(GAME_MODES.epochs);
  });
});
