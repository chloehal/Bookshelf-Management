<?php
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/challenge-lib.php';

$action = $_GET['action'] ?? null;

try {
    challenge_schema($pdo);
    switch ($_SERVER['REQUEST_METHOD']) {
        case 'GET':
            echo json_encode(challenge_all($pdo));
            break;

        case 'POST':
            $data = json_decode(file_get_contents('php://input'), true) ?: [];
            if ($action === 'add_book' || $action === 'remove_book') {
                challenge_change_book($pdo, $action, (int) ($data['book_id'] ?? 0));
                echo json_encode(['success' => true]);
            } else {
                $serverYear = (int) date('Y');
                $id = challenge_create($pdo, (int) ($data['goal'] ?? 0), (int) ($data['year'] ?? $serverYear), $serverYear);
                echo json_encode(['id' => $id, 'success' => true]);
            }
            break;

        case 'DELETE':
            challenge_delete_latest($pdo);
            echo json_encode(['success' => true]);
            break;

        default:
            http_response_code(405);
            echo json_encode(['error' => 'Méthode non autorisée']);
    }
} catch (ChallengeException $e) {
    http_response_code($e->getCode());
    echo json_encode(['error' => $e->getMessage()]);
}
