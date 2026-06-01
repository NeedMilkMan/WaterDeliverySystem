<?php
// php/branches.php - Branch location controllers

function handleBranches($action, $pdo, $data) {
    switch ($action) {
        case 'getBranches':
            $stmt = $pdo->query("
                SELECT id, name, email, contact, address, branchName, lat, lng, role
                FROM users
                WHERE role IN ('owner', 'admin')
                  AND branchName IS NOT NULL
                  AND TRIM(branchName) != ''
                  AND lat IS NOT NULL
                  AND lng IS NOT NULL
                ORDER BY branchName ASC
            ");
            echo json_encode($stmt->fetchAll());
            break;

        case 'createBranch':
            $branchName = trim($data['branchName'] ?? '');
            $email      = trim($data['email'] ?? '');
            $name       = trim($data['name'] ?? $branchName);
            $contact    = trim($data['contact'] ?? '');
            $address    = trim($data['address'] ?? '');
            $password   = $data['password'] ?? 'password';
            $lat        = $data['lat'] ?? null;
            $lng        = $data['lng'] ?? null;

            if ($branchName === '' || $email === '') {
                echo json_encode(['error' => 'Branch name and email are required.']);
                break;
            }

            $chk = $pdo->prepare("SELECT id FROM users WHERE email = ?");
            $chk->execute([$email]);
            if ($chk->fetch()) {
                echo json_encode(['error' => 'Email is already registered.']);
                break;
            }

            if ($lat === null || $lng === null) {
                $lat = 14.5995;
                $lng = 120.9842;
            }

            $stmt = $pdo->prepare("
                INSERT INTO users (name, email, password, role, contact, address, branchName, lat, lng)
                VALUES (?, ?, ?, 'admin', ?, ?, ?, ?, ?)
            ");
            $stmt->execute([$name, $email, $password, $contact, $address, $branchName, $lat, $lng]);
            $branchId = $pdo->lastInsertId();

            $stmt = $pdo->prepare("SELECT id, name, email, contact, address, branchName, lat, lng, role FROM users WHERE id = ?");
            $stmt->execute([$branchId]);
            $branch = $stmt->fetch();

            // Create default inventory records for the new branch
            $invStmt = $pdo->prepare("INSERT IGNORE INTO inventory (branchId, containerType, stockLevel, minStockAlert) VALUES (?, ?, 50, 10)");
            $invStmt->execute([$branchId, '5-Gallon Round']);
            $invStmt->execute([$branchId, '5-Gallon Slim']);

            // Notify every customer so the new branch appears in their account activity
            $customers = $pdo->query("SELECT id FROM users WHERE role = 'customer'")->fetchAll();
            $notifStmt = $pdo->prepare("INSERT INTO notifications (userId, message, type) VALUES (?, ?, 'info')");
            $notifMsg  = "New delivery branch available: {$branchName}. You can now book deliveries from this location.";
            foreach ($customers as $customer) {
                $notifStmt->execute([$customer['id'], $notifMsg]);
            }

            echo json_encode($branch);
            break;

        case 'getNearestBranch':
            $lat = $_GET['lat'];
            $lng = $_GET['lng'];
            $stmt = $pdo->prepare("
                SELECT *, 
                ( 6371 * acos( cos( radians(?) ) * cos( radians( lat ) ) * cos( radians( lng ) - radians(?) ) + sin( radians(?) ) * sin( radians( lat ) ) ) ) AS distanceKm 
                FROM users 
                WHERE role IN ('owner', 'admin')
                  AND branchName IS NOT NULL
                  AND TRIM(branchName) != ''
                  AND lat IS NOT NULL
                  AND lng IS NOT NULL
                ORDER BY distanceKm ASC LIMIT 1
            ");
            $stmt->execute([$lat, $lng, $lat]);
            $nearest = $stmt->fetch();
            if ($nearest) {
                $nearest['distanceKm'] = round($nearest['distanceKm'], 2);
            }
            echo json_encode($nearest ?: null);
            break;
    }
}
