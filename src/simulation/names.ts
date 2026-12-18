import type { Gender } from '../types';
import type { SeededRNG } from './rng';

export const FEMALE_NAMES: readonly string[] = [
  'Dobrawa',
  'Wanda',
  'Milena',
  'Zofia',
  'Kalina',
  'Jagna',
  'Sława',
  'Róża',
  'Daria',
  'Bogna',
  'Ludmiła',
  'Wiesława',
  'Bożena',
  'Marzanna',
  'Nadia',
  'Bronisława',
  'Czesława',
  'Danuta',
  'Halina',
  'Irena',
  'Jadwiga',
  'Krystyna',
  'Lidia',
  'Mirosława',
  'Oliwia',
  'Pelagia',
  'Radosława',
  'Stanisława',
  'Świętosława',
  'Zdzisława',
  'Żywia',
  'Malina',
];

export const MALE_NAMES: readonly string[] = [
  'Marek',
  'Borys',
  'Radomir',
  'Gniewko',
  'Leszek',
  'Tadeusz',
  'Bogdan',
  'Olgierd',
  'Kazimierz',
  'Ziemowit',
  'Mieszko',
  'Władysław',
  'Bolesław',
  'Dobromir',
  'Jaromir',
  'Lech',
  'Miłosz',
  'Przemysław',
  'Radosław',
  'Sambor',
  'Sławomir',
  'Świętopełk',
  'Wacław',
  'Wiesław',
  'Witold',
  'Wojciech',
  'Zbigniew',
  'Zygmunt',
  'Czesław',
  'Domasław',
  'Krzesimir',
  'Unimir',
];

const PATRONYMIC_ROOTS: readonly string[] = [
  'Marek',
  'Borys',
  'Radomir',
  'Gniewko',
  'Leszek',
  'Bogdan',
  'Olgierd',
  'Mieszko',
  'Dobromir',
  'Sambor',
  'Wojciech',
  'Ziemowit',
];

const ORDINAL_EPITHETS_MALE: readonly string[] = [
  'Młodszy',
  'Stary',
  'Bystry',
  'Silny',
  'Cichy',
  'Odważny',
  'Rączy',
  'Dębowy',
  'Kowal',
  'Łowca',
];

const ORDINAL_EPITHETS_FEMALE: readonly string[] = [
  'Młodsza',
  'Bystra',
  'Cicha',
  'Zwinna',
  'Mądra',
  'Jasna',
  'Leśna',
  'Zielna',
  'Ognista',
  'Wierna',
];

/**
 * Generates deterministic unique Polish/Slavic primordial names.
 * Only appends patronymic or epithet if all base names for the gender are already in use.
 */
export class NameRegistry {
  private usedNames = new Set<string>();
  private counter = 1;

  reserve(name: string): void {
    this.usedNames.add(name);
  }

  generate(gender: Gender, rng: SeededRNG, fatherName?: string): string {
    const pool = gender === 'female' ? FEMALE_NAMES : MALE_NAMES;
    const available = pool.filter((n) => !this.usedNames.has(n));
    if (available.length > 0) {
      const picked = rng.pick(available);
      this.usedNames.add(picked);
      return picked;
    }

    const base = rng.pick(pool);

    // Try patronymic or epithet combination before falling back to numbered suffix
    if (fatherName) {
      const baseFather = fatherName.split(' ')[0] ?? fatherName;
      const patronymic =
        gender === 'female' ? `${base} z rodu ${baseFather}` : `${base} syn ${baseFather}`;
      if (!this.usedNames.has(patronymic)) {
        this.usedNames.add(patronymic);
        return patronymic;
      }
    }

    const epithets = gender === 'female' ? ORDINAL_EPITHETS_FEMALE : ORDINAL_EPITHETS_MALE;
    for (const epithet of rng.shuffle(epithets)) {
      const candidate = `${base} ${epithet}`;
      if (!this.usedNames.has(candidate)) {
        this.usedNames.add(candidate);
        return candidate;
      }
    }

    for (const root of rng.shuffle(PATRONYMIC_ROOTS)) {
      const candidate = `${base} z rodu ${root}`;
      if (!this.usedNames.has(candidate)) {
        this.usedNames.add(candidate);
        return candidate;
      }
    }

    let fallback = `${base} #${this.counter++}`;
    while (this.usedNames.has(fallback)) {
      fallback = `${base} #${this.counter++}`;
    }
    this.usedNames.add(fallback);
    return fallback;
  }

  getSnapshot(): { usedNames: string[]; counter: number } {
    return {
      usedNames: [...this.usedNames],
      counter: this.counter,
    };
  }

  restoreSnapshot(snapshot: { usedNames: string[]; counter: number }): void {
    this.usedNames = new Set(snapshot.usedNames);
    this.counter = snapshot.counter;
  }
}
