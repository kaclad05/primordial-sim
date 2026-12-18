import type {
  DilemmaDefinition,
  DirectivePresetId,
  EpochGoal,
  GameModeDefinition,
  GameModeId,
  Locale,
} from '../types';
import type { DirectivePresetDefinition } from '../gameplay';

export const DIRECTIVE_PRESET_EN: Record<
  DirectivePresetId,
  { name: string; description: string }
> = {
  balanced: {
    name: 'Balanced Growth',
    description: 'The settlement divides its labor naturally between survival, craft, and discovery.',
  },
  survive_winter: {
    name: 'Survive the Winter',
    description: 'Prioritizes firewood, food stores, and shelter repairs ahead of the bitter frost.',
  },
  age_of_discovery: {
    name: 'Fever of Discovery',
    description: 'Artisans and elders focus on material experimentation and archiving lore.',
  },
  prosperity_and_trade: {
    name: 'Prosperity & Trade',
    description: 'Emphasizes farming, food preservation, fine craft, and caravans to neighbors.',
  },
  expansion: {
    name: 'Clan Expansion',
    description: 'Builds population strength, tools, and sends colonists to settle new lands.',
  },
};

export const GAME_MODE_EN: Record<GameModeId, { name: string; description: string }> = {
  epochs: {
    name: 'Chronicle of Ages',
    description:
      'Guide your kin from the first flint spark to the Classical Age. Continue endlessly after reaching the Golden Age.',
  },
  survival_challenge: {
    name: 'Trial of Time (100 Years)',
    description:
      'Survive a hundred harsh years with any degree of player guidance — from quiet observer to iron-willed chieftain.',
  },
  sandbox: {
    name: 'Pure Sandbox / Observer',
    description:
      'Total freedom with no imposed goals. Watch the autonomous world unfold or step in whenever you wish.',
  },
};

export const EPOCH_GOAL_EN: Record<string, { title: string; description: string }> = {
  goal_first_fire: {
    title: 'A Spark in the Dark',
    description: 'Kindle the first hearth fire and carry the clan through its first winter.',
  },
  goal_hearth_and_clay: {
    title: 'Clay & Kiln',
    description: 'Master fired pottery and raise a kiln furnace (Tier 2).',
  },
  goal_bronze_dawn: {
    title: 'Dawn of Bronze',
    description: 'Smelt bronze alloys and grow the settlement to at least 12 souls.',
  },
  goal_iron_age: {
    title: 'The Iron Forge',
    description: 'Master bloomery iron and forged tools (Tier 4) to withstand crises.',
  },
  goal_classical_archive: {
    title: 'Written Word & Stone Halls',
    description: 'Reach the Classical Age (Tier 5) and preserve at least 3 technologies in the archive.',
  },
};

export const DILEMMA_EN: Record<
  string,
  {
    title: string;
    prompt: string;
    choices: Record<string, { label: string; description: string; chronicleSummary: string }>;
  }
