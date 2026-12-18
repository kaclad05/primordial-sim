# AGENTS.md — Zasady rozwoju i standard głębi `primordial-sim`

Ten dokument definiuje nienaruszalne zasady projektowe i inżynierskie dla repozytorium `primordial-sim`. Każdy agent AI oraz programista rozwijający ten projekt **musi** utrzymywać (a najlepiej pogłębiać) ten poziom realizmu, emergencji i spójności.

---

## 1. Filozofia symulacji: zero spłycania i zero „magicznych” skrótów

1. **Emergentny crafting oparty na fizyce (`src/crafting/engine.ts`)**:
   - Nigdy nie dodawaj sztywnych „drzewek technologicznych” ani odblokowań za punkty nauki.
   - Każde odkrycie musi wynikać z fizycznych właściwości materiałów (`hardness`, `sharpness`, `flexibility`, `flammability`, `conductivity`, `edibility`, `weight`, `thermalPoint`), ich cech (`traits`) oraz jednego z 6 operatorów fizycznych (`strike`, `rub`, `bind`, `heat`, `cook`, `smelt`).
   - Nowe technologie muszą zachowywać **monotoniczność progresji** w [efficiency.ts](file:///home/antigravity/kaclad05/primordial-sim/src/crafting/efficiency.ts) (np. `stone < copper < bronze < iron < steel`).

2. **Wieloetapowe łańcuchy zamiast 1-krokowych skoków**:
   - Złożone technologie nie mogą powstawać z jednego surowego składnika w jednym kroku.
   - Wymagaj realistycznych półproduktów i etapów pośrednich (wzorce referencyjne: `tinder -> fire`, `shaped_clay -> ceramic_vessel` + `leather_bellows -> kiln_furnace`, `copper_ingot + tin_ingot -> bronze_ingot`, `stone_quern -> flour -> bread_dough -> bread`, `dressed_stone + lime_mortar -> stone_building`, `whetstone -> stylus -> clay_tablet -> leather_scroll`).
   - Jeśli dodajesz nową zaawansowaną technologię, najpierw zaprojektuj dla niej realistyczne etapy pośrednie i wymagania narzędziowe/termiczne.

3. **Realistyczne AI osadników (`src/simulation/ai.ts`)**:
   - Agenci nie mogą „wiedzieć z góry”, które receptury są najlepsze, zanim ich nie odkryją.
   - Kiedy dodajesz nowy łańcuch craftingu, **zawsze** upewnij się, że `pickExperimentCandidate` w [ai.ts](file:///home/antigravity/kaclad05/primordial-sim/src/simulation/ai.ts) daje agentom emergentną ścieżkę do odkrycia wszystkich kroków pośrednich oraz że `scoreKnownRecipeNeed` / `classifyItemRole` w [world.ts](file:///home/antigravity/kaclad05/primordial-sim/src/simulation/world.ts) poprawnie wyceniają ich przydatność.
   - Utrzymuj kompatybilność z mockowym silnikiem testowym (`isLegacyMock = !catalog.baseById.has('herbs')`) w testach jednostkowych symulacji.

4. **Trudne przetrwanie i konsekwencje**:
   - Cywilizacje muszą walczyć o przetrwanie (zima, głód, choroby, wypadki, utrata wiedzy przy śmierci ostatniego znawcy).
   - Nie osłabiaj trudności wczesnych lat wyłącznie po to, by „wszyscy przeżywali” — w benchmarku 100-letnim wysoka śmiertelność wczesnych osad (np. ~20–40% przeżywalności do 100. roku) jest pożądana i realistyczna.
   - Wiedza musi mieć realny wpływ na życie osadników (np. role społeczne, dziedziczenie, leczenie ziołami, konserwacja żywności, jakość narzędzi).

5. **Ścisły determinizm**:
   - Cała symulacja musi być w 100% deterministyczna dla zadanego `seed` (używaj wyłącznie `SeededRNG` z `src/simulation/rng.ts`; nigdy `Math.random()`, `Date.now()` ani niestabilnej kolejności iteracji).

---

## 2. Narracja i język polski (`src/chronicle/`)

- Wszystkie opisy przedmiotów (`namePl`), zdarzenia kroniki oraz komunikacja w CLI są w **języku polskim**, z dbałością o poprawną odmianę i styl kronikarski (`src/chronicle/polish.ts`, `src/chronicle/narrator.ts`).
- Każde nowe zdarzenie lub typ odkrycia powinno mieć naturalny, literacki opis w kronice oraz poprawną obsługę w eksporcie Markdown.

---

## 3. Obowiązkowa weryfikacja po każdej zmianie

Przed zakończeniem jakiegokolwiek zadania modyfikującego logikę craftingu, AI lub symulacji **zawsze** uruchom i potwierdź bezbłędne przejście:

1. `npm run typecheck` (`tsc --noEmit` — 0 błędów)
2. `npm test` (`vitest run` — wszystkie testy jednostkowe w `crafting`, `chronicle` i `simulation` na zielono; nowe mechaniki muszą mieć własne testy!)
3. `npm run benchmark` (100 symulacji × 100 lat — weryfikacja balansu przeżywalności, tempa odkryć Tier 1–5 oraz wydajności)
4. Dłuższa symulacja testowa (np. `npm run sim -- --years 500 --seed sim-45 --speed instant`) sprawdzająca, czy cywilizacje rozwijają się wieloetapowo bez zablokowania na wczesnych epokach.

---

## 4. Limity rozmiaru plików i modularność

- **Limit linii kodu dla plików produkcyjnych (`src/**/*.ts`, z wyłączeniem `__tests__/`)**:
  - **Cel miękki**: `<= 300` linii na plik.
  - **Limit twardy**: `<= 400` linii na plik.
- Gdy plik zbliża się do ~350 linii lub łączy więcej niż jedną wyraźną odpowiedzialność, należy wydzielić spójne podmoduły (np. osobne operatory w `src/crafting/actions/`, rozdzielenie `planner`/`experiment`/`gatherAndFeed`/`executor` w `src/simulation/ai/`, osobne domeny w `src/simulation/`).
- Eksporty publiczne modułu powinny pozostać stabilne poprzez plik wejściowy (`index.ts` lub cienki barrel, np. `world.ts`, `ai.ts`).
- W `src/simulation/` obowiązuje **zakaz `console.log`** (komunikacja wyłącznie przez `WorldState`, `SimulationResult`, `onSeasonEnd` i `ChronicleEvent`).

---

## 5. Kolejka zadań i synchronizacja między rozmowami (`ROADMAP_STEAM.md`)

- Dalsza kolejka zadań prowadząca do pełnej gry na Steam znajduje się w [ROADMAP_STEAM.md](file:///home/antigravity/kaclad05/primordial-sim/ROADMAP_STEAM.md), a szczegóły głębi symulacji w [TODO.md](file:///home/antigravity/kaclad05/primordial-sim/TODO.md).
- Po zrealizowaniu kroku z `ROADMAP_STEAM.md` lub `TODO.md` oznacz go jako `[x]` i **zawsze poinformuj użytkownika o stanie gita** (lub wypchnij zmiany na odpowiedni branch, gdy użytkownik o to poprosi), ponieważ użytkownik przełącza się między kontami Google i opiera ciągłość pracy na repozytorium GitHub.

