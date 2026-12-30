# Architektur

Stand: 30.12.2026, vom Besitzer freigegeben. Punkte unter „Noch offen“ entscheidet er
noch.

## Entscheidungen des Besitzers (28. bis 30.12.2026)

- **Musik:** Pro Runde ist ein Spieler DJ. Der Song läuft als YouTube-Video in unserer
  App, nur auf seinem Handy und ohne Abo. Er sieht dabei Titel und Jahr, deshalb rät er
  in dieser Runde nicht mit.
- **Songliste:** Überwiegend internationale Hits quer durch die Stile, auch Hip-Hop, dazu
  einige bekannte deutsche Songs. Jahre 1900 bis heute, mehrere Songs pro Jahr erlaubt.
  400 bis 500 Songs, und zwar nur Hits, die man wirklich kennt.
- **Musikrichtungen:** Vor dem Spiel wählt der Host, welche Musik läuft: „Bunt gemischt“
  (die 500 Songs), „Deutschrap“ von 2010 bis 2026, „Hip-Hop und Rap auf Englisch“ ab 1980
  oder „Arabisch“ ab 1984. Außer der bunten Mischung lassen sich alle zusammen wählen.
- **Zwei Musik-Modi:** Der Host wählt vor dem Spiel.
  - „DJ wechselt“: jede Runde ein anderer Spieler, die Musik kommt aus seinem Handy.
  - „Festes Musik-Handy“: ein Handy bleibt an der Box und spielt jeden Song. Wer es
    bedient, rät im ganzen Spiel nicht mit und steht nicht in der Wertung.
- **Spieltisch als zweite Spielart:** Ein Tablet liegt in der Mitte, ein weiteres Handy
  spielt nur die Musik. Jede Person hat einen eigenen, zu ihr gedrehten Bereich. Reihum
  ordnet ein, wer dran ist, von links alt nach rechts neu.
- **Spielende:** Der Host wählt. Entweder eine feste Rundenzahl, oder es gewinnt, wer
  zuerst eine Reihe aus zehn Karten hat (Zahl einstellbar, die Startkarte zählt mit).
- **Pause:** Jeder im Raum kann das Spiel anhalten und weiterlaufen lassen.
- **Gleiches Jahr:** Hat ein Song dasselbe Jahr wie eine liegende Karte, zählen beide
  Seiten der Karte als richtig.
- **Zugang:** Die Seite ist privat. Rein kommt nur, wen der Besitzer einzeln erlaubt.
- **Aussehen:** Richtung „Plattenkiste“, siehe Abschnitt Gestaltung.
- **Name:** GROOVIQ. Die beiden O im Schriftzug sind Schallplatten.

## Bausteine

| Aufgabe | Technik |
| --- | --- |
| Oberfläche | React, TypeScript, Vite, Tailwind CSS |
| Installierbar auf dem iPhone | Progressive Web App |
| Datenbank und Spielregeln | Supabase (PostgreSQL) |
| Live-Aktualisierung | Supabase Realtime |
| Anmeldung | Anonyme Supabase-Anmeldung, nur ein Spielername |
| Hosting | Vercel, live aus `main`, Zwischenstände aus den anderen Zweigen |

## Grundprinzip: Der Server entscheidet

Das Handy zeigt an und schickt Wünsche („ich lege den Song an Position 3“). Ob das
gültig und richtig ist, entscheidet eine Funktion in der Datenbank. Handys haben auf
keine Tabelle Zugriff, auch nicht lesend. Sie rufen nur diese Funktionen auf:

