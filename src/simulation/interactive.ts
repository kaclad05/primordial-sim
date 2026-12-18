import { getGameModeDefinition } from '../gameplay';
import type {
  AgentRole,
  DirectivePresetId,
  GameModeDefinition,
  GameModeId,
  GameSpeed,
  ICraftingEngine,
  PendingDilemma,
  PlayerCommand,
  PlayerControlStyle,
  SerializedSessionState,
  SettlementDirectives,
  SimulationConfig,
  SimulationResult,
  SimulationSummary,
  WorldState,
} from '../types';
import type { BalanceConfig } from './config';
import { evaluateSeasonDilemma, resolvePendingDilemma } from './dilemmaEngine';
import {
  DEFAULT_SETTLEMENT_ID,
  assignAgentRoleOverride,
  setSettlementDirectives,
} from './directivesSupport';
import {
  type EpochProgressReport,
  SPEED_TICK_INTERVAL_MS,
  type TickStepResult,
  buildSimulationSummary,
  evaluateEpochProgress,
} from './epochProgress';
import {
  type SimulationRuntime,
  createSimulationRuntime,
  runEndOfSeason,
  runSingleTick,
} from './stepCore';
import { SEASONS } from './world';

export interface InteractiveSessionOptions {
  gameMode?: GameModeId;
  controlStyle?: PlayerControlStyle;
  initialSpeed?: GameSpeed;
  pauseOnDilemma?: boolean;
  enableDilemmas?: boolean;
  autosaveIntervalYears?: number;
  onAutosave?: (session: InteractiveSimulationSession, year: number) => void;
}

export { SPEED_TICK_INTERVAL_MS };
export type { EpochProgressReport, TickStepResult };

export class InteractiveSimulationSession {
  private readonly runtime: SimulationRuntime;
  private readonly modeDef: GameModeDefinition;
  private readonly enableDilemmas: boolean;
  private readonly autosaveIntervalYears: number;
  private readonly onAutosave?: (session: InteractiveSimulationSession, year: number) => void;
  private readonly commandLog: PlayerCommand[] = [];

  private speed: GameSpeed;
  private lastActiveSpeed: Exclude<GameSpeed, 'paused'> = '1x';
  private controlStyle: PlayerControlStyle;
  private pauseOnDilemma: boolean;
  private pausedForDilemma = false;
  private accumulatedMs = 0;

  private currentYear = 1;
  private currentSeasonIdx = 0;
  private currentTickInSeason = 1;
  private dilemmaSeq = 0;
  private readonly completedGoalIds = new Set<string>();

  constructor(
    simConfig: SimulationConfig,
    balance: BalanceConfig,
    craftingEngine: ICraftingEngine,
    options?: InteractiveSessionOptions,
  ) {
    this.runtime = createSimulationRuntime(simConfig, balance, craftingEngine);
    this.modeDef = getGameModeDefinition(options?.gameMode ?? 'epochs');
    this.controlStyle = options?.controlStyle ?? this.modeDef.defaultControlStyle;
    this.pauseOnDilemma = options?.pauseOnDilemma ?? this.modeDef.pauseOnDilemmaByDefault;
    this.enableDilemmas = options?.enableDilemmas ?? true;
    this.autosaveIntervalYears = Math.max(0, options?.autosaveIntervalYears ?? 5);
    this.onAutosave = options?.onAutosave;

    const initialSpeed = options?.initialSpeed ?? 'paused';
    this.speed = initialSpeed;
    if (initialSpeed !== 'paused') {
      this.lastActiveSpeed = initialSpeed;
    }
  }

  getState(): WorldState { return this.runtime.state; }
  getSpeed(): GameSpeed { return this.speed; }
  isPaused(): boolean { return this.speed === 'paused' || this.pausedForDilemma; }
  isPausedForDilemma(): boolean { return this.pausedForDilemma; }
  getControlStyle(): PlayerControlStyle { return this.controlStyle; }
  getPauseOnDilemma(): boolean { return this.pauseOnDilemma; }
  getGameMode(): GameModeDefinition { return this.modeDef; }
  getPendingDilemmas(): readonly PendingDilemma[] { return this.runtime.state.pendingDilemmas ?? []; }
  getCommandLog(): readonly PlayerCommand[] { return this.commandLog; }

  setSpeed(speed: GameSpeed): void {
    this.speed = speed;
    if (speed !== 'paused') {
      this.lastActiveSpeed = speed;
    }
  }

