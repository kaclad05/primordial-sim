# ROADMAP_STEAM.md — Plan i prompty rozwoju gry na Steam

Ten plik służy jako trwała kolejka zadań dla kolejnych agentów AI pracujących nad `primordial-sim` (również przy zmianie kont Google).

## Jak używać (dla użytkownika)
Zamiast kopiować długie prompty, w nowej rozmowie na dowolnym koncie Google możesz po prostu napisać do agenta:

> **`Przeczytaj ROADMAP_STEAM.md i AGENTS.md, a następnie zrealizuj kolejny nieodhaczony krok [ ] z ROADMAP_STEAM.md. Po weryfikacji odhacz go jako [x] i wypchnij zmiany na GitHuba.`**

*(Dla kroków oznaczonych `/grill-me` lub `/plan` agent najpierw uzgodni z Tobą szczegóły przed pisaniem kodu.)*

---

## Kolejka zadań do realizacji

### Faza 1: Dokończenie głębi świata
*(Kroki 1.1 oraz 1.2 z TODO.md zostały już zlecone osobno i są pominięte na tej liście.)*

- [x] **1.3. Epidemie i dyplomacja regionalna (Punkty 4–5 z TODO.md)** (`/grill-me`)
  ```text
  Zaimplementuj Punkty 4 i 5 z TODO.md: choroby zakaźne zależne od zagęszczenia i higieny oraz stałe szlaki handlowe z dyfuzją technologii między osadami i sojuszami.
  Zachowaj wszystkie zasady z AGENTS.md i uruchom pełną weryfikację. /grill-me
  ```

---

### Faza 2: Zamiana symulatora w prawdziwą GRĘ (Gameplay Loop)

- [x] **2.1. Projekt pętli rozgrywki i roli gracza** (`/grill-me`)
  ```text
  Chcę zamienić primordial-sim z pasywnego symulatora w wciągającą grę strategiczno-kronikarską na Steam (w stylu King of Dragon Pass / RimWorld / WorldBox).
  Zaprojektuj rolę gracza (np. Duch Opiekuńczy / Rada Starszych), system interaktywnych dylematów w kronice (wydarzenia z 2–3 wyborami mającymi realne konsekwencje), priorytety osady oraz warunki zwycięstwa/celów epokowych.
  Przeprowadź ze mną wywiad, zanim napiszesz kod. /grill-me
  ```

- [x] **2.2. Implementacja interaktywnej pętli (pauza, tempo, decyzje gracza)**
  ```text
  Przerób SimulationEngine tak, aby działał w trybie gry turowej/pauzowalnej w czasie rzeczywistym (pauza, 1x, 2x, 4x, pauza na ważnych dylematach).
  Dodaj możliwość wydawania dyrektyw dla osady (np. nacisk na żywność / opał / eksperymenty / migrację / handel) oraz kolejkę interaktywnych wydarzeń wymagających decyzji gracza, bez łamania determinizmu dla zadanego seeda i bez psucia trybu CLI/benchmarku.
  ```

- [x] **2.3. System Save / Load i meta-progresja**
  ```text
  Zaimplementuj pełny system zapisu i wczytu stanu gry (Save/Load) do plików JSON z wersjonowaniem schematu, automatycznym zapisem co 5 lat oraz obsługą wielu slotów zapisu.
  Dodaj testy sprawdzające, że wczytany stan kontynuuje symulację dokładnie tak samo jak stan sprzed zapisu (pełny determinizm).
  ```

---

### Faza 3: Dwujęzyczność (EN + PL) — obowiązkowa na Steam

- [x] **3.1. Architektura i18n + tłumaczenie gry na angielski**
  ```text
  Wydziel wszystkie teksty UI, nazwy przedmiotów, zdarzeń, ról społecznych i opisów epok do warstwy i18n (PL + EN).
  Zadbaj o to, żeby angielski narrator kroniki miał taki sam literacki, klimatyczny styl jak polski (bez dosłownego tłumaczenia maszynowego), a język można było przełączać w menu gry.
  ```

---

### Faza 4: Nowoczesny interfejs gry i żywa mapa kartograficzna

