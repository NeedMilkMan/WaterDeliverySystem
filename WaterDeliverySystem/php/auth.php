<?php
// php/auth.php - Auth controller operations

function handleAuth($action, $pdo, $data) {
    switch ($action) {
        case 'getUserByEmail':
            $email = $_GET['email'] ?? '';
            $stmt = $pdo->prepare("SELECT * FROM users WHERE email = ?");
            $stmt->execute([$email]);
            echo json_encode($stmt->fetch() ?: null);
            break;

        case 'createUser':
            $requestedRole = $data['role'] ?? 'customer';
            if ($requestedRole === 'owner') {
                echo json_encode(['error' => 'Owner accounts cannot be self-registered.']);
                break;
            }
            $stmt = $pdo->prepare("INSERT INTO users (name, email, password, role, contact, address, branchName, lat, lng) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
            $stmt->execute([
                $data['name'], $data['email'], $data['password'], $requestedRole,
                $data['contact'], $data['address'], $data['branchName'] ?? null,
                $data['lat'] ?? null, $data['lng'] ?? null
            ]);
            $id = $pdo->lastInsertId();
            $stmt = $pdo->prepare("SELECT * FROM users WHERE id = ?");
            $stmt->execute([$id]);
            echo json_encode($stmt->fetch());
            break;

        case 'getUsers':
            $stmt = $pdo->query("SELECT * FROM users");
            echo json_encode($stmt->fetchAll());
            break;

        case 'updateUserRole':
            $stmt = $pdo->prepare("UPDATE users SET role = ? WHERE id = ?");
            $stmt->execute([$data['role'], $data['id']]);
            $stmt = $pdo->prepare("SELECT * FROM users WHERE id = ?");
            $stmt->execute([$data['id']]);
            echo json_encode($stmt->fetch());
            break;

        case 'updateUserLocation':
            $address    = isset($data['address']) ? trim($data['address']) : null;
            $lat        = $data['lat'] ?? null;
            $lng        = $data['lng'] ?? null;
            $branchName = isset($data['branchName']) ? trim($data['branchName']) : null;
            $userId     = $data['id'] ?? null;

            $stmt = $pdo->prepare("SELECT role, branchName FROM users WHERE id = ?");
            $stmt->execute([$userId]);
            $existing = $stmt->fetch();

            $stmt = $pdo->prepare("
                UPDATE users
                SET address = COALESCE(?, address),
                    lat = ?,
                    lng = ?,
                    branchName = COALESCE(?, branchName)
                WHERE id = ?
            ");
            $stmt->execute([$address, $lat, $lng, $branchName, $userId]);

            $stmt = $pdo->prepare("SELECT * FROM users WHERE id = ?");
            $stmt->execute([$userId]);
            $user = $stmt->fetch();

            $isBranchAccount = $user
                && in_array($user['role'], ['owner', 'admin'], true)
                && !empty($user['branchName'])
                && trim($user['branchName']) !== ''
                && $user['lat'] !== null
                && $user['lng'] !== null;

            if ($isBranchAccount && $address !== null && $address !== '') {
                $customers = $pdo->query("SELECT id FROM users WHERE role = 'customer'")->fetchAll();
                $notifStmt = $pdo->prepare("INSERT INTO notifications (userId, message, type) VALUES (?, ?, 'info')");
                $notifMsg  = "{$user['branchName']} branch updated: {$address}. Check Available Branches for the latest details.";
                foreach ($customers as $customer) {
                    $notifStmt->execute([$customer['id'], $notifMsg]);
                }
            }

            echo json_encode($user);
            break;

        case 'deleteUser':
            $stmt = $pdo->prepare("DELETE FROM users WHERE id = ?");
            $stmt->execute([$data['id']]);
            echo json_encode(['success' => true]);
            break;
    }
}
