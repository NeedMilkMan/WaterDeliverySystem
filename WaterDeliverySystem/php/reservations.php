<?php
// php/reservations.php - Reservation controllers

function handleReservations($action, $pdo, $data) {
    switch ($action) {
        case 'getReservations':
            $userId   = $_GET['userId'] ?? null;
            $branchId = $_GET['branchId'] ?? null;
            if ($userId) {
                $stmt = $pdo->prepare("SELECT * FROM reservations WHERE customerId = ? ORDER BY createdAt DESC");
                $stmt->execute([$userId]);
            } elseif ($branchId) {
                $stmt = $pdo->prepare("SELECT * FROM reservations WHERE branchId = ? ORDER BY createdAt DESC");
                $stmt->execute([$branchId]);
            } else {
                $stmt = $pdo->query("SELECT * FROM reservations ORDER BY createdAt DESC");
            }
            echo json_encode($stmt->fetchAll());
            break;

        case 'createReservation':
            $pdo->beginTransaction();

            // Prevent Double Booking
            $stmt = $pdo->prepare("SELECT COUNT(*) FROM reservations WHERE deliveryDate = ? AND timeSlotId = ? AND status != 'Cancelled'");
            $stmt->execute([$data['deliveryDate'], $data['timeSlotId']]);
            $count = $stmt->fetchColumn();

            $stmt = $pdo->prepare("SELECT maxBookings FROM timeSlots WHERE id = ?");
            $stmt->execute([$data['timeSlotId']]);
            $max = $stmt->fetchColumn();

            if ($count >= $max) {
                $pdo->rollBack();
                echo json_encode(['error' => 'Slot is fully booked.']);
                break;
            }

            $promoInput = $data['promoCode'] ?? null;
            if ($promoInput === '') $promoInput = null;
            $pricing = calculateOrderPrice(
                $pdo,
                $data['containerSize'] ?? '5-Gallon Round',
                $data['quantity'] ?? 1,
                $promoInput,
                true
            );

            $ref  = 'REF-' . rand(100000, 999999);
            $stmt = $pdo->prepare("INSERT INTO reservations
                (referenceNumber, customerId, customerName, customerContact, deliveryDate,
                 timeSlotId, containerSize, quantity, address, instructions, branchId, branchName,
                 unitPrice, subtotal, promoCode, discountAmount, totalPrice, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')");
            $stmt->execute([
                $ref, $data['customerId'], $data['customerName'], $data['customerContact'],
                $data['deliveryDate'], $data['timeSlotId'], $pricing['containerSize'],
                $pricing['quantity'], $data['address'], $data['instructions'],
                $data['branchId'] ?? null, $data['branchName'] ?? null,
                $pricing['unitPrice'], $pricing['subtotal'], $pricing['promoCode'],
                $pricing['discountAmount'], $pricing['totalPrice']
            ]);
            $id = $pdo->lastInsertId();

            // Decrement inventory stock for the ordered container type & branch
            $containerType = $pricing['containerSize'];
            $qty           = intval($pricing['quantity']);
            $branchId      = $data['branchId'] ?? null;
            if ($branchId) {
                $invChk = $pdo->prepare("SELECT id, stockLevel FROM inventory WHERE branchId = ? AND containerType = ?");
                $invChk->execute([$branchId, $containerType]);
                $invRow = $invChk->fetch();
                if ($invRow) {
                    $newStock = max(0, intval($invRow['stockLevel']) - $qty);
                    $pdo->prepare("UPDATE inventory SET stockLevel = ? WHERE id = ?")->execute([$newStock, $invRow['id']]);
                }
            }

            $pdo->commit();

            $stmt = $pdo->prepare("SELECT * FROM reservations WHERE id = ?");
            $stmt->execute([$id]);
            echo json_encode($stmt->fetch());
            break;

        case 'updateReservationStatus':
            $chk = $pdo->prepare("SELECT assignedDriver FROM reservations WHERE id = ?");
            $chk->execute([$data['id']]);
            $oldDriver = $chk->fetchColumn();

            $assignedDriver = array_key_exists('assignedDriver', $data) ? $data['assignedDriver'] : $oldDriver;

            $stmt = $pdo->prepare("UPDATE reservations SET status = ?, assignedDriver = ? WHERE id = ?");
            $stmt->execute([$data['status'], $assignedDriver, $data['id']]);

            $newDriver = $assignedDriver;

            // Release old driver if they are swapped out or unassigned
            if ($oldDriver && $oldDriver !== $newDriver) {
                $stmt = $pdo->prepare("UPDATE drivers SET status = 'Available' WHERE name = ?");
                $stmt->execute([$oldDriver]);
            }

            // Apply status for the active driver
            if ($data['status'] === 'Out for Delivery' && !empty($newDriver)) {
                $stmt = $pdo->prepare("UPDATE drivers SET status = 'On Delivery' WHERE name = ?");
                $stmt->execute([$newDriver]);
            } else if (in_array($data['status'], ['Delivered', 'Cancelled'])) {
                $driverToRelease = !empty($newDriver) ? $newDriver : $oldDriver;
                if (!empty($driverToRelease)) {
                    $stmt = $pdo->prepare("UPDATE drivers SET status = 'Available' WHERE name = ?");
                    $stmt->execute([$driverToRelease]);
                }
            }

            $stmt = $pdo->prepare("SELECT * FROM reservations WHERE id = ?");
            $stmt->execute([$data['id']]);
            echo json_encode($stmt->fetch());
            break;

        case 'getTimeSlots':
            $stmt = $pdo->query("SELECT * FROM timeSlots WHERE active = 1");
            echo json_encode($stmt->fetchAll());
            break;

        case 'checkSlotAvailability':
            $date = $_GET['date'];
            $slotId = $_GET['slotId'];
            $stmt = $pdo->prepare("SELECT COUNT(*) as count FROM reservations WHERE deliveryDate = ? AND timeSlotId = ? AND status != 'Cancelled'");
            $stmt->execute([$date, $slotId]);
            $count = $stmt->fetch()['count'];

            $stmt = $pdo->prepare("SELECT maxBookings FROM timeSlots WHERE id = ?");
            $stmt->execute([$slotId]);
            $max = $stmt->fetch()['maxBookings'];

            echo json_encode(['available' => $count < $max]);
            break;
    }
}
