<?php
// Serverteil der App: gleiche Schnittstelle wie server/server.mjs, Daten in der WordPress-Datenbank
if (!defined('ABSPATH')) exit;

class Hof_Fehler extends Exception { public $status; public function __construct($s, $m) { parent::__construct($m); $this->status = $s; } }

function hof_t($n) { global $wpdb; return $wpdb->prefix . 'hof_' . $n; }
function hof_q($sql, ...$w) { // Schreiben; Fehler brechen den Vorgang ab, damit nichts still verloren geht
    global $wpdb; $r = $wpdb->query($w ? $wpdb->prepare($sql, $w) : $sql);
    if ($r === false) throw new RuntimeException('Datenbank: ' . $wpdb->last_error); return $r;
}
function hof_zeilen($sql, ...$w) { global $wpdb; $wpdb->last_error = ''; $r = $wpdb->get_results($w ? $wpdb->prepare($sql, $w) : $sql); if ($wpdb->last_error) throw new RuntimeException('Datenbank: ' . $wpdb->last_error); return $r ?: []; }
function hof_eins($sql, ...$w) { $r = hof_zeilen($sql, ...$w); return $r ? $r[0] : null; }
function hof_json($v) { return json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR); }
function hof_jetzt() { return (int) floor(microtime(true) * 1000); }

