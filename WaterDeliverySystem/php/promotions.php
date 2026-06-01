<?php
// php/promotions.php - Pricing & promotions controllers

function handlePromotions($action, $pdo, $data) {
    switch ($action) {
        case 'getPricing':
            echo json_encode(['prices' => getPrices()]);
            break;

        case 'previewOrderPrice':
            $containerSize = $_GET['containerSize'] ?? ($data['containerSize'] ?? '5-Gallon Round');
            $quantity      = intval($_GET['quantity'] ?? ($data['quantity'] ?? 1));
            $promoCode     = $_GET['promoCode'] ?? ($data['promoCode'] ?? null);
            if ($promoCode === '') $promoCode = null;
            echo json_encode(calculateOrderPrice($pdo, $containerSize, $quantity, $promoCode, false));
            break;

        case 'getPromotions':
            $stmt = $pdo->query("SELECT * FROM promotions ORDER BY createdAt DESC");
            echo json_encode($stmt->fetchAll());
            break;

        case 'createPromotion':
            $stmt = $pdo->prepare("INSERT INTO promotions (code, discountType, discountValue, validUntil, usageLimit) VALUES (?, ?, ?, ?, ?)");
            $stmt->execute([
                $data['code'], $data['discountType'], $data['discountValue'],
                $data['validUntil'] ?? null, $data['usageLimit'] ?? 100
            ]);
            $id = $pdo->lastInsertId();
            $stmt = $pdo->prepare("SELECT * FROM promotions WHERE id = ?");
            $stmt->execute([$id]);
            echo json_encode($stmt->fetch());
            break;

        case 'applyPromotion':
            $code = $_GET['code'];
            $stmt = $pdo->prepare("SELECT * FROM promotions WHERE code = ? AND isActive = 1");
            $stmt->execute([$code]);
            $promo = $stmt->fetch();

            if ($promo) {
                if ($promo['usageLimit'] !== null && $promo['timesUsed'] >= $promo['usageLimit']) {
                    echo json_encode(['error' => 'Promo code usage limit reached.']);
                } elseif ($promo['validUntil'] !== null && $promo['validUntil'] < date('Y-m-d')) {
                    echo json_encode(['error' => 'Promo code has expired.']);
                } else {
                    echo json_encode($promo);
                }
            } else {
                echo json_encode(['error' => 'Invalid or inactive promo code.']);
            }
            break;
    }
}
