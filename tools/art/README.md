# Odtworzenie materiałów doliny

Gra korzysta z gotowych plików w `public/valley`. Te narzędzia przydadzą się do zmiany wyglądu terenu, roślin i obiektów na brzegu. Zwykła instalacja gry ich nie wymaga.

W głównym katalogu projektu zainstaluj zależności przez `npm ci`. Następnie uruchom poniższe polecenia. Potrzebne są Node.js obsługujący `--experimental-strip-types`, npm i curl.

```sh
npm ci --prefix tools/art
node --experimental-strip-types tools/art/prepare.mjs --check
node --experimental-strip-types tools/art/prepare.mjs --offline
```

Pierwszy przebieg skryptu pobierze około 86 MB oryginałów z Poly Haven do `.cache/haven`. Sprawdzi rozmiar i sumę SHA-256 z [listy źródeł](sources.json). Drugi zastąpi przygotowane pliki w `public/valley`. Pojedyncze wywołanie bez opcji wykona oba kroki. Opcja `--check` pomija przetwarzanie, a `--offline` wyłącza pobieranie.

- `floor.mjs` pakuje dziewięć podłoży i oświetlenie otoczenia. Każde podłoże ma własny zakres wysokości. Mapa `heights.webp` zachowuje te dane osobno do chwili połączenia z mapą normalnych i szorstkości w grze. Wywołuje `timber.mjs`, który przygotowuje kolor i wypukłości kory w rozdzielczości 2048 × 2048.
- `leaves.mjs` tworzy atlas z fragmentów roślin i proceduralnie rysowanych liści. Podczas generowania obraca wypukłości zgodnie z kierunkiem listków paproci. `understorey.mjs` wypełnia pozostałe miejsce w polu trzcin osobnymi próbkami łodygi i kłosa skrzypu, trzonu, blaszek oraz kapelusza grzyba. Granice próbek i marginesy obu map określa `src/render/understorey-maps.ts`.
- `relief.mjs` przygotowuje poziomy szczegółowości drewna, skał i korzeni oraz ich mapy powierzchni.

Źródła, autorów i zmiany opisuje [CREDITS.md](../../CREDITS.md).

## Atmosfera

```sh
node --experimental-strip-types tools/art/atmosphere.mjs --check
```

Skrypt oblicza rozpraszanie na cząsteczkach powietrza i aerozolach, pochłanianie przez warstwę ozonu oraz przybliżony udział światła rozproszonego wielokrotnie. Dla każdej z 96 wysokości słońca zapisuje 48 kątów wzniesienia i 12 kierunków względem słońca. Dwie części tekstury zawierają osobne składowe światła, żeby gra mogła obliczyć ostrą poświatę wokół tarczy również pomiędzy próbkami. Kanały alfa zawierają dane o oświetleniu na poziomie gruntu.

Opcja `--check` porównuje gotowe dane z wynikiem obliczeń. Po zmianie parametrów w `optics.mjs` lub `src/render/scattering.ts` pomiń tę opcję, aby ponownie zapisać `public/valley/air.bin`. Parametry dobrano dla wyglądu wilgotnej doliny.

## Modele

Gra i testy korzystają z przetworzonych plików w `public/animals`. Żeby powtórzyć ich przygotowanie, zainstaluj zależności jak wyżej i w głównym katalogu wykonaj kolejno poniższe polecenia.

```sh
node tools/prepare-animals.mjs --all
node tools/art/animals.mjs
node --experimental-strip-types tools/art/tissue.mjs
```

Pierwszy skrypt weryfikuje sumy kontrolne dziewięciu oryginałów i pobiera brakujące pliki do `.cache/animals`. Drugi sprawdza jeszcze raz lokalne kopie, zmniejsza mapy materiałów, dopisuje dwa lżejsze zestawy indeksów trójkątów na potrzeby dalszych planów, zachowuje autorstwo i zapisuje modele w `public/animals`. Pełna siatka, szkielet i klatki kluczowe pozostają dostępne. Kod w `src/render` modeluje anatomię, obciążenie kończyn i ruch w czasie gry.

Ostatni skrypt mierzy grubość tkanki i widoczność otoczenia z powierzchni modeli po zmianie ich geometrii. Używa 13 promieni skierowanych w głąb i 36 na zewnątrz. Na otwartym brzegu błony skrzydła odległość wyznaczają pary wierzchołków o tych samych współrzędnych UV. Dwa bajty na wierzchołek w `public/valley/tissue.bin` przechowują grubość i prześwit. Na głowie i tułowiu kolejne cztery bajty opisują barwę skóry i odległość od łączenia siatek szyi. Skrypt `pigment.mjs` pobiera po siedem próbek z każdego trójkąta, waży je polem powierzchni i uśrednia barwę na wspólnych krawędziach obu map UV. Powtórz ten etap po zmianie siatki, kształtu ciała lub tekstury zwierzęcia. Wszystkie poziomy szczegółów korzystają z tych samych danych. Opcja `--check` porównuje wynik bez zapisu.