// ---- Kennwörter und Sitzungen
const HOF_TAG = 86400000;
function hof_vor($p) { return base64_encode(hash('sha256', class_exists('Normalizer') ? (Normalizer::normalize($p, Normalizer::FORM_KC) ?: $p) : $p, true)); } // bcrypt liest nur 72 Zeichen
function hof_hash($p) { return password_hash(hof_vor($p), PASSWORD_BCRYPT, ['cost' => 11]); }
function hof_kennwort($v) { if (!is_string($v) || mb_strlen($v) < 10 || mb_strlen($v) > 200) throw new Hof_Fehler(400, 'Das Kennwort braucht mindestens 10 Zeichen.'); return $v; }
function hof_text($v, $max, $was) { if (!is_string($v) || trim($v) === '' || mb_strlen($v) > $max) throw new Hof_Fehler(400, "$was fehlt oder ist zu lang."); return trim($v); }
function hof_klein($n) { return mb_strtolower($n, 'UTF-8'); }
function hof_email($v, $leerOk = false) {
    if (!is_string($v) || trim($v) === '') { if ($leerOk) return null; throw new Hof_Fehler(400, 'Die E-Mail-Adresse fehlt.'); }
    $e = hof_klein(trim($v));
    if (mb_strlen($e) > 190 || !is_email($e)) throw new Hof_Fehler(400, 'Die E-Mail-Adresse ist ungültig.');
    return $e;
}
function hof_email_frei($email, $ausser = 0) {
    if (!$email) return;
    if (hof_eins('SELECT id FROM ' . hof_t('benutzer') . ' WHERE email = %s AND id <> %d', $email, $ausser)) throw new Hof_Fehler(409, 'Diese E-Mail-Adresse ist schon vergeben.');
}
function hof_nurlesen($u) { return (int) ($u->lesen ?? 0) === 1; }
function hof_ich_arr($u) { return ['name' => $u->name, 'admin' => (bool) (int) $u->admin, 'lesen' => hof_nurlesen($u)]; }
function hof_rechte($b, $u = null) {
    $admin = (int) (bool) ($b->admin ?? ($u ? (int) $u->admin : 0));
    $lesen = $admin ? 0 : (int) (bool) ($b->lesen ?? ($u ? (int) ($u->lesen ?? 0) : 0));
    return [$admin, $lesen];
}
function hof_token() { return rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '='); }
function hof_kennwort_vergessen($b) {
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
    hof_sperre('r' . $ip, 8); hof_daneben('r' . $ip);
    $email = hof_email($b->email ?? null);
    hof_sperre('re' . $email, 3); hof_daneben('re' . $email);
    $name = is_string($b->name ?? null) ? trim($b->name) : '';
    if ($name !== '' && (mb_strlen($name) > 40 || trim($name) === '')) $name = '';
    $B = hof_t('benutzer'); $R = hof_t('reset');
    $u = hof_eins("SELECT * FROM $B WHERE email = %s AND aktiv = 1", $email);
    if ($name !== '' && (!$u || hof_klein($u->name) !== hof_klein($name))) $u = null;
    if ($u && (hof_nurlesen($u) || !$u->email)) $u = null; // Nur-Lesen und Zugänge ohne Mail bekommen keinen Link
    $tok = hof_token(); $hash = hash('sha256', $tok); // Token immer erzeugen, damit die Antwortzeit wenig verrät
    hof_q("DELETE FROM $R WHERE ablauf < %d", hof_jetzt());
    if ($u) {
        hof_q("DELETE FROM $R WHERE uid = %d", $u->id);
        hof_q("INSERT INTO $R (hash, uid, ablauf) VALUES (%s, %d, %d)", $hash, $u->id, hof_jetzt() + 3600000);
        $link = hof_adresse() . '?reset=' . rawurlencode($tok);
        $text = "Hallo {$u->name},\n\nfür deinen Zugang in der Gerauerhof-App wurde ein neues Kennwort angefordert.\n\nWenn du das warst, öffne diesen Link. Er gilt eine Stunde und nur einmal:\n$link\n\nWenn du das nicht warst, ignoriere diese Nachricht. Dein bisheriges Kennwort bleibt gültig.\n";
        if (!wp_mail($u->email, 'Kennwort zurücksetzen – Gerauerhof-App', $text, ['Content-Type: text/plain; charset=UTF-8'])) error_log('Gerauerhof-App: Kennwort-Mail konnte nicht gesendet werden.');
    }
    return new stdClass;
}
function hof_kennwort_setzen($b) {
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
    hof_sperre('rs' . $ip, 8);
    $tok = is_string($b->token ?? null) ? $b->token : '';
    if (!preg_match('/^[\w-]{43}$/D', $tok)) { hof_daneben('rs' . $ip); throw new Hof_Fehler(400, 'Dieser Link ist ungültig oder abgelaufen.'); }
    $R = hof_t('reset'); $B = hof_t('benutzer'); $S = hof_t('sitzung');
    $z = hof_eins("SELECT r.hash rh, b.id, b.name, b.admin, b.lesen FROM $R r JOIN $B b ON b.id = r.uid WHERE r.hash = %s AND r.ablauf > %d AND b.aktiv = 1", hash('sha256', $tok), hof_jetzt());
    if (!$z || hof_nurlesen($z)) { hof_daneben('rs' . $ip); throw new Hof_Fehler(400, 'Dieser Link ist ungültig oder abgelaufen.'); }
    $neu = hof_kennwort($b->kennwort ?? null);
    if (!hof_q("DELETE FROM $R WHERE hash = %s", $z->rh)) throw new Hof_Fehler(400, 'Dieser Link ist ungültig oder abgelaufen.');
    hof_q("UPDATE $B SET hash = %s WHERE id = %d", hof_hash($neu), $z->id);
    hof_q("DELETE FROM $S WHERE uid = %d", $z->id);
    return hof_anmelden($z);
}
function hof_keks($w, $sek) { setcookie('hof', $w, ['expires' => $sek ? time() + $sek : 1, 'path' => hof_basis(), 'secure' => is_ssl(), 'httponly' => true, 'samesite' => 'Strict']); }
function hof_anmelden($u) {
    $tok = hof_token();
    hof_q('DELETE FROM ' . hof_t('sitzung') . ' WHERE ablauf < %d', hof_jetzt());
    hof_q('INSERT INTO ' . hof_t('sitzung') . ' VALUES (%s, %d, %d)', hash('sha256', $tok), $u->id, hof_jetzt() + 90 * HOF_TAG);
    hof_keks($tok, 90 * 86400);
    return hof_ich_arr($u);
}
// Nach 8 falschen Versuchen je Name und Anschluss, oder 40 je Anschluss, 15 Minuten Pause
function hof_sperre($k, $max = 8) { if ((int) get_transient('hof_v_' . md5($k)) >= $max) throw new Hof_Fehler(429, 'Zu viele Versuche. Bitte 15 Minuten warten.'); }
function hof_daneben($k) { $n = 'hof_v_' . md5($k); set_transient($n, (int) get_transient($n) + 1, 15 * MINUTE_IN_SECONDS); }

