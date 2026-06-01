<?php
// php/inventory.php - Stock & inventory controllers

function handleInventory($action, $pdo, $data) {
    switch ($action) {
        case 'getInventory':
            $branchId = $_GET['branchId'] ?? null;
            if ($branchId) {
                $stmt = $pdo->prepare("
                    SELECT inv.*, u.branchName
                    FROM inventory inv
                    JOIN users u ON inv.branchId = u.id
                    WHERE inv.branchId = ?
                    ORDER BY inv.containerType ASC
                ");
                $stmt->execute([$branchId]);
            } else {
                $stmt = $pdo->query("
                    SELECT inv.*, u.branchName
                    FROM inventory inv
                    JOIN users u ON inv.branchId = u.id
                    ORDER BY u.branchName ASC, inv.containerType ASC
                ");
            }
            echo json_encode($stmt->fetchAll());
            break;

        case 'updateInventory':
            $branchId      = $data['branchId'] ?? null;
            $containerType = $data['containerType'] ?? '5-Gallon Round';
            $addStock      = intval($data['addStock'] ?? 0);
            $minAlert      = isset($data['minStockAlert']) ? intval($data['minStockAlert']) : null;
            $setStock      = isset($data['setStock']) ? intval($data['setStock']) : null;

            if (!$branchId) {
                echo json_encode(['error' => 'Branch is required.']);
                break;
            }

            $chk = $pdo->prepare("SELECT id, stockLevel FROM inventory WHERE branchId = ? AND containerType = ?");
            $chk->execute([$branchId, $containerType]);
            $row = $chk->fetch();

            if ($row) {
                $newStock = $setStock !== null ? $setStock : (intval($row['stockLevel']) + $addStock);
                $newStock = max(0, $newStock);
                if ($minAlert !== null) {
                    $pdo->prepare("UPDATE inventory SET stockLevel = ?, minStockAlert = ?, lastRestocked = NOW() WHERE id = ?")
                        ->execute([$newStock, $minAlert, $row['id']]);
                } else {
                    $pdo->prepare("UPDATE inventory SET stockLevel = ?, lastRestocked = NOW() WHERE id = ?")
                        ->execute([$newStock, $row['id']]);
                }
                $recordId = $row['id'];
            } else {
                $initStock = $setStock !== null ? $setStock : max(0, $addStock);
                $alertVal  = $minAlert !== null ? $minAlert : 10;
                $pdo->prepare("INSERT INTO inventory (branchId, containerType, stockLevel, minStockAlert) VALUES (?, ?, ?, ?)")
                    ->execute([$branchId, $containerType, $initStock, $alertVal]);
                $recordId = $pdo->lastInsertId();
            }

            $stmt = $pdo->prepare("SELECT inv.*, u.branchName FROM inventory inv JOIN users u ON inv.branchId = u.id WHERE inv.id = ?");
            $stmt->execute([$recordId]);
            $record = $stmt->fetch();

            // Low-stock notification is handled by DB trigger (trg_after_inventory_low_stock)

            echo json_encode($record);
            break;

        case 'deleteInventory':
            $invId = $data['id'] ?? null;
            if (!$invId) {
                echo json_encode(['error' => 'Record ID is required.']);
                break;
            }
            $pdo->prepare("DELETE FROM inventory WHERE id = ?")->execute([$invId]);
            echo json_encode(['success' => true]);
            break;
    }
}
