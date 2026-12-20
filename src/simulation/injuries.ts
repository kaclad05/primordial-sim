import type { Agent, AgentInjury, BodyPart, InjuryKind, WorldState } from '../types';
import { addAgentThought } from './mood';
import type { SeededRNG } from './rng';

const BODY_PARTS: readonly BodyPart[] = ['head', 'torso', 'arm', 'leg'];

const INJURY_LABELS: Record<InjuryKind, { pl: string; en: string }> = {
  bruise: { pl: 'Stłuczenie', en: 'Bruise' },
  laceration: { pl: 'Rana cięta / szarpana', en: 'Laceration' },
  frostbite: { pl: 'Odmrożenie', en: 'Frostbite' },
  burn: { pl: 'Oparzenie', en: 'Burn' },
  fracture: { pl: 'Złamanie', en: 'Fracture' },
};

const PART_LABELS: Record<BodyPart, { pl: string; en: string }> = {
  head: { pl: 'głowy', en: 'head' },
  torso: { pl: 'tułowia', en: 'torso' },
  arm: { pl: 'ramienia', en: 'arm' },
  leg: { pl: 'nogi', en: 'leg' },
};

export function createInjury(
  agent: Agent,
  kind: InjuryKind,
  bodyPart: BodyPart,
  severity: number,
  state: WorldState,
): AgentInjury {
  const clamped = Math.max(0.1, Math.min(1, Math.round(severity * 100) / 100));
  const bleeding =
    kind === 'laceration' ? Math.round(clamped * 2.5 * 10) / 10 :
    kind === 'frostbite' ? Math.round(clamped * 0.8 * 10) / 10 :
    kind === 'fracture' ? Math.round(clamped * 0.6 * 10) / 10 :
    0;
  const info = INJURY_LABELS[kind];
  const part = PART_LABELS[bodyPart];

  const injury: AgentInjury = {
    id: `inj-${state.totalTicks}-${agent.id}-${kind}-${bodyPart}`,
    kind,
    bodyPart,
    labelPl: `${info.pl} ${part.pl}`,
    labelEn: `${part.en} ${info.en.toLowerCase()}`,
    severity: clamped,
    bleeding,
    tended: false,
    createdYear: state.year,
  };

  if (!agent.injuries) agent.injuries = [];
  const existing = agent.injuries.find((i) => i.kind === kind && i.bodyPart === bodyPart);
  if (existing) {
    existing.severity = Math.min(1, Math.round((existing.severity + clamped * 0.5) * 100) / 100);
    existing.bleeding = Math.max(existing.bleeding, bleeding);
    existing.tended = false;
  } else if (agent.injuries.length < 6) {
    agent.injuries.push(injury);
  }

  addAgentThought(
    agent,
    {
      id: 'in_pain',
      labelPl: `Ból: ${injury.labelPl}`,
      labelEn: `In pain: ${injury.labelEn}`,
      delta: -Math.round(6 + clamped * 10),
    },
    state,
    state.dayInSeason !== undefined ? 720 : 3,
  );

  return injury;
}

export function inflictRandomAccidentInjury(
  agent: Agent,
  source: 'hunt' | 'mine' | 'conflict',
  rng: SeededRNG,
  state: WorldState,
): AgentInjury {
  const part = rng.pick(BODY_PARTS);
  const kind: InjuryKind =
    source === 'mine'
      ? rng.chance(0.4) ? 'fracture' : 'bruise'
      : source === 'conflict'
        ? rng.chance(0.5) ? 'laceration' : 'bruise'
        : rng.chance(0.6) ? 'laceration' : 'bruise';
  const severity = rng.range(0.25, 0.72);
  return createInjury(agent, kind, part, severity, state);
}

/**
 * Progresses bleeding, frostbite, natural healing, and herbal tending on an agent.
 * Strictly scaled for macro vs 1-minute realtime micro-ticks.
 */
export function processAgentInjuries(
  agent: Agent,
  state: WorldState,
  isMicroTick: boolean,
): void {
  if (agent.status !== 'alive') return;

  // Frostbite risk when warmth is critically low in sub-zero weather
  if (agent.warmth <= 6 && state.temperature <= -5) {
    const alreadyFrostbitten = agent.injuries?.some((i) => i.kind === 'frostbite');
    const chanceTick = isMicroTick ? state.totalTicks % 180 === 1 : true;
    if (!alreadyFrostbitten && chanceTick) {
      createInjury(agent, 'frostbite', 'arm', 0.35, state);
    }
  }

  if (!agent.injuries || agent.injuries.length === 0) return;

  // Auto-tend using available herbal medicine in communal store or inventory
  const untended = agent.injuries.find((i) => !i.tended);
  if (untended) {
    const herbIdx = state.biome.communalStore.findIndex(
      (i) => i.id === 'herbal_poultice' || i.id === 'herbal_tea',
    );
    if (herbIdx >= 0) {
      state.biome.communalStore.splice(herbIdx, 1);
      untended.tended = true;
      untended.bleeding *= 0.3;
    } else if (agent.inventory.some((i) => i.id === 'herbal_poultice' || i.id === 'herbal_tea')) {
      untended.tended = true;
      untended.bleeding *= 0.35;
    }
  }

  const healScale = isMicroTick ? 1 / 480 : 1;
  const bleedScale = isMicroTick ? 1 / 120 : 1;
  const remaining: AgentInjury[] = [];

  for (const inj of agent.injuries) {
    if (inj.bleeding > 0) {
      const bleedDmg = inj.bleeding * bleedScale * (inj.tended ? 0.35 : 1);
      agent.health = Math.max(0, agent.health - bleedDmg);
    }
    const baseHeal =
      (inj.tended ? 0.22 : 0.08) *
      (agent.hunger < 65 && agent.warmth > 40 ? 1.25 : 0.55) *
      healScale;
    inj.severity = Math.round((inj.severity - baseHeal) * 1000) / 1000;
    if (inj.severity > 0.02) {
      remaining.push(inj);
    }
  }

  agent.injuries = remaining;
}

/**
 * Returns a realistic work-efficiency multiplier (0.45..1.0) reflecting active injuries.
 */
export function getInjuryWorkMultiplier(agent: Agent): number {
  if (!agent.injuries || agent.injuries.length === 0) return 1;
  const totalSeverity = agent.injuries.reduce((sum, i) => sum + i.severity, 0);
  return Math.max(0.45, Math.round((1 - totalSeverity * 0.22) * 100) / 100);
}
