<?php
// On the command line of the server:
//   php feuillet.php key                    choose the key of the dashboard
//   php feuillet.php invite "Label" [days]  personal link, 90 days unless told otherwise
//   php feuillet.php list                   links and what became of them
//   php feuillet.php revoke <number>        forget a link, its visits lose their label
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/common.php';

[, $act, $a, $b] = array_pad($argv, 4, null);
switch ($act) {
    case 'key':
        db();
        fwrite(STDERR, 'New key (12 characters or more): ');
        $tty = stream_isatty(STDIN);
        if ($tty) shell_exec('stty -echo');
        $key = trim((string) fgets(STDIN));
        if ($tty) { shell_exec('stty echo'); fwrite(STDERR, "\n"); }
        if (mb_strlen($key) < 12) stop(1, 'Too short.');
        $file = conf()['data'] . '/key';
        file_put_contents($file, password_hash($key, PASSWORD_DEFAULT));
        chmod($file, 0600);
        echo "Done.\n";
        break;
    case 'invite':
        if (!$a) stop(1, 'A label is needed.');
        $token = rtrim(strtr(base64_encode(random_bytes(16)), '+/', '-_'), '=');
        run('INSERT INTO invites(hash, label, created, expires) VALUES(?, ?, ?, ?)', [hash('sha256', $token), $a, time(), time() + 86400 * max(1, (int) ($b ?: 90))]);
        echo rtrim(conf()['address'], '/') . "/?c=$token\n";   // shown once: only its imprint is kept
        break;
    case 'list':
        foreach (run('SELECT i.*, count(v.id) n FROM invites i LEFT JOIN visits v ON v.invite = i.id GROUP BY i.id ORDER BY i.id') as $i) {
            printf("%d  %s  until %s  %d visit(s)\n", $i['id'], $i['label'], date('Y-m-d', $i['expires']), $i['n']);
        }
        break;
    case 'revoke':
        echo run('DELETE FROM invites WHERE id = ?', [(int) $a])->rowCount() ? "Done.\n" : "No such link.\n";
        break;
    default:
        stop(1, 'key | invite "Label" [days] | list | revoke <number>');
}
