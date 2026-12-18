# GAME_DESIGN.md — Projekt pętli rozgrywki i roli gracza (`primordial-sim`)

Dokument stanowi projekt wykonawczy dla transformacji `primordial-sim` z pasywnego symulatora w pełnoprawną grę strategiczno-kronikarską na Steam (inspiracje: *King of Dragon Pass*, *RimWorld*, *WorldBox*).

---

## 1. Filozofia roli gracza: Pełne spektrum swobody

Gracz nie jest sztywno przypisany do jednej roli — może płynnie wybierać styl gry w dowolnym momencie rozgrywki:

1. **Tryb Obserwatora (0% ingerencji)**:
   - Symulacja działa w pełni autonomicznie, tak jak w klasycznym symulatorze.
   - Dylematy w kronice mogą być rozstrzygane automatycznie (opcja domyślna dla AI / `autoChoiceId`) bez wymuszania pauzy.
2. **Duch Opiekuńczy / Rada Starszych (wpływ pośredni)**:
   - Gracz wyznacza **priorytety osady** (np. nacisk na żywność, opał przed zimą, eksperymenty, budownictwo, handel).
   - Gracz rozstrzyga **interaktywne dylematy w kronice** (2–3 wybory z realnymi konsekwencjami).
   - Gracz kieruje ogólnym kierunkiem rozwoju, migracjami i polityką wobec sąsiadów.
3. **Wódz / Architekt Rodu (głęboka ingerencja)**:
   - Gracz może bezpośrednio przypisywać **role społeczne** wybranym osadnikom (`hunter`, `smith`, `farmer`, `herbalist`, `elder`).
   - Gracz może inicjować konkretne działania dyplomatyczne, wyprawy handlowe lub zakładanie nowych osad.
   - Gracz zarządza **całym rodem / kulturą** — może przełączać się między wszystkimi osadami należącymi do swojego rodu (osadą macierzystą oraz osadami-córkami).

> **Zasada nadrzędna (zgodna z `AGENTS.md`)**: Żadna decyzja gracza nie daje „magicznych skrótów” ani punktów nauki. Priorytety i dylematy modyfikują zachowania agentów, zapasy i relacje w ramach istniejącej fizyki świata i emergentnego craftingu.

---

## 2. Zarządzanie rodem i wieloma osadami

- Każda osada kontrolowana przez gracza (`playerControlled` lub przynależność do kultury gracza) posiada własne `SettlementDirectives`.
- Gdy powstaje nowa osada-córka (w wyniku ekspansji lub kontrolowanej migracji), gracz może:
  - przełączyć widok i zarządzać nią bezpośrednio,
  - zmienić jej lokalne priorytety (np. osada górnicza nastawiona na wytop i rzemiosło, osada rzeczna nastawiona na rolnictwo i spichlerze),
  - pozostawić ją na domyślnych ustawieniach AI.
- Porażka w grze następuje dopiero wtedy, gdy wymrą **wszystkie** osady rodu gracza.

---

## 3. System interaktywnych dylematów w kronice

Dylematy to rzadkie, znaczące wydarzenia fabularno-strategiczne wyświetlane w kronice z 2–3 opcjami wyboru.

### Struktura dylematu
- **Wyzwalacz (`DilemmaTrigger`)**: zależy od kontekstu świata — np. mroźna zima z niskim opałem, nadwyżka plonów, wybuch epidemii, spotkanie nieznanego plemienia, schizma wśród starszyzny, szansa na odkrycie lub archiwizację wiedzy.
- **Wybory (`DilemmaChoice[]`)**: 2–3 opcje o wyraźnych, zbalansowanych kosztach i zyskach (`DilemmaEffect`):
  - zmiana zapasów surowców (`stockDelta`),
  - modyfikacja ciepłoty/ognia obozu (`fireTicksDelta`),
  - wpływ na zdrowie, głód, morale lub liczebność populacji,
  - modyfikacja relacji dyplomatycznych z sąsiednimi osadami,
  - tymczasowa premia do eksperymentów lub uniknięcie schizmy/kryzysu,
  - wpis do kroniki opisujący decyzję gracza w stylu literackim.
- **Kompatybilność z trybem Obserwatora i CLI**:
  - Każdy dylemat ma zdefiniowane `defaultChoiceId` (wybór AI), dzięki czemu w trybie Obserwatora, CLI oraz benchmarku gra/symulacja nigdy się nie zacina i zachowuje 100% determinizmu.
  - W trybie gry z aktywną pauzą na dylematach (`pauseOnDilemma = true`) pojawienie się dylematu wstrzymuje czas i czeka na decyzję gracza.

