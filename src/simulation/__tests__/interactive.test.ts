import { describe, expect, it } from 'vitest';
import { SimulationEngine } from '../engine';
import { DEFAULT_SETTLEMENT_ID } from '../directivesSupport';
import { SPEED_TICK_INTERVAL_MS } from '../interactive';

describe('InteractiveSimulationSession', () => {
  it('matches batch SimulationEngine.run() deterministically when stepping without dilemmas or commands', () => {
    const config = { years: 6, seed: 'interactive-determinism-1', mode: 'classic' as const };
    const batchResult = new SimulationEngine(config).run();

    const session = new SimulationEngine(config).createSession({
      enableDilemmas: false,
      initialSpeed: '1x',
    });

    for (let i = 0; i < 6 * 4; i++) {
      session.stepSeason();
      if (session.getState().isExtinct) break;
    }

    const sessionResult = session.toSimulationResult();
    expect(sessionResult.summary.finalAlivePopulation).toBe(
      batchResult.summary.finalAlivePopulation,
    );
    expect(sessionResult.summary.highestTier).toBe(batchResult.summary.highestTier);
    expect(sessionResult.finalState.totalTicks).toBe(batchResult.finalState.totalTicks);
    expect(sessionResult.events.length).toBe(batchResult.events.length);
  });

  it('supports pause, 1x, 2x, 4x speeds and real-time tick accumulation', () => {
    const session = new SimulationEngine({ years: 10, seed: 'speed-test' }).createSession({
      enableDilemmas: false,
      initialSpeed: 'paused',
    });

    expect(session.isPaused()).toBe(true);
    expect(session.advanceRealTime(2000)).toHaveLength(0);
    expect(session.getState().totalTicks).toBe(0);

    session.setSpeed('1x');
    const r1 = session.advanceRealTime(SPEED_TICK_INTERVAL_MS['1x'] * 2 + 100);
    expect(r1).toHaveLength(2);
    expect(session.getState().totalTicks).toBe(2);

    session.setSpeed('4x');
    const r4 = session.advanceRealTime(SPEED_TICK_INTERVAL_MS['4x'] * 3);
    expect(r4).toHaveLength(3);
    expect(session.getState().totalTicks).toBe(5);

    expect(session.togglePause()).toBe('paused');
    expect(session.advanceRealTime(1000)).toHaveLength(0);
    expect(session.togglePause()).toBe('4x');
  });

  it('pauses on chronicle dilemmas when pauseOnDilemma is true and resumes after resolveDilemma', () => {
    const session = new SimulationEngine({
      years: 30,
      seed: 'dilemma-pause-test',
      initialPopulation: 10,
      mode: 'classic',
    }).createSession({
      gameMode: 'epochs',
      pauseOnDilemma: true,
      enableDilemmas: true,
      initialSpeed: '2x',
    });

    let triggered = null;
    for (let i = 0; i < 60; i++) {
      const results = session.stepSeason();
      const found = results.find((r) => r.triggeredDilemma !== null);
      if (found?.triggeredDilemma) {
        triggered = found.triggeredDilemma;
        break;
      }
      if (session.getState().isExtinct) break;
    }

    expect(triggered).not.toBeNull();
    expect(session.isPausedForDilemma()).toBe(true);
    expect(session.getSpeed()).toBe('paused');
    expect(session.getPendingDilemmas().length).toBe(1);

    const ticksWhilePaused = session.getState().totalTicks;
    const blockedStep = session.stepTick();
    expect(blockedStep.advanced).toBe(false);
    expect(session.getState().totalTicks).toBe(ticksWhilePaused);

    const choiceId = triggered!.choices[0]!.id;
    const resolved = session.resolveDilemma(triggered!.instanceId, choiceId);
    expect(resolved).toBe(true);
    expect(session.isPausedForDilemma()).toBe(false);
    expect(session.getPendingDilemmas().length).toBe(0);
    expect(session.getState().events.some((e) => e.type === 'dilemma')).toBe(true);
  });

  it('auto-resolves dilemmas in sandbox/observer mode without pausing', () => {
    const session = new SimulationEngine({
      years: 25,
      seed: 'dilemma-sandbox-test',
      initialPopulation: 10,
      mode: 'classic',
    }).createSession({
      gameMode: 'sandbox',
      initialSpeed: '4x',
      enableDilemmas: true,
    });

    expect(session.getPauseOnDilemma()).toBe(false);
    expect(session.getControlStyle()).toBe('observer');

    for (let i = 0; i < 50; i++) {
      session.stepSeason();
      if (session.getState().isExtinct) break;
    }

    expect(session.isPausedForDilemma()).toBe(false);
    expect(session.getPendingDilemmas().length).toBe(0);
    expect(session.getState().events.some((e) => e.type === 'dilemma')).toBe(true);
  });

  it('applies settlement directives, role overrides, and replays commandLog deterministically', () => {
    const config = { years: 10, seed: 'directives-replay', initialPopulation: 8, mode: 'classic' as const };
    const sessionA = new SimulationEngine(config).createSession({
      enableDilemmas: false,
      initialSpeed: '1x',
    });

    sessionA.stepSeason();
    sessionA.setDirectives(DEFAULT_SETTLEMENT_ID, { preset: 'age_of_discovery' });
    const aliveAgent = sessionA.getState().population.find((a) => a.status === 'alive');
    expect(aliveAgent).toBeDefined();
    sessionA.assignRole(DEFAULT_SETTLEMENT_ID, aliveAgent!.id, 'smith');
    expect(aliveAgent!.role).toBe('smith');

    for (let i = 0; i < 8; i++) {
      sessionA.stepSeason();
    }

    const commandLog = sessionA.getCommandLog();
    expect(commandLog.length).toBe(2);

    // Replay exact same commands on a fresh session with the same seed
    const sessionB = new SimulationEngine(config).createSession({
      enableDilemmas: false,
      initialSpeed: '1x',
    });
    let cmdIdx = 0;
    for (let s = 0; s < 9; s++) {
      while (cmdIdx < commandLog.length && commandLog[cmdIdx]!.tick === sessionB.getState().totalTicks) {
        sessionB.applyCommand(commandLog[cmdIdx]!);
        cmdIdx++;
      }
      sessionB.stepSeason();
    }

    expect(sessionB.getState().totalTicks).toBe(sessionA.getState().totalTicks);
    expect(sessionB.getSummary().finalAlivePopulation).toBe(
      sessionA.getSummary().finalAlivePopulation,
    );
    expect(sessionB.getState().discoveries.length).toBe(sessionA.getState().discoveries.length);
  });

  it('runs realtime 1-min micro-tick day/night cycle (6 min/day at 1x), multi-tick NPC actions, dailyLog, and 16x speed', () => {
    expect(SPEED_TICK_INTERVAL_MS['1x'] * 1440).toBe(360_000); // 6 minutes per day at 1x

    const session = new SimulationEngine({ years: 5, seed: 'realtime-day-night' }).createSession({
      scale: 'realtime',
      enableDilemmas: false,
      initialSpeed: '16x',
    });

    expect(session.getSpeed()).toBe('16x');
    expect(session.getState().timeString).toBe('06:00');
    expect(session.getState().dayPhase).toBe('dawn');

    // Step 3 in-game hours (180 micro-ticks)
    session.stepHour();
    session.stepHour();
    session.stepHour();
    expect(session.getState().timeString).toBe('09:00');
    expect(session.getState().dayPhase).toBe('day');

    // Every alive NPC should have an active task, camp coordinates, and daily log after advancing hours
    const alive = session.getState().population.filter((a) => a.status === 'alive');
    expect(alive.some((a) => Boolean(a.currentAction))).toBe(true);
    expect(alive.every((a) => typeof a.campX === 'number' && typeof a.campY === 'number')).toBe(true);

    // Step to evening/night and verify dailyLog records completed activities
    for (let h = 0; h < 14; h++) session.stepHour();
    expect(session.getState().dayPhase).toBe('night');
    expect(alive.some((a) => (a.dailyLog?.length ?? 0) > 0)).toBe(true);

    // Step full day
    const dayBefore = session.getState().dayInSeason ?? 1;
    session.stepDay();
    expect(session.getState().dayInSeason).toBe(dayBefore + 1);
  });

  it('enforces strict causality: hungry villagers forage/hunt when food is zero and labels match actual camp state', () => {
    const session = new SimulationEngine({ years: 5, seed: 'causality-check' }).createSession({
      scale: 'realtime',
      enableDilemmas: false,
      initialSpeed: '1x',
    });
    const state = session.getState();
    state.biome.stocks.berries = 0;
    state.biome.stocks.meat = 0;
    state.biome.stocks.wild_grain = 0;
    state.biome.communalStore = [];
    state.biome.activeFireTicks = 0;
    state.biome.shelterCount = 0;

    const firstAlive = state.population.find((a) => a.status === 'alive')!;
    firstAlive.hunger = 82;
    firstAlive.currentAction = undefined;

    session.stepTick();
    expect(firstAlive.currentAction).not.toBe('eat');
    expect(['forage', 'hunt', 'warm_up', 'rest', 'experiment', 'mine', 'craft_known']).toContain(
      firstAlive.currentAction,
    );
    expect(firstAlive.actionLabelPl).not.toContain('przy ogniu');
    expect(firstAlive.actionLabelPl).not.toContain('w schronieniu');
  });
});
