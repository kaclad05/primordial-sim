import type { EpochGoal, GameModeDefinition, GameModeId } from '../types';

export const EPOCH_GOALS: readonly EpochGoal[] = [
  {
    id: 'goal_first_fire',
    titlePl: 'Iskra w ciemności',
    descriptionPl: 'Roznieć pierwszy ogień i zapewnij osadzie przetrwanie pierwszej zimy.',
    requiredTier: 1,
    requiredItems: ['fire'],
  },
  {
    id: 'goal_hearth_and_clay',
    titlePl: 'Naczynia i palenisko',
    descriptionPl: 'Opanuj wypał ceramiki i zbuduj piec hutniczy (Tier 2).',
    requiredTier: 2,
    requiredItems: ['kiln_furnace'],
  },
  {
    id: 'goal_bronze_dawn',
    titlePl: 'Świt Epoki Brązu',
    descriptionPl: 'Wytop stopy brązu i rozwiń osadę do co najmniej 12 mieszkańców.',
    requiredTier: 3,
    minPopulation: 12,
  },
  {
    id: 'goal_iron_age',
    titlePl: 'Kuźnia Żelaza',
    descriptionPl: 'Opanuj wytop i kucie żelaza (Tier 4), wzmacniając ród przed kryzysami.',
    requiredTier: 4,
  },
  {
    id: 'goal_classical_archive',
    titlePl: 'Pismo i kamienne mury',
    descriptionPl: 'Osiągnij Epokę Klasyczną (Tier 5) i utrwal co najmniej 3 technologie w archiwum.',
    requiredTier: 5,
    minArchivedTechs: 3,
  },
];

export const GAME_MODES: Record<GameModeId, GameModeDefinition> = {
  epochs: {
    id: 'epochs',
    namePl: 'Kronika Epok',
    descriptionPl:
      'Prowadź ród od pierwszego krzemienia aż po Epokę Klasyczną. Po osiągnięciu Złotego Wieku możesz kontynuować grę w nieskończoność.',
    defaultControlStyle: 'guardian',
    pauseOnDilemmaByDefault: true,
    epochGoals: [...EPOCH_GOALS],
    allowEndlessAfterVictory: true,
  },
  survival_challenge: {
    id: 'survival_challenge',
    namePl: 'Próba Czasu (100 lat)',
    descriptionPl:
      'Wyzwanie przetrwania stu surowych lat przez ród z dowolnym stopniem ingerencji gracza.',
    defaultControlStyle: 'chieftain',
    pauseOnDilemmaByDefault: true,
    targetYears: 100,
    epochGoals: [...EPOCH_GOALS],
    allowEndlessAfterVictory: true,
  },
  sandbox: {
    id: 'sandbox',
    namePl: 'Czysty Sandbox / Obserwator',
    descriptionPl:
      'Pełna swoboda bez narzuconych celów. Obserwuj autonomiczny świat lub ingeruj w dowolnym momencie.',
    defaultControlStyle: 'observer',
    pauseOnDilemmaByDefault: false,
    epochGoals: [],
    allowEndlessAfterVictory: true,
  },
};

export function getGameModeDefinition(modeId: GameModeId): GameModeDefinition {
  return GAME_MODES[modeId];
}
