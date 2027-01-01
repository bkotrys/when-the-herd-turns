# Jak sprawdzić grę

Do uruchomienia gry i testów wystarczą Node 24 lub 26, npm oraz Chrome z WebGL 2. Testy przeglądarkowe uruchamiają oddzielny profil Chrome przez `playwright-core`. W systemach bez kanału `chrome` zainstaluj najpierw zwykły Google Chrome. Skrypty uruchamiaj z katalogu głównego projektu.

## Wersja produkcyjna

```sh
npm ci
npm test
npm run build
npm run preview -- --port 4192 --strictPort
```

Otwórz [lokalną grę](http://127.0.0.1:4192/) lub w drugim terminalu uruchom kolejno

```sh
node tools/cold.mjs start
node tools/cold.mjs move --move
node tools/startup.mjs
node tools/startup.mjs release
node tools/startup.mjs watch
node tools/startup.mjs eyes
node tools/guidance.mjs guide
node tools/retry.mjs retry
node tools/recover.mjs reset
node tools/loading.mjs
node tools/release.mjs
node tools/sightline.mjs conifer
node tools/inputs.mjs keys --release
node tools/inputs.mjs keys --release --drag
node tools/wildlife.mjs wild
node tools/benchmark.mjs route
```

- **Start.** Otwórz świeżą kartę. Od razu przytrzymaj W i przeciągnij mysz z prawym przyciskiem. Powtórz bez wejścia. Przed pierwszym kadrem trwa odczyt zasobów. Znaczniki `valley.controls`, `valley.connected`, `valley.first-draw` i `valley.live` rozdzielają włączenie obsługi wejścia, przekazanie ruchu do gry, pierwsze rysowanie i pracującą pętlę. Skrypt `startup.mjs` opóźnia pobranie modułu gry o 300 ms, żeby sprawdzić wciśnięcie W, jego wcześniejsze puszczenie oraz wybór O i V jeszcze przed pierwszym kadrem.
- **Spotkania.** `release.mjs` otwiera świeżą przeglądarkę dla każdego scenariusza. Można ograniczyć zestaw, np. `node tools/release.mjs quiet defend loss peace`. Domyślne ziarno świata to 22193, krok symulacji wynosi 1/60 s. Testy obserwują dane z `?sample`. Wysyłają zdarzenia myszy i klawiatury, a zegarem steruje gra.
- **Widoczność.** `sightline.mjs` przemieszcza obserwatora za drzewo, celuje w tyranozaura i puszcza Q. Obserwacja powinna trwać. Po odsunięciu się w bok cel znów staje się dostępny. Porównaj obrazy `conifer-hidden.jpg` i `conifer-clear.jpg` w `.cache/review`.
- **Sterowanie.** Sprawdź pierwsze kliknięcie, tryb przeciągania, szybkie zmiany ciała, zmianę rozmiaru okna, H, Esc, utratę i odzyskanie aktywności. W zwykłej przeglądarce przytrzymaj też W, zmień kartę, wróć i puść W. W tle przeglądarki bez okna nie wszystkie zdarzenia widoczności występują tak samo.
- **Podpowiedzi i wczytywanie.** `guidance.mjs` opóźnia odpowiedź serwera z modułem gry, utrwala ilustrację i wysyła W przed pierwszym kadrem. Następnie sprawdza pasek przy wodzie, szarżę, zmianę ciała, lot, krótkie i długie H, kliknięcie pomocy, pauzę, obserwację, tryb spokojny, małe okno i pamięć ustawienia I. `retry.mjs` blokuje jeden model, a potem ponawia wczytywanie. `loading.mjs` mierzy czas oczekiwania na główny wątek. Opcja `--trace` rejestruje też zapytania do sterownika GPU i wpływa na wyniki.
- **Odzyskiwanie obrazu.** `recover.mjs` wymusza przez `WEBGL_lose_context` dwie przerwy w dostępie do GPU w jednej karcie po odłączeniu sieci. Sprawdza obraz po pauzie, stan wszystkich zwierząt i śladów, wznowienie lotu po zmianie wielkości okna oraz osobno komunikat na urządzeniu bez obsługi buforów HDR.
- **Populacja.** Przez pierwsze 60 s nie dotykaj sterowania. Potem włącz obserwację i śledzenie przez O i V na pięć minut. Skrypt zapisuje liczebność, ślady, pogodę, użycie sterty i liczbę zasobów renderera w `.cache/review/wild-watch.json`. Liczba zasobów może wzrosnąć przy pierwszej wizycie w kolejnym rejonie.
- **Płynność.** Zamknij inne obciążające GPU programy. Pomiar obejmuje 60 s ruchu przez bród, stado, korony i podszyt w oknie 1920 × 1080 bez zapisu wideo. Plik `.cache/review/route-route.json` zawiera nazwę renderera WebGL, rozmiary bufora i czasy między kolejnymi wywołaniami `requestAnimationFrame`. Sprawdź medianę, 95. percentyl i najdłuższy odstęp. To pomiar przeglądarki, bez pomiaru opóźnienia monitora.

### Próby na świeżej stronie

| Nazwa | Oczekiwany wynik |
| --- | --- |
| `quiet`, `defend` | Skradanie pozostawia rodzinę czujną. Po biegu młode ucieka. Q przejmuje obrońcę. Rogi powstrzymują atak, a po locie można wrócić do rannego łowcy |
| `miss`, `meal` | Chybienie nie zadaje obrażeń. Ugryzienie z boku pozwala zdobyć i zjeść mięso |
| `loss`, `peace` | Śmierć i przejęcie ocalałego w przetrwaniu. Spokojny tryb w trakcie tej samej pogoni chroni ofiarę |
| `drink`, `wrong`, `empty` | Picie w wodzie, odmowa niewłaściwego pokarmu i ograniczony zapas na roślinie |
| `pounce`, `browse` | Mały łowca chwyta zdobycz, brachiozaur obrywa gałąź |
| `dive`, `land` | Połów pteranodona, lądowanie w zakręcie i ponowny start |
| `club`, `plates`, `crest`, `shore` | Obrona maczugą, uderzenie kolcami, odpowiedź na zew parazaurolofa i połów spinozaura |
| `observer` | Lot, puste wskazanie Q, śledzenie i odzyskanie kontroli |

## Pomiary geometrii

```sh
node --experimental-strip-types tools/gait.mjs
node --experimental-strip-types tools/ford-steps.mjs
node --experimental-strip-types tools/eye-clearance.mjs
```

Pierwszy skrypt mierzy przesunięcie punktu na odkształconej skórze stopy od początku pełnego obciążenia do kolejnych klatek tej samej fazy na płaszczyźnie. Porównaj `driftPct` z celem 5% długości stopy. Drugi mierzy podparcie stóp podczas starcia nad rzeką. Trzeci bada położenie obiektywu względem animowanych trójkątów podczas zmian widoku. Wynik dotyczy badanych trajektorii.

## Jak odtworzyć ujęcia

Na serwerze produkcyjnym z portu 4192 uruchom oddzielnie

```sh
MBPS=18 node tools/showcase.mjs ford --short
MBPS=18 node tools/showcase.mjs valley
```

Skrypt zapisuje ciągły obraz z powierzchni WebGL oraz dźwięk gry do lokalnego katalogu `captures/`. Używa enkodera MP4 lub WebM dostępnego w Chrome. Nie włącza mikrofonu. Wskaźnik Q i pomoc H to nakładki HTML, więc pojawiają się w grze, ale nie w strumieniu WebGL. Przebieg spotkania może nieznacznie różnić się między próbami, bo decyzje zwierząt zależą od chwili naciśnięcia klawisza.

Przy kolejnym zapisie wybierz nową nazwę pliku. Opcjonalny argument `--faststart` wykorzystuje lokalne `ffmpeg` (lub ścieżkę z `FFMPEG_BIN`) do umieszczenia indeksu MP4 z przodu pliku. Obraz i dźwięk przechodzą bez ponownego kodowania.

Do oglądania kolejnych klatek i pojedynczych ujęć podczas prac użyj osobnego serwera deweloperskiego

```sh
npm run dev -- --port 5182 --strictPort
```

W drugim terminalu można teraz powtórzyć spotkanie, zbadać trop po zmianie strony, przejść trasę od laguny albo porównać klatki z różnych kątów. Obrazy trafiają do `.cache/review/`. Tryb `?fixed` do kontrolowanych kroków i `?inspect` do inspekcji dostępne są wyłącznie w wersji deweloperskiej.

```sh
node tools/encounter.mjs ford --live
node tools/encounter.mjs side --live --flank
node tools/trail.mjs tracks
node tools/passage.mjs coast --film --walk
node tools/follow.mjs sideview 123456789
```

## Kontrola renderowania

Na serwerze deweloperskim na porcie 5182 uruchamiaj próby pojedynczo. Odczyt pikseli z GPU zatrzymuje kolejkę renderowania. Do pomiaru płynności służy wyłącznie oddzielny przebieg `benchmark.mjs` w wersji produkcyjnej.

```sh
for test in surfaces reflectance dermis glints transmission rays bounce bark roots relief water photometry penumbra contacts horizon atmosphere clouds insolation skylight velocity fragments brush fronds dew shutter stability reconstruction disocclusion flyby afterlight treeline meadow visibility shoreline terraces terrain-stream quality
do
  node "tools/$test.mjs" optics || break
done
node tools/visibility.mjs --sweep
node tools/shoreline.mjs --sweep
node tools/quality.mjs optics2 --two-samples
node tools/quality.mjs optics0 --no-msaa
LEVEL=2 node tools/stability.mjs optics2
LEVEL=4 node tools/reconstruction.mjs optics4
```

| Próba | Co można sprawdzić |
| --- | --- |
| `surfaces`, `rays` | Kierunki normalnych, szorstkość i odbicie materiału. Przy stałej kamerze wyłącz i włącz osobno odbicia oraz krótkie cienie. Dwa pomiary przy identycznych ustawieniach powinny dać taki sam obraz |
| `reflectance` | Ocena odbić liści, tafli wodospadu i pobliskich obiektów na 768 próbkach. Porównanie całki dla źródła o jednolitej radiancji z tabelą GGX używaną przez materiały standardowe i własne programy cieniujące |
| `dermis` | Odczyt szorstkości skóry każdego z dziewięciu gatunków. Zmiana wyłącznie zielonego kanału mapy powinna dać odpowiedni kierunek zmiany połysku. Skóra zmoczona w deszczu ma pośrednią szorstkość między skórą suchą a zanurzoną |
| `glints` | Stabilność refleksów na suchej i mokrej skórze triceratopsa. Kamera przesuwa się o ćwierć piksela na klatkę. Test mierzy lokalny kontrast i drganie jasności przed wygładzeniem czasowym i po nim |
| `transmission` | Przepuszczanie światła przez poruszane kośćmi skrzydło. Zmiany grubości przy identycznej pozie i porównanie trzech kanałów liniowego obrazu HDR. `node tools/membrane.mjs lot` zapisuje też widoki z czterech stron w trzech fazach lotu i przy trzech położeniach słońca |
| `bounce` | Wymianę rozproszonego światła przy gnieździe. Test pozostawia oświetlenie i geometrię sceny bez zmian. W drugim przebiegu bada kolejno odbicie czerwieni, zieleni i błękitu, kontrolując pozostałe kanały w liniowym obrazie HDR |
| `roots` | Terrain contact at the base of every tree and fern, including the shadow pass and normals |
| `bark` | Paralaksę na powierzchni o znanych wysokościach, cień na jednolitej płaszczyźnie i zachowanie przy wyłączeniu wypukłości |
| `relief` | Wszystkie dziewięć warstw podłoża po przesłaniu na GPU, kierunek przesunięcia przy patrzeniu pod kątem oraz oświetloną i zacienioną stronę wgłębienia po stopie |
| `water`, `photometry` | Współczynniki Fresnela po obu stronach wody, całkowite wewnętrzne odbicie, geometria odbitej kamery, rozkład poświaty i czas reakcji ekspozycji |
| `penumbra` | Zgodność porównania głębokości z odległością od przeszkody. Dla lądu i wody sprawdza półcień między 10 a 90% światła w odległości od 25 cm do 123 m oraz całkowity ubytek światła pod wąską przeszkodą |
| `contacts` | Mapy kontaktu i fal we wspólnej teksturze. Każdy zapis i ponowne czyszczenie sąsiedniego obszaru porównuje z osobnymi obrazami o tej samej rozdzielczości |
| `clouds` | Zgodność widocznej chmury i rzucanego cienia w 12 warunkach pogodowych i porach dnia. Przesunięcie obserwatora wzdłuż promienia powinno dać tę samą przepuszczalność światła w obu widokach. Test mierzy także poziome pasy na niebie po 0 i 305 sekundach |
| `insolation`, `skylight` | Ruch cieni chmur, odczyt danych o prześwitach nieba w trójwymiarowej teksturze |
| `atmosphere` | 165 888 składowych światła odczytanych z GPU przy 96 różnych wysokościach słońca. Kontrola energii, kierunku oświetlenia i wygaszenia cieni przy przejściu od dnia do nocy i z powrotem |
| `horizon` | Odczyt obu map cieni z jednego atlasu. Każde odświeżenie ma zachować poprzednią mapę i odpowiadające jej położenie światła |
| `dew` | Czy krople rosy zmieniają kierunek odbicia, jasność i szorstkość liści przy dwóch poziomach jakości. Test porównuje ujęcia przy trzech poziomach wilgotności |
| `fronds` | Kierunek światła na obu stronach liścia w spoczynku, na wietrze i pod naciskiem. Odblask powinien pozostać po oświetlonej stronie. Po ustaniu nacisku wracają pierwotne kierunki powierzchni |
| `velocity`, `fragments`, `brush` | Przesunięcia szkieletu i skóry, odłamków skorupy, pędów oraz liści przygniecionych krokiem zwierzęcia. Przy nieruchomym obiekcie w nieruchomym powietrzu wynik powinien być bliski zeru |
| `shutter`, `stability` | Ruch kamery i odbicia, wyłączenie rozmycia przy cięciu i ograniczeniu ruchu, zmienność krawędzi podczas przesunięć o ułamek piksela |
| `reconstruction` | Różnica względem wzorca z 16 przesuniętych projekcji sceny. Porównanie igliwia, liści, skóry i wody w bezruchu oraz przy przesuwaniu kadru o 0,25 i 1,25 piksela na klatkę. Pomiar w przestrzeni kompresji HDR przed rozmyciem |
| `disocclusion`, `flyby` | Pozostałość po ruchomej krawędzi na jasnym i ciemnym tle. Druga próba ustawia kamerę pod lecącym pteranodonem i porównuje właśnie odsłonięte piksele nieba przed i po wygładzeniu czasowym |
| `afterlight` | Reakcja na wyładowanie nad brodem. Najjaśniejsza klatka ma pokrywać się z błyskiem, a po jego wygaśnięciu jasność wrócić do poziomu z bieżącej klatki |
| `shoreline` | Próby nad grzbietami, na brzegach i w przechylonym locie. Odbicie można pominąć jedynie za zasłoną terenu lub poza polem widzenia. Test porównuje gotową warstwę wody HDR z pełnym renderowaniem przy trzech poziomach rzeki. Opcja `--sweep` zwiększa liczbę kamer i rozdzielczość |
| `treeline`, `meadow`, `visibility` | Zmianę sylwetki drzew i 13 rodzajów roślin podszytu między poziomami szczegółów. Obraz HDR sceny, odbicia i mapę cieni porównuje się z rysowaniem wszystkich grup obiektów w zasięgu. Opcja `--sweep` powtarza porównanie w 17 ujęciach i pięciu warunkach, także nocą, podczas ulewy i przy wysokim stanie rzeki. Test wykrywa też nieprawidłowe wartości liczbowe w obu obrazach HDR |
| `terraces` | Porównanie 18 par kadrów przy zmianie siatki gruntu. Przy zablokowanej kamerze sprawdza widok HDR, aktywne odbicia i najbliższą mapę cieni |
| `terrain-stream` | Wcześniejsze przygotowanie siatek w drugim wątku. Porównanie buforów podczas ruchu i po skoku kamery przy zatrzymanym wątku pomocniczym |
| `quality` | Wielokrotne przejście przez pięć poziomów jakości, dostępne tryby MSAA, stabilność liczby tekstur i szczegółowość ciała gracza. Czas `first` obejmuje odczyt piksela po pierwszej klatce danego poziomu. Test sprawdza, czy niższe poziomy wykorzystują jeden z dwóch układów buforów z pierwszej klatki. Opcje `--two-samples` i `--no-msaa` ograniczają raportowane możliwości WebGL w próbnej przeglądarce |

Przy porównywaniu dwóch wersji wybierz różne prefiksy zamiast `optics`. W długiej sesji użyj `node tools/benchmark.mjs profile --profile` do osobnego zapisu profilu CPU. Domyślna trasa trwa 60 s. Zmienna `SECONDS_TO_TEST` wydłuża pomiar po ostatnim poleceniu ruchu. Powtórz go bez profilera przed podaniem wyniku.