function hof_kopf($n) { $k = 'HTTP_' . strtoupper(str_replace('-', '_', $n)); return isset($_SERVER[$k]) ? (string) wp_unslash($_SERVER[$k]) : ''; }
function hof_body($max = 100000) {
    $s = file_get_contents('php://input', false, null, 0, $max + 1);
    if (strlen((string) $s) > $max) throw new Hof_Fehler(413, 'Zu groß.');
    $v = json_decode((string) $s); if (!is_object($v)) throw new Hof_Fehler(400, 'Ungültige Daten.'); return $v;
}

// ---- Abgleich: je Feld gewinnt die spätere Eingabe
function hof_abgleich($b, $wer) {
    global $wpdb; $ops = $b->ops ?? null; $zahl = function ($v) { return is_int($v) || is_float($v); };
    if (!is_array($ops) || count($ops) > 1000 || !$zahl($b->jetzt ?? null)) throw new Hof_Fehler(400, 'Ungültige Daten.');
    $versatz = hof_jetzt() - $b->jetzt; $T = hof_t('daten'); // falsch gehende Uhren ausgleichen
    if ($ops) {
        $schloss = substr('hof_' . md5(DB_NAME . $T), 0, 60); // Schreibvorgänge nacheinander, sonst könnten zwei Geräte dieselbe Nummer bekommen
        if ((int) $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, 20)', $schloss)) !== 1) throw new Hof_Fehler(503, 'Der Server ist gerade beschäftigt.');
        try {
            hof_q('START TRANSACTION');
            $rev = (int) hof_eins("SELECT COALESCE(MAX(rev),0) r FROM $T")->r;
            foreach ($ops as $o) {
                if (!is_object($o) || !is_string($o->id ?? null) || !preg_match('/^[A-Za-z0-9_-]{1,120}$/D', $o->id) || !is_string($o->t ?? null) || !preg_match('/^[a-z]{1,20}$/D', $o->t) || !$zahl($o->ts ?? null)) throw new Hof_Fehler(400, 'Ungültiger Datensatz.');
                $ts = min($o->ts + $versatz, hof_jetzt() + 1);
                $alt = hof_eins("SELECT * FROM $T WHERE id = %s", $o->id);
                $d = $alt ? json_decode($alt->data) : new stdClass; $z = $alt ? json_decode($alt->zeit) : new stdClass; $del = $alt ? (int) $alt->del : 0; $neu = !$alt && empty($o->del);
                if (!empty($o->del)) {
                    if ($ts >= max(0, 0, ...array_values(get_object_vars($z)))) { $del = 1; $d = new stdClass; $z = (object) ['-' => $ts]; $neu = true; }
                } else {
                    if ($del) { if ($ts < $z->{'-'}) continue; $del = 0; $d = new stdClass; $z = new stdClass; $neu = true; }
                    $patch = $o->patch ?? null;
                    foreach (is_object($patch) ? get_object_vars($patch) : [] as $k => $v) {
                        $k = (string) $k; if (!preg_match('/^[A-Za-z][A-Za-z0-9]{0,30}$/D', $k) || $k === 'constructor') throw new Hof_Fehler(400, 'Ungültiges Feld.');
                        if ($k !== 'id' && $k !== 't' && !(isset($z->$k) && $z->$k > $ts)) { $d->$k = $v; $z->$k = $ts; $neu = true; }
                    }
                }
                if (!$neu) continue;
                $js = hof_json($d); if (mb_strlen($js) > 200000) throw new Hof_Fehler(400, 'Datensatz zu groß.');
                hof_q("INSERT INTO $T (id, t, data, zeit, del, rev, von) VALUES (%s, %s, %s, %s, %d, %d, %s) ON DUPLICATE KEY UPDATE data = VALUES(data), zeit = VALUES(zeit), del = VALUES(del), rev = VALUES(rev), von = VALUES(von)", $o->id, $alt ? $alt->t : $o->t, $js, hof_json($z), $del, ++$rev, $wer);
            }
            hof_q('COMMIT');
        } catch (Throwable $e) { $wpdb->query('ROLLBACK'); throw $e; }
        finally { $wpdb->query($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $schloss)); }
    }
    $max = 2000; $l = hof_zeilen("SELECT id, t, data, del, rev FROM $T WHERE rev > %d ORDER BY rev LIMIT $max", is_int($b->seit ?? null) ? $b->seit : 0);
    $recs = []; foreach ($l as $r) $recs[] = ['id' => $r->id, 't' => $r->t, 'del' => (int) $r->del, 'd' => json_decode($r->data)];
    return ['rev' => $l ? (int) end($l)->rev : (int) hof_eins("SELECT COALESCE(MAX(rev),0) r FROM $T")->r, 'mehr' => count($l) === $max, 'recs' => $recs];
}

