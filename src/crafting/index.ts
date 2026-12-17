import type { ICraftingEngine } from '../types';
import { calculateEfficiency } from './efficiency';
import { createCraftingEngine } from './engine';
import { BASE_MATERIALS } from './materials';

export { BASE_MATERIALS, calculateEfficiency, createCraftingEngine };

export const defaultCraftingEngine: ICraftingEngine = createCraftingEngine();
