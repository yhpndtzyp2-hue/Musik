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
gültig und richtig ist, entscheidet eine Funktion in der Datenbank. Handys dürfen
Tabellen nur lesen, nie direkt beschreiben.

| Funktion | Zweck |
| --- | --- |
| `create_room` | Raum und eindeutigen Code anlegen |
| `join_room` | beitreten oder nach Abbruch zurückkehren |
| `start_game` | nur Host: Startkarten verteilen, erste Runde anlegen |
| `get_dj_song` | nur DJ der laufenden Runde: Link zum Song holen |
| `start_round` | nur DJ: Runde freigeben, Ratezeit beginnt |
| `submit_answer` | Position abgeben, genau eine Antwort pro Runde, nicht für den DJ |
| `close_round` | auswerten, sobald alle außer dem DJ geantwortet haben oder die Zeit um ist |
| `next_round` | DJ nach Musik-Modus bestimmen und nächsten Song ziehen, nach der letzten Runde das Spiel beenden |
| `claim_host` | Host übernehmen, wenn der bisherige weg ist |
| `heartbeat` | „ich bin noch da“ |
| `server_time` | Serverzeit, damit die Ratezeit auf allen Handys gleich läuft |

## Tabellen

- `rooms`: Code, Host, Status, Einstellungen (darunter Rundenzahl und Musik-Modus),
  aktuelle Runde
- `players`: Raum, Nutzer, Name, Farbe, Punkte, zuletzt gesehen
- `rounds`: Raum, Nummer, DJ, Status, Startzeit, Ende
- `answers`: Runde, Spieler, Position, Ergebnis; eindeutig pro Runde und Spieler
- `timeline_cards`: Karten in der Zeitleiste eines Spielers
- `songs`: Titel, Interpret, Jahr, Genre, Region (nicht lesbar für Handys)
- `song_sources`: Links zu einem Song je Streaming-Dienst, getrennt von den Metadaten
  (nicht lesbar für Handys)
- `round_secrets`: welcher Song in welcher Runde läuft (nicht lesbar für Handys)

`round_secrets` ist eine eigene Tabelle, weil Zugriffsregeln ganze Zeilen freigeben
und nicht einzelne Spalten. Stünde der Song in `rounds`, könnte man ihn vor der
Auflösung mitlesen. Titel und Jahr werden erst nach `close_round` ausgeliefert. Nur der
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
| Manipulation | Keine Schreibrechte, Auswertung nur auf dem Server |

## Besonderheiten am iPhone

- Beim Öffnen der Streaming-App pausiert iOS unsere App. Kommt der DJ zurück, lädt sie
  den Raumstand neu.
- Ein QR-Code öffnet Safari, nicht die installierte App. Beide haben getrennte
  Speicher. Der Beitritt muss deshalb ohne Installation vollständig funktionieren.
- Ziehen kollidiert leicht mit dem Scrollen. Deshalb zusätzlich: Lücke antippen, um
  den Song abzulegen.
- Abstände für Dynamic Island und Home-Balken einplanen.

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

Noch nicht getestet:

- Läuft die Musik weiter, wenn der DJ ins Spiel zurückwechselt?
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

- Name und visuelle Identität
- Streaming-Dienste, für die es Links gibt (Spotify, Apple Music oder beide)
- Rundenzahl: Vorschlag ist, nur Zahlen anzubieten, bei denen jeder gleich oft DJ ist
  (nur im Modus „DJ wechselt“)
- Gleichstand nach der letzten Runde: Vorschlag ist eine Stichrunde
- Songliste (vor Phase 5): Vorschlag ist, dass immer das Jahr der Erstveröffentlichung
  zählt, nicht das von Remaster oder Best-of
