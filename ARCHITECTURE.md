# Architektura systemu `primordial-sim`

`primordial-sim` to bezgłowy (*headless*) symulator narodzin, rozwoju i upadku pierwotnych cywilizacji napisany w czystym Node.js i TypeScriptcie. Cała wartość projektu opiera się na emergentnej mechanice fizycznej materiałów, autonomicznym podejmowaniu decyzji przez agentów (Utility AI), transmisji pamięci pokoleniowej oraz literackiej kronice dziejów generowanej ze strumienia zdarzeń.

---

## 1. Filozofia emergencji zamiast drzewka `if`-ów

Silnik odkryć nie opiera się na sztywnej tablicy setek ręcznych kombinacji `itemA + itemB -> itemC`. Zamiast tego każdy surowiec i artefakt posiada:
1. **Wektor właściwości fizycznych w skali 0–10** (`PhysicalProperties`):
   - `hardness` (twardość), `sharpness` (ostrość), `flexibility` (giętkość),
   - `flammability` (palność), `conductivity` (przewodnictwo cieplne),
   - `edibility` (jadalność), `weight` (masa).
2. **Zbiór cech strukturalnych** (`MaterialTrait`, np. `lithic`, `ligneous`, `fibrous`, `mineral_clay`, `ceramic`, `metallic_ore`, `refined_metal`, `cupreous`, `stannic`, `ferrous`, `thermal_source`, `blade_head`, `shaft`, `hafted_tool`).
3. **Próg termiczny** (`thermalPoint`) oraz **poziom technologiczny** (`TechTier` 0–4).

Operatory fizyczne (`strike`, `rub`, `bind`, `heat`, `cook`, `smelt`) działają na **klasach właściwości i cechach** wektorów wejściowych:
- Uderzanie (`strike`) twardego obiektu o kruchy surowiec `lithic` obniża masę i zwiększa ostrość (łupanie muszlowe), a kucie wytopionego metalu hartuje i wyostrza głowicę.
- Tarcie (`rub`) materiału łatwopalnego o szorstki/twardy partner generuje zapłon (*ogień*), a skręcanie włókien podnosi giętkość i wytrzymałość (*sznur roślinny*).
- Łączenie (`bind`) ostrej i twardej głowicy z drzewcem i giętkim wiązaniem automatycznie tworzy narzędzie trzonkowe, którego `tier`, nazwa oraz efektywność polowania/drwalnictwa/górnictwa wynikają bezpośrednio ze stopnia twardości, ostrości i przewodnictwa głowicy (kamień → miedź → brąz → żelazo).
- Działanie wysoką temperaturą (`heat`, `cook`, `smelt`) przeprowadza witryfikację gliny w ceramikę, pirolizę drewna w węgiel drzewny, gotowanie pożywienia oraz redukcję rud i stopowanie miedzi z cyną w brąz (wzrost twardości sieci krystalicznej powyżej składników wyjściowych).

Każdy poprawny proces generuje deterministyczny, kanoniczny `Recipe.id` oraz archetyp przedmiotu, co zapobiega eksplozji śmieciowych wariantów w ekwipunku i pozwala śledzić utratę oraz ponowne odkrycie dokładnie tej samej technologii.

---

## 2. Granice modułów i podział odpowiedzialności

```
src/
├── types/          # Zamrożone kontrakty danych między wszystkimi modułami
├── crafting/       # Silnik materiałów, właściwości fizycznych i akcji (actions/*.ts, helpers.ts)
├── simulation/     # Pętla świata (catalog, cache, ecosystem, weatherAndCrops, inventory, knowledge, archive, physiology, social, society, culture, worldMap) oraz Utility AI (ai/*.ts)
├── chronicle/      # Filtracja szumu, polska odmiana (polishDeclension.ts), narrator (narratorHelpers.ts, narratorFormatters.ts) i eksport Markdown
├── cli/            # Interfejs wiersza poleceń (index.ts, args.ts) oraz benchmark (benchmark.ts, benchmarkStats.ts)
└── ui/             # Lekki serwer HTTP i interfejs webowy podglądu symulacji (server.ts, public/index.html)
```