// ---- Dateien
function hof_datei_nehmen($id, $wer) {
    if (hof_eins('SELECT id FROM ' . hof_t('datei') . ' WHERE id = %s', $id)) return new stdClass;
    $S = hof_t('stueck'); $ein = fopen('php://input', 'rb'); $n = 0; $nr = 0; $art = '';
    hof_q('START TRANSACTION');
    try {
        hof_q("DELETE FROM $S WHERE id = %s", $id);
        while (($t = stream_get_contents($ein, 262144)) !== false && $t !== '') {
            if (!$nr) { $art = substr($t, 0, 3) === "\xFF\xD8\xFF" ? 'image/jpeg' : (substr($t, 0, 5) === '%PDF-' ? 'application/pdf' : ''); if (!$art) throw new Hof_Fehler(400, 'Nur PDF-Dateien und Fotos sind möglich.'); }
            if (($n += strlen($t)) > 25000000) throw new Hof_Fehler(413, 'Zu groß.');
            hof_q("INSERT INTO $S (id, nr, inhalt) VALUES (%s, %d, UNHEX(%s))", $id, $nr++, bin2hex($t));
        }
        if (!$nr) throw new Hof_Fehler(413, 'Die Datei ist leer oder zu groß für diesen Webhoster.');
        if (isset($_SERVER['CONTENT_LENGTH']) && (int) $_SERVER['CONTENT_LENGTH'] > $n) throw new Hof_Fehler(400, 'Die Datei kam unvollständig an.');
        $name = mb_substr(wp_check_invalid_utf8(rawurldecode(hof_kopf('X-Name')), true) ?: 'Datei.pdf', 0, 200);
        hof_q('INSERT INTO ' . hof_t('datei') . ' (id, name, art, von) VALUES (%s, %s, %s, %s)', $id, $name, $art, $wer);
        hof_q('COMMIT');
    } catch (Throwable $e) { global $wpdb; $wpdb->query('ROLLBACK'); throw $e; }
    return new stdClass;
}
function hof_datei_geben($id) {
    $d = hof_eins('SELECT * FROM ' . hof_t('datei') . ' WHERE id = %s', $id); if (!$d) throw new Hof_Fehler(404, 'Datei nicht gefunden.');
    header('Content-Type: ' . $d->art); header("Content-Disposition: inline; filename*=UTF-8''" . rawurlencode($d->name)); header('Cache-Control: private, no-store');
    for ($i = 0; $s = hof_eins('SELECT inhalt FROM ' . hof_t('stueck') . ' WHERE id = %s AND nr = %d', $id, $i); $i++) echo $s->inhalt;
    return null;
}

