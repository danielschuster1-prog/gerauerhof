# Gerauerhof-App

WordPress-Plugin: Web-App für Bestand, Sauenplaner, Kalender, Reinigung und Flächen.

Das Plugin liegt im Ordner [`gerauerhof-app/`](gerauerhof-app/). Installiert wird die ZIP aus den [GitHub Releases](https://github.com/danielschuster1-prog/gerauerhof/releases), nicht der Quellcode-Download des ganzen Repositories.

## Installieren

1. Unter [Releases](https://github.com/danielschuster1-prog/gerauerhof/releases) die Datei `gerauerhof-app-wordpress-x.y.z.zip` laden.
2. In WordPress: Plugins → Plugin hinzufügen → Plugin hochladen.
3. Menü **Gerauerhof-App**: Adresse und Einrichtungscode.

Voraussetzung: HTTPS und sprechende Permalinks.

In der App: **Einstellungen → App auf diesem Gerät**, oder die Hinweisleiste. Chrome und Edge zeigen den Installationsdialog; auf dem iPhone erklärt die App die Schritte für „Zum Home-Bildschirm“ in Safari.

## Updates

Ab 1.0.1 prüft das Plugin selbst GitHub-Releases. WordPress zeigt dann unter Plugins eine neue Version an.

- Öffentliches Repo: nichts weiter einstellen (Voreinstellung `danielschuster1-prog/gerauerhof`).
- Privates Repo: unter Gerauerhof-App Besitzer, Repository und ein Personal Access Token (Contents: Read) eintragen.

## Neue Version veröffentlichen

1. `Version` im Plugin-Kopf, `HOF_VERSION`, Ordner `web-x.y.z/` und Cache-Name `hof-wp-x.y.z` gemeinsam hochsetzen.
2. ZIP packen, Root-Ordner muss `gerauerhof-app/` heißen:

   ```sh
   zip -r gerauerhof-app-wordpress-x.y.z.zip gerauerhof-app
   ```

3. GitHub-Release mit Tag `vX.Y.Z` anlegen und die ZIP als Asset anhängen.

Die Hofdaten liegen in Tabellen `*_hof_*` und bleiben bei Updates erhalten.
