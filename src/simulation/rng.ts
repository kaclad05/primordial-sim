/**
 * Deterministic 32-bit FNV-1a string hash.
 */
export function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Deterministic PRNG powered by FNV-1a 32-bit hashing + Mulberry32.
 */
export class SeededRNG {
  private state: number;
  public readonly seed: string;

  constructor(seed: string | number) {
    this.seed = String(seed);
    this.state = fnv1a32(this.seed);
  }

  /**
   * Returns a uniformly distributed floating-point number in [0, 1).
   */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /**
   * Returns an integer uniformly distributed in [min, max] (inclusive).
   */
  int(min: number, max: number): number {
    const lo = Math.ceil(Math.min(min, max));
    const hi = Math.floor(Math.max(min, max));
    if (hi <= lo) {
      return lo;
    }
    return Math.floor(this.next() * (hi - lo + 1)) + lo;
  }

  /**
   * Returns a floating-point number uniformly distributed in [min, max).
   */
  range(min: number, max: number): number {
    if (max <= min) {
      return min;
    }
    return min + this.next() * (max - min);
  }

  /**
   * Returns true with probability p in [0, 1].
   */
  chance(p: number): boolean {
    if (p <= 0) {
      return false;
    }
    if (p >= 1) {
      return true;
    }
    return this.next() < p;
  }

  /**
   * Picks a deterministic element from a non-empty array.
   */
  pick<T>(arr: readonly T[]): T {
    if (arr.length === 0) {
      throw new Error('SeededRNG.pick called with an empty array');
    }
    return arr[Math.floor(this.next() * arr.length)] as T;
  }

  /**
   * Returns a new shuffled copy of the input array without mutating it.
   */
  shuffle<T>(arr: readonly T[]): T[] {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      const tmp = copy[i] as T;
      copy[i] = copy[j] as T;
      copy[j] = tmp;
    }
    return copy;
  }

  getState(): number {
    return this.state;
  }

  setState(state: number): void {
    this.state = state | 0;
  }
}