| Funktion | Zweck |
| --- | --- |
| `create_room` | Raum und eindeutigen Code anlegen, alte Räume nach 2 Tagen aufräumen |
| `join_room` | beitreten oder nach Abbruch zurückkehren |
| `leave_room` | Raum verlassen, Host und DJ werden bei Bedarf neu bestimmt |
| `get_room_state` | der ganze Raumstand, soweit ihn dieser Spieler sehen darf |
| `update_settings` | nur Host: Rundenzahl, Ratezeit, Musik-Modus, Musikrichtungen |
| `start_game` | nur Host: Startkarten verteilen, erste Runde anlegen, auch für eine Revanche |
| `get_dj_song` | nur DJ der laufenden Runde: Link zum Song holen |
| `start_round` | nur DJ: Runde freigeben, Ratezeit beginnt |
| `submit_answer` | Position abgeben, genau eine Antwort pro Runde, nicht für den DJ |
| `close_round` | auswerten, sobald alle außer dem DJ geantwortet haben oder die Zeit um ist |
| `next_round` | DJ nach Musik-Modus bestimmen und nächsten Song ziehen, nach der letzten Runde das Spiel beenden |
| `skip_round` | nur Host: hängende Runde mit neuem DJ und neuem Song neu beginnen |
| `claim_host` | Host übergeben, wenn der bisherige seit 45 Sekunden weg ist |
| `heartbeat` | „ich bin noch da“, beendet nebenbei abgelaufene Runden |
| `server_time` | Serverzeit, damit die Ratezeit auf allen Handys gleich läuft |

Dazu kommen `create_table`, `join_table` und `start_table` für den Spieltisch,
`pause_game` und `resume_game` für die Pause, `replace_song` für einen anderen Song sowie
die Funktionen aus den Abschnitten Zugang und Songliste.

Bei jeder Änderung schickt der Server eine kurze Live-Nachricht an den Raum, und die
Handys laden den Raumstand neu. Nur Mitspieler dürfen den Kanal ihres Raums hören,
senden darf kein Handy.

## Tabellen

Alle Tabellen liegen im Schema `private`, das von außen nicht erreichbar ist.

- `rooms`: Code, Spielart (Handys oder Tisch), Host, Status, Einstellungen (darunter
  Rundenzahl, Kartenziel, Musik-Modus und Musikrichtungen), aktuelle Runde, seit wann und
  von wem angehalten
- `players`: Raum, Nutzer, Name, Farbe, zuletzt gesehen, ab welcher Runde dabei; der
  Punktestand ist die Zahl der Karten
- `rounds`: Raum, Nummer, DJ, am Tisch wer dran ist, Status, Startzeit, Ende
- `answers`: Runde, Spieler, Position, Ergebnis; eindeutig pro Runde und Spieler
- `timeline_cards`: Karten in der Zeitleiste eines Spielers
- `songs`: Titel, Interpret, Jahr, Genre, Region, Musikrichtungen
- `categories`: die wählbaren Musikrichtungen mit Titel und Reihenfolge
- `song_sources`: Link zum YouTube-Video, getrennt von den Metadaten, dazu wie oft ein DJ
  gemeldet hat, dass es nicht läuft. Andere Dienste sind möglich, aber nicht befüllt
- `song_checks`: ob das Video eines Songs läuft oder gesperrt ist
- `round_secrets`: welcher Song in welcher Runde läuft
- `used_songs`: welche Songs in diesem Raum schon vorkamen und wann zuletzt
- `door`: eine Zeile mit dem verschlüsselten Passwort des Besitzers
- `access`: ein Eintrag je Gerät mit Name, Stand (wartet, erlaubt, abgelehnt) und letztem Besuch
- `wrong_passwords`: Fehlversuche der letzten Stunde

`round_secrets` ist eine eigene Tabelle, damit der Song nie versehentlich mit der Runde
ausgeliefert wird. Titel und Jahr werden erst nach `close_round` ausgeliefert. Nur der
DJ bekommt den Link vorher, über `get_dj_song`.

## Ablauf einer Runde

1. Der Server bestimmt den DJ und zieht einen Song aus den gewählten Musikrichtungen, der
   in diesem Raum noch nicht lief. Waren alle schon dran, kommt der, der am längsten her ist
   und in keiner Reihe liegt.
2. Der DJ startet das Video in unserer App. Sobald es wirklich spielt, beginnt die
   Ratezeit. Läuft es nicht, holt „Anderen Song nehmen“ einen neuen Song.
3. Alle anderen hören zu, legen den Song in ihre Zeitleiste und bestätigen.
4. Haben alle außer dem DJ geantwortet oder ist die Zeit um, wertet der Server aus.
5. Alle sehen Auflösung, Punkte und den neuen Stand.
6. Nach der letzten Runde gewinnt, wer die meisten Karten hat.

