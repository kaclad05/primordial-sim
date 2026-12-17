# primordial-sim

**Bezgłowy (*headless*) symulator narodzin, rozwoju i upadku pierwotnych cywilizacji w czystym Node.js + TypeScript.**

Zero warstwy graficznej — cała wartość systemu opiera się na emergentnej fizyce materiałów, autonomicznym podejmowaniu decyzji przez mieszkańców (Utility AI), przekazywaniu wiedzy między pokoleniami (wraz z ryzykiem jej utraty po śmierci mistrzów) oraz literackiej kronice dziejów generowanej w języku polskim.

---

## Najważniejsze cechy

- **Emergentny silnik odkryć (`src/crafting/`)**:
  - Każdy z 13 zasobów naturalnych (m.in. *patyk, drewno, ostry kamień, krzemień, liana/włókno, glina, jagody, mięso, skóra, ruda miedzi, ruda cyny, ruda żelaza, węgiel*) oraz każdy wytworzony przedmiot ma wektor właściwości fizycznych w skali **0–10** (`hardness`, `sharpness`, `flexibility`, `flammability`, `conductivity`, `edibility`, `weight`), próg termiczny i cechy strukturalne.
  - Sześć operatorów fizycznych (`strike`, `rub`, `bind`, `heat`, `cook`, `smelt`) przekształca właściwości wejściowe bez sztywnego drzewka setek ręcznych reguł — pozwalając naturalnie przejść od epoki kamienia i ognia (`Tier 1`), przez ceramikę, węgiel drzewny i piec hutniczy (`Tier 2`), po wytop miedzi, stopowanie brązu (`Tier 3`) i żelazo dymarskie (`Tier 4`).
- **Deterministyczny silnik świata i społeczeństwa (`src/simulation/`)**:
  - W pełni powtarzalna symulacja oparta na generatorze PRNG `Mulberry32` + `FNV-1a` (`seed`), pracująca w cyklu **4 pór roku × 3 ticki = 12 ticków/rok** bez bezpośredniego użycia `console.log`.
  - Utility AI mieszkańców: zaspokajanie potrzeb (głód `0–100`, ciepło `100–0`, energia), zbieractwo, grupowe polowania, górnictwo, wytwarzanie, budowa schronień i eksperymentowanie napędzane ciekawością (`curiosity`).
  - Społeczna transmisja wiedzy i **utrata technologii**: im wyższy `TechTier`, tym trudniej wiedza rozprzestrzenia się w osadzie. Śmierć ostatniego znawcy danej techniki powoduje jej utratę w kronice aż do ewentualnego ponownego odkrycia.
- **Kronikarz i CLI (`src/chronicle/`, `src/cli/`)**:
  - Odfiltrowywanie rutynowego szumu, agregacja zgonów oraz synteza powiązanych zdarzeń z jednej pory roku w płynne polskie akapity (np. połączenie mroźnych ofiar i rozpalenia pierwszego ognia w jedno dramatyczne zdanie).
  - Eksport pełnej kroniki do czytelnego pliku Markdown (zob. [SAMPLE_CHRONICLE.md](SAMPLE_CHRONICLE.md)) oraz benchmark balansu `100 × 100 lat`.

---

## Wymagania i instalacja

- **Node.js** `>= 20` (zalecane `v22+`) oraz `npm`

```bash
npm install
```

---

## Uruchamianie

### 1. Pojedyncza symulacja (CLI)

```bash
npm run sim -- --years 50 --seed saga-11 --speed instant
```

Dostępne flagi:
- `--years <N>` — liczba lat symulacji (domyślnie `50`)
- `--seed <S>` — ziarno deterministycznego generatora losowego (domyślnie `primordial-1`)
- `--speed <instant|story>` — `instant` (natychmiastowe podsumowanie) lub `story` (wypisywanie historii w terminalu pora po porze)
- `--export <plik.md>` — zapis pełnej kroniki w formacie Markdown do wskazanego pliku
- `-h, --help` — pomoc CLI

Przykład z eksportem kroniki i trybem opowieści:

```bash
npm run sim -- --years 50 --seed saga-11 --speed story --export SAMPLE_CHRONICLE.md
```

### 2. Benchmark balansu (`100 × 100 lat`)

```bash
npm run benchmark
```

Uruchamia domyślnie **100 niezależnych symulacji po 100 lat** (`sim-1` .. `sim-100`; obsługuje także opcjonalne flagi `--runs <N>`, `--years <N>`, `--prefix <S>`) i generuje raport statystyczny:

- **Przeżywalność do 100. roku**: `50.0%` (`50/100` przetrwało, `50/100` wymarło; `20.0%` upadków w latach 1–3)
- **Czas wykonania**: ~`3.0 s` dla `10 000` zasymulowanych lat
- **Średni rok i odsetek odkryć**:
  - Ogień (`Tier 1`): `80.0%` osad, średnio **rok 2.9**
  - Glina / Ceramika (`Tier 2`): `47.0%` osad, średnio **rok 31.4**
  - Brąz / Metale (`Tier 3`): `27.0%` osad (`29.0%` Poziom ≥ 3), średnio **rok 46.9**
  - Żelazo (`Tier 4`): `20.0%` osad, średnio **rok 52.3**
- **Przyczyny śmierci**: podeszły wiek (`71.3%`), mróz i wychłodzenie (`17.5%`), głód (`9.5%`), wypadki na łowach/w kopalniach (`1.6%`), krwawe spory o żywność (`0.1%`)
- **Pamięć pokoleniowa**: `415` utraconych technologii (`4.15` na symulację) oraz `32` ponowne odkrycia (`7.7%` odzyskanych)

### 3. Testy i weryfikacja typów

```bash
npm test
npm run typecheck
```

---

## Dokumentacja architektury i przykład kroniki

- [ARCHITECTURE.md](ARCHITECTURE.md) — kontrakty modułów, model właściwości fizycznych, pętla czasu i zasady przekazywania pamięci.
- [SAMPLE_CHRONICLE.md](SAMPLE_CHRONICLE.md) — przykładowa 50-letnia kronika z ziarna `saga-11` (upadek i odrodzenie po utracie ognia oraz metalurgii).
