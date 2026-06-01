<?php
// php/subscriptions.php - Subscription engine controls

function handleSubscriptions($action, $pdo, $data) {
    switch ($action) {
        case 'createSubscription':
            $stmt = $pdo->prepare("INSERT INTO subscriptions (customerId, branchId, dayOfWeek, timeSlotId, containerSize, quantity, address, instructions) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
            $stmt->execute([
                $data['customerId'], $data['branchId'], $data['dayOfWeek'], $data['timeSlotId'],
                $data['containerSize'], $data['quantity'], $data['address'], $data['instructions']
            ]);
            $id = $pdo->lastInsertId();
            $stmt = $pdo->prepare("SELECT * FROM subscriptions WHERE id = ?");
            $stmt->execute([$id]);
            echo json_encode($stmt->fetch());
            break;

        case 'getSubscriptions':
            $userId = $_GET['userId'] ?? null;
            if ($userId) {
                $stmt = $pdo->prepare("SELECT * FROM subscriptions WHERE customerId = ? ORDER BY createdAt DESC");
                $stmt->execute([$userId]);
            } else {
                $stmt = $pdo->query("SELECT * FROM subscriptions ORDER BY createdAt DESC");
            }
            echo json_encode($stmt->fetchAll());
            break;

        case 'toggleSubscription':
            $stmt = $pdo->prepare("UPDATE subscriptions SET active = ? WHERE id = ?");
            $stmt->execute([$data['active'], $data['id']]);
            echo json_encode(['success' => true]);
            break;

        case 'processSubscriptions':
            $createdCount = processSubscriptions($pdo);
            echo json_encode(['success' => true, 'createdCount' => $createdCount]);
            break;
    }
}