function hof_api($weg) {
    $m = $_SERVER['REQUEST_METHOD'] ?? 'GET'; $B = hof_t('benutzer'); $S = hof_t('sitzung');
    if ($m === 'POST' && in_array(hof_kopf('X-Methode'), ['PUT', 'PATCH'], true)) $m = hof_kopf('X-Methode');
    if ($m !== 'GET' && hof_kopf('X-Hof') !== '1') throw new Hof_Fehler(403, 'Nicht erlaubt.');
    $tok = isset($_COOKIE['hof']) && is_string($_COOKIE['hof']) && preg_match('/^[\w-]{43}$/D', $_COOKIE['hof']) ? $_COOKIE['hof'] : '';
    $ich = $tok ? hof_eins("SELECT b.id, b.name, b.admin, b.lesen, b.hash kw, s.ablauf, s.hash FROM $S s JOIN $B b ON b.id = s.uid WHERE s.hash = %s AND s.ablauf > %d AND b.aktiv = 1", hash('sha256', $tok), hof_jetzt()) : null;
    $code = (string) get_option('hof_code', '');

    if ($weg === 'ich' && $m === 'GET') {
        if ($ich && (int) $ich->ablauf < hof_jetzt() + 60 * HOF_TAG) { hof_q("UPDATE $S SET ablauf = %d WHERE hash = %s", hof_jetzt() + 90 * HOF_TAG, $ich->hash); hof_keks($tok, 90 * 86400); }
        return ['hof' => true, 'einrichten' => $code !== '', 'ich' => $ich ? hof_ich_arr($ich) : null];
    }
    if ($weg === 'einrichten' && $m === 'POST') {
        $b = hof_body(); if ($code === '') throw new Hof_Fehler(403, 'Die App ist schon eingerichtet.');
        hof_sperre('e'); if (!hash_equals($code, is_string($b->code ?? null) ? trim($b->code) : '')) { hof_daneben('e'); throw new Hof_Fehler(403, 'Der Einrichtungscode stimmt nicht.'); }
        $name = hof_text($b->name ?? null, 40, 'Name'); $email = hof_email($b->email ?? null); $h = hof_hash(hof_kennwort($b->kennwort ?? null));
        if (!delete_option('hof_code')) throw new Hof_Fehler(403, 'Die App ist schon eingerichtet.');
        try { hof_q("INSERT INTO $B (name, klein, email, hash, admin) VALUES (%s, %s, %s, %s, 1)", $name, hof_klein($name), $email, $h); } catch (Throwable $e) { update_option('hof_code', $code, false); throw $e; }
        return hof_anmelden(hof_eins("SELECT * FROM $B WHERE klein = %s", hof_klein($name)));
    }
    if ($weg === 'anmelden' && $m === 'POST') {
        $b = hof_body(); $name = hof_text($b->name ?? null, 40, 'Name'); $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? ''); $k = $ip . '|' . hof_klein($name);
        hof_sperre($k); hof_sperre($ip, 40);
        $u = hof_eins("SELECT * FROM $B WHERE klein = %s", hof_klein($name));
        // gleiche Rechenzeit auch bei unbekanntem Namen
        $gut = password_verify(hof_vor(is_string($b->kennwort ?? null) ? mb_substr($b->kennwort, 0, 200) : ''), $u ? $u->hash : '$2y$11$.p4GIpQG4BYkNvlKeMgs5OggORJYBkmHXCzEUmvyE7IyrZo9RkFpu');
        if (!$gut || !$u || !(int) $u->aktiv) { hof_daneben($k); hof_daneben($ip); throw new Hof_Fehler(401, 'Name oder Kennwort stimmt nicht.'); }
        delete_transient('hof_v_' . md5($k)); return hof_anmelden($u);
    }
    if ($weg === 'kennwort-vergessen' && $m === 'POST') return hof_kennwort_vergessen(hof_body());
    if ($weg === 'kennwort-setzen' && $m === 'POST') return hof_kennwort_setzen(hof_body());
    if (!$ich) throw new Hof_Fehler(401, 'Bitte anmelden.');
    if ($weg === 'abmelden' && $m === 'POST') { hof_q("DELETE FROM $S WHERE hash = %s", $ich->hash); hof_keks('', 0); return new stdClass; }
    if ($weg === 'abgleich' && $m === 'POST') {
        $b = hof_body(5000000);
        if (hof_nurlesen($ich) && is_array($b->ops ?? null) && $b->ops) throw new Hof_Fehler(403, 'Dieser Zugang darf nur lesen.');
        return hof_abgleich($b, $ich->name);
    }
    if ($weg === 'kennwort' && $m === 'POST') {
        $b = hof_body(); hof_sperre('k' . $ich->id);
        if (!password_verify(hof_vor(is_string($b->alt ?? null) ? $b->alt : ''), $ich->kw)) { hof_daneben('k' . $ich->id); throw new Hof_Fehler(403, 'Das bisherige Kennwort stimmt nicht.'); }
        hof_q("UPDATE $B SET hash = %s WHERE id = %d", hof_hash(hof_kennwort($b->neu ?? null)), $ich->id); hof_q("DELETE FROM $S WHERE uid = %d AND hash <> %s", $ich->id, $ich->hash); return new stdClass;
    }
    if (preg_match('~^datei/([A-Za-z0-9_-]{1,120})$~D', $weg, $d)) {
        if ($m === 'PUT') { if (hof_nurlesen($ich)) throw new Hof_Fehler(403, 'Dieser Zugang darf nur lesen.'); return hof_datei_nehmen($d[1], $ich->name); }
        if ($m === 'GET') return hof_datei_geben($d[1]);
    }
    if ($weg === 'dateien-leeren' && $m === 'POST') {
        if (hof_nurlesen($ich)) throw new Hof_Fehler(403, 'Dieser Zugang darf nur lesen.');
        hof_q('DELETE FROM ' . hof_t('stueck'));
        hof_q('DELETE FROM ' . hof_t('datei'));
        return new stdClass;
    }
    if (strpos($weg, 'benutzer') === 0) {
        if (!(int) $ich->admin) throw new Hof_Fehler(403, 'Nur für den Admin.');
        if ($weg === 'benutzer' && $m === 'GET') return array_map(function ($u) { return ['id' => (int) $u->id, 'name' => $u->name, 'email' => $u->email ?: '', 'admin' => (int) $u->admin, 'lesen' => (int) $u->lesen, 'aktiv' => (int) $u->aktiv]; }, hof_zeilen("SELECT id, name, email, admin, lesen, aktiv FROM $B ORDER BY klein"));
        if ($weg === 'benutzer' && $m === 'POST') {
            $b = hof_body(); $name = hof_text($b->name ?? null, 40, 'Name'); [$admin, $lesen] = hof_rechte($b); $email = hof_email($b->email ?? null, (bool) $lesen);
            if (hof_eins("SELECT id FROM $B WHERE klein = %s", hof_klein($name))) throw new Hof_Fehler(409, 'Diesen Namen gibt es schon.');
            hof_email_frei($email);
            $h = hof_hash(hof_kennwort($b->kennwort ?? null));
            if ($email === null) hof_q("INSERT INTO $B (name, klein, email, hash, admin, lesen) VALUES (%s, %s, NULL, %s, %d, %d)", $name, hof_klein($name), $h, $admin, $lesen);
            else hof_q("INSERT INTO $B (name, klein, email, hash, admin, lesen) VALUES (%s, %s, %s, %s, %d, %d)", $name, hof_klein($name), $email, $h, $admin, $lesen);
            return new stdClass;
        }
        $u = preg_match('~^benutzer/(\d{1,18})$~D', $weg, $d) ? hof_eins("SELECT * FROM $B WHERE id = %d", $d[1]) : null; if (!$u || $m !== 'PATCH') throw new Hof_Fehler(404, 'Nicht gefunden.');
        $b = hof_body(); $selbst = $u->id === $ich->id; [$admin, $lesen] = hof_rechte($b, $u);
        if ($selbst && (($b->aktiv ?? null) === false || !$admin)) throw new Hof_Fehler(400, 'Den eigenen Admin-Zugang kannst du nicht sperren.');
        $email = property_exists($b, 'email') ? hof_email($b->email ?? null, (bool) $lesen) : ($u->email ?: null);
        if (!$lesen && !$email) throw new Hof_Fehler(400, 'Die E-Mail-Adresse fehlt.');
        hof_email_frei($email, (int) $u->id);
        $hash = empty($b->kennwort) ? $u->hash : hof_hash(hof_kennwort($b->kennwort));
        $aktiv = (int) (bool) ($b->aktiv ?? (int) $u->aktiv);
        if ($email === null) hof_q("UPDATE $B SET hash = %s, email = NULL, admin = %d, lesen = %d, aktiv = %d WHERE id = %d", $hash, $admin, $lesen, $aktiv, $u->id);
        else hof_q("UPDATE $B SET hash = %s, email = %s, admin = %d, lesen = %d, aktiv = %d WHERE id = %d", $hash, $email, $admin, $lesen, $aktiv, $u->id);
        if (!empty($b->kennwort) || ($b->aktiv ?? null) === false) hof_q("DELETE FROM $S WHERE uid = %d AND hash <> %s", $u->id, $selbst ? $ich->hash : ''); return new stdClass;
    }
    throw new Hof_Fehler(404, 'Nicht gefunden.');
}

