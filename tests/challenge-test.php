<?php
require __DIR__ . '/../api/challenge-lib.php';
function check($condition, $message) { if (!$condition) throw new Exception($message); }
function fails(callable $run, int $code, string $message) {
    try { $run(); } catch (ChallengeException $e) { check($e->getCode() === $code, $message); return; }
    throw new Exception($message);
}
$db = new PDO('sqlite::memory:', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
$db->exec('PRAGMA foreign_keys = ON');
$db->exec('CREATE TABLE books (id INTEGER PRIMARY KEY, title TEXT, author TEXT, genres TEXT, is_read INTEGER, year INTEGER, is_gift INTEGER)');
$db->exec('CREATE TABLE challenge (id INTEGER PRIMARY KEY AUTOINCREMENT, goal INTEGER, year INTEGER)');
$db->exec('CREATE TABLE challenge_books (challenge_id INTEGER, book_id INTEGER, PRIMARY KEY (challenge_id, book_id), FOREIGN KEY (challenge_id) REFERENCES challenge(id) ON DELETE CASCADE, FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE)');
$db->exec("INSERT INTO books VALUES (1, 'Lu', 'A', '[\"Roman\"]', 1, 2024, 0), (2, 'Pas fini', 'B', '[]', 0, NULL, 1)");
challenge_schema($db); challenge_schema($db);
$reads = fn(array $c) => array_column(array_filter($c['books'], fn($b) => $b['is_read']), 'id');

check(challenge_all($db) === [], 'Aucun challenge');
challenge_create($db, 12, 2026, 2026);
foreach ([1, 2, 2] as $id) challenge_change_book($db, 'add_book', $id);
$only = challenge_all($db)[0];
check(!$only['archived'] && count($only['books']) === 2 && $reads($only) === [1], 'Challenge en cours');

fails(fn() => challenge_create($db, 0, 2027, 2027), 400, 'Objectif nul refusé');
fails(fn() => challenge_create($db, 5, 2030, 2027), 400, 'Année lointaine refusée');
fails(fn() => challenge_create($db, 5, 2026, 2026), 409, 'Année en double refusée');
check(!$db->inTransaction() && count(challenge_all($db)) === 1, 'Un refus ne modifie rien');

challenge_create($db, 20, 2027, 2027);
[$new, $old] = challenge_all($db);
check($new['year'] === 2027 && $new['goal'] === 20 && $new['books'] === [] && !$new['archived'], 'Nouvelle année vide');
check($old['year'] === 2026 && $old['goal'] === 12 && $old['archived'] && count($old['books']) === 2, '2026 conservé');

challenge_change_book($db, 'add_book', 2);
$db->exec('UPDATE books SET is_read = 1 WHERE id = 2');
$db->exec('UPDATE books SET is_read = 0 WHERE id = 1');
[$new, $old] = challenge_all($db);
check($reads($new) === [2], 'Lecture comptée en 2027');
check($reads($old) === [1], 'Bilan 2026 figé');

challenge_delete_latest($db);
$rest = challenge_all($db);
check(count($rest) === 1 && $rest[0]['year'] === 2026, 'La suppression épargne les archives');
echo "PHP challenge tests passed\n";