- **Limit rozmiaru plików**: zgodnie z [AGENTS.md](AGENTS.md) pliki produkcyjne w `src/` utrzymujemy w limicie `<= 300` linii (twardy limit `400` linii), aby każda domena była szybka do odczytu i bezpieczna w edycji.
- **`src/types/`** — jedyne źródło prawdy o kształcie `Material`, `Item`, `Recipe`, `Agent`, `WorldState`, `ChronicleEvent`, `SimulationSummary` i `SimulationResult`. Żaden inny moduł nie duplikuje tych typów.
- **`src/crafting/`** — całkowicie bezstanowy względem świata i czasu (`ICraftingEngine`). Przyjmuje `Item[]`, akcję fizyczną i `CraftingContext` (`availableHeat`), zwracając `CraftingResult`.
- **`src/simulation/`** — silnik świata bez żadnego `console.log`. Komunikuje się wyłącznie poprzez `WorldState`, `SimulationResult`, opcjonalny callback `onSeasonEnd` oraz emitowane `ChronicleEvent`.
- **`src/chronicle/`** — warstwa interpretacji i narracji. Łączy powiązane zdarzenia z jednej pory roku (np. mróz zabierający mieszkańców i odkrycie ognia w tym samym czasie) w zwięzłe, dramatyczne akapity po polsku.
- **`src/cli/`** — cienka warstwa I/O obsługująca flagi użytkownika (`--years`, `--seed`, `--speed`, `--mode`, `--export`) oraz wieloprzebiegowy benchmark balansu.

---

## 3. Pętla czasu i determinizm (`SeededRNG`)

- **Jednostka czasu**: `1 rok = 4 pory roku (Wiosna, Lato, Jesień, Zima) × 3 ticki = 12 ticków/rok`.
- Taki podział zachowuje sezonową dynamikę (wiosenne odnowienie, letnie zbiory, jesienne zapasy, zimowy głód i mróz), a jednocześnie pozwala wykonać benchmark `100 symulacji × 100 lat` (120 000 ticków) w kilka sekund.
- **Deterministyczny PRNG**: ciąg znaków `seed` hashowany jest funkcją **FNV-1a (32-bit)** i zasila generator **Mulberry32**. Dla identycznego `seed` oraz parametrów wejściowych cała trajektoria pogody, zachowań agentów, odkryć i kroniki jest w 100% powtarzalna.

---

## 4. Utility AI, pamięć społeczna i utrata wiedzy

1. **Utility AI**: W każdym ticku żywy agent wylicza priorytety na podstawie bieżących potrzeb fizjologicznych (`hunger` 0–100 gdzie 100 = śmierć, `warmth` 0–100 gdzie 0 = zamarznięcie, `energy` 0–100), temperatury otoczenia, stanu paleniska, dostępnych zapasów i cech osobowości (`curiosity`, `inventive`, `hunter`, `gatherer`, `cooperative`, `greedy`, `resilient`, `mentor`).
2. **Eksperymentowanie**: Kiedy podstawowe potrzeby są bezpieczne (lub w kryzysie zimna przed odkryciem ognia), agenci testują połączenia surowców adekwatne do dostępnego żaru (`availableHeat`) i aktualnego otoczenia.
3. **Społeczne przekazywanie wiedzy**: Obserwatorzy uczą się przepisów od twórcy lub podczas rutynowego wytwarzania z prawdopodobieństwem zależnym od ciekawości, relacji, cechy `mentor` oraz złożoności technologicznej (`tier`). Zaawansowane techniki (ceramika, brąz, żelazo) rozprzestrzeniają się wolniej, tworząc wąską grupę specjalistów.
4. **Utrata i ponowne odkrycie**: W chwili śmierci agenta silnik sprawdza, czy ktokolwiek wśród ocalałych nadal zna każdy z jego przepisów (`knownRecipes`). Jeśli odchodzi ostatni znawca danej technologii, w kronice pojawia się zdarzenie `knowledge_lost`, a technologia zostaje oznaczona jako utracona aż do momentu jej ewentualnego ponownego odkrycia (`rediscovery`).