  togglePause(): GameSpeed {
    if (this.speed === 'paused') {
      this.speed = this.lastActiveSpeed;
    } else {
      this.speed = 'paused';
    }
    return this.speed;
  }

  setControlStyle(style: PlayerControlStyle): void {
    this.controlStyle = style;
  }

  setPauseOnDilemma(enabled: boolean): void {
    this.pauseOnDilemma = enabled;
  }

  setDirectives(
    settlementId: string = DEFAULT_SETTLEMENT_ID,
    update: Partial<SettlementDirectives> & { preset?: DirectivePresetId },
  ): SettlementDirectives {
    this.commandLog.push({
      type: 'set_directives',
      tick: this.runtime.state.totalTicks,
      settlementId,
      directives: update,
    });
    return setSettlementDirectives(this.runtime.state, settlementId, update);
  }

  assignRole(
    settlementId: string,
    agentId: string,
    role: AgentRole | null,
  ): boolean {
    this.commandLog.push({
      type: 'assign_role',
      tick: this.runtime.state.totalTicks,
      settlementId,
      agentId,
      role,
    });
    return assignAgentRoleOverride(this.runtime.state, settlementId, agentId, role);
  }

  resolveDilemma(instanceId: string, choiceId: string): boolean {
    this.commandLog.push({
      type: 'resolve_dilemma',
      tick: this.runtime.state.totalTicks,
      instanceId,
      choiceId,
    });
    const resolved = resolvePendingDilemma(
      this.runtime.state,
      instanceId,
      choiceId,
      this.runtime.rng,
      this.runtime.nameRegistry,
      this.runtime.nextAgentId,
      this.runtime.emitEvent,
    );
    if (resolved && (this.runtime.state.pendingDilemmas?.length ?? 0) === 0) {
      this.pausedForDilemma = false;
    }
    return resolved;
  }

  applyCommand(cmd: PlayerCommand): void {
    switch (cmd.type) {
      case 'set_directives':
        this.setDirectives(cmd.settlementId, cmd.directives);
        break;
      case 'assign_role':
        this.assignRole(cmd.settlementId, cmd.agentId, cmd.role);
        break;
      case 'resolve_dilemma':
        this.resolveDilemma(cmd.instanceId, cmd.choiceId);
        break;
    }
  }

  stepTick(): TickStepResult {
    const state = this.runtime.state;
    if (state.isExtinct) {
      return {
        advanced: false,
        seasonEnded: false,
        triggeredDilemma: null,
        isExtinct: true,
        isVictoryReached: this.getEpochProgress().isVictoryReached,
      };
    }

    if (this.pausedForDilemma && (state.pendingDilemmas?.length ?? 0) > 0) {
      return {
        advanced: false,
        seasonEnded: false,
        triggeredDilemma: null,
        isExtinct: false,
        isVictoryReached: this.getEpochProgress().isVictoryReached,
      };
    }

    const season = SEASONS[this.currentSeasonIdx]!;
    if (this.currentTickInSeason === 1) {
      this.runtime.seasonEvents = [];
    }

    const tickStatus = runSingleTick(
      this.runtime,
      this.currentYear,
      season,
      this.currentTickInSeason,
    );

    if (tickStatus !== 'ok') {
      return {
        advanced: tickStatus === 'extinct_at_end',
        seasonEnded: tickStatus === 'extinct_at_end',
        triggeredDilemma: null,
        isExtinct: true,
        isVictoryReached: this.getEpochProgress().isVictoryReached,
      };
    }

    let seasonEnded = false;
    let triggeredDilemma: PendingDilemma | null = null;

    if (this.currentTickInSeason >= this.runtime.ticksPerSeason) {
      runEndOfSeason(this.runtime, season);
      seasonEnded = true;

      if (this.enableDilemmas) {
        triggeredDilemma = evaluateSeasonDilemma(state, {
          pauseOnDilemma: this.pauseOnDilemma,
          nextDilemmaId: () => `dilemma-${++this.dilemmaSeq}`,
          rng: this.runtime.rng,
          nameRegistry: this.runtime.nameRegistry,
          nextAgentId: this.runtime.nextAgentId,
          emitEvent: this.runtime.emitEvent,
        });
        if (triggeredDilemma && this.pauseOnDilemma) {
          this.pausedForDilemma = true;
          this.speed = 'paused';
        }
      }

      this.currentTickInSeason = 1;
      this.currentSeasonIdx += 1;
      if (this.currentSeasonIdx >= SEASONS.length) {
        const completedYear = this.currentYear;
        this.currentSeasonIdx = 0;
        this.currentYear += 1;
        if (
          this.onAutosave &&
          this.autosaveIntervalYears > 0 &&
          completedYear % this.autosaveIntervalYears === 0 &&
          !state.isExtinct
        ) {
          this.onAutosave(this, completedYear);
        }
      }
    } else {
      this.currentTickInSeason += 1;
    }

    const progress = this.getEpochProgress();
    return {
      advanced: true,
      seasonEnded,
      triggeredDilemma,
      isExtinct: state.isExtinct,
      isVictoryReached: progress.isVictoryReached,
    };
  }

