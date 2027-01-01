<?php
/**
 * Plugin Name: Gerauerhof-App
 * Description: Web-App für Bestand, Sauenplaner, Kalender, Reinigung und Flächen. Läuft unter einer eigenen Adresse dieser Website, mit eigener Anmeldung.
 * Version: 1.1.1
 * Requires at least: 6.0
 * Requires PHP: 7.4
 * Update URI: https://github.com/danielschuster1-prog/gerauerhof
 */
if (!defined('ABSPATH')) exit;

define('HOF_VERSION', '1.1.1');
define('HOF_WEB', 'web-' . HOF_VERSION); // der Ordnername wechselt je Version, damit kein Zwischenspeicher alte Teile mischt
require_once __DIR__ . '/server.php';
require_once __DIR__ . '/updater.php';

function hof_pfad() { return (string) get_option('hof_pfad', 'hof-app'); }
function hof_basis() { return rtrim((string) wp_parse_url(home_url('/'), PHP_URL_PATH), '/') . '/' . hof_pfad() . '/'; }
function hof_adresse() { return home_url('/' . hof_pfad() . '/'); }

function hof_einrichten() {
    global $wpdb;
    $c = 'ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin';
    $p = $wpdb->prefix . 'hof_';
    $wpdb->query("CREATE TABLE IF NOT EXISTS {$p}benutzer (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, name VARCHAR(40) NOT NULL, klein VARCHAR(80) NOT NULL UNIQUE, email VARCHAR(190) NULL, hash VARCHAR(255) NOT NULL, admin TINYINT NOT NULL DEFAULT 0, lesen TINYINT NOT NULL DEFAULT 0, aktiv TINYINT NOT NULL DEFAULT 1, UNIQUE KEY email (email)) $c");
    $wpdb->query("CREATE TABLE IF NOT EXISTS {$p}sitzung (hash CHAR(64) NOT NULL PRIMARY KEY, uid BIGINT UNSIGNED NOT NULL, ablauf BIGINT NOT NULL) $c");
    $wpdb->query("CREATE TABLE IF NOT EXISTS {$p}daten (id VARCHAR(120) NOT NULL PRIMARY KEY, t VARCHAR(20) NOT NULL, data LONGTEXT NOT NULL, zeit LONGTEXT NOT NULL, del TINYINT NOT NULL DEFAULT 0, rev BIGINT NOT NULL, von VARCHAR(40), KEY rev (rev)) $c");
    $wpdb->query("CREATE TABLE IF NOT EXISTS {$p}datei (id VARCHAR(120) NOT NULL PRIMARY KEY, name VARCHAR(200) NOT NULL, art VARCHAR(20) NOT NULL, von VARCHAR(40)) $c");
    // Dateien liegen in Stücken in der Datenbank: nicht über eine Webadresse erreichbar und in jeder Datenbanksicherung enthalten
    $wpdb->query("CREATE TABLE IF NOT EXISTS {$p}stueck (id VARCHAR(120) NOT NULL, nr INT NOT NULL, inhalt MEDIUMBLOB NOT NULL, PRIMARY KEY (id, nr)) $c");
    $wpdb->query("CREATE TABLE IF NOT EXISTS {$p}reset (hash CHAR(64) NOT NULL PRIMARY KEY, uid BIGINT UNSIGNED NOT NULL, ablauf BIGINT NOT NULL) $c");
    foreach (['benutzer', 'sitzung', 'daten', 'datei', 'stueck', 'reset'] as $t) {
        if ($wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s', $wpdb->esc_like($p . $t))) !== $p . $t) return; // nächster Aufruf versucht es wieder
    }
    $spalten = $wpdb->get_col("SHOW COLUMNS FROM {$p}benutzer");
    if ($spalten && !in_array('email', $spalten, true)) $wpdb->query("ALTER TABLE {$p}benutzer ADD email VARCHAR(190) NULL, ADD UNIQUE KEY email (email)");
    if ($spalten && !in_array('lesen', $spalten, true)) $wpdb->query("ALTER TABLE {$p}benutzer ADD lesen TINYINT NOT NULL DEFAULT 0");
    if (!get_option('hof_code') && !(int) $wpdb->get_var("SELECT COUNT(*) FROM {$p}benutzer")) update_option('hof_code', sprintf('%08d', random_int(0, 99999999)), false);
    update_option('hof_version', HOF_VERSION);
}
register_activation_hook(__FILE__, 'hof_einrichten');

// Aufrufe unter der App-Adresse beantwortet das Plugin selbst, ohne Theme
add_action('plugins_loaded', function () {
    if (get_option('hof_version') !== HOF_VERSION) hof_einrichten();
    $weg = rawurldecode((string) strtok(isset($_SERVER['REQUEST_URI']) ? wp_unslash($_SERVER['REQUEST_URI']) : '', '?'));
    $b = hof_basis();
    if ($weg . '/' === $b) { nocache_headers(); wp_safe_redirect(hof_adresse()); exit; }
    if (strpos($weg, $b) !== 0) return;
    foreach (['DONOTCACHEPAGE', 'DONOTCACHEOBJECT', 'DONOTCACHEDB', 'DONOTMINIFY'] as $k) if (!defined($k)) define($k, true);
    @ini_set('display_errors', '0'); @ini_set('serialize_precision', '-1');
    while (ob_get_level() > 0 && @ob_end_clean()); // nichts von anderen Plugins vor die Antwort lassen
    hof_antworten(substr($weg, strlen($b)));
    exit;
}, 1);

// ---- Seite im WordPress-Adminbereich
add_action('admin_menu', function () { add_menu_page('Gerauerhof-App', 'Gerauerhof-App', 'manage_options', 'gerauerhof-app', 'hof_adminseite', 'dashicons-clipboard', 58); });
add_filter('plugin_action_links_' . plugin_basename(__FILE__), function ($l) { array_unshift($l, '<a href="' . esc_url(admin_url('admin.php?page=gerauerhof-app')) . '">Einrichten</a>'); return $l; });

function hof_adminseite() {
    if (!current_user_can('manage_options')) return;
    $meldung = '';
    if (isset($_POST['hof_github_owner'])) {
        check_admin_referer('hof_github');
        $meldung = hof_github_speichern();
    } elseif (isset($_POST['hof_pfad'])) {
        check_admin_referer('hof_pfad');
        $neu = sanitize_title(wp_unslash($_POST['hof_pfad']));
        if ($neu === '' || strpos($neu, 'wp-') === 0 || strpos($neu, '%') !== false) $meldung = 'Diese Adresse geht nicht. Bitte nur Buchstaben, Ziffern und Bindestriche verwenden.';
        elseif ($neu !== hof_pfad() && get_page_by_path($neu, OBJECT, ['page', 'post'])) $meldung = 'Unter dieser Adresse gibt es schon eine Seite deiner Website.';
        else { update_option('hof_pfad', $neu); $meldung = 'Gespeichert.'; }
    }
    $code = get_option('hof_code'); $url = hof_adresse();
    echo '<div class="wrap"><h1>Gerauerhof-App</h1><p>Plugin-Version ' . esc_html(HOF_VERSION) . '</p>';
    if ($meldung) echo '<div class="notice notice-info"><p>' . esc_html($meldung) . '</p></div>';
    if (!get_option('permalink_structure')) echo '<div class="notice notice-error"><p>Die App braucht sprechende Links. Wähle unter <a href="' . esc_url(admin_url('options-permalink.php')) . '">Einstellungen, Permalinks</a> zum Beispiel „Beitragsname“ aus und speichere.</p></div>';
    if (strpos($url, 'https://') !== 0) echo '<div class="notice notice-warning"><p>Deine Website läuft ohne HTTPS. Ohne HTTPS werden Kennwörter ungeschützt übertragen, und die App funktioniert nicht ohne Netz.</p></div>';
    if (get_page_by_path(hof_pfad())) echo '<div class="notice notice-warning"><p>Unter der Adresse der App gibt es auch eine Seite deiner Website. Diese Seite ist nicht erreichbar, solange die App dieselbe Adresse hat.</p></div>';
    echo '<p><a class="button button-primary button-hero" href="' . esc_url($url) . '" target="_blank" rel="noopener">App öffnen</a></p><p>Adresse der App: <code>' . esc_html($url) . '</code></p>';
    if ($code) echo '<h2>Ersteinrichtung</h2><p>Öffne die App und gib diesen Code ein. Damit legst du den ersten Zugang mit Admin-Rechten an.</p><p style="font-size:28px;letter-spacing:.12em"><strong>' . esc_html($code) . '</strong></p>';
    else echo '<p>Die App ist eingerichtet. Weitere Zugänge legst du in der App unter Einstellungen, Benutzer an. Sie sind von den WordPress-Benutzern getrennt.</p>';
    echo '<h2>Adresse ändern</h2><form method="post">'; wp_nonce_field('hof_pfad');
    echo '<label>' . esc_html(home_url('/')) . ' <input name="hof_pfad" value="' . esc_attr(hof_pfad()) . '" class="regular-text" style="width:14em"></label> <button class="button">Speichern</button></form>';
    echo '<h2>Sicherung</h2><p>Alle Einträge, Verträge und Lieferscheine liegen in der Datenbank dieser Website (Tabellen mit „hof_“ im Namen). Sichere die Datenbank regelmäßig, zum Beispiel über deinen Webhoster. Wird das Plugin deaktiviert oder gelöscht, bleiben die Daten erhalten.</p>';
    hof_github_admin();
    echo '</div>';
}
