-- ============================================================
-- AquaFlow Water Delivery System — Database Triggers
-- Run this file ONCE on your aquaflow_db database.
-- ============================================================
SET NAMES utf8mb4;
USE aquaflow_db;

-- ────────────────────────────────────────────────────────────
-- Drop existing triggers (safe re-run)
-- ────────────────────────────────────────────────────────────
DROP TRIGGER IF EXISTS trg_after_reservation_insert;
DROP TRIGGER IF EXISTS trg_after_reservation_status_update;
DROP TRIGGER IF EXISTS trg_after_inventory_low_stock;
DROP TRIGGER IF EXISTS trg_after_reservation_cancel_restore_stock;

DELIMITER $$

-- ============================================================
-- TRIGGER 1: Auto-notify customer after a new reservation
-- ============================================================
-- PURPOSE: When a new row is inserted into `reservations`, this
--   trigger automatically creates a notification for the customer
--   confirming their order, including the reference number, date,
--   and total price.
--
-- FIRES: AFTER INSERT on reservations
-- ============================================================
CREATE TRIGGER trg_after_reservation_insert
AFTER INSERT ON reservations
FOR EACH ROW
BEGIN
    INSERT INTO notifications (userId, message, type)
    VALUES (
        NEW.customerId,
        CONCAT(
            'Your order ', NEW.referenceNumber,
            ' has been placed for ', DATE_FORMAT(NEW.deliveryDate, '%M %d, %Y'),
            '. Total: P', FORMAT(NEW.totalPrice, 2), '.'
        ),
        'order'
    );
END$$

-- ============================================================
-- TRIGGER 2: Auto-notify customer on reservation status change
-- ============================================================
-- PURPOSE: When the status column of a reservation changes, the
--   customer is automatically notified with a human-readable
--   message.
--
-- FIRES: AFTER UPDATE on reservations
-- CONDITION: Only fires when the `status` column actually changes.
-- ============================================================
CREATE TRIGGER trg_after_reservation_status_update
AFTER UPDATE ON reservations
FOR EACH ROW
BEGIN
    IF OLD.status <> NEW.status THEN
        INSERT INTO notifications (userId, message, type)
        VALUES (
            NEW.customerId,
            CASE NEW.status
                WHEN 'Confirmed'        THEN CONCAT('Your order ', NEW.referenceNumber, ' has been confirmed and is being prepared.')
                WHEN 'Out for Delivery'  THEN CONCAT('Your order ', NEW.referenceNumber, ' is out for delivery! Driver: ', IFNULL(NEW.assignedDriver, 'TBA'), '.')
                WHEN 'Delivered'         THEN CONCAT('Your order ', NEW.referenceNumber, ' has been delivered. Enjoy your water!')
                WHEN 'Cancelled'         THEN CONCAT('Your order ', NEW.referenceNumber, ' has been cancelled.')
                WHEN 'Scheduled'         THEN CONCAT('Your order ', NEW.referenceNumber, ' has been scheduled for delivery.')
                ELSE CONCAT('Your order ', NEW.referenceNumber, ' status changed to: ', NEW.status, '.')
            END,
            CASE NEW.status
                WHEN 'Delivered'  THEN 'success'
                WHEN 'Cancelled'  THEN 'warning'
                ELSE 'info'
            END
        );
    END IF;
END$$

-- ============================================================
-- TRIGGER 3: Low-stock alert after inventory update
-- ============================================================
-- PURPOSE: When an inventory row's stockLevel drops to or below
--   the minStockAlert threshold, a warning notification is sent
--   to the branch user.
--
-- FIRES: AFTER UPDATE on inventory
-- CONDITION: Only fires when stock crosses the threshold (was
--   above, now at or below).
-- ============================================================
CREATE TRIGGER trg_after_inventory_low_stock
AFTER UPDATE ON inventory
FOR EACH ROW
BEGIN
    IF NEW.stockLevel <= NEW.minStockAlert
       AND OLD.stockLevel > OLD.minStockAlert THEN
        INSERT INTO notifications (userId, message, type)
        VALUES (
            NEW.branchId,
            CONCAT(
                'Low stock alert: ',
                NEW.containerType,
                ' is down to ', NEW.stockLevel,
                ' unit(s). Minimum threshold is ', NEW.minStockAlert, '.'
            ),
            'warning'
        );
    END IF;
END$$

-- ============================================================
-- TRIGGER 4: Restore inventory when a reservation is cancelled
-- ============================================================
-- PURPOSE: When a reservation's status changes to 'Cancelled',
--   the quantity of containers is added back to the branch's
--   inventory.
--
-- FIRES: BEFORE UPDATE on reservations
-- CONDITION: Only fires when status changes TO 'Cancelled'.
-- ============================================================
CREATE TRIGGER trg_after_reservation_cancel_restore_stock
BEFORE UPDATE ON reservations
FOR EACH ROW
BEGIN
    IF NEW.status = 'Cancelled' AND OLD.status <> 'Cancelled' THEN
        UPDATE inventory
        SET stockLevel = stockLevel + NEW.quantity
        WHERE branchId = NEW.branchId
          AND containerType = NEW.containerSize;
    END IF;
END$$

DELIMITER ;
