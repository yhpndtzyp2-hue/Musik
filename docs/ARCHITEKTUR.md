# Architektur

Stand: Entwurf aus Phase 1. Punkte unter „Noch offen“ entscheidet der Besitzer.

## Bausteine

| Aufgabe | Technik |
| --- | --- |
| Oberfläche | React, TypeScript, Vite, Tailwind CSS |
| Installierbar auf dem iPhone | Progressive Web App |
| Datenbank und Spielregeln | Supabase (PostgreSQL) |
| Live-Aktualisierung | Supabase Realtime |
| Anmeldung | Anonyme Supabase-Anmeldung, nur ein Spielername |
| Hosting | Vercel, automatisch aus `main` |

## Grundprinzip: Der Server entscheidet

Das Handy zeigt an und schickt Wünsche („ich lege den Song an Position 3“). Ob das
gültig und richtig ist, entscheidet eine Funktion in der Datenbank. Handys dürfen
Tabellen nur lesen, nie direkt beschreiben.

| Funktion | Zweck |
| --- | --- |
| `create_room` | Raum und eindeutigen Code anlegen |
| `join_room` | beitreten oder nach Abbruch zurückkehren |
| `start_game` | nur Host: Startkarten verteilen, erste Runde anlegen |
| `submit_answer` | Position abgeben, genau eine Antwort pro Runde |
| `close_round` | auswerten, sobald alle geantwortet haben oder die Zeit um ist |
| `next_round` | nächsten Song ziehen |
| `claim_host` | Host übernehmen, wenn der bisherige weg ist |
| `heartbeat` | „ich bin noch da“ |
| `server_time` | Serverzeit für den gemeinsamen Start |

## Tabellen

- `rooms`: Code, Host, Status, Einstellungen, aktuelle Runde
- `players`: Raum, Nutzer, Name, Farbe, Punkte, zuletzt gesehen
- `rounds`: Raum, Nummer, Status, Startzeit, Ende
- `answers`: Runde, Spieler, Position, Ergebnis; eindeutig pro Runde und Spieler
- `timeline_cards`: Karten in der Zeitleiste eines Spielers
- `songs`: Titel, Interpret, Jahr, Genre, Region (nicht lesbar für Handys)
- `song_sources`: Audioquelle zu einem Song, getrennt von den Metadaten
- `round_secrets`: welcher Song in welcher Runde läuft (nicht lesbar für Handys)

`round_secrets` ist eine eigene Tabelle, weil Zugriffsregeln ganze Zeilen freigeben
und nicht einzelne Spalten. Stünde der Song in `rounds`, könnte man ihn vor der
Auflösung mitlesen. Titel und Jahr werden erst nach `close_round` ausgeliefert.

## Ablauf einer Runde

1. Der Server zieht einen Song, der in diesem Raum noch nicht lief.
2. Er setzt eine Startzeit wenige Sekunden in der Zukunft.
3. Jedes Handy kennt seine Abweichung zur Serverzeit und startet passend.
4. Spieler legen den Song in ihre Zeitleiste und bestätigen.
5. Haben alle geantwortet oder ist die Zeit um, wertet der Server aus.
6. Alle sehen Auflösung, Punkte und den neuen Stand.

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
| Manipulation | Keine Schreibrechte, Auswertung nur auf dem Server |

## Besonderheiten am iPhone

- Ton startet in Safari erst nach einer Berührung. Der Knopf „Bereit“ in der Lobby
  schaltet ihn frei.
- Ein QR-Code öffnet Safari, nicht die installierte App. Beide haben getrennte
  Speicher. Der Beitritt muss deshalb ohne Installation vollständig funktionieren.
- Ziehen kollidiert leicht mit dem Scrollen. Deshalb zusätzlich: Lücke antippen, um
  den Song abzulegen.
- Abstände für Dynamic Island und Home-Balken einplanen.

## Audio

Die Oberfläche kennt nur eine gemeinsame Schnittstelle (laden, starten, stoppen).
Dahinter lässt sich die Quelle austauschen, ohne das Spiel zu ändern.

Recherchestand 27.12.2026:

- Apple (iTunes Search API): Hörproben nicht zur Unterhaltung erlaubt.
- Spotify: Entwicklerrichtlinie verbietet Spiele und Quizze.
- Deezer: Hörproben vorhanden, Spiele ungeklärt, keine Lizenz erhältlich.

Vorschlag: Ein Handy öffnet den Song per Link in der eigenen Streaming-App. Nachteil:
Dieses Handy zeigt den Titel an.

## Geplante Ordner

```
src/
  app/          Start, Navigation
  screens/      Startseite, Beitritt, Lobby, Runde, Auswertung, Ergebnis
  components/   Karten, Zeitleiste, Knöpfe
  game/         Zustand, Serverzeit, Realtime
  audio/        gemeinsame Schnittstelle und Quellen
  lib/          Supabase-Zugang
supabase/
  migrations/   Tabellen, Zugriffsregeln, Funktionen
tests/          Spielregeln und Abläufe
docs/           Architektur und Fahrplan
```

## Noch offen

- Name und visuelle Identität
- Spielende: Vorschlag ist „wer zuerst 10 Karten hat“, alternativ feste Rundenzahl
- Gleiches Jahr wie eine liegende Karte: Vorschlag ist, dass beide Seiten zählen
- Audioquelle (spätestens Phase 6)
- Grenzen der kostenlosen Tarife von Supabase und Vercel (vor Phase 3 prüfen)
