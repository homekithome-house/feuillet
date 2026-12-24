<?php
declare(strict_types=1);
require __DIR__ . '/common.php';

$in = body(32768);
if (!is_string($in['visit'] ?? null) || !preg_match('/^[0-9a-f]{32}$/', $in['visit']) || !is_int($in['seq'] ?? null) || !is_array($in['events'] ?? null)) stop(400);
$events = array_slice($in['events'], 0, 400);
$last = conf()['pages'];
$page = fn($p) => is_int($p) && $p >= 1 && $p <= $last ? $p : null;
$secs = fn($s, $most = 300) => is_int($s) ? max(0, min($most, $s)) : 0;

pace('collect', 600, 60);
db()->beginTransaction();
$v = run('SELECT id, seq FROM visits WHERE code = ?', [$in['visit']])->fetch();
if ($v && ($in['seq'] <= $v['seq'] || $in['seq'] > 4000)) { db()->commit(); stop(204); }
if (!$v) {
    $from = is_string($in['from'] ?? null) && preg_match('/^[a-z0-9.:-]{1,120}$/i', $in['from']) ? strtolower($in['from']) : '';
    $tag = is_string($in['tag'] ?? null) && preg_match('/^[\w-]{1,40}$/', $in['tag']) ? strtolower($in['tag']) : '';
    run('INSERT INTO visits(code, started, last, seq, source, touch, invite, tag) VALUES(?, ?, ?, -1, ?, ?, ?, ?)',
        [$in['visit'], time(), time(), $from, (int) !empty($in['touch']), invite($in['token'] ?? null), $tag]);
    $v = ['id' => (int) db()->lastInsertId()];
    if (random_int(1, 50) === 1) purge();
}
$id = $v['id'];
run('UPDATE visits SET last = ?, seq = ? WHERE id = ?', [time(), $in['seq'], $id]);

foreach ($events as $e) {
    if (!is_array($e)) continue;
    switch ($e['k'] ?? '') {
        case 'page':
            $p = $page($e['p'][0] ?? null);
            if (!$p) break;
            if (!empty($e['first'])) run('INSERT INTO steps(visit, page, beside, seconds) VALUES(?, ?, ?, ?)', [$id, $p, $page($e['p'][1] ?? null), $secs($e['s'] ?? 0)]);
            else run('UPDATE steps SET seconds = min(300, seconds + ?) WHERE id = (SELECT max(id) FROM steps WHERE visit = ?) AND page = ?', [$secs($e['s'] ?? 0), $id, $p]);
            break;
        case 'look':
            $p = $page($e['p'] ?? null);
            if (!$p || !is_array($e['c'] ?? null)) break;
            foreach (array_slice(array_values($e['c']), 0, COLS * ROWS) as $i => $s) {
                if ($s = $secs($s, 60)) run('INSERT INTO looks VALUES(?, ?, ?, ?) ON CONFLICT(visit, page, cell) DO UPDATE SET seconds = min(300, seconds + excluded.seconds)', [$id, $p, $i, $s]);
            }
            break;
        case 'link':
            $to = $e['to'] ?? null;
            if (($p = $page($e['p'] ?? null)) && is_string($to) && preg_match('~^(#\d+|https?://|mailto:|tel:)~', $to)) run('INSERT INTO links VALUES(?, ?, ?)', [$id, $p, mb_substr($to, 0, 300)]);
            break;
        case 'zoom': run('UPDATE visits SET zooms = zooms + 1 WHERE id = ?', [$id]); break;
        case 'search': run('UPDATE visits SET searches = searches + 1 WHERE id = ?', [$id]); break;
        case 'share': run('UPDATE visits SET shares = shares + 1 WHERE id = ?', [$id]); break;
        case 'download': run('UPDATE visits SET downloads = downloads + 1 WHERE id = ?', [$id]); break;
    }
}
db()->commit();
stop(204);
