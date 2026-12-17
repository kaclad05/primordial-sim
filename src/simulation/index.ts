import type { SimulationConfig, SimulationResult } from '../types';

export class SimulationEngine {
  constructor(_config: SimulationConfig) {}

  run(): SimulationResult {
    throw new Error('SimulationEngine not yet implemented');
  }
}

export function runSimulation(config: SimulationConfig): SimulationResult {
  return new SimulationEngine(config).run();
}
