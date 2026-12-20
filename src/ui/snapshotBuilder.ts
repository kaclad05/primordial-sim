import { getItemName } from '../i18n';
import type { Agent, Locale, WorldState } from '../types';

export function mapAlivePopulationSnapshot(
  state: WorldState,
  locale: Locale,
  defaultSettlementId: string,
) {
  const byId = new Map<string, Agent>();
  for (const a of state.population) {
    byId.set(a.id, a);
  }

  return state.population
    .filter((a) => a.status === 'alive')
    .map((a) => {
      const exp = a.experience ?? { hunting: 0, crafting: 0, farming: 0, healing: 0 };
      const bestTool = a.inventory.reduce<{ tier: number; id: string } | null>((best, it) => {
        if (
          it.traits.includes('hafted_tool') ||
          it.traits.includes('blade_head') ||
          it.traits.includes('ranged_weapon')
        ) {
          if (!best || it.tier > best.tier) return { tier: it.tier, id: it.id };
        }
        return best;
      }, null);

      const hasGarment = a.inventory.some((i) => i.traits.includes('garment'));
      const hasLighting = a.inventory.some((i) => i.traits.includes('lighting'));
      const mentor = a.mentorId ? byId.get(a.mentorId) : undefined;
      const parents = (a.parentIds ?? [])
        .map((pid) => byId.get(pid)?.name)
        .filter((n): n is string => Boolean(n));

      const topRelationships = Object.entries(a.relationships)
        .filter(([otherId, score]) => Math.abs(score) >= 12 && byId.has(otherId))
        .sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]))
        .slice(0, 5)
        .map(([otherId, score]) => ({
          id: otherId,
          name: byId.get(otherId)!.name,
          score: Math.round(score),
          alive: byId.get(otherId)!.status === 'alive',
        }));

      return {
        id: a.id,
        name: a.name,
        age: Math.floor(a.age),
        gender: a.gender,
        role: a.role ?? 'generalist',
        health: Math.round(a.health),
        hunger: Math.round(a.hunger),
        warmth: Math.round(a.warmth),
        energy: Math.round(a.energy),
        mood: Math.round(a.mood ?? 62),
        mentalBreak: a.mentalBreak ?? 'none',
        injuries: (a.injuries ?? []).map((inj) => ({
          id: inj.id,
          kind: inj.kind,
          bodyPart: inj.bodyPart,
          label: locale === 'en' ? inj.labelEn : inj.labelPl,
          severity: Math.round(inj.severity * 100),
          bleeding: inj.bleeding,
          tended: inj.tended,
        })),
          workPriorities: {
          forage: a.workPriorities?.forage ?? 3,
          hunt: a.workPriorities?.hunt ?? 3,
          mine: a.workPriorities?.mine ?? 3,
          craft: a.workPriorities?.craft ?? 3,
          research: a.workPriorities?.research ?? 3,
        },
        hauling: a.hauling
          ? {
              itemId: a.hauling.itemId,
              label: locale === 'en' ? a.hauling.labelEn : a.hauling.labelPl,
              phase: a.hauling.phase,
              targetType: a.hauling.targetType,
            }
          : null,
        inShelter: Boolean(a.inShelter),
        drafted: Boolean(a.drafted),
        thoughts: (a.thoughts ?? []).map((t) => ({
          id: t.id,
          label: locale === 'en' ? t.labelEn : t.labelPl,
          delta: t.delta,
        })),
        isSick: Boolean(a.isSick),
        settlementId: a.settlementId ?? defaultSettlementId,
        traits: a.traits,
        curiosity: a.curiosity,
        experience: {
          hunting: Math.round(exp.hunting),
          crafting: Math.round(exp.crafting),
          farming: Math.round(exp.farming),
          healing: Math.round(exp.healing),
        },
        knownRecipesCount: a.knownRecipes.length,
        mentorName: mentor?.name ?? null,
        parents,
        topRelationships,
        bestToolTier: bestTool?.tier ?? 0,
        bestToolId: bestTool?.id ?? null,
        hasGarment,
        hasLighting,
        inventory: a.inventory.slice(0, 12).map((it) => ({
          id: it.id,
          name: getItemName(it.id, locale, it.namePl),
          tier: it.tier,
          durability: it.durability,
          maxDurability: it.maxDurability,
        })),
        currentAction: a.currentAction ?? null,
        actionLabel: locale === 'en' ? (a.actionLabelEn ?? '') : (a.actionLabelPl ?? ''),
        actionTicksRemaining: a.actionTicksRemaining ?? 0,
        actionTotalTicks: a.actionTotalTicks ?? 0,
        campX: a.campX ?? 50,
        campY: a.campY ?? 50,
        campTargetX: a.campTargetX ?? a.campX ?? 50,
        campTargetY: a.campTargetY ?? a.campY ?? 50,
        dailyLog: (a.dailyLog ?? []).map((entry) => ({
          day: entry.day,
          timeStr: entry.timeStr,
          action: entry.action,
          label: locale === 'en' ? entry.labelEn : entry.labelPl,
        })),
      };
    });
}

export function buildMainCampEcology(state: WorldState) {
  const s0 = state.settlements?.[0];
  const tile =
    s0 && state.map ? state.map.tiles[s0.y * state.map.width + s0.x] : undefined;
  return {
    biome: tile?.biome ?? 'plains',
    wildlifeDensity: tile?.wildlifeDensity ?? 0.8,
    woodDensity: tile?.woodDensity ?? 0.8,
    oreRichness: tile?.oreRichness ?? 0.3,
    fertility: tile?.fertility ?? 0.8,
    soilHealth: tile?.soilHealth ?? tile?.fertility ?? 1,
    settlementName: s0?.name ?? 'Osada Macierzysta',
  };
}