Jedes Handy darf `close_round` anstoßen. Der Server prüft die Bedingung selbst, und
ein zweiter Aufruf ändert nichts.

## Pause

- Der Knopf „Pause“ steht im laufenden Spiel auf jedem Gerät. Anhalten und weiterspielen
  darf jeder im Raum.
- In der Pause (`rooms.paused_at`) wertet der Server nichts aus und nimmt keine Antworten
  an. Beim Weiterspielen verschiebt er das Ende der Runde um die Länge der Pause.
- Die Musik hält an und läuft danach weiter. Lässt das Handy das nicht von selbst zu,
  erscheint ein Hinweis.
- Beim DJ und am Musik-Handy bleibt das Video sichtbar, denn YouTube verbietet, etwas
  darüberzulegen. Alle anderen sehen ein Pausenbild statt ihrer Kiste.
- Am Tablet ersetzt die Pause das frühere Menü: Dort gibt es auch einen anderen Song, das
  Musik-Handy und „Tisch schließen“. Ein anderer Song beendet die Pause.
- Der Host wechselt in der Pause nicht, auch wenn sein Handy einschläft.

## Spieltisch

- Ein Tisch ist ein Raum mit `kind = 'tisch'`. Das Tablet ist der Host (`create_table`).
  Das Musik-Handy verbindet sich über `/musik?code=…` (`join_table`). Verbindet sich ein
  zweites, ersetzt es das erste, auch mitten im Spiel.
- Die Plätze sind Einträge in `players` mit `seat`, im Uhrzeigersinn ab unten. Sie haben
  kein eigenes Gerät. Das Tablet antwortet für die Person, die dran ist.
- Jeder Zug ist eine eigene Zeile in `rounds` mit `turn_id`. Wer beginnt, wird ausgelost.
  Eine angezeigte Runde ist vorbei, wenn alle einmal dran waren.
- Mit Kartenziel endet das Spiel sofort, wenn jemand genug Karten hat.
- Geht das Tablet, ist der Tisch weg. Fehlt das Musik-Handy, wartet er auf ein neues.
- `src/table/layout.ts` rechnet aus, wo welcher Platz liegt (2 bis 8 Personen). Gezeichnet
  ist der Tisch für 1180 × 820 Punkte und wird auf andere Tablets skaliert. Hochkant liegt
  er quer.
- Der Player auf dem Musik-Handy bleibt das ganze Spiel über derselbe. Nach dem ersten
  Tippen auf Play sollten die nächsten Songs dort von selbst starten. Auf einem echten
  iPhone ist das noch nicht geprüft. Klappt es nicht, erscheint ein Hinweis.

## Zugang

- Solange kein Passwort festgelegt ist, steht die Seite allen offen. Danach sehen Fremde
  nur die Tür (`src/screens/Door.tsx`).
- Wer rein will, gibt seinen Namen ein (`request_access`). Der Besitzer sieht die Anfrage
  auf jeder Seite der App und entscheidet (`decide_access`). Die Seite des Gastes geht
  danach von selbst weiter, auch ein eingescannter QR-Code bleibt gültig.
- Gäste brauchen kein Passwort. Nur der Besitzer hat eines und meldet sich damit unter
  `/besitzer` auf jedem seiner Geräte einmal an (`become_owner`).
- Entscheidend ist der Server: Jede Spielfunktion fragt über `private.me()`, wer sie
  aufruft, und weist Geräte ohne Zugang ab. Ein Test prüft das für alle Funktionen, auch
  für künftige. Die Tür in der App ist nur die Anzeige dazu.
- Wird jemand gesperrt, fliegt er auch aus seinem Raum.
- Der Zugang gilt je Gerät und Browser. Safari löscht Gespeichertes nach sieben Tagen ohne
  Besuch, dann muss man neu anfragen. Vom Home-Bildschirm aus passiert das nicht.
