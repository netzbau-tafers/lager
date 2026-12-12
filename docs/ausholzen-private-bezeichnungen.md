# Ausholzen – geschützte Bezeichnungen (Entwurf)

Nicht bereitstellen, bevor UI, Übersicht, Regeln, Migration und Backup vollständig geprüft sind.

Die bisherigen Dokument-IDs enthalten Originalnummern. Eine reine UI-Ausblendung schützt sie nicht. Die neue operative Sammlung `ausholzen_leitungen_v2` verwendet zufällige IDs; `ausholzen_originale` enthält Originalnummer und ursprüngliche Zuordnung, nur für den Hauptadministrator. Beide Sammlungen bleiben im Entwurf ausschliesslich diesem zugänglich. Die bisherigen Regeln und Daten bleiben unverändert.

## Migration
- Vorab vollständiges Backup erstellen; Schreibzugriffe während des Umstiegs unterbinden.
- Pro bisherigem Dokument eine neue zufällige ID erzeugen. Originalnummer, Stationsnummer und alte ID ausschliesslich privat speichern. Keine alte ID oder verschobenVon in die operative Sammlung übernehmen.
- GPS lat/lng, Gemeinde, Status, Beginn/Ende, Bemerkungen, Zeitstempel und Gruppenbeziehungen unverändert übernehmen. Freitext auf unbeabsichtigte Originalnummern prüfen; keine Originale als Ersatz für fehlende Alternativbezeichnungen anzeigen.
- Alternative Leitungs- und Stationsbezeichnungen erfassen; eindeutige neutrale Stations-ID zur Gruppierung verwenden. Leitungstyp getrennt speichern.
- Quell- und Zielbestand, GPS-Werte und Status vergleichen; bei Abweichungen abbrechen.
- Erst nach vollständiger Prüfung alte Sammlung ausschliesslich für Hauptadministrator freigeben und operative Sammlung für berechtigte Nutzer öffnen. Alte Links nur über private Zuordnung auflösen.
- Backup/Restore um beide Sammlungen ergänzen, Zugriff auf Originale auf Hauptadministrator begrenzen.

## Oberfläche
Hinzufügen/Bearbeiten: Originalnummer und direkt darunter alternative Leitungsbezeichnung; Originalstation und direkt darunter alternative Stationsbezeichnung. Nur Hauptadministrator darf diese Felder bearbeiten. Andere sehen ausschliesslich alternative Bezeichnungen, auch in Suche, Kopieren, Übersicht und Navigation. Status und Bemerkungen bleiben gemäss vorhandenen Rechten bearbeitbar.

## Abnahmetests
- Hauptadministrator sieht beide Bezeichnungen; normale Nutzer können Originalsammlung und alte Dokumente auch direkt per SDK nicht lesen.
- Normale Nutzer können keine Leitung anlegen, löschen oder Stammdaten ändern; Statuswechsel bleiben möglich.
- GPS und sämtliche Arbeitsdaten sind nach Migration identisch.
- Gruppen, Übersicht, Filter, Suche und Backup/Restore funktionieren.