### Katalog startowy dylematów (zaimplementowany w `src/gameplay/dilemmas.ts`)
1. **Przykry głód przedwiośnia** (`winter_rationing`) — racjonowanie zapasów vs ryzykowna wyprawa łowiecka vs wezwanie do rytuału solidarności.
2. **Spór o iskrę i tradycję** (`elder_schism`) — wsparcie młodych wynalazców vs obrona tradycji starszyzny vs kompromisowe archiwum wiedzy.
3. **Obcy wędrowcy u granic** (`wandering_clan`) — przyjęcie uchodźców (wzrost populacji, ryzyko chorób i głodu) vs wymiana handlowa vs odprawienie z granic.
4. **Cień zarazy w chacie** (`plague_quarantine`) — ścisła kwarantanna chorych vs mobilizacja zielarzy i poświęcenie ziół vs modły i utrzymanie pełnej pracy osady.
5. **Złoty urodzaj jesieni** (`abundant_harvest`) — budowa spichlerzy i konserwacja żywności vs wielka uczta podnosząca więzi i przyrost vs wysłanie karawany do sąsiadów.
6. **Górnicza żyła w głębokich wzgórzach** (`deep_vein_expedition`) — wysłanie wyprawy po rudę (ryzyko wypadków, duży zysk surowca) vs bezpieczne zbieractwo przy obozie.

---

## 4. Priorytety i dyrektywy osady (`SettlementDirectives`)

Każda osada gracza posiada wektor priorytetów w skali `0.5` – `2.0` (domyślnie `1.0` = zbalansowane AI):
- `food` — nacisk na zbieractwo, łowiectwo, rolnictwo i hodowlę.
- `fuel` — nacisk na gromadzenie drewna, węgla drzewnego i podtrzymywanie ognia.
- `crafting` — nacisk na produkcję narzędzi, ubrań i konserwację zapasów.
- `research` — nacisk na eksperymenty materiałowe i spisywanie tabliczek/zwojów.
- `building` — nacisk na schronienia, spichlerze, piece i budowle kamienne.
- `diplomacyAndTrade` — nacisk na karawany, traktaty i wymianę z sąsiadami.

Dodatkowo osada może mieć ustawiony **profil taktyczny (`DirectivePreset`)**:
- `balanced` — zrównoważony rozwój AI,
- `survive_winter` — priorytet dla opału, żywności i schronień,
- `age_of_discovery` — priorytet dla eksperymentów i archiwizacji wiedzy,
- `prosperity_and_trade` — priorytet dla rolnictwa, rzemiosła i handlu,
- `expansion` — priorytet dla przyrostu, narzędzi i zakładania nowych osad.

Oraz opcjonalne **ręczne przypisania ról (`roleOverrides`)** dla konkretnych agentów.

---

## 5. Tryby gry i cele epokowe (`GameModeConfig`)

Gracz wybiera tryb przy starcie nowej rozgrywki:

1. **`epochs` — Kronika Epok (zalecany tryb główny)**:
   - Cel: przeprowadzenie rodu przez kolejne epoki cywilizacji (od Pierwszego Ognia w Tier 1, przez Ceramikę w Tier 2, Brąz w Tier 3, Żelazo w Tier 4, aż po Epokę Klasyczną — Pismo i Kamienne Budowle w Tier 5).
   - Każdy ukończony cel epokowy zapisuje się jako kamień milowy rodu.
   - Po osiągnięciu ostatniego celu epokowego gra wyświetla podsumowanie Złotego Wieku i pozwala kontynuować w trybie nieskończonym.
2. **`survival_challenge` — Próba Czasu**:
   - Cel: przetrwanie wyznaczonej liczby lat (np. 100 lat lub 500 lat) z jak najwyższym dorobkiem populacji, technologii i osad.
3. **`sandbox` — Czysty Sandbox / Obserwator**:
   - Brak sztywnych warunków zwycięstwa; gracz może dowolnie przełączać się między obserwacją a ingerencją, bez wymuszonych przerw na dylematy (chyba że włączy pauzę ręcznie).

---

## 6. Kontrakty techniczne pod Krok 2.2 (Determinizm i brak regresji)

Aby Krok 2.2 (pauzowalna pętla czasu rzeczywistego / turowa) zachował 100% determinizmu dla danego `seed`:
- Wszystkie decyzje gracza są reprezentowane jako zdarzenia wejściowe `PlayerCommand` przypisane do konkretnego `tick` oraz `settlementId`.
- `SimulationEngine` w trybie interaktywnym wystawia metodę krokową (np. `stepTick()` / `stepSeason()`), podczas gdy istniejące `run()` (używane przez CLI i `npm run benchmark`) pozostaje w 100% kompatybilne i niezmienione pod kątem wyników bez komend gracza.
- Moduł `src/types/gameplay.ts` oraz `src/gameplay/` definiuje wszystkie kontrakty i dane już teraz, aby Krok 2.2 mógł skupić się wyłącznie na pętli silnika, sterowaniu czasem i podpięciu do `ai.ts`.
