<?php
// php/notifications.php - Notifications & customer reviews controllers

function handleNotifications($action, $pdo, $data) {
    switch ($action) {
        case 'createNotification':
            $stmt = $pdo->prepare("INSERT INTO notifications (userId, message, type) VALUES (?, ?, ?)");
            $stmt->execute([$data['userId'], $data['message'], $data['type'] ?? 'info']);
            $id = $pdo->lastInsertId();
            $stmt = $pdo->prepare("SELECT * FROM notifications WHERE id = ?");
            $stmt->execute([$id]);
            echo json_encode($stmt->fetch());
            break;

        case 'getNotifications':
            $userId = $_GET['userId'];
            $stmt = $pdo->prepare("SELECT * FROM notifications WHERE userId = ? ORDER BY createdAt DESC");
            $stmt->execute([$userId]);
            echo json_encode($stmt->fetchAll());
            break;

        case 'markNotificationsRead':
            $stmt = $pdo->prepare("UPDATE notifications SET isRead = 1 WHERE userId = ?");
            $stmt->execute([$data['userId']]);
            echo json_encode(['success' => true]);
            break;

        case 'createFeedback':
            $stmt = $pdo->prepare("INSERT INTO feedbacks (reservationId, customerId, branchId, driverName, rating, comments) VALUES (?, ?, ?, ?, ?, ?)");
            $stmt->execute([
                $data['reservationId'], $data['customerId'], $data['branchId'] ?? null,
                $data['driverName'], $data['rating'], $data['comments']
            ]);
            echo json_encode(['success' => true]);
            break;

        case 'getFeedbacks':
            $stmt = $pdo->query("SELECT f.*, u.name as customerName FROM feedbacks f JOIN users u ON f.customerId = u.id ORDER BY f.createdAt DESC");
            echo json_encode($stmt->fetchAll());
            break;
    }
}
