<?php
// Updates über GitHub-Releases (Plugin Update Checker). Token nur für private Repos.
if (!defined('ABSPATH')) exit;

const HOF_GITHUB_OWNER = 'danielschuster1-prog';
const HOF_GITHUB_REPO = 'gerauerhof';

function hof_github_name($v) {
    $v = strtolower(trim((string) $v));
    return preg_match('/^[a-z0-9](?:[a-z0-9._-]{0,99})$/D', $v) ? $v : '';
}
function hof_github_owner() {
    $v = hof_github_name(get_option('hof_github_owner', ''));
    return $v !== '' ? $v : HOF_GITHUB_OWNER;
}
function hof_github_repo() {
    $v = hof_github_name(get_option('hof_github_repo', ''));
    return $v !== '' ? $v : HOF_GITHUB_REPO;
}
function hof_github_url() {
    return 'https://github.com/' . hof_github_owner() . '/' . hof_github_repo() . '/';
}

function hof_updater() {
    $lib = __DIR__ . '/lib/plugin-update-checker/plugin-update-checker.php';
    if (!is_readable($lib)) return;
    require_once $lib;
    $owner = hof_github_owner();
    $repo = hof_github_repo();
    if ($owner === '' || $repo === '') return;
    $checker = \YahnisElsts\PluginUpdateChecker\v6\PucFactory::buildUpdateChecker(
        hof_github_url(),
        __DIR__ . '/gerauerhof-app.php',
        'gerauerhof-app'
    );
    $checker->setBranch('main');
    $checker->getVcsApi()->enableReleaseAssets(
        '/gerauerhof-app.*\.zip($|[?&#])/i',
        \YahnisElsts\PluginUpdateChecker\v6p0\Vcs\Api::REQUIRE_RELEASE_ASSETS
    );
    $tok = (string) get_option('hof_github_token', '');
    if ($tok !== '') $checker->setAuthentication($tok);
}

function hof_github_speichern() {
    $owner = hof_github_name(wp_unslash($_POST['hof_github_owner'] ?? ''));
    $repo = hof_github_name(wp_unslash($_POST['hof_github_repo'] ?? ''));
    if ($owner === '' || $repo === '') return 'Besitzer und Repository bitte nur mit Buchstaben, Ziffern, Punkt, Bindestrich oder Unterstrich.';
    $tok = trim((string) wp_unslash($_POST['hof_github_token'] ?? ''));
    if ($tok !== '' && (strpbrk($tok, " \r\n\t") !== false || strlen($tok) < 8 || strlen($tok) > 400)) {
        return 'Das Token hat ein ungültiges Format.';
    }
    update_option('hof_github_owner', $owner);
    update_option('hof_github_repo', $repo);
    if (!empty($_POST['hof_github_token_clear'])) {
        delete_option('hof_github_token');
        return 'Gespeichert. Das Zugangstoken ist gelöscht.';
    }
    if ($tok !== '') {
        update_option('hof_github_token', $tok, false);
        return 'Gespeichert. Das Token liegt nur auf diesem Server, nicht in der App.';
    }
    return 'Gespeichert.';
}

function hof_github_admin() {
    $hat = (string) get_option('hof_github_token', '') !== '';
    echo '<h2>Updates über GitHub</h2>';
    echo '<p>Neue Versionen erscheinen unter Plugins, sobald ein GitHub-Release mit einer ZIP-Datei (Ordner <code>gerauerhof-app/</code> darin) veröffentlicht ist. Ein Token braucht es nur, wenn das Repository privat ist.</p>';
    echo '<form method="post">';
    wp_nonce_field('hof_github');
    echo '<table class="form-table" role="presentation"><tbody>';
    echo '<tr><th><label for="hof_github_owner">GitHub-Besitzer</label></th><td><input id="hof_github_owner" name="hof_github_owner" value="' . esc_attr(hof_github_owner()) . '" class="regular-text" autocomplete="off"></td></tr>';
    echo '<tr><th><label for="hof_github_repo">Repository</label></th><td><input id="hof_github_repo" name="hof_github_repo" value="' . esc_attr(hof_github_repo()) . '" class="regular-text" autocomplete="off"><p class="description">Voreinstellung: <code>' . esc_html(HOF_GITHUB_OWNER . '/' . HOF_GITHUB_REPO) . '</code></p></td></tr>';
    echo '<tr><th><label for="hof_github_token">Zugangstoken (PAT)</label></th><td>';
    echo '<input id="hof_github_token" name="hof_github_token" type="password" value="" class="regular-text" autocomplete="new-password" placeholder="' . esc_attr($hat ? 'Token ist hinterlegt' : '') . '">';
    echo '<p class="description">Leer lassen, um ein gespeichertes Token zu behalten. Rechte: Contents lesen, nur dieses Repository. Bei einem öffentlichen Repo nicht nötig.</p>';
    if ($hat) echo '<label><input type="checkbox" name="hof_github_token_clear" value="1"> Gespeichertes Token löschen</label>';
    echo '</td></tr></tbody></table>';
    echo '<p><button class="button">GitHub-Einstellungen speichern</button> <a href="' . esc_url(hof_github_url() . 'releases') . '" target="_blank" rel="noopener">Releases auf GitHub</a></p></form>';
}

add_action('plugins_loaded', function () {
    try { hof_updater(); } catch (Throwable $e) { error_log('Gerauerhof-App updater: ' . $e->getMessage()); }
}, 0);