- Nach 10 falschen Passwörtern ist ein Gerät eine Stunde gesperrt, bei 100 insgesamt alle.
- Anfragen verfallen nach 7 Tagen, unbenutzte Zugänge nach 90 Tagen.
- Erste Einrichtung oder Passwort vergessen: In der Datenbank liefert
  `select private.new_setup_code();` einen Einmal-Code für `/besitzer`, drei Tage gültig.

## Schwierige Fälle

| Fall | Lösung |
| --- | --- |
| Verbindung bricht ab | Beim Zurückkommen den ganzen Raumstand neu laden |
| Wiederbeitritt | Anonyme Anmeldung bleibt im Browser gespeichert, Platz bleibt erhalten |
| Doppelte Antwort | Eindeutigkeit in der Datenbank, die erste Antwort zählt |
| Verspätete Antwort | Der Server vergleicht mit dem Rundenende und lehnt ab |
| Verspäteter Spieler | Kommt ab der nächsten Runde dazu, mit eigener Startkarte |
| Host weg | Nach Ausbleiben des Lebenszeichens übernimmt der am längsten anwesende Spieler |
| DJ verlässt die App | Das Video hält an, sein Lebenszeichen fehlt. Während seiner Runde gilt er nicht als weg, auch nicht als Host |
| Video gesperrt oder gelöscht | Die App nimmt von selbst einen anderen Song (`replace_song`), abgegebene Antworten der Runde verfallen. Nach drei Fehlversuchen fragt sie den DJ |
| DJ kommt nicht zurück | Der Host kann die Runde abbrechen, der nächste Spieler wird DJ |
| Manipulation | Kein Zugriff auf Tabellen, Auswertung nur auf dem Server |
| Fremde auf der Seite | Sehen nur die Tür, der Server weist jede Spielfunktion ab |

## Besonderheiten am iPhone

- Wechselt jemand in eine andere App, pausiert iOS unsere App. Beim Zurückkommen lädt
  sie den Raumstand neu. Der DJ muss die App während des Songs offen lassen.
- Ein QR-Code öffnet Safari, nicht die installierte App. Beide haben getrennte
  Speicher. Der Beitritt muss deshalb ohne Installation vollständig funktionieren.
- Ziehen kollidiert leicht mit dem Scrollen. Deshalb zusätzlich: Lücke antippen, um
  den Song abzulegen.
- Abstände für Dynamic Island und Home-Balken einplanen.

## Supabase

- Projekt „Musik“, Kennung `rqeqxiddmbkzasyfgxjk`, Standort Frankfurt, kostenloser Tarif.
- Der Aufbau steht in `supabase/migrations/`. Änderungen kommen immer als neue Datei
  dazu, bestehende Dateien bleiben unverändert.
- `npm test` baut die Datenbank lokal nach und spielt alle Regeln durch.
- Voreingestellt sind 12 Runden, 45 Sekunden Ratezeit und höchstens 16 Spieler.
- Supabase meldet Hinweise „SECURITY DEFINER“. Das ist so gewollt: Es sind genau die
  Funktionen, die die App aufrufen darf, und jede prüft den Aufrufer selbst.
- Live-Nachrichten funktionieren mit dem echten Server (Test am 28.12.2026: ein neuer
  Mitspieler erscheint nach gut einer Sekunde). Fällt der Live-Kanal aus, fragen die
  Handys alle 4 Sekunden selbst nach.

## Audio

Entschieden am 28.12.2026: Der Song läuft im YouTube-Player in unserer App, nur auf dem
Handy des DJs. Das kostet nichts und braucht kein Abo. Vorher war geplant, den Song in
der Streaming-App des DJs zu öffnen (mit Spotify Premium getestet, funktioniert).

Regeln von YouTube, an die sich die App hält:

- Der Player bleibt sichtbar, mindestens 200 × 200 Pixel, ohne etwas darüber. Nur Ton ist
  nicht erlaubt, Abspielen im Hintergrund auch nicht.
- Vor dem ersten Video stimmt der DJ zu. Der Hinweis verlinkt die Bedingungen von YouTube.
- YouTube kann Werbung zeigen.
- Musikquizze sind in den Regeln weder ausdrücklich erlaubt noch verboten.

