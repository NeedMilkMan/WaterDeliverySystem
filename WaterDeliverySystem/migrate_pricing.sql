-- Run once on an existing aquaflow_db database to add pricing columns.
USE aquaflow_db;

ALTER TABLE reservations
    ADD COLUMN unitPrice DECIMAL(10, 2) DEFAULT NULL AFTER branchName,
    ADD COLUMN subtotal DECIMAL(10, 2) DEFAULT NULL AFTER unitPrice,
    ADD COLUMN promoCode VARCHAR(50) DEFAULT NULL AFTER subtotal,
    ADD COLUMN discountAmount DECIMAL(10, 2) DEFAULT 0.00 AFTER promoCode,
    ADD COLUMN totalPrice DECIMAL(10, 2) DEFAULT NULL AFTER discountAmount;
