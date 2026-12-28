<?php
// Objectif mensuel : un livre par semaine, compté en pages.
// Les livres sont choisis librement mois par mois ; rien ne compte avant start_date.
require_once __DIR__ . '/config.php';

const PLAN_START = '2027-01-01';
const PLAN_DEFAULT_RATE = 45;
const PLAN_MAX_EXTRA_ROWS = 20;

$pdo->exec("CREATE TABLE IF NOT EXISTS reading_plan (
    id TINYINT UNSIGNED PRIMARY KEY,
    start_date DATE NOT NULL,
    pages_per_day INT UNSIGNED NOT NULL
)");
$pdo->exec("CREATE TABLE IF NOT EXISTS reading_plan_books (
    book_id INT NOT NULL PRIMARY KEY,
    period_key CHAR(7) NOT NULL,
    position INT NOT NULL DEFAULT 0,
    added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX reading_plan_books_period (period_key, position),
    FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
)");
// Lignes ajoutées à la main, en plus d’un livre par semaine.
$pdo->exec("CREATE TABLE IF NOT EXISTS reading_plan_rows (
    period_key CHAR(7) NOT NULL PRIMARY KEY,
    extra_rows TINYINT UNSIGNED NOT NULL DEFAULT 0
)");
$stmt = $pdo->prepare('INSERT IGNORE INTO reading_plan (id, start_date, pages_per_day) VALUES (1, ?, ?)');
$stmt->execute([PLAN_START, PLAN_DEFAULT_RATE]);

function plan_fail(int $status, string $message): void {
    http_response_code($status);
    echo json_encode(['error' => $message]);
    exit;
}

function plan_key(array $data): string {
    $key = (string) ($data['period_key'] ?? '');
    if (!preg_match('/^20\d\d-(0[1-9]|1[0-2])$/', $key)) plan_fail(400, 'Mois invalide.');
    if ($key < substr(PLAN_START, 0, 7)) plan_fail(400, 'L’objectif commence le 1er janvier 2027.');
    return $key;
}

function plan_state(PDO $pdo): array {
    $plan = $pdo->query('SELECT start_date, pages_per_day FROM reading_plan WHERE id = 1')->fetch();
    $books = $pdo->query('SELECT book_id, period_key, position FROM reading_plan_books ORDER BY period_key, position')->fetchAll();
    foreach ($books as &$b) {
        $b['book_id'] = (int) $b['book_id'];
        $b['position'] = (int) $b['position'];
    }
    $rows = $pdo->query('SELECT period_key, extra_rows FROM reading_plan_rows WHERE extra_rows > 0')->fetchAll();
    foreach ($rows as &$r) $r['extra_rows'] = (int) $r['extra_rows'];
    $stmt = $pdo->prepare('
        SELECT rl.book_id, rl.log_date, SUM(rl.pages_read) AS pages
        FROM reading_log rl
        JOIN reading_plan_books p ON p.book_id = rl.book_id
        WHERE rl.log_date >= ?
        GROUP BY rl.book_id, rl.log_date
        ORDER BY rl.log_date
    ');
    $stmt->execute([$plan['start_date']]);
    $logs = $stmt->fetchAll();
    foreach ($logs as &$l) {
        $l['book_id'] = (int) $l['book_id'];
        $l['pages'] = (int) $l['pages'];
    }
    return [
        'start_date' => $plan['start_date'],
        'pages_per_day' => (int) $plan['pages_per_day'],
        'books' => $books,
        'rows' => $rows,
        'logs' => $logs,
    ];
}

switch ($_SERVER['REQUEST_METHOD']) {
    case 'GET':
        echo json_encode(plan_state($pdo));
        break;

    case 'POST':
        $data = json_decode(file_get_contents('php://input'), true) ?: [];
        $action = $data['action'] ?? '';
        $bookId = (int) ($data['book_id'] ?? 0);

        if ($action === 'settings') {
            $rate = (int) ($data['pages_per_day'] ?? 0);
            if ($rate < 5 || $rate > 500) plan_fail(400, 'Choisis un rythme entre 5 et 500 pages par jour.');
            $pdo->prepare('UPDATE reading_plan SET pages_per_day = ? WHERE id = 1')->execute([$rate]);

        } elseif ($action === 'rows') {
            $key = plan_key($data);
            $extra = (int) ($data['extra_rows'] ?? -1);
            if ($extra < 0 || $extra > PLAN_MAX_EXTRA_ROWS) plan_fail(400, 'Tu peux ajouter jusqu’à ' . PLAN_MAX_EXTRA_ROWS . ' lignes par mois.');
            $pdo->prepare('INSERT INTO reading_plan_rows (period_key, extra_rows) VALUES (?, ?) ON DUPLICATE KEY UPDATE extra_rows = VALUES(extra_rows)')
                ->execute([$key, $extra]);

        } elseif ($action === 'add') {
            $key = plan_key($data);
            $stmt = $pdo->prepare('SELECT id FROM books WHERE id = ? AND is_wishlist = 0');
            $stmt->execute([$bookId]);
            if (!$stmt->fetch()) plan_fail(404, 'Livre introuvable dans ta bibliothèque.');
            $stmt = $pdo->prepare('SELECT period_key FROM reading_plan_books WHERE book_id = ?');
            $stmt->execute([$bookId]);
            if ($existing = $stmt->fetch()) plan_fail(409, 'Ce livre est déjà prévu pour ' . $existing['period_key'] . '.');
            $stmt = $pdo->prepare('SELECT COALESCE(MAX(position), 0) + 1 FROM reading_plan_books WHERE period_key = ?');
            $stmt->execute([$key]);
            $position = (int) $stmt->fetchColumn();
            $pdo->prepare('INSERT INTO reading_plan_books (book_id, period_key, position) VALUES (?, ?, ?)')
                ->execute([$bookId, $key, $position]);

        } elseif ($action === 'remove') {
            $pdo->prepare('DELETE FROM reading_plan_books WHERE book_id = ?')->execute([$bookId]);

        } elseif ($action === 'move') {
            $direction = ($data['direction'] ?? '') === 'up' ? -1 : 1;
            $pdo->beginTransaction();
            $stmt = $pdo->prepare('SELECT period_key, position FROM reading_plan_books WHERE book_id = ? FOR UPDATE');
            $stmt->execute([$bookId]);
            $entry = $stmt->fetch();
            if (!$entry) { $pdo->rollBack(); plan_fail(404, 'Livre absent de l’objectif.'); }
            $stmt = $pdo->prepare($direction < 0
                ? 'SELECT book_id, position FROM reading_plan_books WHERE period_key = ? AND position < ? ORDER BY position DESC LIMIT 1 FOR UPDATE'
                : 'SELECT book_id, position FROM reading_plan_books WHERE period_key = ? AND position > ? ORDER BY position ASC LIMIT 1 FOR UPDATE');
            $stmt->execute([$entry['period_key'], $entry['position']]);
            if ($other = $stmt->fetch()) {
                $swap = $pdo->prepare('UPDATE reading_plan_books SET position = ? WHERE book_id = ?');
                $swap->execute([$other['position'], $bookId]);
                $swap->execute([$entry['position'], $other['book_id']]);
            }
            $pdo->commit();

        } else {
            plan_fail(400, 'Action invalide.');
        }
        echo json_encode(['success' => true]);
        break;

    default:
        plan_fail(405, 'Méthode non autorisée');
}