- [x] **4.1. Wybór stylu i przebudowa UI gry** (`/plan`)
  ```text
  Zaprojektuj pełnoprawny interfejs gry desktopowej dla primordial-sim w stylu „żywej mapy kartograficznej i pergaminowej kroniki” (czytelny HUD, brak ściany surowego tekstu).
  Potrzebujemy: menu głównego (Nowa gra, Wczytaj, Ustawienia, Kroniki), ekranu wyboru seeda i biomu startowego, paska czasu i zasobów, interaktywnej mapy świata (zoom, klikalne osady i kafelki z podglądem ekologii), księgi odkryć/receptur oraz panelu rodu i osadników. /plan
  ```

- [x] **4.2. Wizualizacja mapy 2D (Canvas / PixiJS)**
  ```text
  Zbuduj interaktywny renderer mapy 2D w Canvas/PixiJS: płynne biomy (rzeki, lasy, wzgórza, góry, równiny), wizualne zużywanie lasów i pól uprawnych, ikony osad zmieniające wygląd wraz z Epoką (Tier 1 -> Tier 5), animowane karawany handlowe i najazdy na mapie, podpowiedzi (tooltips) po najechaniu na kafelek.
  ```

- [x] **4.3. Samouczek (Tutorial / Onboarding) i podpowiedzi**
  ```text
  Dodaj krótki, nienachalny samouczek dla nowego gracza (pierwsze 3 lata pierwszej rozgrywki z podpowiedziami krok po kroku: jak działają pory roku, dlaczego ogień potrzebuje hubki, jak działa dziedziczenie wiedzy) oraz encyklopedię fizyki materiałów dostępną w grze.
  ```

---

### Faza 5: Dźwięk i atmosfera

- [x] **5.1. Silnik audio (Web Audio API)**
  ```text
  Dodaj lekki system audio oparty o Web Audio API z suwakami głośności (Master, Ambient, SFX) w ustawieniach.
  Podłącz proceduralne lub plikowe dźwięki pod kluczowe momenty: trzask ognia, ulewa/zamieć zależna od pogody, odkrycie nowej technologii, dźwięk wykuwania metalu, narodziny i dzwon żałobny, oraz kliknięcia UI.
  ```

---

### Faza 6: Aplikacja Desktopowa + Steamworks

- [x] **6.1. Opakowanie w Electron / Tauri** (`/plan`)
  ```text
  Zapakuj grę jako natywną aplikację desktopową (Tauri lub Electron — zaproponuj lżejsze rozwiązanie i przygotuj pełną konfigurację builda pod Windows x64 i Linux).
  Upewnij się, że gra uruchamia się w trybie pełnoekranowym/okienkowym bez widocznej przeglądarki, zapisy trafiają do standardowego katalogu danych użytkownika, a aplikacja działa w pełni offline. /plan
  ```

- [x] **6.2. Integracja ze Steamworks (Osiągnięcia + Steam Cloud)**
  ```text
  Dodaj warstwę integracji Steamworks (np. steamworks.js z bezpiecznym fallbackiem offline, gdy Steam nie jest uruchomiony).
  Zdefiniuj i podepnij 15–20 sensownych osiągnięć Steam (np. Pierwszy Ogień, Epoka Brązu, Epoka Stali, Pismo i Archiwa, Przetrwanie 100/500 lat, Udomowienie Stada, Odzyskanie Utraconej Wiedzy) oraz synchronizację zapisów ze Steam Cloud.
  ```

---

### Faza 7: Szlify przed premierą / Steam Next Fest Demo

- [x] **7.1. Tryb Demo i profilowanie wydajności**
  ```text
  Przygotuj flagę builda STEAM_DEMO (np. limit do 100 lat lub do Epoki Brązu z ekranem podsumowania i przyciskiem „Dodaj do listy życzeń na Steam”), dodaj obsługę raportowania błędów lokalnie do pliku logów oraz zoptymalizuj wydajność renderowania i symulacji tak, aby przy 50+ osadnikach i 4x prędkości gra trzymała stałe 60 FPS.
  ```

- [x] **7.2. Audyt jakości przed publikacją**
  ```text
  Przeprowadź pełny audyt gry przed wrzuceniem buildu na Steam: sprawdź wszystkie teksty PL i EN pod kątem literówek, przetestuj Save/Load między wersjami, sprawdź obsługę różnych rozdzielczości (1280×720, 1920×1080, 2560×1440), uruchom npm run typecheck, npm test, npm run benchmark oraz zbuduj produkcyjną paczkę instalacyjną.
  ```
