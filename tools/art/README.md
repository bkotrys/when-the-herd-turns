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
- `leaves.mjs` tworzy atlas z fragmentów roślin i proceduralnie rysowanych liści.
- `relief.mjs` przygotowuje poziomy szczegółowości drewna, skał i korzeni oraz ich mapy powierzchni.

Źródła, autorów i zmiany opisuje [CREDITS.md](../../CREDITS.md).

## Modele

Gra i testy korzystają z przetworzonych plików w `public/animals`. Żeby powtórzyć ich przygotowanie, zainstaluj zależności jak wyżej i w głównym katalogu wykonaj oba polecenia.

```sh
node tools/prepare-animals.mjs --all
node tools/art/animals.mjs
```

Pierwszy skrypt weryfikuje sumy kontrolne dziewięciu oryginałów i pobiera brakujące pliki do `.cache/animals`. Drugi sprawdza jeszcze raz lokalne kopie, zmniejsza mapy materiałów, dopisuje dwa lżejsze zestawy indeksów trójkątów na potrzeby dalszych planów, zachowuje autorstwo i zapisuje modele w `public/animals`. Pełna siatka, szkielet i klatki kluczowe pozostają dostępne. Kod w `src/render` modeluje anatomię, obciążenie kończyn i ruch w czasie gry.
