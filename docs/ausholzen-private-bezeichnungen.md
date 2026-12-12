# Ausholzen – geschützte Originalbezeichnungen (v2)

**Nicht automatisch bereitstellen.** Die bisherige Sammlung enthält Originalnummern sowohl in den Feldern als auch in Dokument-IDs. Die neuen Sammlungen verwenden neutrale IDs. Die bisherige Sammlung bleibt als unveränderter, nur für den Hauptadministrator lesbarer Bestand erhalten.

## Datenmodell

- `ausholzen_gemeinden`: unverändert.
- `ausholzen_leitungen_v2`: alternative Leitungsbezeichnung (`nummer`), alternative Stationsbezeichnung (`stationsnummer`), neutraler `stationKey`, Leitungstyp, GPS, Arbeitsstatus, Zeitstempel, Bemerkungen, Gruppen und Gemeinde. Keine Originalnummern oder alten Dokument-IDs.
- `ausholzen_originale`: Originalnummer (`originalNummer`), Originalstation (`originalStation`), bei migrierten Datensätzen die bisherige ID (`legacyId`). Ausschliesslich Hauptadministrator.
- `ausholzen_leitungen`: bisheriger Bestand; nur Hauptadministrator kann ihn lesen; keine Client-Schreibzugriffe.

Die beiden neuen Dokumente haben dieselbe zufällige ID. Bei neuen Leitungen werden sie in einer Transaktion angelegt; Löschen erfolgt ebenfalls gemeinsam. Eine Bearbeitung ändert die ID nicht. Alternativbezeichnungen sind Pflichtfelder bei Neuanlage/Bearbeitung. Bei migrierten Leitungen sind sie anfangs leer und werden als fehlende Bezeichnung angezeigt. Die Station bleibt durch stationKey zusammengehörig. Stationsbezeichnungen werden beim Bearbeiten für die übrigen Leitungen derselben Station übernommen.

## Vorbereitungen und kontrollierte Bereitstellung

1. CI vollständig bestehen lassen, insbesondere Firestore-Regeln, UI und Migration im Emulator. Keine Tests gegen produktive Firebase-Daten.
2. Bestehendes vollständiges Backup prüfen und zusätzlich eine geschützte Sicherung vor dem Umstieg erstellen. Zugriff nur für den Hauptadministrator; keine öffentliche Freigabe.
3. Vor jeder Migration die bisherige Anwendung für Schreibzugriffe sperren. Bestehende Clients und alle Admin-SDK-Schreibprozesse für Ausholzen stoppen. Die neuen Firestore-Regeln frieren den bisherigen Bestand ein; die alte UI kann danach nicht mehr schreiben. Das neue Hosting erst nach erfolgreicher Migration bereitstellen.
4. In Cloud Shell mit autorisiertem Projektzugriff, im Verzeichnis functions-user-admin, zunächst nur Dry-Run ausführen:
   ```sh
   npm ci --no-audit --no-fund
   node migrate-ausholzen.cjs --project=netzbau-tafers
   ```
   Das Skript verwendet Application Default Credentials. Sicherstellen, dass das richtige Projekt und die richtigen Berechtigungen aktiv sind. Im Emulator ist FIRESTORE_EMULATOR_HOST gesetzt; produktiv darf diese Variable nicht gesetzt sein.
5. Freitextprüfung: Abschnitt, Gruppenname und Bemerkung können historische Originalnummern enthalten. Das Skript meldet verdächtige Einträge als Anzahl; es schreibt standardmässig nichts. Vor Freigabe sämtliche öffentlichen Freitexte auf Originalbezeichnungen prüfen, inklusive Schreibvarianten und unpräfixierter Nummern. Enthält ein Text tatsächlich Originalnummern, diese nicht freigeben. Die Originaldaten müssen geschützt erhalten bleiben; gegebenenfalls eine separat geprüfte Bereinigung der öffentlichen Texte vorbereiten. Den Schalter --reviewed-free-text nur verwenden, wenn die Prüfung keine unzulässige Offenlegung ergibt.
6. Nach Backup und Prüfung, im Wartungsfenster, neue Firestore-Regeln bereitstellen. Dadurch ist der bisherige Datenbestand nur für den Hauptadministrator lesbar und nicht mehr per Client beschreibbar.
7. Migration mit explizitem Schreibschalter ausführen, danach zwingend den Verifikationslauf:
   ```sh
   node migrate-ausholzen.cjs --project=netzbau-tafers --apply
   node migrate-ausholzen.cjs --project=netzbau-tafers --verify
   ```
   Die Migration kopiert nur; sie überschreibt oder löscht den Quellbestand nicht. Ein erneuter Lauf erkennt bereits kopierte Dokumentpaare. Sie bricht bei unbekannten Feldern, ungültigen GPS-Paaren oder Abweichungen ab. Der Prüfmodus vergleicht alle übernommenen Felder, inklusive GPS, Status und Zeitstempeln. Gruppenzuordnungen bleiben erhalten; Gruppen-IDs werden neutralisiert.
8. Erst wenn Migration und Verifikation vollständig erfolgreich sind und das Backup-Konzept geprüft wurde, neues Hosting bereitstellen. Alle Clients neu laden. Alternativbezeichnungen als Hauptadministrator ergänzen. Danach regulären Zugriff wieder zulassen.
9. Alten Bestand niemals durch alte Regeln erneut für andere Benutzer öffnen. Alte Backups und lokal früher gespeicherte Daten müssen separat geschützt werden. Bei Problemen im Wartungsmodus bleiben; keine unkontrollierte Rückkehr zur alten öffentlichen Struktur.

## Backup und Wiederherstellung (externe Apps Scripts)

Die produktiven Apps-Script-Projekte liegen ausserhalb dieses GitHub-Repositories. Vor Bereitstellung müssen beide Projekte anhand ihrer **aktuellen** Version angepasst werden, nicht anhand älterer Kopien:

- Bestehenden Script-Code sichern; automatische Trigger, Zugriffsbeschränkungen, URL und übrige Sammlungen unverändert lassen.
- Die bestehenden Sammlungen `ausholzen_gemeinden` und `ausholzen_leitungen` beibehalten. Zusätzlich `ausholzen_leitungen_v2` und `ausholzen_originale` vollständig sichern, einschliesslich Dokument-IDs, GPS und Zeitstempeln.
- Originalsammlung, alte Sammlung, Original-IDs und entsprechende Backups nur Hauptadministrator zugänglich machen; kein gemeinsamer Export für normale Benutzer.
- Vor Wiederherstellung immer Sicherungsbackup. Bei einem Fehlschlag abbrechen. Zusammengehörige v2-Dokumentpaare unter derselben ID wiederherstellen, keine bestehenden zusätzlichen Dokumente löschen. Keine Rückmigration in die alte öffentliche Struktur.
- Nur statische Prüfungen an den produktiven Scripts; keine produktiven Lösch- oder Wiederherstellungstests. Vor Freigabe sicherstellen, dass die Sicherung der neuen Sammlungen tatsächlich eingerichtet ist.

## Prüfungen

`tests/rules.cjs`: Rollen, Zugriff auf Originaldaten, Statuswechsel und Erhalt der GPS-Felder.
`tests/ui.cjs`: Übersicht, Suche, Navigation und Kopieren mit neuer Sammlung.
`tests/ausholzen-migration.cjs`: Dry-Run, Kopie, Wiederholung und Verifikation mit synthetischen Daten im Emulator.

Die Freigabe setzt bestandene CI, die geprüfte Backup-Anpassung und den kontrollierten Rollout voraus.
