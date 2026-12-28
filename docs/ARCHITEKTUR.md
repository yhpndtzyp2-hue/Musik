# Architektur

Stand: 28.12.2026, vom Besitzer freigegeben. Punkte unter „Noch offen“ entscheidet er
noch.

## Entscheidungen des Besitzers (28.12.2026)

- **Musik:** Pro Runde ist ein Spieler DJ. Er öffnet den Song in seiner eigenen
  Streaming-App und sieht dabei Titel und Jahr, deshalb rät er in dieser Runde nicht mit.
- **Zwei Musik-Modi:** Der Host wählt vor dem Spiel.
  - „DJ wechselt“: jede Runde ein anderer Spieler, die Musik kommt aus seinem Handy.
  - „Festes Musik-Handy“: ein Handy bleibt an der Box und öffnet jeden Song. Wer es
    bedient, rät im ganzen Spiel nicht mit und steht nicht in der Wertung.
- **Spielende:** Feste Rundenzahl, die der Host vor dem Start festlegt.
- **Gleiches Jahr:** Hat ein Song dasselbe Jahr wie eine liegende Karte, zählen beide
  Seiten der Karte als richtig.
- **Aussehen:** Richtung „Plattenkiste“, siehe Abschnitt Gestaltung.
- **Name:** Wird später entschieden, bis dahin Arbeitstitel „Musik“.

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
| `update_settings` | nur Host: Rundenzahl, Ratezeit, Musik-Modus |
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

Bei jeder Änderung schickt der Server eine kurze Live-Nachricht an den Raum, und die
Handys laden den Raumstand neu. Nur Mitspieler dürfen den Kanal ihres Raums hören,
senden darf kein Handy.

## Tabellen

Alle Tabellen liegen im Schema `private`, das von außen nicht erreichbar ist.

- `rooms`: Code, Host, Status, Einstellungen (darunter Rundenzahl und Musik-Modus),
  aktuelle Runde
- `players`: Raum, Nutzer, Name, Farbe, zuletzt gesehen, ab welcher Runde dabei; der
  Punktestand ist die Zahl der Karten
- `rounds`: Raum, Nummer, DJ, Status, Startzeit, Ende
- `answers`: Runde, Spieler, Position, Ergebnis; eindeutig pro Runde und Spieler
- `timeline_cards`: Karten in der Zeitleiste eines Spielers
- `songs`: Titel, Interpret, Jahr, Genre, Region
- `song_sources`: Links zu einem Song je Streaming-Dienst, getrennt von den Metadaten
- `round_secrets`: welcher Song in welcher Runde läuft
- `used_songs`: welche Songs in diesem Raum schon vorkamen

`round_secrets` ist eine eigene Tabelle, damit der Song nie versehentlich mit der Runde
ausgeliefert wird. Titel und Jahr werden erst nach `close_round` ausgeliefert. Nur der
DJ bekommt den Link vorher, über `get_dj_song`.

## Ablauf einer Runde

1. Der Server bestimmt den DJ und zieht einen Song, der in diesem Raum noch nicht lief.
2. Der DJ tippt auf „Song öffnen“. Seine Streaming-App geht auf, die Ratezeit beginnt.
3. Alle anderen hören zu, legen den Song in ihre Zeitleiste und bestätigen.
4. Haben alle außer dem DJ geantwortet oder ist die Zeit um, wertet der Server aus.
5. Alle sehen Auflösung, Punkte und den neuen Stand.
6. Nach der letzten Runde gewinnt, wer die meisten Karten hat.

Jedes Handy darf `close_round` anstoßen. Der Server prüft die Bedingung selbst, und
ein zweiter Aufruf ändert nichts.

## Schwierige Fälle

