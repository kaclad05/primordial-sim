export type CliSpeed = 'instant' | 'story';
export type CliMode = 'world' | 'classic';

export interface CliOptions {
  years: number;
  seed: string;
  speed: CliSpeed;
  mode: CliMode;
  exportPath?: string;
  help: boolean;
}

export const DEFAULT_CLI_YEARS = 50;
export const DEFAULT_CLI_SEED = 'primordial-1';
export const DEFAULT_CLI_SPEED: CliSpeed = 'instant';
export const DEFAULT_CLI_MODE: CliMode = 'world';

/**
 * Zwraca sformatowaną instrukcję użycia CLI w języku polskim.
 */
export function formatCliHelp(): string {
  return [
    'primordial-sim — symulator narodzin i rozwoju pierwotnych cywilizacji',
    '',
    'Użycie:',
    '  npm run sim -- [opcje]',
    '  npx tsx src/cli/index.ts [opcje]',
    '',
    'Opcje:',
    `  --years <N>              Liczba lat symulacji (dodatnia liczba całkowita, domyślnie: ${DEFAULT_CLI_YEARS})`,
    `  --seed <S>               Ziarno generatora losowego (domyślnie: "${DEFAULT_CLI_SEED}")`,
    `  --speed <instant|story>  Tryb wypisywania kroniki: instant (od razu) lub story (na żywo porami roku; domyślnie: ${DEFAULT_CLI_SPEED})`,
    `  --mode <world|classic>   Tryb symulacji: world (mapa 2D i wiele osad) lub classic (pojedyncza osada; domyślnie: ${DEFAULT_CLI_MODE})`,
    '  --export <plik.md>       Ścieżka zapisu pełnej kroniki w formacie Markdown',
    '  -h, --help               Wyświetla tę pomoc i kończy działanie',
    '',
    'Przykłady:',
    '  npm run sim -- --years 100 --seed epoka-1',
    '  npm run sim -- --years 40 --seed zima-42 --speed story --export out/kronika.md',
  ].join('\n');
}

function takeFlagValue(argv: readonly string[], index: number, flagName: string, inlineValue?: string): { value: string; nextIndex: number } {
  if (inlineValue !== undefined) {
    if (inlineValue.length === 0) {
      throw new Error(`Brak wartości dla flagi ${flagName}.`);
    }
    return { value: inlineValue, nextIndex: index };
  }
  const next = argv[index + 1];
  if (next === undefined) {
    throw new Error(`Flaga ${flagName} wymaga podania wartości.`);
  }
  return { value: next, nextIndex: index + 1 };
}

/**
 * Parsuje argumenty wiersza poleceń (np. process.argv.slice(2)) bez zewnętrznych zależności.
 */
export function parseCliArgs(argv: readonly string[]): CliOptions {
  const options: CliOptions = {
    years: DEFAULT_CLI_YEARS,
    seed: DEFAULT_CLI_SEED,
    speed: DEFAULT_CLI_SPEED,
    mode: DEFAULT_CLI_MODE,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const rawArg = argv[i];

    if (rawArg === '-h' || rawArg === '--help') {
      options.help = true;
      continue;
    }

    if (!rawArg.startsWith('--')) {
      throw new Error(`Nieznany argument pozycyjny: "${rawArg}". Użyj --help, aby zobaczyć dostępne flagi.`);
    }

    const eqIndex = rawArg.indexOf('=');
    const flagName = eqIndex >= 0 ? rawArg.slice(0, eqIndex) : rawArg;
    const inlineValue = eqIndex >= 0 ? rawArg.slice(eqIndex + 1) : undefined;

    switch (flagName) {
      case '--years': {
        const { value, nextIndex } = takeFlagValue(argv, i, '--years', inlineValue);
        i = nextIndex;
        const trimmed = value.trim();
        if (!/^\d+$/.test(trimmed)) {
          throw new Error(
            `Nieprawidłowa wartość flagi --years ("${value}"): oczekiwano dodatniej liczby całkowitej.`,
          );
        }
        const parsed = Number.parseInt(trimmed, 10);
        if (!Number.isSafeInteger(parsed) || parsed <= 0) {
          throw new Error(
            `Nieprawidłowa wartość flagi --years ("${value}"): liczba lat musi być większa od zera.`,
          );
        }
        options.years = parsed;
        break;
      }

      case '--seed': {
        const { value, nextIndex } = takeFlagValue(argv, i, '--seed', inlineValue);
        i = nextIndex;
        if (value.trim().length === 0) {
          throw new Error('Wartość flagi --seed nie może być pusta.');
        }
        options.seed = value;
        break;
      }

      case '--speed': {
        const { value, nextIndex } = takeFlagValue(argv, i, '--speed', inlineValue);
        i = nextIndex;
        if (value !== 'instant' && value !== 'story') {
          throw new Error(
            `Nieprawidłowy tryb --speed ("${value}"): dozwolone wartości to "instant" lub "story".`,
          );
        }
        options.speed = value;
        break;
      }

      case '--mode': {
        const { value, nextIndex } = takeFlagValue(argv, i, '--mode', inlineValue);
        i = nextIndex;
        if (value !== 'world' && value !== 'classic') {
          throw new Error(
            `Nieprawidłowy tryb --mode ("${value}"): dozwolone wartości to "world" lub "classic".`,
          );
        }
        options.mode = value;
        break;
      }

      case '--export': {
        const { value, nextIndex } = takeFlagValue(argv, i, '--export', inlineValue);
        i = nextIndex;
        if (value.trim().length === 0) {
          throw new Error('Ścieżka dla flagi --export nie może być pusta.');
        }
        options.exportPath = value;
        break;
      }

      default:
        throw new Error(`Nieznana flaga: "${flagName}". Użyj --help, aby zobaczyć dostępne opcje.`);
    }
  }

  return options;
}