// Während einer Aktualisierung kann ein Teil kurz fehlen: dann Fehler melden, damit das Gerät seine gespeicherte Fassung behält
function hof_teil($n) { $s = @file_get_contents(__DIR__ . '/' . HOF_WEB . '/' . $n); if (!$s) throw new Hof_Fehler(503, 'Die App wird gerade aktualisiert. Bitte gleich noch einmal laden.'); return $s; }

function hof_antworten($weg) {
    header('X-Content-Type-Options: nosniff'); header('Referrer-Policy: no-referrer'); header('X-Robots-Tag: noindex, nofollow');
    $teile = (string) wp_parse_url(plugins_url(HOF_WEB . '/', __FILE__), PHP_URL_PATH);
    try {
        if (strpos($weg, 'api/') === 0) {
            $r = hof_api(substr($weg, 4)); if ($r === null) return;
            $s = hof_json($r); status_header(200); header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store, private'); echo $s; return;
        }
        status_header(200);
        if ($weg === '') {
            $karten = 'https://geoservices.bayern.de https://tile.openstreetmap.org';
            header('Content-Type: text/html; charset=utf-8'); header('Cache-Control: no-cache, private');
            header("Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob: $karten; connect-src 'self'; manifest-src 'self'; worker-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
            echo str_replace('%TEILE%', esc_attr($teile), hof_teil('seite.html')); return;
        }
        if ($weg === 'sw') { header('Content-Type: text/javascript; charset=utf-8'); header('Cache-Control: no-cache, private'); echo str_replace('%TEILE%', $teile, hof_teil('sw-vorlage.txt')); return; }
        if ($weg === 'manifest') {
            $a = json_decode(hof_teil('app.webmanifest')); $a->start_url = $a->scope = $a->id = hof_basis(); foreach ($a->icons as $i) $i->src = $teile . $i->src;
            header('Content-Type: application/manifest+json; charset=utf-8'); header('Cache-Control: no-cache, private'); echo hof_json($a); return;
        }
        throw new Hof_Fehler(404, 'Nicht gefunden.');
    } catch (Throwable $e) {
        $s = $e instanceof Hof_Fehler ? $e->status : 500; if ($s === 500) error_log('Gerauerhof-App: ' . $e->getMessage());
        if (!headers_sent()) { status_header($s); header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store, private'); }
        echo json_encode(['fehler' => $s === 500 ? 'Fehler auf dem Server.' : $e->getMessage()], JSON_UNESCAPED_UNICODE);
    }
}
