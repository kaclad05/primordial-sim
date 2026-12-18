import { describe, expect, it } from 'vitest';
import { formatChronicle } from '../../chronicle';
import { BASE_MATERIALS } from '../../crafting/materials';
import { DILEMMA_DEFINITIONS, DIRECTIVE_PRESETS, EPOCH_GOALS, GAME_MODES } from '../../gameplay';
import { runSimulation } from '../../simulation';
import {
  getBiomeName,
  getCauseOfDeathName,
  getDictionary,
  getEraName,
  getItemName,
  getRoleName,
  localizeDilemma,
  localizeDirectivePreset,
  localizeEpochGoal,
  localizeGameMode,
} from '../index';

describe('i18n PL + EN layer', () => {
  it('provides complete PL and EN UI dictionaries, eras, roles, and biomes', () => {
    const pl = getDictionary('pl');
    const en = getDictionary('en');

    expect(pl.seasons.winter).toBe('Zima');
    expect(en.seasons.winter).toBe('Winter');
    expect(getEraName(3, 'pl')).toContain('Brązu');
    expect(getEraName(3, 'en')).toContain('Bronze');
    expect(getRoleName('smith', 'en')).toContain('Smith');
    expect(getBiomeName('river', 'en')).toBe('Riverbank');
    expect(getCauseOfDeathName('hypothermia', 'en')).toContain('Hypothermia');
  });

  it('translates all base materials, dilemmas, directive presets, modes, and epoch goals to English', () => {
    for (const mat of BASE_MATERIALS) {
      const enName = getItemName(mat.id, 'en', mat.namePl);
      expect(enName.length).toBeGreaterThan(2);
      expect(enName).not.toBe(mat.namePl);
    }

    for (const dilemma of DILEMMA_DEFINITIONS) {
      const loc = localizeDilemma(dilemma, 'en');
      expect(loc.title).not.toBe(dilemma.titlePl);
      expect(loc.choices.length).toBe(dilemma.choices.length);
      for (const c of loc.choices) {
        expect(c.label.length).toBeGreaterThan(3);
      }
    }

    for (const preset of Object.values(DIRECTIVE_PRESETS)) {
      const loc = localizeDirectivePreset(preset, 'en');
      expect(loc.name).not.toBe(preset.namePl);
    }

    for (const mode of Object.values(GAME_MODES)) {
      const loc = localizeGameMode(mode, 'en');
      expect(loc.name).not.toBe(mode.namePl);
    }

    for (const goal of EPOCH_GOALS) {
      const loc = localizeEpochGoal(goal, 'en');
      expect(loc.title).not.toBe(goal.titlePl);
    }
  });

  it('renders literary English chronicle lines alongside Polish chronicle lines', () => {
    const result = runSimulation({ years: 20, seed: 'i18n-chronicle-seed', mode: 'classic' });
    const plLines = formatChronicle(result.events, 'pl');
    const enLines = formatChronicle(result.events, 'en');

    expect(plLines.length).toBeGreaterThan(0);
    expect(enLines.length).toBeGreaterThan(0);
    expect(plLines.some((l) => l.startsWith('[Rok '))).toBe(true);
    expect(enLines.some((l) => l.startsWith('[Year '))).toBe(true);
  });
});