  stepDay(): TickStepResult[] {
    const results: TickStepResult[] = [];
    for (let i = 0; i < 4; i++) {
      const res = this.stepTick();
      results.push(res);
      if (!res.advanced || res.seasonEnded || res.triggeredDilemma || res.isExtinct) {
        break;
      }
    }
    return results;
  }

  stepSeason(): TickStepResult[] {
    const results: TickStepResult[] = [];
    const maxSteps = this.runtime.ticksPerSeason;
    for (let i = 0; i < maxSteps; i++) {
      const res = this.stepTick();
      results.push(res);
      if (!res.advanced || res.seasonEnded || res.triggeredDilemma || res.isExtinct) {
        break;
      }
    }
    return results;
  }

  advanceRealTime(deltaMs: number): TickStepResult[] {
    if (this.speed === 'paused' || this.pausedForDilemma || deltaMs <= 0) {
      return [];
    }

    const interval = SPEED_TICK_INTERVAL_MS[this.speed];
    this.accumulatedMs += deltaMs;
    const results: TickStepResult[] = [];

    while (this.accumulatedMs >= interval) {
      if (this.isPaused() || this.runtime.state.isExtinct) {
        break;
      }
      this.accumulatedMs -= interval;
      const res = this.stepTick();
      results.push(res);
      if (!res.advanced || res.triggeredDilemma || res.isExtinct) {
        break;
      }
    }

    return results;
  }

  getEpochProgress(): EpochProgressReport {
    return evaluateEpochProgress(this.runtime.state, this.modeDef, this.completedGoalIds);
  }

  getSummary(): SimulationSummary {
    return buildSimulationSummary(this.runtime, this.runtime.state.year);
  }

  toSimulationResult(): SimulationResult {
    return {
      finalState: this.runtime.state,
      events: this.runtime.state.events,
      summary: this.getSummary(),
    };
  }

  getRuntime(): SimulationRuntime {
    return this.runtime;
  }

  getSessionSnapshot(): SerializedSessionState {
    return {
      gameMode: this.modeDef.id,
      controlStyle: this.controlStyle,
      speed: this.speed,
      lastActiveSpeed: this.lastActiveSpeed,
      pauseOnDilemma: this.pauseOnDilemma,
      pausedForDilemma: this.pausedForDilemma,
      enableDilemmas: this.enableDilemmas,
      accumulatedMs: this.accumulatedMs,
      currentYear: this.currentYear,
      currentSeasonIdx: this.currentSeasonIdx,
      currentTickInSeason: this.currentTickInSeason,
      dilemmaSeq: this.dilemmaSeq,
      completedGoalIds: [...this.completedGoalIds],
      commandLog: structuredClone(this.commandLog),
    };
  }

  restoreSessionSnapshot(snapshot: SerializedSessionState): void {
    this.controlStyle = snapshot.controlStyle;
    this.speed = snapshot.speed;
    this.lastActiveSpeed = snapshot.lastActiveSpeed;
    this.pauseOnDilemma = snapshot.pauseOnDilemma;
    this.pausedForDilemma = snapshot.pausedForDilemma;
    this.accumulatedMs = snapshot.accumulatedMs;
    this.currentYear = snapshot.currentYear;
    this.currentSeasonIdx = snapshot.currentSeasonIdx;
    this.currentTickInSeason = snapshot.currentTickInSeason;
    this.dilemmaSeq = snapshot.dilemmaSeq;
    this.completedGoalIds.clear();
    for (const id of snapshot.completedGoalIds) {
      this.completedGoalIds.add(id);
    }
    this.commandLog.length = 0;
    this.commandLog.push(...structuredClone(snapshot.commandLog));
  }
}