Der Player steckt in `src/audio/youtube.ts`, damit sich die Quelle austauschen lässt.
Die Seite `/player-test#KENNUNG,KENNUNG` prüft einzelne Videos. Im Browser von Claude
hält YouTube die Zugriffe für einen Bot, dort lässt sich das Abspielen nicht prüfen.

Nicht gewählt (Recherche 27.12.2026):

- Apple (iTunes Search API): Hörproben nicht zur Unterhaltung erlaubt.
- Spotify: Entwicklerrichtlinie verbietet Spiele und Quizze.
- Deezer: Hörproben vorhanden, Spiele ungeklärt, keine Lizenz erhältlich.
- Apple Music im Browser (MusicKit): braucht ein kostenpflichtiges Entwicklerkonto.

## Songliste

Stand 30.12.2026: 1332 Songs. 500 davon gehören zur bunten Mischung: von 1908 bis 2026,
darunter 37 deutsche, 55 Hip-Hop und 18 aus der Zeit vor 1960. Die übrigen 832 stehen nur in
den anderen Richtungen. Die Liste steht nur in der Datenbank (`private.songs`,
`private.song_sources`). 6 weitere Songs sind ausgeschaltet (`active = false`), weil ihr
Video auf dem iPhone nicht läuft.

- Es zählt das Jahr der ersten Veröffentlichung dieser Fassung, nicht das von Remaster
  oder Best-of. Kam ein Song zuerst auf einem Album heraus, zählt das Jahr des Albums.
- Bei jedem Video ist geprüft, dass es existiert und Titel und Interpret stimmen. Ob es
  sich in der App abspielen lässt, zeigt erst das echte Handy.
- **Gesperrte Videos:** Manche Rechteinhaber erlauben ihre Videos nicht in Deutschland oder
  nicht auf fremden Seiten. Das merkt nur ein Gerät hier vor Ort. Meldet der Player eine
  Sperre (100, 101, 150), nimmt die App von selbst einen anderen Song, höchstens dreimal
  hintereinander. Der Server merkt sich das Video und zieht es nie wieder.
- **Alle prüfen:** Unter `/besitzer/lieder` spielt das Handy des Besitzers jedes Video kurz
  und stumm an (`song_check`, `report_song`, `recheck_songs`). Gesperrte bekommen einen
  zweiten Versuch über www.youtube.com, um zu sehen, ob es an der datensparsamen Adresse
  liegt (`plain_ok`). Bekommt ein Song ein anderes Video, gilt er wieder als ungeprüft.
  Stand 30.12.2026: 1312 Songs liefen auf dem iPhone des Besitzers. Die 20 zuletzt
  ergänzten von George Wassouf sind dort noch nicht geprüft.
- **Gesperrte noch mal prüfen:** Dabei zählt jeder Fehler sofort. Beim normalen Durchgang
  gelten 8 Fehler am Stück als Störung bei YouTube und werden nicht gespeichert.
- Neue Songs brauchen Titel, Interpret, Jahr, Genre, Region und ein YouTube-Video vom
  Kanal des Künstlers oder seiner Plattenfirma.
- Beginnt ein Video mit einer langen Filmszene oder einem langen Vorspiel, steht die
  Startzeit im Link (`&t=40s`).
- **Startzeit auf dem iPhone:** Sagt man dem Player gleich beim Laden, dass er in der Mitte
  beginnen soll, bleibt er auf dem iPhone hängen (vom Besitzer gemeldet, 30.12.2026).
  Deshalb läuft jeder Song vorne an und springt nach einem Augenblick
  (`src/audio/songStart.ts`). Hängt der Sprung drei Sekunden, versucht es die App 4 und dann
  10 Sekunden weiter vorne.
- Als gestartet gilt ein Song, sobald er wirklich weiterläuft, egal an welcher Stelle. Spult
  jemand am Handy von Hand, geht es am Tisch deshalb sofort weiter.

### Musikrichtungen

- Welche es gibt, steht in `private.categories`, die App zeigt sie samt Zahl und Jahren der
  Songs von selbst an. Für eine neue Richtung reichen eine Zeile dort und passende Songs.
- Ein Song kann zu mehreren gehören (`songs.categories`). Zur bunten Mischung (`mix`) gehören
  nur die 500 Songs von oben, die neuen stehen allein in ihrer Richtung.
