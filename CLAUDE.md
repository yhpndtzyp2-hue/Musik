# Musik-Partyspiel: Regeln und Stand

Mehrere Spieler hören denselben Song und ordnen ihn auf dem eigenen Handy nach
Erscheinungsjahr in ihre Zeitleiste ein. Eigenständiges Produkt: eigener Name,
eigenes Design, keine Kopie von Hitster.

Vor jeder Änderung lesen: `docs/ARCHITEKTUR.md` und `docs/FAHRPLAN.md`.

## So wird gearbeitet

- Antworten auf Deutsch, verständlich für jemanden, der nicht programmiert.
- Der Besitzer hat nur ein iPhone. Nichts vorschlagen, was Mac, PC, Terminal oder
  Xcode braucht.
- Immer nur ein Einrichtungsschritt auf einmal, mit genauen Angaben, wo er tippen
  muss. Danach auf seine Bestätigung warten.
- Erst den vorhandenen Stand prüfen, dann ändern. Keine Schritte als erledigt
  bezeichnen, die es nicht sind.
- Echten, laufenden Code schreiben, keine Platzhalter. Erst testen, dann „fertig“ sagen.
- Vor der Installation die aktuelle stabile Version jedes Pakets nachsehen.
- Möglichst kostenlose Dienste. Kosten vorher ansprechen.
- Geht etwas technisch oder rechtlich nicht, das offen sagen und eine Alternative nennen.

## Sicherheit

- Das Repository ist öffentlich. Geheime Schlüssel kommen nie hinein, auch nicht
  in ältere Commits. Sie stehen nur in den Einstellungen von Vercel und Supabase.
- Im Frontend sind nur die Supabase-URL und der öffentliche Schlüssel erlaubt.
- Die Songliste mit Jahreszahlen gehört in die Datenbank, nicht ins Repository.
- Spielregeln prüft immer der Server, nie das Handy.

## Zweige

- `main` ist der Stand, der später live geht. Dorthin kommt nur, was der Besitzer
  freigegeben hat.
- Gearbeitet wird auf eigenen Zweigen.

## Umgebung

Ohne Freigabe für Paket-Downloads schlägt `npm install` fehl. Die Einstellung liegt
in der Claude-App unter Einstellungen > Funktionen (Capabilities) und gilt sicher
erst in einem neuen Chat.
