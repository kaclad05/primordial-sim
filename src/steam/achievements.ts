import type { InteractiveSimulationSession } from '../simulation/interactive';

export interface SteamAchievementDef {
  id: string;
  namePl: string;
  nameEn: string;
  descriptionPl: string;
  descriptionEn: string;
  isUnlocked: (session: InteractiveSimulationSession) => boolean;
}

function hasItemOrDiscovery(session: InteractiveSimulationSession, itemIds: string[]): boolean {
  const state = session.getState();
  for (const d of state.discoveries) {
    if (itemIds.includes(d.itemId)) return true;
  }
  for (const item of state.biome.communalStore) {
    if (itemIds.includes(item.id)) return true;
  }
  return false;
}

export const STEAM_ACHIEVEMENTS: readonly SteamAchievementDef[] = [
  {
    id: 'ACH_FIRST_FIRE',
    namePl: 'Pierwszy Ogień',
    nameEn: 'First Fire',
    descriptionPl: 'Roznieć pierwszy ogień w dziejach osady.',
    descriptionEn: 'Kindle the first hearth fire in settlement history.',
    isUnlocked: (s) => s.getState().biome.activeFireTicks > 0 || hasItemOrDiscovery(s, ['fire']),
  },
  {
    id: 'ACH_CLAY_KILN',
    namePl: 'Mistrzowie Gliny i Pieca',
    nameEn: 'Masters of Clay & Kiln',
    descriptionPl: 'Zbuduj piec hutniczy i wejdź w Epokę Ceramiki (Tier 2).',
    descriptionEn: 'Build a kiln furnace and enter the Age of Ceramics (Tier 2).',
    isUnlocked: (s) => s.getState().highestTierReached >= 2 && s.getState().biome.hasKiln,
  },
  {
    id: 'ACH_BRONZE_AGE',
    namePl: 'Epoka Brązu',
    nameEn: 'Bronze Age',
    descriptionPl: 'Osiągnij Epokę Brązu (Tier 3).',
    descriptionEn: 'Reach the Bronze Age (Tier 3).',
    isUnlocked: (s) => s.getState().highestTierReached >= 3,
  },
  {
    id: 'ACH_IRON_AGE',
    namePl: 'Kuźnia Żelaza',
    nameEn: 'Iron Forge',
    descriptionPl: 'Osiągnij Epokę Żelaza (Tier 4).',
    descriptionEn: 'Reach the Iron Age (Tier 4).',
    isUnlocked: (s) => s.getState().highestTierReached >= 4,
  },
  {
    id: 'ACH_STEEL_MASTERY',
    namePl: 'Epoka Stali',
    nameEn: 'Age of Steel',
    descriptionPl: 'Wytop stal lub wykuj stalowe narzędzie.',
    descriptionEn: 'Smelt steel or forge a steel tool.',
    isUnlocked: (s) => hasItemOrDiscovery(s, ['steel_ingot', 'steel_axe', 'steel_blade']),
  },
  {
    id: 'ACH_CLASSICAL_ERA',
    namePl: 'Epoka Klasyczna',
    nameEn: 'Classical Age',
    descriptionPl: 'Osiągnij najwyższy poziom rozwoju cywilizacji (Tier 5).',
    descriptionEn: 'Reach the Classical Age (Tier 5).',
    isUnlocked: (s) => s.getState().highestTierReached >= 5,
  },
  {
    id: 'ACH_WRITTEN_RECORDS',
    namePl: 'Pismo i Archiwa',
    nameEn: 'Writing & Archives',
    descriptionPl: 'Utrwal pierwszą technologię na tabliczce lub zwoju.',
    descriptionEn: 'Preserve your first technology on a tablet or scroll.',
    isUnlocked: (s) =>
      Boolean(s.getState().biome.hasWrittenRecords) || (s.getState().biome.archive?.length ?? 0) >= 1,
  },
  {
    id: 'ACH_GREAT_LIBRARY',
    namePl: 'Wielkie Archiwum',
    nameEn: 'Great Archive',
    descriptionPl: 'Zgromadź co najmniej 5 technologii w archiwum osady.',
    descriptionEn: 'Preserve at least 5 technologies in the settlement archive.',
    isUnlocked: (s) => (s.getState().biome.archive?.length ?? 0) >= 5,
  },
  {
    id: 'ACH_SURVIVE_50',
    namePl: 'Pół Wieku Przetrwania',
    nameEn: 'Half a Century',
    descriptionPl: 'Przetrwaj 50 lat w jednej kampanii.',
    descriptionEn: 'Survive 50 years in a single campaign.',
    isUnlocked: (s) => !s.getState().isExtinct && s.getState().year >= 50,
  },
  {
    id: 'ACH_SURVIVE_100',
    namePl: 'Stulecie Rodu',
    nameEn: 'A Century Endured',
    descriptionPl: 'Przetrwaj 100 lat w jednej kampanii.',
    descriptionEn: 'Survive 100 years in a single campaign.',
    isUnlocked: (s) => !s.getState().isExtinct && s.getState().year >= 100,
  },
  {
    id: 'ACH_SURVIVE_500',
    namePl: 'Pięćset Lat Dziejów',
    nameEn: 'Five Hundred Years',
    descriptionPl: 'Przetrwaj 500 lat w jednej kampanii.',
    descriptionEn: 'Survive 500 years in a single campaign.',
    isUnlocked: (s) => !s.getState().isExtinct && s.getState().year >= 500,
  },
  {
    id: 'ACH_DOMESTICATION',
    namePl: 'Udomowienie Stada',
    nameEn: 'Taming the Herd',
    descriptionPl: 'Udomów stado zwierząt hodowlanych.',
    descriptionEn: 'Domesticate a herd of livestock.',
    isUnlocked: (s) =>
      (s.getState().biome.livestockCount ?? 0) >= 1 ||
      s.getState().events.some((e) => e.type === 'domestication'),
  },
  {
    id: 'ACH_REDISCOVERY',
    namePl: 'Odzyskanie Utraconej Wiedzy',
    nameEn: 'Lost Lore Reclaimed',
    descriptionPl: 'Odkryj ponownie technologię utraconą po śmierci starszyzny.',
    descriptionEn: 'Rediscover a technology lost when elders passed away.',
    isUnlocked: (s) => s.getSummary().technologiesRediscoveredCount >= 1,
  },
  {
    id: 'ACH_PEAK_POP_25',
    namePl: 'Ludna Osada',
    nameEn: 'Thriving Clan',
    descriptionPl: 'Osiągnij populację co najmniej 25 mieszkańców.',
    descriptionEn: 'Reach a peak population of at least 25 villagers.',
    isUnlocked: (s) => s.getSummary().peakPopulation >= 25,
  },
  {
    id: 'ACH_DAUGHTER_SETTLEMENT',
    namePl: 'Nowe Horyzonty',
    nameEn: 'New Horizons',
    descriptionPl: 'Załóż lub odkryj drugą osadę na mapie świata.',
    descriptionEn: 'Found or encounter a second settlement on the world map.',
    isUnlocked: (s) => (s.getState().settlements?.length ?? 0) >= 2,
  },
  {
    id: 'ACH_ALLIANCE',
    namePl: 'Trwały Sojusz',
    nameEn: 'Lasting Alliance',
    descriptionPl: 'Zawrzyj sojusz dyplomatyczny z sąsiednią osadą.',
    descriptionEn: 'Forge a diplomatic alliance with a neighboring settlement.',
    isUnlocked: (s) =>
      (s.getState().settlements ?? []).some((st) =>
        Object.values(st.diplomacy ?? {}).includes('alliance'),
      ),
  },
  {
    id: 'ACH_DILEMMA_LEADER',
    namePl: 'Mądry Rozjemca',
    nameEn: 'Wise Arbiter',
    descriptionPl: 'Rozstrzygnij pierwszy dylemat w kronice rodu.',
    descriptionEn: 'Resolve your first chronicle dilemma.',
    isUnlocked: (s) => s.getState().events.some((e) => e.type === 'dilemma'),
  },
  {
    id: 'ACH_BREAD_BAKER',
    namePl: 'Chleb Powszedni',
    nameEn: 'Daily Bread',
    descriptionPl: 'Upiecz pierwszy chleb z mąki z żaren.',
    descriptionEn: 'Bake bread from stone-ground flour.',
    isUnlocked: (s) => hasItemOrDiscovery(s, ['bread']),
  },
];