- Deutschrap hat 354 Songs von 2010 bis 2026: 350 stehen nur dort, 4 auch in der bunten
  Mischung. Hip-Hop und Rap auf Englisch hat 210 Songs, 161 nur dort und 49 auch in der
  bunten Mischung.
- Arabisch hat 321 Songs von 1984 bis 2026, alle nur dort: gut die Hälfte aus der Levante,
  knapp ein Drittel aus Ägypten, der Rest aus dem Irak, vom Golf und aus Nordafrika.
  Höchstens 12 je Star, nur von George Wassouf auf Wunsch des Besitzers 28. Keine religiösen
  Lieder und keine Kinderlieder, Titel in lateinischer Schrift.
- Arabische Jahreszahlen sind im Netz oft falsch. Jedes Jahr ist deshalb belegt, durch
  Wikipedia, Albumjahr, Plattenfirma oder das Datum des offiziellen Videos. Songs mit
  unklarem Jahr fehlen, auch bekannte.
- Bei jedem dieser Videos ist geprüft, dass Titel und Interpret stimmen und dass es vom Kanal
  des Künstlers, seines Labels, einer Premieren-Seite oder von YouTube Music stammt.
- Reichen die Songs für die eingestellten Runden nicht, startet das Spiel nicht und sagt das.
- Am Tablet merkt sich die App die Auswahl, im Raum mit Handys gilt immer zuerst die bunte
  Mischung.

## Kostenlose Tarife

Geprüft am 28.12.2026, für das Spiel ausreichend:

- Supabase: 500 MB Datenbank, 200 gleichzeitige Verbindungen, 2 aktive Projekte. Nach
  einer Woche ohne Nutzung pausiert das Projekt und muss vor dem Spielen geweckt werden.
- Supabase, anonyme Anmeldung: 30 neue Anmeldungen pro Stunde und Internetanschluss. Der
  Wert ist einstellbar und wichtig, wenn viele Gäste im selben WLAN sind.
- Vercel: 100 GB Datenverkehr im Monat, nur private oder nicht kommerzielle Nutzung.

## Gestaltung

Richtung „Plattenkiste“: Die Zeitleiste ist eine Kiste voller Plattenhüllen, oben alt,
unten neu.

- **Farben:** Kistenblau als Grund, Gelb für den wichtigsten Knopf. Jedes Jahrzehnt hat
  eine eigene Hüllenfarbe (`src/game/timeline.ts`), jede Kombination ist gut lesbar.
- **Unbekannter Song:** neutrale Hülle aus Packpapier, damit die Farbe nichts verrät.
- **Schrift:** Archivo, für Jahreszahlen und Titel breit und fett. Sie liegt im Projekt,
  es wird nichts von Google geladen.
- **Bedienung:** Ziehen, Pfeile oder Tippen auf eine Stelle in der Kiste.
- Farben und Abstände stehen zentral in `src/index.css`.

## Geplante Ordner

```
src/
  access/       Zugang: Anfragen, Übersicht und Passwort des Besitzers
  app/          Start, Navigation
  screens/      Startseite, Beitritt, Lobby, Runde, Auswertung, Ergebnis
  components/   Karten, Zeitleiste, Knöpfe
  game/         Zustand, Serverzeit, Realtime
  audio/        YouTube-Player
  table/        Spieltisch: Aufbau, Plätze, Tischansicht
  lib/          Verbindung zu Supabase
supabase/
  migrations/   Tabellen, Zugriffsregeln, Funktionen
tests/          Spielregeln und Abläufe
docs/           Architektur und Fahrplan
```

## Noch offen

- Datenschutzseite und Impressum: nötig, bevor das Spiel über den Freundeskreis hinaus
  verteilt wird
- Rundenzahl: Vorschlag ist, nur Zahlen anzubieten, bei denen jeder gleich oft DJ ist
  (nur im Modus „DJ wechselt“)
- Gleichstand nach der letzten Runde: Vorschlag ist eine Stichrunde. Bis dahin gewinnen
  alle mit den meisten Karten gemeinsam
