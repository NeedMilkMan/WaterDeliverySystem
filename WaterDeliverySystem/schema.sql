CREATE DATABASE IF NOT EXISTS aquaflow_db;
USE aquaflow_db;

CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(50) DEFAULT 'customer',
    contact VARCHAR(50),
    address TEXT,
    branchName VARCHAR(255),
    lat DECIMAL(10, 6),
    lng DECIMAL(10, 6)
);

CREATE TABLE IF NOT EXISTS timeSlots (
    id INT AUTO_INCREMENT PRIMARY KEY,
    label VARCHAR(255) NOT NULL,
    maxBookings INT DEFAULT 5,
    active BOOLEAN DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS drivers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    branchId INT,
    status VARCHAR(50) DEFAULT 'Available',
    FOREIGN KEY (branchId) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS reservations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    referenceNumber VARCHAR(100) NOT NULL,
    customerId INT NOT NULL,
    customerName VARCHAR(255),
    customerContact VARCHAR(50),
    deliveryDate DATE,
    timeSlotId INT,
    containerSize VARCHAR(100),
    quantity INT,
    address TEXT,
    instructions TEXT,
    branchId INT,
    branchName VARCHAR(255),
    unitPrice DECIMAL(10, 2) DEFAULT NULL,
    subtotal DECIMAL(10, 2) DEFAULT NULL,
    promoCode VARCHAR(50) DEFAULT NULL,
    discountAmount DECIMAL(10, 2) DEFAULT 0.00,
    totalPrice DECIMAL(10, 2) DEFAULT NULL,
    status VARCHAR(50) DEFAULT 'Pending',
    assignedDriver VARCHAR(255),
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customerId) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (timeSlotId) REFERENCES timeSlots(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    userId INT NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(50) DEFAULT 'info',
    isRead BOOLEAN DEFAULT FALSE,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS subscriptions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    customerId INT NOT NULL,
    branchId INT NOT NULL,
    dayOfWeek INT NOT NULL, -- 0=Sunday, 1=Monday...
    timeSlotId INT,
    containerSize VARCHAR(100),
    quantity INT,
    address TEXT,
    instructions TEXT,
    active BOOLEAN DEFAULT TRUE,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customerId) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (timeSlotId) REFERENCES timeSlots(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS feedbacks (
    id INT AUTO_INCREMENT PRIMARY KEY,
    reservationId INT NOT NULL,
    customerId INT NOT NULL,
    branchId INT,
    driverName VARCHAR(255),
    rating INT NOT NULL,
    comments TEXT,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (reservationId) REFERENCES reservations(id) ON DELETE CASCADE,
    FOREIGN KEY (customerId) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS system_settings (
    setting_key VARCHAR(100) PRIMARY KEY,
    setting_value VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS promotions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(50) NOT NULL UNIQUE,
    discountType VARCHAR(50) DEFAULT 'percentage',
    discountValue DECIMAL(10, 2) NOT NULL,
    validUntil DATE,
    usageLimit INT DEFAULT 100,
    timesUsed INT DEFAULT 0,
    isActive BOOLEAN DEFAULT TRUE,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Inventory Management: tracks stock levels of containers per branch
CREATE TABLE IF NOT EXISTS inventory (
    id INT AUTO_INCREMENT PRIMARY KEY,
    branchId INT NOT NULL,
    containerType VARCHAR(100) NOT NULL DEFAULT '5-Gallon Round',
    stockLevel INT DEFAULT 0,
    minStockAlert INT DEFAULT 10,
    lastRestocked TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (branchId) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE KEY unique_branch_container (branchId, containerType)
);

-- Insert Default Data
INSERT IGNORE INTO users (id, name, email, password, role, contact, address, branchName, lat, lng) VALUES 
(1, 'Admin User', 'admin@aquaflow.com', 'password', 'admin', '1234567890', 'Station HQ', 'AquaFlow Main Branch', 14.6091, 121.0223),
(2, 'John Doe', 'john@example.com', 'password', 'customer', '0987654321', '123 Main St', NULL, 14.5547, 121.0244),
(3, 'System Owner', 'owner@aquaflow.com', 'password', 'owner', '0000000000', 'Headquarters', NULL, NULL, NULL);

INSERT IGNORE INTO timeSlots (id, label, maxBookings, active) VALUES 
(1, '08:00 AM - 10:00 AM', 5, 1),
(2, '10:00 AM - 12:00 PM', 5, 1),
(3, '01:00 PM - 03:00 PM', 5, 1),
(4, '03:00 PM - 05:00 PM', 5, 1);

INSERT IGNORE INTO drivers (id, name, branchId, status) VALUES 
(1, 'Mike (Truck 1)', 1, 'Available'),
(2, 'Sarah (Truck 2)', 1, 'Available'),
(3, 'David (Van A)', 1, 'Available');

INSERT IGNORE INTO system_settings (setting_key, setting_value) VALUES 
('last_sub_process', '2000-01-01');

INSERT IGNORE INTO promotions (id, code, discountType, discountValue, validUntil, usageLimit, timesUsed, isActive) VALUES
(1, 'AQUA2026', 'percentage', 10.00, '2026-12-31', 100, 0, 1),
(2, 'FREEDEL', 'flat', 50.00, '2026-12-31', 50, 0, 1);

INSERT IGNORE INTO inventory (id, branchId, containerType, stockLevel, minStockAlert) VALUES
(1, 1, '5-Gallon Round', 120, 20),
(2, 1, '5-Gallon Slim', 80, 15);
