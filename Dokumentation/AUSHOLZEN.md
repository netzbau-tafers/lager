# Ausholzen

Neuer Menüpunkt im bestehenden Layout. Der Hauptadministrator legt Gemeinden und LRBT-/LRMT-Abschnitte an; alle anderen Konten haben standardmässig keinen Zugriff. Nur der Hauptadministrator kann in der Benutzerverwaltung Ansicht oder Bearbeitung freigeben. Mitarbeitende mit Bearbeitungsrecht können offene Leitungen übernehmen, ihre eigenen Arbeiten beenden, Bemerkungen speichern und Leitungen mit Status In Arbeit oder Erledigt über das Dreipunktemenü auf Offen zurücksetzen. Bei verknüpften Leitungen gilt das Zurücksetzen einmalig für die gesamte Gruppe; Beginn und Ende werden entfernt, Bemerkungen und Standort bleiben erhalten. Reine Leserechte erlauben keine Statusänderung. Der Hauptadministrator kann zusätzlich bei Bedarf fremde Arbeiten beenden, Standort ändern und Leitungen löschen. Statuswechsel erfolgen per Firestore-Transaktion; ohne Serververbindung sind Transaktionen nicht möglich.

Standort optional als Breitengrad, Längengrad (WGS84); Google Maps wird erst bei bewusstem Klick geöffnet. Keine tatsächlichen Gemeinden/Leitungen vorbefüllt. Nur betrieblich freigegebene Koordinaten hinterlegen. Die Statusfarben sind keine elektrische Arbeitsfreigabe.

## Veröffentlichung
Vor Veröffentlichung der Website die neuen Firestore-Regeln und die aktualisierte Cloud Function lagerCreateUser deployen. Keine Datenmigration oder automatische Rechtefreigabe. Bestehende Berechtigungen ohne Feld ausholzen bleiben gesperrt. Neue Benutzer erhalten standardmässig none. Die bestehende Navigation-CSS bleibt unverändert.

## Prüfung
Firebase-Regeltests und Benutzererstellungstests wurden erweitert. Manuell nach Deployment Hauptadministrator, gesperrtes Konto, explizit freigegebenes Lesekonto und Bearbeitungskonto testen. Zwei Browser gleichzeitig öffnen und Übernahme/Abschluss sowie Bemerkungen prüfen. Die erste Version enthält keine Saisonarchive oder GIS-Anbindung; Gemeinden werden zunächst nur hinzugefügt.