> = {
  winter_rationing: {
    title: 'Bitter Hunger Before the Thaw',
    prompt:
      'Winter drags on mercilessly and the granaries scrape the bottom. The elders ask how the clan shall endure the final weeks before spring.',
    choices: {
      strict_rations: {
        label: 'Enforce strict rationing',
        description: 'Everyone takes smaller portions, stretching stores until the thaw.',
        chronicleSummary:
          'The council ordered strict rationing; hunger bit deep, yet the clan endured until spring.',
      },
      desperate_hunt: {
        label: 'Send a desperate hunting party',
        description: 'Hunters brave the blizzard for game — a chance of meat at the cost of frostbite.',
        chronicleSummary:
          'Bold hunters returned from the blizzard with fresh game, though the frost took its toll.',
      },
      hearth_solidarity: {
        label: 'Share the last timber around one hearth',
        description: 'Bonds among the kin deepen and shared warmth lifts morale.',
        chronicleSummary:
          'The settlement gathered round a single hearth, sharing warmth and tales instead of despair.',
      },
    },
  },
  elder_schism: {
    title: 'Quarrel Over Spark and Custom',
    prompt:
      'Young apprentices wish to spend precious timber and flint on bold trials, while the elders warn against waste.',
    choices: {
      back_innovators: {
        label: 'Back the young inventors',
        description: 'More experimentation at the cost of wood and tension with the elders.',
        chronicleSummary:
          'The youths were granted trial hearths; sparks flew alongside heated disputes.',
      },
      honor_tradition: {
        label: 'Heed the elders’ caution',
        description: 'Fuel is spared and peace holds, though discovery slows.',
        chronicleSummary:
          'The kin kept to the proven paths of their forebears, setting bold trials aside.',
      },
      measured_compromise: {
        label: 'Set aside hours for guided craft',
        description: 'A modest boost to discovery while keeping harmony in camp.',
        chronicleSummary:
          'Elders and youths struck a pact: craft trials would proceed under shared watch.',
      },
    },
  },
  wandering_clan: {
    title: 'Strangers at the Border',
    prompt:
      'A band of weathered wanderers approaches the edge of camp, seeking shelter or barter for their remaining wares.',
    choices: {
      welcome_newcomers: {
        label: 'Welcome the wanderers into the clan',
        description: 'More hands for labor, at the risk of hunger and brought sickness.',
        chronicleSummary:
          'The settlement opened its gates to the wanderers, taking new souls under a shared roof.',
      },
      trade_and_part: {
        label: 'Offer fair barter at the border',
        description: 'Gain flint and hides without straining the camp.',
        chronicleSummary:
          'The wanderers traded flint and hides for baskets of wild berries, then moved on.',
      },
      turn_away: {
        label: 'Turn the strangers away',
        description: 'Protects stores and health, though a cold shadow lingers in the chronicle.',
        chronicleSummary:
          'Sentries barred the camp to outsiders, placing blood safety above hospitality.',
      },
    },
  },
  plague_quarantine: {
    title: 'Shadow of Pestilence',
    prompt:
      'Fever and coughing spread from hut to hut. Herbalists warn that without firm action the sickness will sweep the entire clan.',
    choices: {
      strict_quarantine: {
        label: 'Isolate the sick at camp’s edge',
        description: 'Curbs contagion at the cost of morale and labor.',
        chronicleSummary:
          'The afflicted were separated from the hale; a painful parting halted the fever’s march.',
      },
      mobilize_herbalists: {
        label: 'Spend herbs and firewood to tend the sick',
        description: 'Markedly improves recovery at the cost of herbs and timber.',
        chronicleSummary:
          'Herbalists brewed infusions day and night by warm hearths, pulling many back from death’s door.',
      },
    },
  },
  abundant_harvest: {
    title: 'Golden Autumn Bounty',
    prompt:
      'Autumn’s harvest and hunts have yielded an unexpected plenty. The clan debates how best to use the earth’s gifts.',
    choices: {
      store_for_winter: {
        label: 'Lay up stores for winter',
        description: 'Fills granaries with grain, meat, and firewood.',
        chronicleSummary:
          'Granaries swelled with grain and cured meat ahead of the coming frosts.',
      },
      great_feast: {
        label: 'Hold a grand harvest feast',
        description: 'Strengthens kinship, health, and nourishment across the clan.',
        chronicleSummary:
          'Songs and feasting beneath the autumn sky bound the clan closer than ever.',
      },
      send_caravan: {
        label: 'Send gifts to a neighboring settlement',
        description: 'Improves diplomatic ties in exchange for part of the harvest.',
        chronicleSummary:
          'Envoys bore baskets of grain to neighbors, laying the cornerstone of peace and trade.',
      },
    },
  },
  deep_vein_expedition: {
    title: 'Ore Vein in the High Crags',
    prompt:
      'Scouts have spotted rich seams of ore high in the rocky ridges. Mining could speed metallurgy, yet the slopes are treacherous.',
    choices: {
      full_mining_party: {
        label: 'Send a full mining expedition',
        description: 'Rich haul of ore and coal at the risk of exhaustion and injury.',
        chronicleSummary:
          'Miners returned bent under heavy baskets of ore and coal, bruised from the crags.',
      },
      cautious_survey: {
        label: 'Gather only safe surface specimens',
        description: 'Modest yield without risking injury.',
        chronicleSummary:
          'Scouts brought back surface ore samples, kindling curiosity among the smiths.',
      },
    },
  },
};

export function localizeDirectivePreset(
  def: DirectivePresetDefinition,
  locale: Locale,
): { name: string; description: string } {
  if (locale === 'pl') return { name: def.namePl, description: def.descriptionPl };
  return DIRECTIVE_PRESET_EN[def.id] ?? { name: def.namePl, description: def.descriptionPl };
}

export function localizeGameMode(
  def: GameModeDefinition,
  locale: Locale,
): { name: string; description: string } {
  if (locale === 'pl') return { name: def.namePl, description: def.descriptionPl };
  return GAME_MODE_EN[def.id] ?? { name: def.namePl, description: def.descriptionPl };
}

export function localizeEpochGoal(
  goal: EpochGoal,
  locale: Locale,
): { title: string; description: string } {
  if (locale === 'pl') return { title: goal.titlePl, description: goal.descriptionPl };
  return EPOCH_GOAL_EN[goal.id] ?? { title: goal.titlePl, description: goal.descriptionPl };
}

export function localizeDilemma(
  def: DilemmaDefinition,
  locale: Locale,
): {
  title: string;
  prompt: string;
  choices: Array<{ id: string; label: string; description: string; chronicleSummary: string }>;
} {
  const en = locale === 'en' ? DILEMMA_EN[def.id] : undefined;
  return {
    title: en?.title ?? def.titlePl,
    prompt: en?.prompt ?? def.promptPl,
    choices: def.choices.map((c) => {
      const enChoice = en?.choices[c.id];
      return {
        id: c.id,
        label: enChoice?.label ?? c.labelPl,
        description: enChoice?.description ?? c.descriptionPl,
        chronicleSummary: enChoice?.chronicleSummary ?? c.effect.chronicleSummaryPl,
      };
    }),
  };
}
