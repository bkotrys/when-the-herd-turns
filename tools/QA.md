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
node --experimental-strip-types tools/eye-clearance.mjs
```

Pierwszy skrypt mierzy przesunięcie punktu na odkształconej skórze stopy od początku pełnego obciążenia do kolejnych klatek tej samej fazy na płaszczyźnie. Porównaj `driftPct` z celem 5% długości stopy. Drugi bada położenie obiektywu względem animowanych trójkątów podczas zmian widoku. Wynik dotyczy badanych trajektorii.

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

### Loading, guide and controls

Run `node tools/guidance.mjs guide` on the preview build (default port 4192, or set `PORT`). The test holds the game module response for one still and presses W before releasing it. It then uses real inputs on the live page to check movement, E, B, Q, flight, hold and tap on H, mouse help, pause, observation, peaceful mode, control visibility after a reload and the small landscape layout. Production inputs use Shift to wake audio without opening help. The opening still is not gameplay.
