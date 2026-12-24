<?php
declare(strict_types=1);
require __DIR__ . '/common.php';

header("Content-Security-Policy: default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
header('X-Robots-Tag: noindex');
header('Referrer-Policy: no-referrer');
header('Cache-Control: no-store');

$book = json_decode((string) file_get_contents(conf()['book'] . '/book.json'), true);
$fr = str_starts_with($book['lang'], 'fr');
$t = fn(string $en, string $french) => $fr ? $french : $en;
$e = fn($s) => htmlspecialchars((string) $s, ENT_QUOTES);

// ---- the door ----
$file = conf()['data'] . '/key';
$hash = is_file($file) ? trim((string) file_get_contents($file)) : '';
session_name('feuillet');
session_set_cookie_params(['httponly' => true, 'samesite' => 'Strict', 'secure' => !empty($_SERVER['HTTPS']), 'path' => dirname($_SERVER['SCRIPT_NAME'])]);
session_start();
$seal = hash('sha256', $hash);
$post = $_SERVER['REQUEST_METHOD'] === 'POST';
$wrong = false;
if ($post && isset($_POST['key'])) {
    pace('key', 10, 300);
    if ($hash && password_verify((string) $_POST['key'], $hash)) {
        session_regenerate_id(true);
        $_SESSION = ['seal' => $seal, 'form' => bin2hex(random_bytes(16))];
        header('Location: stats.php', true, 303);
        exit;
    }
    $wrong = true;
}
$open = $hash && hash_equals($seal, $_SESSION['seal'] ?? '');
if ($open && $post && hash_equals($_SESSION['form'], (string) ($_POST['form'] ?? ''))) {
    if (isset($_POST['forget'])) run('DELETE FROM contacts WHERE id = ?', [(int) $_POST['forget']]);
    if (isset($_POST['leave'])) { $_SESSION = []; session_destroy(); }
    header('Location: stats.php', true, 303);
    exit;
}

$style = <<<CSS
:root{color-scheme:light dark;--g:#f3f0ea;--i:#2b2a27;--q:#625d55;--r:#d5cfc4;--b:#6b655a;--m:#2b2a27}
@media(prefers-color-scheme:dark){:root{--g:#1f1e1b;--i:#ece7dd;--q:#a9a294;--r:#403d37;--b:#a39a88;--m:#ece7dd}}
*{box-sizing:border-box}body{margin:0 auto;max-width:1120px;padding:32px 20px 80px;background:var(--g);color:var(--i);font:16px/1.5 system-ui,sans-serif}
h1{font:400 34px/1.15 Georgia,serif;margin:0 0 6px}h2{font:400 24px/1.2 Georgia,serif;margin:56px 0 6px}p{margin:0 0 16px;color:var(--q);max-width:66ch}
a{color:inherit;text-underline-offset:4px}nav{display:flex;flex-wrap:wrap;gap:4px 20px;margin:18px 0 0}nav a{padding:8px 0;text-decoration:none}nav a[aria-current]{text-decoration:underline;font-weight:600}
dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:22px 28px;margin:34px 0 0}dt{color:var(--q);font-size:14px}dd{margin:0;font:400 32px/1.2 Georgia,serif;font-variant-numeric:tabular-nums}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}th{font-weight:400;color:var(--q);font-size:14px;text-align:left}th,td{padding:9px 18px 9px 0;border-bottom:1px solid var(--r);vertical-align:top}.n{text-align:right}
.bar{display:block;height:9px;background:var(--b);min-width:2px}td.w{width:45%;vertical-align:middle}
.maps{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:26px 20px}figure{margin:0}figcaption{font-size:14px;color:var(--q);margin-top:6px}
.map{position:relative;background-size:100% 100%;aspect-ratio:var(--a);display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(6,1fr)}.map img{position:absolute;inset:0;width:100%;height:100%;filter:grayscale(1) contrast(.6) brightness(1.25)}
.map span{position:relative;display:grid;place-items:center;font-size:13px;font-weight:600;color:#fff;background:rgba(20,18,15,var(--o))}
input,button{font:inherit;color:inherit;background:none;border:1px solid var(--q);padding:10px 14px;border-radius:0}button{cursor:pointer}td button{padding:2px 8px;font-size:14px}form{display:inline}
:focus-visible{outline:2px solid var(--i);outline-offset:3px}label{display:block;margin:24px 0 6px}
CSS;
$head = '<!doctype html><html lang="' . $e($book['lang']) . '"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>' . $e($t('Readings of', 'Lectures de') . ' ' . $book['title']) . "</title><style>$style</style>";

if (!$open) {
    http_response_code($wrong ? 403 : 200);
    echo $head, '<h1>', $e($book['title']), '</h1>';
    if (!$hash) echo '<p>', $t('Closed. Choose a key first, on the server: ', 'Fermé. Choisissez d’abord une clé, sur le serveur : '), '<code>php feuillet.php key</code></p>';
    else echo '<form method="post"><label for="k">', $t('Key', 'Clé'), '</label><input id="k" type="password" name="key" autocomplete="current-password" autofocus required> <button>', $t('Open', 'Ouvrir'), '</button></form>',
        $wrong ? '<p role="alert">' . $t('This is not the key.', 'Ce n’est pas la bonne clé.') . '</p>' : '';
    exit;
}

// ---- the figures ----
$spans = [7 => $t('7 days', '7 jours'), 30 => $t('30 days', '30 jours'), 90 => $t('90 days', '90 jours'), 0 => $t('All', 'Tout')];
$days = isset($_GET['days'], $spans[(int) $_GET['days']]) ? (int) $_GET['days'] : 30;
$since = $days ? time() - $days * 86400 : 0;
$who = isset($_GET['link']) ? (int) $_GET['link'] : 0;
$with = [$since];
$where = 'v.started >= ?';
if ($who) { $where .= ' AND v.invite = ?'; $with[] = $who; }
$last = conf()['pages'];
$time = fn(int|float $s) => $s < 60 ? round($s) . ' s' : floor($s / 60) . ' min ' . str_pad((string) (round($s) % 60), 2, '0', STR_PAD_LEFT);
$num = fn($n) => number_format((float) $n, 0, ',', $fr ? "\u{202f}" : ',');
$middle = function (array $a) { sort($a); $n = count($a); return $n ? ($a[intdiv($n, 2)] + $a[intdiv($n - 1, 2)]) / 2 : 0; };

// a reading: two seconds or more in front of the book, or a page turned
$reads = run("SELECT v.*, i.label, sum(s.seconds) total, count(s.id) steps, max(max(s.page, coalesce(s.beside, 0))) far,
    (SELECT page FROM steps WHERE visit = v.id ORDER BY id DESC LIMIT 1) left_at
    FROM visits v JOIN steps s ON s.visit = v.id LEFT JOIN invites i ON i.id = v.invite WHERE $where GROUP BY v.id HAVING total >= 2 OR steps > 1 ORDER BY v.started DESC", $with)->fetchAll();
$n = count($reads);
$ids = implode(',', array_map('intval', array_column($reads, 'id'))) ?: '0';
$pages = array_fill(1, $last, ['s' => 0.0, 'v' => []]);
foreach (run("SELECT visit, page, beside, seconds FROM steps WHERE visit IN ($ids)") as $s) {
    foreach (array_filter([$s['page'], $s['beside']]) as $p) {   // two open pages share the time
        $pages[$p]['s'] += $s['seconds'] / ($s['beside'] ? 2 : 1);
        $pages[$p]['v'][$s['visit']] = 1;
    }
}
$exits = array_count_values(array_column($reads, 'left_at'));
$looks = [];
foreach (run("SELECT page, cell, sum(seconds) s FROM looks WHERE visit IN ($ids) GROUP BY page, cell") as $l) $looks[$l['page']][$l['cell']] = $l['s'];
uasort($looks, fn($a, $b) => max($b) <=> max($a));
$links = run("SELECT page, target, count(*) n, count(DISTINCT visit) r FROM links WHERE visit IN ($ids) GROUP BY page, target ORDER BY n DESC LIMIT 40")->fetchAll();
$sources = array_count_values(array_map(fn($r) => $r['source'] ?: $t('direct', 'accès direct'), $reads));
arsort($sources);
$here = fn(array $q) => 'stats.php?' . $e(http_build_query($q));

echo $head, '<h1>', $e($book['title']), '</h1><p>', $t('What was read. No cookie, no address kept.', 'Ce qui a été lu. Aucun cookie, aucune adresse gardée.'), '</p><nav>';
foreach ($spans as $d => $label) echo '<a href="', $here(['days' => $d] + ($who ? ['link' => $who] : [])), '"', $d === $days ? ' aria-current="true"' : '', '>', $label, '</a>';
if ($who) echo '<a href="', $here(['days' => $days]), '">', $t('Back to all readers', 'Revenir à tous les lecteurs'), '</a>';
echo '</nav>';
if ($who) echo '<h2>', $e(run('SELECT label FROM invites WHERE id = ?', [$who])->fetchColumn()), '</h2>';

$done = count(array_filter($reads, fn($r) => $r['far'] >= $last - 1));
$seen = array_map(fn($r) => (int) $r['far'], $reads);
$facts = [$t('Readings', 'Lectures') => $num($n), $t('Usual time', 'Temps habituel') => $time($middle(array_column($reads, 'total'))),
    $t('Usual furthest page', 'Page atteinte, d’habitude') => $num($middle($seen)) . ' / ' . $last, $t('Read to the end', 'Allées au bout') => $n ? round(100 * $done / $n) . ' %' : '0 %',
    $t('On a phone or tablet', 'Au téléphone ou à la tablette') => $n ? round(100 * array_sum(array_column($reads, 'touch')) / $n) . ' %' : '0 %', $t('Zooms', 'Zooms') => $num(array_sum(array_column($reads, 'zooms')))];
echo '<dl>';
foreach ($facts as $k => $v) echo "<div><dt>$k</dt><dd>$v</dd></div>";
echo '</dl>';
if (!$n) { echo '<h2>', $t('No reading yet', 'Aucune lecture pour l’instant'), '</h2>'; }

if ($n) {
    $most = max(1, ...array_column($pages, 's'));
    echo '<h2>', $t('Page by page', 'Page par page'), '</h2><p>', $t('Time in front of each page, idle time left out. Two open pages share the time.', 'Temps passé devant chaque page, sans les absences. Deux pages ouvertes se partagent le temps.'),
        '</p><div class="scroll"><table><tr><th class="n">Page<th>', $t('Time', 'Temps'), '<th class="n">', $t('Total', 'Total'), '<th class="n">', $t('Readers', 'Lecteurs'), '<th class="n">', $t('Left here', 'Partis ici'), '</tr>';
    foreach ($pages as $p => $v) {
        if (!$v['v']) continue;
        echo "<tr><td class=n><a href=\"../#page-$p\">$p</a><td class=w><span class=bar style=\"width:", round(100 * $v['s'] / $most, 1), '%"></span><td class=n>', $time($v['s']), '<td class=n>', count($v['v']), '<td class=n>', $exits[$p] ?? '', '</tr>';
    }
    echo '</table></div>';
}
if ($looks) {
    echo '<h2>', $t('Where they look closer', 'Où l’on regarde de près'), '</h2><p>', $t('Seconds spent zoomed in on each part of the page. The darker, the longer.', 'Secondes passées, loupe en main, sur chaque partie de la page. Plus c’est foncé, plus c’est long.'), '</p><div class="maps">';
    foreach (array_slice($looks, 0, 12, true) as $p => $cells) {
        $top = max($cells);
        echo '<figure><div class="map" style="--a:', round($book['pages'][$p - 1]['ratio'], 4), '"><img alt="" src="../thumbs/', str_pad((string) $p, 3, '0', STR_PAD_LEFT), '.webp">';
        for ($i = 0; $i < COLS * ROWS; $i++) { $s = $cells[$i] ?? 0; echo '<span style="--o:', $s ? round(.3 + .35 * $s / $top, 2) : 0, '">', $s ?: '', '</span>'; }
        echo '</div><figcaption>', $t('Page', 'Page'), " $p</figcaption></figure>";
    }
    echo '</div>';
}
if ($links) {
    echo '<h2>', $t('Links followed', 'Liens suivis'), '</h2><div class="scroll"><table><tr><th>', $t('To', 'Vers'), '<th class="n">', $t('From page', 'Depuis la page'), '<th class="n">', $t('Clicks', 'Clics'), '<th class="n">', $t('Readers', 'Lecteurs'), '</tr>';
    foreach ($links as $l) echo '<tr><td>', $e($l['target'][0] === '#' ? $t('page ', 'page ') . substr($l['target'], 1) : $l['target']), "<td class=n>{$l['page']}<td class=n>{$l['n']}<td class=n>{$l['r']}</tr>";
    echo '</table></div>';
}
if ($sources && !$who) {
    echo '<h2>', $t('Where they come from', 'D’où ils viennent'), '</h2><div class="scroll"><table>';
    foreach (array_slice($sources, 0, 15, true) as $s => $c) echo '<tr><td>', $e($s), "<td class=n>$c</tr>";
    echo '</table></div>';
}
if ($who) {
    echo '<h2>', $t('Reading by reading', 'Lecture par lecture'), '</h2>';
    foreach (array_slice($reads, 0, 20) as $r) {
        $way = run('SELECT page, beside, seconds FROM steps WHERE visit = ? ORDER BY id LIMIT 200', [$r['id']])->fetchAll();
        echo '<p><strong>', date($fr ? 'd/m/Y H:i' : 'Y-m-d H:i', $r['started']), '</strong>, ', $time((int) $r['total']), '<br>',
            implode(', ', array_map(fn($s) => 'p. ' . $s['page'] . ($s['beside'] ? '–' . $s['beside'] : '') . ' (' . $time((int) $s['seconds']) . ')', $way)), '</p>';
    }
} else {
    $people = run('SELECT i.*, count(v.id) n, max(v.last) seen FROM invites i LEFT JOIN visits v ON v.invite = i.id AND v.started >= ? GROUP BY i.id ORDER BY seen DESC, i.id DESC', [$since])->fetchAll();
    if ($people) {
        echo '<h2>', $t('Personal links', 'Liens personnels'), '</h2><div class="scroll"><table><tr><th>', $t('For', 'Pour'), '<th class="n">', $t('Visits', 'Visites'), '<th>', $t('Last seen', 'Dernière visite'), '<th>', $t('Valid until', 'Valable jusqu’au'), '</tr>';
        foreach ($people as $i) echo '<tr><td><a href="', $here(['days' => $days, 'link' => $i['id']]), '">', $e($i['label']), "</a><td class=n>{$i['n']}<td>", $i['seen'] ? date($fr ? 'd/m/Y H:i' : 'Y-m-d H:i', $i['seen']) : $t('not opened', 'pas encore ouvert'), '<td>', date($fr ? 'd/m/Y' : 'Y-m-d', $i['expires']), '</tr>';
        echo '</table></div>';
    }
    $asked = run('SELECT c.*, i.label FROM contacts c LEFT JOIN invites i ON i.id = c.invite ORDER BY c.created DESC LIMIT 200')->fetchAll();
    if ($asked) {
        echo '<h2>', $t('They asked to be contacted', 'Ils demandent à être contactés'), '</h2><div class="scroll"><table><tr><th>', $t('Name', 'Nom'), '<th>', $t('Phone or e-mail', 'Téléphone ou mail'), '<th>', $t('On', 'Le'), '<th></tr>';
        foreach ($asked as $c) echo '<tr><td>', $e($c['name']), '<td>', $e($c['reach']), '<td>', date($fr ? 'd/m/Y H:i' : 'Y-m-d H:i', $c['created']), '<td><form method="post"><input type="hidden" name="form" value="', $_SESSION['form'], '"><button name="forget" value="', $c['id'], '">', $t('Erase', 'Effacer'), '</button></form></tr>';
        echo '</table></div>';
    }
}
echo '<p style="margin-top:56px"><form method="post"><input type="hidden" name="form" value="', $_SESSION['form'], '"><button name="leave" value="1">', $t('Close the dashboard', 'Fermer le tableau de bord'), '</button></form></p></html>';
