<?php
// php/drivers.php - Driver administration controllers

function handleDrivers($action, $pdo, $data) {
    switch ($action) {
        case 'getDrivers':
            $branchId = $_GET['branchId'] ?? null;
            if ($branchId) {
                $stmt = $pdo->prepare("SELECT * FROM drivers WHERE branchId = ?");
                $stmt->execute([$branchId]);
            } else {
                $stmt = $pdo->query("SELECT * FROM drivers");
            }
            echo json_encode($stmt->fetchAll());
            break;

        case 'createDriver':
            $stmt = $pdo->prepare("INSERT INTO drivers (name, branchId, status) VALUES (?, ?, 'Available')");
            $stmt->execute([$data['name'], $data['branchId']]);
            $id = $pdo->lastInsertId();
            $stmt = $pdo->prepare("SELECT * FROM drivers WHERE id = ?");
            $stmt->execute([$id]);
            echo json_encode($stmt->fetch());
            break;

        case 'deleteDriver':
            $stmt = $pdo->prepare("DELETE FROM drivers WHERE id = ?");
            $stmt->execute([$data['id']]);
            echo json_encode(['success' => true]);
            break;

        case 'updateDriverStatus':
            $stmt = $pdo->prepare("UPDATE drivers SET status = ? WHERE id = ?");
            $stmt->execute([$data['status'], $data['id']]);
            echo json_encode(['success' => true]);
            break;
    }
}
