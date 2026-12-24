<?php
declare(strict_types=1);
require __DIR__ . '/common.php';

$in = body(4096);
if (($in['website'] ?? '') !== '') stop(204);   // a field people never see: only machines fill it
$text = fn($k, $most) => is_string($in[$k] ?? null) ? mb_substr(trim(preg_replace('/[\p{C}\s]+/u', ' ', $in[$k]) ?? ''), 0, $most) : '';
$name = $text('name', 120);
$reach = $text('reach', 160);
$book = json_decode((string) file_get_contents(conf()['book'] . '/book.json'), true);
$consent = $book['contact']['consent'] ?? '';
$phone = preg_match('/^\+?[\d ().-]{8,24}$/', $reach) && strlen(preg_replace('/\D/', '', $reach)) >= 8;
if (!$consent || !$name || !($phone || filter_var($reach, FILTER_VALIDATE_EMAIL)) || ($in['agreed'] ?? null) !== true) stop(422);
pace('contact', 30, 3600);
run('INSERT INTO contacts(created, name, reach, consent, invite) VALUES(?, ?, ?, ?, ?)', [time(), $name, $reach, $consent, invite($in['token'] ?? null)]);
stop(204);
