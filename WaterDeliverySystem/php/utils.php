<?php
// php/utils.php - Global DB & Calculation Utilities

function getPrices() {
    return [
        '5-Gallon Round' => 80.00,
        '5-Gallon Slim'  => 75.00,
    ];
}

function calculateOrderPrice($pdo, $containerSize, $quantity, $promoCode = null, $incrementUsage = false) {
    $PRICES = getPrices();
    $containerSize  = $containerSize ?: '5-Gallon Round';
    $quantity       = max(1, intval($quantity));
    $unitPrice      = isset($PRICES[$containerSize]) ? floatval($PRICES[$containerSize]) : 80.00;
    $subtotal       = round($unitPrice * $quantity, 2);
    $discountAmount = 0.00;
    $appliedPromo   = null;

    if ($promoCode) {
        $ps = $pdo->prepare("SELECT * FROM promotions WHERE code = ? AND isActive = 1");
        $ps->execute([$promoCode]);
        $promo = $ps->fetch();
        if ($promo) {
            $limitOk  = ($promo['usageLimit'] == 0 || $promo['timesUsed'] < $promo['usageLimit']);
            $expiryOk = (!$promo['validUntil'] || $promo['validUntil'] >= date('Y-m-d'));
            if ($limitOk && $expiryOk) {
                if ($promo['discountType'] === 'percentage') {
                    $discountAmount = $subtotal * ($promo['discountValue'] / 100);
                } else {
                    $discountAmount = min(floatval($promo['discountValue']), $subtotal);
                }
                $discountAmount = round($discountAmount, 2);
                $appliedPromo   = $promo['code'];
                if ($incrementUsage) {
                    $pdo->prepare("UPDATE promotions SET timesUsed = timesUsed + 1 WHERE code = ?")->execute([$appliedPromo]);
                }
            }
        }
    }

    $totalPrice = round($subtotal - $discountAmount, 2);

    return [
        'containerSize'  => $containerSize,
        'quantity'       => $quantity,
        'unitPrice'      => $unitPrice,
        'subtotal'       => $subtotal,
        'promoCode'      => $appliedPromo,
        'discountAmount' => $discountAmount,
        'totalPrice'     => $totalPrice,
    ];
}

function processSubscriptions($pdo) {
    $stmt = $pdo->query("SELECT s.*, u.name as customerName, u.contact as customerContact, b.branchName FROM subscriptions s JOIN users u ON s.customerId = u.id LEFT JOIN users b ON s.branchId = b.id WHERE s.active = 1");
    $subscriptions = $stmt->fetchAll();
    $createdCount = 0;

    foreach ($subscriptions as $sub) {
        $days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        $targetDayName = $days[$sub['dayOfWeek']];
        $deliveryDate = date('Y-m-d', strtotime("next " . $targetDayName));

        // Check if reservation already exists for this exact subscription on this date
        $chk = $pdo->prepare("SELECT id FROM reservations WHERE customerId = ? AND deliveryDate = ? AND timeSlotId = ?");
        $chk->execute([$sub['customerId'], $deliveryDate, $sub['timeSlotId']]);
        if (!$chk->fetch()) {
            $pricing = calculateOrderPrice($pdo, $sub['containerSize'], $sub['quantity']);
            $ref = 'SUB-' . rand(100000, 999999);
            $ins = $pdo->prepare("INSERT INTO reservations
                (referenceNumber, customerId, customerName, customerContact, deliveryDate, timeSlotId,
                 containerSize, quantity, address, instructions, branchId, branchName,
                 unitPrice, subtotal, promoCode, discountAmount, totalPrice, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')");
            $ins->execute([
                $ref, $sub['customerId'], $sub['customerName'], $sub['customerContact'],
                $deliveryDate, $sub['timeSlotId'], $pricing['containerSize'],
                $pricing['quantity'], $sub['address'], $sub['instructions'],
                $sub['branchId'], $sub['branchName'] ?? 'Main',
                $pricing['unitPrice'], $pricing['subtotal'], $pricing['promoCode'],
                $pricing['discountAmount'], $pricing['totalPrice']
            ]);
            $createdCount++;
        }
    }
    return $createdCount;
}
