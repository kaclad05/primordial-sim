# TODO — Plan głębokiego rozwoju `primordial-sim`

Wszystkie poniższe systemy muszą spełniać zasady z [AGENTS.md](file:///home/antigravity/kaclad05/primordial-sim/AGENTS.md): brak „magicznych” skrótów, pełna emergencja fizyczno-ekologiczna, ścisły determinizm (`SeededRNG`), literacka kronika po polsku oraz weryfikacja przez `typecheck`, `test` i `benchmark`.

---

## 1. Ekologia kafelków, sezonowe rolnictwo i udomowienie zwierząt *(Zrealizowano)*
- [x] **Wyczerpywanie i regeneracja zasobów na mapie 2D (`worldMap.ts`)**:
  - Presja łowiecka zmniejszająca lokalną populację zwierzyny (`wildlifeDensity`) na kafelku oraz regeneracja w zależności od biomu i pory roku.
  - Wyczerpywanie lasów przy intensywnym wyrębie (`woodDensity`) i powolne odrastanie.
  - Naturalna presja na migrację osad po wyeksploatowaniu okolicy.
- [x] **Sezonowy cykl rolny**:
  - Nowe narzędzie uprawowe: motyka kościana (`wooden_hoe` z `bind(wood, bone)`).
  - Wiosenny siew, letnia pielęgnacja i wpływ suszy/deszczu (`cropCareBonus`), jesienne żniwa zależne od `soilHealth`, narzędzi `farming` (`wooden_hoe`, `*_sickle`), nawozu stada i wozów `wheeled_cart`.
  - Degradacja gleby (`soilHealth`) po żniwach i regeneracja dzięki ugorowaniu lub nawozowi zwierzęcemu.
- [x] **Udomowienie zwierząt i pasterstwo**:
  - Szansa na schwytanie młodych zwierząt podczas polowań (wyższa z `snare_trap`) i oswojenie ich ziarnem/jagodami (`domestication`).
  - Stado osady (`livestockCount`) dające mleko (`milk`), nawóz pod uprawy oraz awaryjne mięso/skóry przy braku paszy zimą; nowy łańcuch mleczarski `milk + ceramic_vessel -> cheese` (ser dojrzewający).

---

## 2. Przekaz pisany, archiwa i kultura plemienna *(Zrealizowano)*
- [x] **Archiwa wiedzy (`clay_tablet`, `leather_scroll`)**:
  - Zapisywanie odkrytych receptur na tabliczkach glinianych i zwojach skórzanych.
  - Ochrona przed całkowitą utratą wiedzy (`knowledge_lost`) — po śmierci ostatniego znawcy skryba/uczony może odtworzyć technologię z zachowanego archiwum (o ile zwoje nie spłoną / nie zaginą w najeździe).
- [x] **Tradycje, rytuały i rozłamy plemienne**:
  - Zimowe uczty i obrzędy przy `stone_hearth` z użyciem `fermented_berries`, `bone_amulet` lub `glass_beads` (wpływ na morale, dzietność i przetrwanie kryzysów).
  - Pamięć o przodkach i herosach-założycielach w kronice.
  - Wewnętrzne napięcia przy przeludnieniu lub głodzie prowadzące do rozłamu i założenia nowej osady.

---

## 3. Zużycie, konserwacja i system „Mistrz–Uczeń”
- [x] **Realna konserwacja i ostrzenie (`whetstone`)**:
  - Aktywne użycie osełki przez agentów do odnawiania `durability` narzędzi z brązu, żelaza i stali przed ich całkowitym zniszczeniem.
- [x] **Jakość rzemiosła i terminowanie**:
  - Doświadczenie `AgentExperience.crafting` wpływające na jakość (`masterwork`) i trwałość wytwarzanych przedmiotów.
  - System mistrz–uczeń: starszyzna i mistrzowie szkolą młodszych osadników, zmniejszając ryzyko utraty kluczowych rzemiosł.
- [x] **Logistyka paliwa i transportu**:
  - `stone_hearth` i `kiln_furnace` wymagające regularnego dokładania `wood` / `charcoal` / `coal`.
  - `wheeled_cart` zwiększający udźwig karawan i prędkość migracji na mapie 2D.

---

## 4. Epidemie, higiena i medycyna
- [x] **Zagęszczenie populacji a choroby zakaźne**:
  - Wyższe ryzyko epidemii w dużych osadach (Tier 3–5, >20 mieszkańców) oraz przenoszenie chorób przez handel i najazdy.
  - Ochronny wpływ `herbal_poultice`, `herbal_tea`, gotowania w `ceramic_vessel` oraz lepszych warunków bytowych w `stone_building`.
- [x] **Starzenie i kontuzje**:
  - Stopniowy spadek sprawności fizycznej w podeszłym wieku zamiast nagłej śmierci, przejście starszyzny do ról doradczych/nauczania.

---

## 5. Dyplomacja, szlaki handlowe i dyfuzja wiedzy (`world` mode)
- [x] **Specjalizacja regionalna i stałe szlaki handlowe**:
  - Wymiana surowców między biomami (góry z rudami ↔ doliny z ziarnem i gliną) z wykorzystaniem `wheeled_cart`.
  - Dyfuzja technologii: kupcy mogą przenosić odkryte receptury między odległymi osadami.
- [x] **Długofalowa dyplomacja**:
  - Sojusze, trybuty, pakty o nieagresji oraz podboje między rodami i osadami.