| Fall | Lösung |
| --- | --- |
| Verbindung bricht ab | Beim Zurückkommen den ganzen Raumstand neu laden |
| Wiederbeitritt | Anonyme Anmeldung bleibt im Browser gespeichert, Platz bleibt erhalten |
| Doppelte Antwort | Eindeutigkeit in der Datenbank, die erste Antwort zählt |
| Verspätete Antwort | Der Server vergleicht mit dem Rundenende und lehnt ab |
| Verspäteter Spieler | Kommt ab der nächsten Runde dazu, mit eigener Startkarte |
| Host weg | Nach Ausbleiben des Lebenszeichens übernimmt der am längsten anwesende Spieler |
| DJ ist in der Streaming-App | Sein Lebenszeichen fehlt so lange. Während seiner Runde gilt er nicht als weg, auch nicht als Host |
| Musik läuft nach der Runde weiter | Unsere App kann die Streaming-App nicht stoppen. Der DJ bekommt bei der Auflösung den Hinweis, die Musik zu pausieren |
| DJ kommt nicht zurück | Der Host kann die Runde abbrechen, der nächste Spieler wird DJ |
| Manipulation | Kein Zugriff auf Tabellen, Auswertung nur auf dem Server |

## Besonderheiten am iPhone

- Beim Öffnen der Streaming-App pausiert iOS unsere App. Kommt der DJ zurück, lädt sie
  den Raumstand neu.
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
- Supabase meldet 14 Hinweise „SECURITY DEFINER“. Das ist so gewollt: Es sind genau die
  Funktionen, die die App aufrufen darf, und jede prüft den Aufrufer selbst.
- Live-Nachrichten funktionieren mit dem echten Server (Test am 28.12.2026: ein neuer
  Mitspieler erscheint nach gut einer Sekunde). Fällt der Live-Kanal aus, fragen die
  Handys alle 4 Sekunden selbst nach.

## Audio

Entschieden: Der DJ der Runde öffnet den Song per Link in seiner eigenen Streaming-App.
Die Musik läuft nur auf seinem Handy oder dem Lautsprecher, mit dem es verbunden ist.
Ein gemeinsamer Tonstart auf allen Handys entfällt damit.

Das Öffnen der Links steckt in einem eigenen Baustein. So lässt sich die Quelle später
austauschen, ohne das Spiel zu ändern.

Recherchestand 27.12.2026:

- Apple (iTunes Search API): Hörproben nicht zur Unterhaltung erlaubt.
- Spotify: Entwicklerrichtlinie verbietet Spiele und Quizze. Zu einfachen Links ohne
  Programmierschnittstelle sagt sie nichts. Wir nutzen deshalb nur Links, nicht die
  Schnittstelle. Ausdrücklich erlaubt ist das damit nicht.
- Deezer: Hörproben vorhanden, Spiele ungeklärt, keine Lizenz erhältlich.
- Apple Music im Browser (MusicKit): braucht ein kostenpflichtiges Entwicklerkonto, ob
  Quizspiele erlaubt sind, ist ungeklärt. Nicht gewählt.

Test auf dem iPhone des Besitzers (28.12.2026, Safari, Spotify Premium): Die Spotify-App
öffnet sich mit dem richtigen Song, er startet von selbst. Sie zeigt Titel und Jahr.
Die Musik läuft weiter, wenn man zu Safari zurückwechselt.

Noch nicht getestet:

- Spotify ohne Premium
- Apple Music
- Start vom Home-Bildschirm statt aus Safari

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
- **Bedienung:** Pfeile oder Tippen auf eine Stelle in der Kiste. Ziehen folgt in Phase 5.
- Farben und Abstände stehen zentral in `src/index.css`.

## Geplante Ordner

```
src/
  app/          Start, Navigation
  screens/      Startseite, Beitritt, Lobby, Runde, Auswertung, Ergebnis
  components/   Karten, Zeitleiste, Knöpfe
  game/         Zustand, Serverzeit, Realtime
  audio/        Song-Links in der Streaming-App öffnen
  lib/          Supabase-Zugang
supabase/
  migrations/   Tabellen, Zugriffsregeln, Funktionen
tests/          Spielregeln und Abläufe
docs/           Architektur und Fahrplan
```

## Noch offen

- Name (bis dahin Arbeitstitel „Musik“)
- Streaming-Dienste, für die es Links gibt (Spotify, Apple Music oder beide)
- Rundenzahl: Vorschlag ist, nur Zahlen anzubieten, bei denen jeder gleich oft DJ ist
  (nur im Modus „DJ wechselt“)
- Gleichstand nach der letzten Runde: Vorschlag ist eine Stichrunde. Bis dahin gewinnen
  alle mit den meisten Karten gemeinsam
- Songliste (vor Phase 5): Vorschlag ist, dass immer das Jahr der Erstveröffentlichung
  zählt, nicht das von Remaster oder Best-of
