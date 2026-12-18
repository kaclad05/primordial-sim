import type { DilemmaDefinition } from '../types';

export const DILEMMA_DEFINITIONS: readonly DilemmaDefinition[] = [
  {
    id: 'winter_rationing',
    titlePl: 'Przykry głód przedwiośnia',
    promptPl:
      'Zima przeciąga się ponad miarę, a w spiżarniach widać już dno. Starszyzna pyta, jak ród ma przetrwać najcięższe tygodnie przed roztopami.',
    trigger: {
      seasons: ['winter'],
      minPopulation: 4,
      requiresLowFood: true,
      cooldownYears: 8,
    },
    defaultChoiceId: 'strict_rations',
    choices: [
      {
        id: 'strict_rations',
        labelPl: 'Wprowadź surowe racjonowanie',
        descriptionPl: 'Wszyscy dostają mniejsze porcje, ale zapasy wystarczą do wiosny.',
        effect: {
          hungerDelta: 8,
          healthDelta: -3,
          socialCohesionDelta: -4,
          stockDelta: { berries: 3, wild_grain: 2 },
          chronicleSummaryPl:
            'Rada nakazała ścisłe racjonowanie; głód doskwierał każdemu, lecz osada dotrwała do roztopów.',
        },
      },
      {
        id: 'desperate_hunt',
        labelPl: 'Wyślij zdesperowaną wyprawę łowiecką',
        descriptionPl: 'Łowcy ruszą w zamieć po zwierzynę — szansa na mięso kosztem wyziębienia.',
        effect: {
          stockDelta: { meat: 6, hide: 2 },
          warmthDelta: -10,
          healthDelta: -6,
          chronicleSummaryPl:
            'Śmiałkowie wrócili ze śnieżycy z upolowaną zwierzyną, choć mróz odcisnął piętno na ich siłach.',
        },
      },
      {
        id: 'hearth_solidarity',
        labelPl: 'Podziel się ostatnim drewnem przy wspólnym ognisku',
        descriptionPl: 'Więzi między osadnikami umocnią się, a ciepło paleniska podtrzyma morale.',
        effect: {
          stockDelta: { wood: -4 },
          fireTicksDelta: 6,
          warmthDelta: 10,
          socialCohesionDelta: 12,
          chronicleSummaryPl:
            'Osada zebrała się wokół jednego paleniska, dzieląc ciepło i opowieści zamiast zwątpienia.',
        },
      },
    ],
  },
  {
    id: 'elder_schism',
    titlePl: 'Spór o iskrę i tradycję',
    promptPl:
      'Młodzi czeladnicy chcą poświęcić cenne surowce na śmiałe próby z ogniem i kamieniem, lecz starsi ostrzegają przed marnotrawstwem.',
    trigger: {
      minYear: 3,
      minPopulation: 6,
      cooldownYears: 12,
    },
    defaultChoiceId: 'measured_compromise',
    choices: [
      {
        id: 'back_innovators',
        labelPl: 'Poprzyj młodych wynalazców',
        descriptionPl: 'Więcej eksperymentów kosztem zapasów drewna i napięć ze starszyzną.',
        effect: {
          stockDelta: { wood: -3, flint: -1 },
          researchBoostTicks: 16,
          socialCohesionDelta: -8,
          chronicleSummaryPl:
            'Młodym pozwolono rozniecić warsztaty próbne; w osadzie zawrzało od iskier i sporów.',
        },
      },
      {
        id: 'honor_tradition',
        labelPl: 'Wysłuchaj przestrogi starszych',
        descriptionPl: 'Zabezpieczony opał i zgoda w rodzie, bez ryzyka strat.',
        effect: {
          stockDelta: { wood: 3, stick: 3 },
          socialCohesionDelta: 10,
          chronicleSummaryPl:
            'Ród wybrał sprawdzone ścieżki przodków, odkładając śmiałe próby na spokojniejsze czasy.',
        },
      },
      {
        id: 'measured_compromise',
        labelPl: 'Wyznacz wspólny czas na naukę pod okiem mistrzów',
        descriptionPl: 'Umiarkowana premia do odkryć przy zachowaniu spokoju w osadzie.',
        effect: {
          researchBoostTicks: 8,
          socialCohesionDelta: 4,
          chronicleSummaryPl:
            'Starszyzna i młodzi zawarli ugodę: próby rzemieślnicze odbywają się za wspólną zgodą.',
        },
      },
    ],
  },
  {
    id: 'wandering_clan',
    titlePl: 'Obcy wędrowcy u granic',
    promptPl:
      'Do granic osady zbliża się grupa wynędzniałych wędrowców. Proszą o schronienie lub wymianę za resztki swojego dobytku.',
    trigger: {
      minYear: 2,
      seasons: ['spring', 'summer', 'autumn'],
      minPopulation: 5,
      cooldownYears: 15,
    },
    defaultChoiceId: 'trade_and_part',
    choices: [
      {
        id: 'welcome_newcomers',
        labelPl: 'Przyjmij wędrowców do rodu',
        descriptionPl: 'Nowe ręce do pracy, ale większe zużycie żywności i ryzyko zawleczenia chorób.',
        effect: {
          newcomersCount: 2,
          hungerDelta: 5,
          epidemicRiskDelta: 0.2,
          socialCohesionDelta: -3,
          chronicleSummaryPl:
            'Osada otworzyła bramy przed wędrowcami, przyjmując nowe dusze pod wspólny dach.',
        },
      },
      {
        id: 'trade_and_part',
        labelPl: 'Zaproponuj uczciwą wymianę na granicy',
        descriptionPl: 'Zyskujesz nieco krzemienia i skór bez ryzyka przeludnienia.',
        effect: {
          stockDelta: { flint: 2, hide: 2, berries: -3 },
          chronicleSummaryPl:
            'Wędrowcy wymienili krzemień i skóry na kosz leśnych owoców, po czym ruszyli dalej.',
        },
      },
      {
        id: 'turn_away',
        labelPl: 'Odpraw przybyszów z granic',
        descriptionPl: 'Chronisz zapasy i zdrowie osady, lecz w kronice pozostaje cień chłodu.',
        effect: {
          epidemicRiskDelta: -0.05,
          socialCohesionDelta: -2,
          chronicleSummaryPl:
            'Straże nie wpuściły obcych do obozu, stawiając bezpieczeństwo własnej krwi ponad gościnność.',
        },
      },
    ],
  },
  {
    id: 'plague_quarantine',
    titlePl: 'Cień zarazy w chacie',
    promptPl:
      'Gorączka i kaszel rozchodzą się po kolejnych domostwach. Zielarze alarmują, że bez stanowczej decyzji choroba ogarnie cały ród.',
    trigger: {
      requiresDisease: true,
      minPopulation: 6,
      cooldownYears: 10,
    },
    defaultChoiceId: 'mobilize_herbalists',
    choices: [
      {
        id: 'strict_quarantine',
        labelPl: 'Odizoluj chorych na skraju obozu',
        descriptionPl: 'Ogranicza rozprzestrzenianie zarazy kosztem spadku nastrojów i pracy.',
        effect: {
          epidemicRiskDelta: -0.35,
          healthDelta: 4,
          socialCohesionDelta: -6,
          chronicleSummaryPl:
            'Chorych oddzielono od zdrowych; bolesna rozłąka zatrzymała pochód gorączki.',
        },
      },
      {
        id: 'mobilize_herbalists',
        labelPl: 'Poświęć zapasy ziół i opału dla chorych',
        descriptionPl: 'Wyraźna poprawa zdrowia chorych kosztem ziół i drewna.',
        effect: {
          stockDelta: { herbs: -4, wood: -3 },
          healthDelta: 12,
          warmthDelta: 6,
          chronicleSummaryPl:
            'Zielarze warzyli napary dzień i noc przy ciepłych paleniskach, wyrywając wielu z objęcia śmierci.',
        },
      },
    ],
  },
  {
    id: 'abundant_harvest',
    titlePl: 'Złoty urodzaj jesieni',
    promptPl:
      'Jesienne zbiory i polowania przyniosły niespodziewaną obfitość. Osada zastanawia się, jak najlepiej wykorzystać nadmiar darów ziemi.',
    trigger: {
      seasons: ['autumn'],
      minPopulation: 6,
      cooldownYears: 10,
    },
    defaultChoiceId: 'store_for_winter',
    choices: [
      {
        id: 'store_for_winter',
        labelPl: 'Zabezpiecz zapasy na zimę',
        descriptionPl: 'Solidne uzupełnienie spichlerzy w ziarno, mięso i opał.',
        effect: {
          stockDelta: { wild_grain: 6, meat: 4, wood: 4 },
          chronicleSummaryPl:
            'Spichlerze wypełniły się ziarnem i suszonym mięsem na nadchodzące mrozy.',
        },
      },
      {
        id: 'great_feast',
        labelPl: 'Wypraw wielką ucztę dziękczynną',
        descriptionPl: 'Wzmocnienie więzi, zdrowia i najedzenia całego rodu.',
        effect: {
          hungerDelta: -18,
          healthDelta: 8,
          socialCohesionDelta: 14,
          chronicleSummaryPl:
            'Pieśni i uczta pod jesiennym niebem zjednoczyły cały ród jak nigdy dotąd.',
        },
      },
      {
        id: 'send_caravan',
        labelPl: 'Wyślij dary do sąsiedniej osady',
        descriptionPl: 'Poprawa stosunków dyplomatycznych w zamian za część plonów.',
        effect: {
          stockDelta: { wild_grain: -3, berries: -2 },
          neighborRelationDelta: 18,
          chronicleSummaryPl:
            'Posłańcy zawieźli sąsiadom kosze plonów, budując fundament pod przyszły pokój i handel.',
        },
      },
    ],
  },
  {
    id: 'deep_vein_expedition',
    titlePl: 'Żyła rudy w głębokich wzgórzach',
    promptPl:
      'Zwiadowcy wypatrzyli bogate wychodnie skał kruszconośnych wysoko w górach. Wydobycie może przyspieszyć rozwój metalurgii, lecz zbocza są zdradliwe.',
    trigger: {
      minTier: 2,
      seasons: ['spring', 'summer'],
      minPopulation: 8,
      cooldownYears: 14,
    },
    defaultChoiceId: 'cautious_survey',
    choices: [
      {
        id: 'full_mining_party',
        labelPl: 'Wyślij pełną wyprawę górniczą',
        descriptionPl: 'Duży zysk rudy i węgla kosztem zmęczenia i ryzyka urazów.',
        effect: {
          stockDelta: { copper_ore: 5, iron_ore: 4, coal: 4 },
          healthDelta: -7,
          chronicleSummaryPl:
            'Górnicy wrócili z ciężkimi koszami rudy i węgla, okupiwszy trud licznymi stłuczeniami.',
        },
      },
      {
        id: 'cautious_survey',
        labelPl: 'Zbierz bezpiecznie tylko powierzchniowe okazy',
        descriptionPl: 'Mniejszy urobek bez narażania zdrowia osadników.',
        effect: {
          stockDelta: { copper_ore: 2, coal: 2 },
          researchBoostTicks: 6,
          chronicleSummaryPl:
            'Zwiadowcy przynieśli próbki skał ze zboczy, rozbudzając ciekawość kowali.',
        },
      },
    ],
  },
];

export function getDilemmaById(id: string): DilemmaDefinition | undefined {
  return DILEMMA_DEFINITIONS.find((d) => d.id === id);
}
