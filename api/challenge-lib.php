<?php
// Un challenge par année. Seul le plus récent est modifiable ; les précédents sont archivés
// avec la liste des livres lus au moment où l’année suivante a été ouverte.
class ChallengeException extends RuntimeException {}

function challenge_schema(PDO $pdo): void {
    $pdo->exec('CREATE TABLE IF NOT EXISTS challenge_results (
        challenge_id INT NOT NULL,
        book_id INT NOT NULL,
        PRIMARY KEY (challenge_id, book_id),
        FOREIGN KEY (challenge_id) REFERENCES challenge(id) ON DELETE CASCADE,
        FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    )');
}

function challenge_latest(PDO $pdo): ?array {
    $row = $pdo->query('SELECT id, goal, year FROM challenge ORDER BY year DESC, id DESC LIMIT 1')->fetch();
    return $row ? array_map('intval', $row) : null;
}

/** Tous les challenges, du plus récent au plus ancien. */
function challenge_all(PDO $pdo): array {
    $challenges = $pdo->query('SELECT id, goal, year FROM challenge ORDER BY year DESC, id DESC')->fetchAll();
    $books = $pdo->prepare(
        'SELECT b.id, b.title, b.author, b.genres, b.is_read, b.year, b.is_gift, r.book_id AS read_then
         FROM challenge_books cb
         JOIN books b ON b.id = cb.book_id
         LEFT JOIN challenge_results r ON r.challenge_id = cb.challenge_id AND r.book_id = cb.book_id
         WHERE cb.challenge_id = ?'
    );
    $result = [];
    foreach ($challenges as $index => $row) {
        $challenge = array_map('intval', $row);
        $challenge['archived'] = $index > 0;
        $books->execute([$challenge['id']]);
        $challenge['books'] = array_map(fn($book) => [
            'id' => (int) $book['id'],
            'title' => $book['title'],
            'author' => $book['author'],
            'genres' => json_decode($book['genres']),
            'is_read' => $challenge['archived'] ? $book['read_then'] !== null : (bool) $book['is_read'],
            'year' => $book['year'] ? (int) $book['year'] : null,
            'is_gift' => (bool) $book['is_gift'],
        ], $books->fetchAll());
        $result[] = $challenge;
    }
    return $result;
}

/** Ouvre l’année demandée et fige le bilan du challenge précédent, sans rien supprimer. */
function challenge_create(PDO $pdo, int $goal, int $year, int $serverYear): int {
    if ($goal < 1) throw new ChallengeException('Objectif invalide', 400);
    // Une marge d’un an couvre le décalage horaire du serveur autour du 1er janvier.
    if (abs($year - $serverYear) > 1) throw new ChallengeException('Année invalide', 400);

    $pdo->beginTransaction();
    try {
        $previous = challenge_latest($pdo);
        if ($previous && $previous['year'] >= $year) {
            throw new ChallengeException('Un challenge existe déjà pour ' . $previous['year'] . '.', 409);
        }
        if ($previous) {
            $pdo->prepare('DELETE FROM challenge_results WHERE challenge_id = ?')->execute([$previous['id']]);
            $pdo->prepare(
                'INSERT INTO challenge_results (challenge_id, book_id)
                 SELECT cb.challenge_id, cb.book_id FROM challenge_books cb
                 JOIN books b ON b.id = cb.book_id
                 WHERE cb.challenge_id = ? AND b.is_read = 1'
            )->execute([$previous['id']]);
        }
        $pdo->prepare('INSERT INTO challenge (goal, year) VALUES (?, ?)')->execute([$goal, $year]);
        $id = (int) $pdo->lastInsertId();
        $pdo->commit();
        return $id;
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

function challenge_change_book(PDO $pdo, string $action, int $bookId): void {
    $challenge = challenge_latest($pdo);
    if (!$challenge || !$bookId) throw new ChallengeException('Challenge ou livre invalide', 400);
    $stmt = $pdo->prepare('SELECT 1 FROM challenge_books WHERE challenge_id = ? AND book_id = ?');
    $stmt->execute([$challenge['id'], $bookId]);
    $present = (bool) $stmt->fetchColumn();
    if ($action === 'remove_book') {
        $pdo->prepare('DELETE FROM challenge_books WHERE challenge_id = ? AND book_id = ?')->execute([$challenge['id'], $bookId]);
    } elseif (!$present) {
        $pdo->prepare('INSERT INTO challenge_books (challenge_id, book_id) VALUES (?, ?)')->execute([$challenge['id'], $bookId]);
    }
}

/** Supprime uniquement le challenge le plus récent : les archives sont conservées. */
function challenge_delete_latest(PDO $pdo): void {
    $challenge = challenge_latest($pdo);
    if ($challenge) $pdo->prepare('DELETE FROM challenge WHERE id = ?')->execute([$challenge['id']]);
}
