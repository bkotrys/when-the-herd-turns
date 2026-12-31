# When the Herd Turns

Wchodzisz do rzeki jako tyranozaur. Po drugiej stronie brodu triceratops opuszcza rogi. Przytrzymaj **Q**, spójrz na obrońcę i puść klawisz. Teraz to na Ciebie biegnie drapieżnik, którego przed chwilą prowadziłeś.

Jednoosobowa gra 3D na komputer. W tej samej dolinie możesz przejąć dowolnego żywego dinozaura lub pteranodona, podążyć za stadem albo obserwować zwierzęta z powietrza. Każde zachowuje położenie, rozpęd, kondycję i pamięć o zagrożeniach.

## Jak zagrać

Użyj Node.js 24 lub 26, npm i Chrome z akceleracją graficzną oraz WebGL 2. Po pobraniu repozytorium wykonaj w jego głównym katalogu

```sh
npm ci
npm run dev
```

Otwórz adres podany przez Vite, zwykle [127.0.0.1:5173](http://127.0.0.1:5173/). Przy kolejnych uruchomieniach wystarczy `npm run dev`. Modele, materiały i dźwięk są już w repozytorium. Podczas gry przeglądarka pobiera je z lokalnego serwera.

Od pierwszego kadru możesz się poruszać. Pierwsze naciśnięcie klawisza lub kliknięcie włącza dźwięk. Kliknij, aby przejąć mysz. Jeśli przeglądarka na to nie pozwala, przeciągaj obraz i używaj **B** do akcji. U dołu ekranu znajdziesz jeden rząd skrótów. Przy wodzie lub pokarmie pojawia się **E**. Wciśnij **H** lub kliknij **Pomoc**, aby otworzyć instrukcję dla aktualnego zwierzęcia. Przytrzymaj **H**, żeby tylko zerknąć. **I** ukrywa pasek i zapamiętuje wybór w tej przeglądarce. Odświeżenie strony rozpoczyna nową rozgrywkę.

### Pierwsza minuta nad rzeką

1. **Zmień stronę.** Zaraz po starcie biegnij przez około półtorej sekundy prosto na stado, trzymając **W + Shift**. Zatrzymaj się, gdy dorosły triceratops obróci się ku Tobie. Przytrzymaj **Q**. Kółko pokazuje wybranego osobnika. Puść **Q** nad obrońcą.
2. **Osłoń młode.** Przytrzymaj **B**, a gdy drapieżnik zbliży się do wody, puść, by ruszyć z opuszczonymi rogami. Cienka kreska pod **B** pokazuje siłę szarży. Zbyt wczesna szarża może minąć cel. Po starciu użyj **R**, żeby przywołać młode. Możesz też przytrzymać **F**, a potem nacisnąć **V**, żeby między rogami wypatrzyć odcisk stopy tyranozaura.
3. **Spójrz z góry.** Naciśnij **5**, wznoś się spacją i skręć nad rzekę. Wróć przez **1** lub wybierz dawnego łowcę za pomocą **Q**. Ślady na brzegu pozostaną, dopóki nie zatrze ich woda albo deszcz.

Gdy tyranozaur lub triceratops wyczuje świeży trop, przytrzymaj **F + H**, żeby sprawdzić, czyj to ślad. Przytrzymując prawy przycisk myszy, możesz samodzielnie obrócić kamerę.

Spróbuj też podejść po cichu z **X**. Jeśli zaczekasz, stado samo ruszy ku drzewom. Dalej w górę rzeki znajdziesz kamienisty bród i wodospad. W dół nurtu mokradła przechodzą w lagunę.

## Sterowanie

| Klawisz | Działanie |
| --- | --- |
| **W S** · **A D** | Do przodu i do tyłu · skręcanie |
| Mysz · prawy przycisk · kółko | Rozglądanie · niezależny obrót kamery · odległość |
| **Shift** · **X** · **F** | Wysiłek · skradanie · skupienie na odgłosach, zapachach i śladach |
| Lewy przycisk lub **B** | Akcja gatunku. Pierwsze kliknięcie przechwytujące mysz jest bezpieczne |
| **E** · **R** | Sięgnij po pokarm, napij się lub doglądaj gniazda w zasięgu · zawołaj |
| **1–9** · **Q** | Najbliższy przedstawiciel gatunku, ponownie kolejny · przejęcie wybranego osobnika po puszczeniu |
| **V** | Widok z oczu lub zza zwierzęcia |
| **O** | Oddaj sterowanie zwierzęciu. W obserwacji **V** przełącza śledzenie i swobodny lot. **O** przywraca sterowanie, **Q** pozwala przejąć inne zwierzę. W swobodnym locie klawisze gatunków szukają osobnika najbliżej kamery |
| **Spacja** · **C** | Start i wznoszenie · opadanie i lądowanie. Działają też w locie obserwatora |
| **M** · **P** | Przetrwanie · niezależny tryb spokojny |
| **H** · **I** | Instrukcja i stan zwierzęcia (także podczas pauzy) · włącz lub ukryj pasek skrótów |
| **K** · **Esc** | Dźwięk · zamknij instrukcję lub wstrzymaj grę i zwolnij mysz |

Gra zaczyna się w trybie eksploracji. Zwierzęta polują, a głód i pragnienie nie odbierają graczowi zdrowia. W przetrwaniu szukaj wody i jedzenia, odpoczywaj i uważaj na urazy. Po śmierci kamera podąży za żywym zwierzęciem. Przejmij je przez **O**. Tryb spokojny wstrzymuje ataki, obrażenia i skutki głodu, zachowując dotychczasowe wydarzenia. Gra respektuje systemowe ustawienie ograniczenia ruchu kamery przy zmianie zwierzęcia.

## Dziewięć perspektyw

| Klawisz | Zwierzę | Co wypróbować |
| --- | --- | --- |
| **1** | Tyranozaur | Wyprzedź uciekającą zdobycz. Zacznij ugryzienie przed kontaktem. Podejdź do tuszy i użyj **E** |
| **2** | Triceratops | Krótkie uderzenie rogami albo obrona i szarża po przytrzymaniu **B**. Jedz niskie paprocie |
| **3** | Welociraptor | Zatrzymaj się pod liśćmi. Nasłuchuj z **F**, skocz na drobnego ssaka, potem użyj **E** |
| **4** | Brachiozaur | Sięgnij po gałąź przed pyskiem za pomocą **E**. Obróć się i zamachnij ogonem |
| **5** | Pteranodon | Szukaj prądów wznoszących nad jasnymi zboczami. Zniż lot klawiszem **C** i chwyć rybę za pomocą **B** |
| **6** | Ankylozaur | Obserwuj tył z **F**, przytrzymaj **B**, aby osłonić się pancerzem, i puść przy przeciwniku |
| **7** | Parazaurolof | Przywołaj młode przez **R** lub zwołaj rodzinę długim głosem przez **B**. Poczekaj na odpowiedzi zza wody |
| **8** | Stegozaur | Spójrz wzdłuż ogona z **F** i wyprzedź ruch napastnika uderzeniem kolców |
| **9** | Spinozaur | Na brzegu śledź ryby z **F** i zanurz pysk przez **B**. Na suchym lądzie ten sam przycisk uruchamia cios łapą |

To wyobrażona dolina mezozoiczna. Łączy zwierzęta z różnych epok i kontynentów. Zachowania społeczne, głosy i kolory są interpretacją artystyczną. Potyczki korzystają z uproszczonych brył kontaktu. Przy ciasnych zwrotach i blisko roślin mogą zdarzyć się przenikające się fragmenty modeli.

## Światło, obraz i wydajność

Zwróć uwagę na światło pod koronami, na ślady stóp na mokrym brzegu i na odbicie nóg przechodzących przez nurt. Ta sama panorama HDR oświetla skórę, ziemię, roślinność i wodę. Chmury przesłaniają słońce, a przestrzenna mapa prześwitów uwzględnia korony, głazy i zbocza. Fakturę i połysk powierzchni zmieniają mapy normalnych i szorstkości. Z bliska widać zagłębienia kory, kamyki wystające z błota i podniesione krawędzie tropów. Powietrze nad wodą i mgła w oddali rozpraszają światło inaczej.

Wznieś się pteranodonem nad dolinę o świcie. W stronę słońca grzbiety rozjaśniają się złociście, a z przeciwnej strony widać chłodniejszą mgłę. Barwa nieba, światła na zwierzętach i odbić zmienia się wraz z wysokością słońca. Nocą dolinę oświetla księżyc.

Obejrzyj z dołu pteranodona przelatującego na tle słońca. Przez błonę skrzydła prześwituje światło, które słabnie przy włóknach i naczyniach. Gra uwzględnia grubość modelu i cień rzucany przez ciało. U dużych zwierząt światło przesuwa się po mięśniach także podczas wdechu i obciążania nogi.

Rzeka korzysta z osobnego widoku odbitego, załamania światła i pochłaniania zależnego od głębokości. Na lśniącej skórze, mokrej skale i w kałużach gra szuka lokalnego odbicia w obrazie kamery. Gdy obiekt znika z kadru, pozostaje przybliżenie z panoramy HDR. Przy dwóch najwyższych poziomach jakości bliskie powierzchnie dodatkowo odbijają na siebie rozproszone światło. To przybliżenie uwzględnia kolor materiałów, ich ułożenie i odległość w aktualnym kadrze. Efekty liczone są w czasie rzeczywistym w WebGL 2.

Gra śledzi ruch kamery, kości, skrzydeł, liści i powierzchni wody, żeby wygładzać krawędzie między klatkami. Krótkie rozmycie ruchu wyłącza się na czas zmiany ciała. Jeśli wolisz ostrzejszy ruch, włącz ograniczenie ruchu w ustawieniach systemu i odśwież grę. Ekspozycja dostosowuje się stopniowo. Delikatna poświata powstaje z jasnych partii obrazu przed odwzorowaniem barw ACES.

Gra wymaga WebGL 2 z obsługą buforów HDR. Do gry w 1920 × 1080 zalecana jest akceleracja sprzętowa. Gra dobiera poziom szczegółów do rzeczywistego czasu klatek. Najpierw zmniejsza zasięg detali oraz rozdzielczość cieni i odbić, później rozdzielczość całego obrazu. Na słabszej karcie ogranicza też lokalne odbicia i krótkie cienie. Zachowuje ruch i wygląd sterowanego zwierzęcia, krok symulacji oraz reguły walki.

Jeżeli przeglądarka chwilowo utraci dostęp do grafiki, gra zatrzyma czas. Gdy obraz wróci, naciśnij **Esc** lub rusz się, żeby kontynuować. Jeśli przeglądarka nie przywróci obrazu, dostępne będzie ręczne wczytanie gry od początku. Zamknięcie lub ponowne wczytanie karty rozpoczyna nową sesję.

## Budowa i weryfikacja

```sh
npm test
npm run build
npm run preview
```

`npm run build` sprawdza typy i tworzy katalog `dist`. Serwer podglądu podaje adres gotowej wersji. Plików gry nie należy otwierać przez `file://`.

- [Scenariusze testowe i pomiary](tools/QA.md)
- [Przygotowanie modeli i materiałów od podstaw](tools/art/README.md)
- [Autorzy, licencje, adaptacje i odniesienia do paleontologii](CREDITS.md)
- [Informacje o bibliotekach](THIRD_PARTY.md) · [Oryginalny opis produkcji](PROMPT.md)
