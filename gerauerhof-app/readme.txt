=== Gerauerhof-App ===
Contributors: gerauerhof
Requires at least: 6.0
Tested up to: 6.9
Requires PHP: 7.4
Stable tag: 1.1.5

Web-App für Bestand, Sauenplaner, Kalender, Reinigung und Flächen.

== Installation ==

1. In WordPress unter Plugins, Plugin hinzufügen, Plugin hochladen die ZIP-Datei auswählen, installieren und aktivieren.
2. Links im Menü "Gerauerhof-App" öffnen. Dort stehen die Adresse der App und der Einrichtungscode.
3. Die App öffnen, den Code eingeben und den ersten Zugang anlegen (Name, E-Mail, Kennwort).
4. Weitere Zugänge in der App unter Einstellungen, Benutzer anlegen.

Die Website braucht HTTPS und sprechende Links (Einstellungen, Permalinks, nicht "Einfach").

== Aktualisieren ==

Ab Version 1.0.1 prüft das Plugin GitHub-Releases des eingestellten Repositories (Voreinstellung: danielschuster1-prog/gerauerhof). Unter Plugins erscheint dann „Aktualisieren“, wie bei anderen Plugins.

Voraussetzungen:

* Ein GitHub-Release, dessen Version höher ist als die installierte.
* Als Datei am Release eine ZIP, im Inneren der Ordner gerauerhof-app/.

Öffentliches Repository: kein Token nötig. Privates Repository: unter Gerauerhof-App ein Personal Access Token eintragen (nur Lesen, nur dieses Repo). Das Token wird ohne Autoload gespeichert und nie in der App angezeigt.

Ohne GitHub geht weiter der manuelle Weg: neue ZIP hochladen und „Aktuelle Version durch die hochgeladene ersetzen“ wählen. Die Daten bleiben erhalten.

== Daten ==

Alle Einträge und Dateien liegen in der Datenbank der Website, in Tabellen mit "hof_" im Namen. Beim Deaktivieren oder Löschen des Plugins bleiben sie erhalten. Die Datenbank regelmäßig sichern.

== Changelog ==

= 1.1.5 =
* Bestandsregister: Der Admin kann Zeilen ausblenden. Nur-Lesen-Zugänge sehen sie nicht, auch nicht im Excel. Der Bestand bleibt.

= 1.1.4 =
* Auf Mast in der FAZ steht im Bestandsregister als „FAZ n auf Mast“. Das Registerjahr folgt dem Buchungsdatum.

= 1.1.3 =
* Ferkel in der FAZ auf Mast umstufen, ohne den Stall zu wechseln. Je Gruppe in dem Stall, mit Anzahl.

= 1.1.2 =
* Einstellungen: Behandlungs- und Impfplan Ferkel; tägliche Aufgaben unter Fristen; Stallungen und Buchten unter Betrieb.
* Hofbestand löschen nur nach Eintippen von „Löschen“.

= 1.1.1 =
* Einstellungen: Hofbestand löschen (Gruppen, Sauen, Bestandsregister und Dateien). Bestätigung auf Deutsch. Anmeldungen bleiben.

= 1.1.0 =
* Sicherung einlesen ersetzt den Hofbestand (Anmeldungen und Sitzungen bleiben). Bestätigung auf Deutsch.
* Vergangene Würfe ohne Sauengruppe erzeugen keine Saugferkel im Register.

= 1.0.9 =
* Freie ZS-Nummern unter einer leeren ZS-Nr. anzeigen (Bereiche wie 134-163). Spanne in den Einstellungen.

= 1.0.8 =
* Kalender: gleiche Behandlungen einer Gruppe an einem Tag in einer Karte, ZS-Nrn. hintereinander.

= 1.0.7 =
* Beim Eintragen von Verworfen ein Datum angeben. Das Datum steht bei der Sau und im Excel.

= 1.0.6 =
* Behandlungs- und Impfplan: entfernte Punkte mit Frist wiederherstellen; Tage sind Pflicht.

= 1.0.5 =
* Kennwort vergessen per E-Mail (einmaliger Link, neues Kennwort).
* Benutzerverwaltung: E-Mail-Adresse je Zugang (Pflicht außer Nur-Lesen).
* Nur-Lesen-Zugang: kein Kalender, keine Änderungen, ohne E-Mail.

= 1.0.4 =
* App-Symbol (Home-Bildschirm): weißes Quadrat, schwarzes Gerauerhof-Logo.

= 1.0.3 =
* Als App installieren: Knopf in den Einstellungen, Hinweisleiste, iPhone-Anleitung für Zum Home-Bildschirm.
* Darstellung auf dem Handy nachgebessert (Kopfzeile, Navigation, Dialoge, Tippen).

= 1.0.2 =
* Testupdate für GitHub-Plugin-Updates. Admin zeigt die Plugin-Version.

= 1.0.1 =
* Updates über GitHub-Releases (Plugin Update Checker).
* In den Plugin-Einstellungen: GitHub-Besitzer, Repository, optionales Zugangstoken für private Repos.

= 1.0.0 =
* Erste Version.
