# Lagermanager – Netzbau Tafers

## Projektstruktur

Die vorhandene Website wird weiterhin aus dem bisherigen GitHub-Pages-Pfad bereitgestellt. Die öffentlichen HTML-Adressen bleiben unverändert; insbesondere bleiben `index.html`, `home.html`, `ausholzen.html`, alle weiteren HTML-Seiten, `site.webmanifest`, `favicon.png` und `firebase-messaging-sw.js` im Hauptverzeichnis. Der Service Worker muss dort für seinen bisherigen Geltungsbereich verbleiben.

| Ordner | Inhalt |
| --- | --- |
| `bereiche/ausholzen/` | Ausholzen: JavaScript und CSS |
| `bereiche/stangenlager/` | Stangenlager |
| `bereiche/benutzerverwaltung/` | Benutzerverwaltung und Scheduler-Oberfläche |
| `bereiche/meine-uebersicht/` | Persönliche Übersicht |
| `bereiche/startseite/` | Startseiteninformationen (home-infos.json) |
| `bereiche/spiele/` | Musik des Strommast-Spiels |
| `gemeinsam/` | Navigation, Berechtigungen, Push, Erinnerungen und Weihnachtsvorschau |
| `assets/bilder/` | Bilder und grafische Ressourcen |
| `functions-user-admin/` | Firebase Cloud Functions und bestehende Migration |
| `Dokumentation/` | Anleitungen und technische Dokumentation |
| `tests/` | Tests der Anwendung |
| `.github/` | Automatische Prüfungen und Dependabot |

Die Firebase-Konfiguration, Firestore-Regeln, Cloud Functions und die bestehende Hosting-Quelle werden durch diese Strukturänderung nicht geändert. Die HTML-Dateien enthalten zum Teil eingebettetes CSS und JavaScript; deren Aufteilung wäre ein eigener Refactoring-Schritt.

## Prüfen vor einem Merge

GitHub Actions führt die bestehenden Regressionstests sowie zusätzliche Prüfungen der lokalen Website-Dateipfade aus. Die Tests verwenden Mocks bzw. das Firestore-Testprojekt; sie ersetzen keine Kontrolle der ausgelieferten Website. Die bestehende GitHub-Pages-Konfiguration wurde nicht geändert. Vor der Freigabe insbesondere Startseite, Navigation, Ausholzen, Stangenlager, Anmeldung, Manifest und Push mit einem Testkonto kontrollieren.

Lokale Pfadprüfung (nach Installation der Test-Abhängigkeiten):

```sh
cd tests
npm install --no-audit --no-fund --package-lock=false
node --test website-paths.test.cjs
```

Weitere Hinweise: [Firebase-Updates und Tests](Dokumentation/FIREBASE-UPDATES-UND-TESTS.md).
