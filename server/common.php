<?php
declare(strict_types=1);

const COLS = 4;
const ROWS = 6;

function conf(): array
{
    static $conf;
    if ($conf === null) {
        $file = getenv('FEUILLET_CONFIG') ?: __DIR__ . '/config.php';
        if (!is_file($file)) stop(503, 'config.php is missing');
        $conf = require $file;
        $conf['pages'] = (json_decode((string) @file_get_contents($conf['book'] . '/book.json'), true) ?: [])['count'] ?? 0;
        if (!$conf['pages']) stop(503, 'book.json not found');
    }
    return $conf;
}

function stop(int $code, string $why = ''): never
{
    if (PHP_SAPI === 'cli') { fwrite(STDERR, $why . "\n"); exit(1); }
    http_response_code($code);
    header('Content-Type: text/plain; charset=utf-8');
    exit($code === 204 ? '' : $why);
}

function db(): PDO
{
    static $db;
    if ($db) return $db;
    $dir = conf()['data'];
    if (!is_dir($dir) && !mkdir($dir, 0700, true)) stop(503, 'data folder unavailable');
    $db = new PDO("sqlite:$dir/feuillet.sqlite", null, null, [PDO::ATTR_TIMEOUT => 4, PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
    $db->exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS invites(id INTEGER PRIMARY KEY, hash TEXT UNIQUE, label TEXT, created INTEGER, expires INTEGER);
      CREATE TABLE IF NOT EXISTS visits(id INTEGER PRIMARY KEY, code TEXT UNIQUE, started INTEGER, last INTEGER, seq INTEGER, source TEXT, touch INTEGER,
        invite INTEGER REFERENCES invites(id) ON DELETE SET NULL, zooms INTEGER DEFAULT 0, searches INTEGER DEFAULT 0, downloads INTEGER DEFAULT 0,
        tag TEXT, shares INTEGER DEFAULT 0);
      CREATE TABLE IF NOT EXISTS steps(id INTEGER PRIMARY KEY, visit INTEGER REFERENCES visits(id) ON DELETE CASCADE, page INTEGER, beside INTEGER, seconds INTEGER);
      CREATE TABLE IF NOT EXISTS looks(visit INTEGER REFERENCES visits(id) ON DELETE CASCADE, page INTEGER, cell INTEGER, seconds INTEGER, PRIMARY KEY(visit, page, cell));
      CREATE TABLE IF NOT EXISTS links(visit INTEGER REFERENCES visits(id) ON DELETE CASCADE, page INTEGER, target TEXT);
      CREATE TABLE IF NOT EXISTS contacts(id INTEGER PRIMARY KEY, created INTEGER, name TEXT, reach TEXT, consent TEXT, invite INTEGER REFERENCES invites(id) ON DELETE SET NULL);
      CREATE TABLE IF NOT EXISTS hits(what TEXT, at INTEGER);
      CREATE INDEX IF NOT EXISTS steps_visit ON steps(visit); CREATE INDEX IF NOT EXISTS visits_started ON visits(started);');
    if (!in_array('tag', array_column($db->query('PRAGMA table_info(visits)')->fetchAll(), 'name'), true)) {   // made by an earlier version
        $db->exec("ALTER TABLE visits ADD COLUMN tag TEXT; ALTER TABLE visits ADD COLUMN shares INTEGER DEFAULT 0");
    }
    return $db;
}

function run(string $sql, array $with = []): PDOStatement
{
    $q = db()->prepare($sql);
    $q->execute($with);
    return $q;
}

/** Counts for everybody together: no address is read or kept, so nobody can be singled out. */
function pace(string $what, int $most, int $seconds): void
{
    run('DELETE FROM hits WHERE what = ? AND at < ?', [$what, time() - $seconds]);
    if (run('SELECT count(*) FROM hits WHERE what = ?', [$what])->fetchColumn() >= $most) stop(429, 'Too many requests');
    run('INSERT INTO hits VALUES(?, ?)', [$what, time()]);
}

/** The body of a request sent by the book itself. */
function body(int $most): array
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') stop(405);
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== '' && preg_replace('~^https?://~', '', $origin) !== ($_SERVER['HTTP_HOST'] ?? '')) stop(403);
    $raw = (string) file_get_contents('php://input', false, null, 0, $most + 1);
    if (strlen($raw) > $most) stop(413);
    $data = json_decode($raw, true, 8);
    return is_array($data) ? $data : stop(400);
}

function invite(mixed $token): ?int
{
    if (!is_string($token) || !preg_match('/^[\w-]{22}$/', $token)) return null;
    $id = run('SELECT id FROM invites WHERE hash = ? AND expires > ?', [hash('sha256', $token), time()])->fetchColumn();
    return $id === false ? null : (int) $id;
}

/** Old visits and contacts go away by themselves. */
function purge(): void
{
    $day = 86400;
    run('DELETE FROM visits WHERE started < ?', [time() - conf()['keep'] * $day]);
    run('DELETE FROM contacts WHERE created < ?', [time() - conf()['contacts'] * $day]);
    run('DELETE FROM invites WHERE expires < ? AND id NOT IN (SELECT invite FROM visits WHERE invite IS NOT NULL UNION SELECT invite FROM contacts WHERE invite IS NOT NULL)', [time()]);
}
