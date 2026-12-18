import { defaultCraftingEngine } from '../crafting';
import type { ICraftingEngine, SimulationConfig, SimulationResult } from '../types';
import { BALANCE_CONFIG, type BalanceConfig } from './config';
import { buildSimulationSummary } from './epochProgress';
import {
  InteractiveSimulationSession,
  type InteractiveSessionOptions,
} from './interactive';
import {
  createSimulationRuntime,
  runEndOfSeason,
  runSingleTick,
} from './stepCore';
import { SEASONS } from './world';

export interface SimulationEngineOptions {
  craftingEngine?: ICraftingEngine;
  balanceOverrides?: Partial<BalanceConfig>;
}

export class SimulationEngine {
  private readonly simConfig: SimulationConfig;
  private readonly balance: BalanceConfig;
  private readonly craftingEngine: ICraftingEngine;

  constructor(config: SimulationConfig, options?: SimulationEngineOptions) {
    this.simConfig = config;
    const overrides = options?.balanceOverrides;
    this.balance = {
      ...BALANCE_CONFIG,
      ...overrides,
      startingStocks: {
        ...BALANCE_CONFIG.startingStocks,
        ...overrides?.startingStocks,
      },
      stockCaps: {
        ...BALANCE_CONFIG.stockCaps,
        ...overrides?.stockCaps,
      },
      seasonBaseTemperatures: {
        ...BALANCE_CONFIG.seasonBaseTemperatures,
        ...overrides?.seasonBaseTemperatures,
      },
      weatherBySeason: {
        ...BALANCE_CONFIG.weatherBySeason,
        ...overrides?.weatherBySeason,
      },
    };
    this.craftingEngine = options?.craftingEngine ?? defaultCraftingEngine;
  }

  createSession(interactiveOptions?: InteractiveSessionOptions): InteractiveSimulationSession {
    return new InteractiveSimulationSession(
      this.simConfig,
      this.balance,
      this.craftingEngine,
      interactiveOptions,
    );
  }

  run(): SimulationResult {
    const runtime = createSimulationRuntime(this.simConfig, this.balance, this.craftingEngine);
    const totalYears = Math.max(0, Math.floor(this.simConfig.years));

    outer: for (let year = 1; year <= totalYears; year++) {
      for (let seasonIdx = 0; seasonIdx < SEASONS.length; seasonIdx++) {
        const season = SEASONS[seasonIdx]!;
        runtime.seasonEvents = [];

        for (let tickInSeason = 1; tickInSeason <= runtime.ticksPerSeason; tickInSeason++) {
          const tickStatus = runSingleTick(runtime, year, season, tickInSeason);
          if (tickStatus !== 'ok') {
            break outer;
          }
        }

        runEndOfSeason(runtime, season);
      }
    }

    return {
      finalState: runtime.state,
      events: runtime.state.events,
      summary: buildSimulationSummary(runtime, totalYears),
    };
  }
}

export function runSimulation(
  config: SimulationConfig,
  options?: SimulationEngineOptions,
): SimulationResult {
  return new SimulationEngine(config, options).run();
}
